import { describe, expect, it } from "@effect/vitest";
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { ThreadId, type PluginProvider } from "@fieldpane/contracts";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as Option from "effect/Option";
import * as Layer from "effect/Layer";
import * as Fiber from "effect/Fiber";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";
import { hostedPluginFixture } from "@fieldpane/provider-testing/hostedPluginFixture";
import * as Secrets from "../auth/ServerSecretStore.ts";
import * as Sqlite from "../persistence/Sqlite.ts";
import * as Plugins from "./HostedPlugins.ts";
import { parseRegistryPage } from "./pluginDirectory.ts";

const machine = Effect.fn(function* (
  http: Layer.Layer<HttpClient.HttpClient> = FetchHttpClient.layer,
) {
  const values = new Map<string, Uint8Array>();
  const store = Layer.succeed(
    Secrets.ServerSecretStore,
    Secrets.ServerSecretStore.of({
      get: (name) => Effect.sync(() => Option.fromUndefinedOr(values.get(name))),
      set: (name, data) => Effect.sync(() => void values.set(name, data)),
      remove: (name) => Effect.sync(() => void values.delete(name)),
      create: () => Effect.die("unexpected create"),
      getOrCreateRandom: () => Effect.die("unexpected random secret"),
    }),
  );
  const dependencies = Layer.mergeAll(
    Sqlite.layerMemory,
    store,
    NodeHttpServer.layerTest,
    NodeCrypto.layer,
    http,
  );
  const context = yield* Layer.buildWithMemoMap(
    Plugins.layer.pipe(Layer.provide(dependencies)),
    yield* Layer.makeMemoMap,
    yield* Effect.scope,
  );
  return { plugins: Context.get(context, Plugins.HostedPlugins), values };
});

describe("hosted plugins", () => {
  it.effect(
    "uses one grant across providers, remembers the selected account per chat, and isolates machines",
    () =>
      Effect.gen(function* () {
        const service = yield* Effect.acquireDisposable(Effect.promise(hostedPluginFixture));
        const random = yield* SecureRandom.SecureRandom.pipe(Effect.provide(NodeCrypto.layer));
        const a = yield* machine();
        const b = yield* machine();
        const chat = ThreadId.make("chat"),
          secondChat = ThreadId.make("other-chat");
        const add = Effect.fn(function* (host: typeof a, label: string) {
          const id = yield* random.uuidV4();
          const { authorizationUrl } = yield* host.plugins.change({
            action: "add",
            id,
            name: "Workspace",
            label,
            endpoint: service.endpoint,
            providers: ["codex", "claudeAgent"],
          });
          expect(authorizationUrl).toBeTruthy();
          const callback = service.consent(authorizationUrl!, label);
          const tampered = new URL(callback);
          tampered.searchParams.set("state", "incorrect");
          expect(
            (yield* Effect.flip(
              host.plugins.change({ action: "finish", id, callbackUrl: tampered.href }),
            )).message,
          ).toBeTruthy();
          yield* host.plugins.change({ action: "finish", id, callbackUrl: callback });
          expect(
            (yield* Effect.flip(host.plugins.callback(new URL(callback)))).message,
          ).toBeTruthy();
          return id;
        });
        const work = yield* add(a, "Work");
        const id = Plugins.pluginServiceId(new URL(service.endpoint));
        const read = (host: typeof a, provider: PluginProvider, thread = chat) =>
          host.plugins.invoke(
            thread,
            id,
            provider,
            "tools/call",
            { name: "current_workspace", arguments: {} },
            Effect.void,
          );
        const prompt = Effect.fn(function* (thread = chat) {
          const pending = yield* Stream.runHead(
            a.plugins.watchChoices(thread).pipe(Stream.filter((rows) => rows.length > 0)),
          );
          return Option.getOrThrow(pending)[0]!;
        });
        expect(yield* read(a, "claudeAgent")).toMatchObject({ content: [{ text: "Work" }] });
        expect(yield* read(a, "codex")).toMatchObject({ content: [{ text: "Work" }] });
        expect(service.grantCount()).toBe(1);
        expect(yield* b.plugins.services(chat, "codex")).toEqual([]);
        const personal = yield* add(a, "Personal");
        const pending = yield* Effect.forkScoped(read(a, "codex"));
        const pick = yield* prompt();
        expect(pick.choices.map((it) => it.label)).toEqual(["Personal", "Work"]);
        expect(service.calls).toEqual(["Work", "Work"]);
        yield* a.plugins.choose({
          threadId: chat,
          serviceId: id,
          requestId: pick.requestId,
          connectionId: personal,
        });
        yield* Fiber.join(pending);
        yield* a.plugins.change({
          action: "edit",
          id: personal,
          label: "Home",
          providers: ["codex", "claudeAgent"],
        });
        yield* read(a, "claudeAgent");
        const independent = yield* Effect.forkScoped(read(a, "codex", secondChat));
        const cancel = yield* prompt(secondChat);

        yield* a.plugins.choose({
          threadId: secondChat,
          serviceId: id,
          requestId: cancel.requestId,
          connectionId: null,
        });
        expect((yield* Effect.flip(Fiber.join(independent))).message).toMatch(/cancelled/);
        yield* a.plugins.change({
          action: "edit",
          id: personal,
          label: "Home",
          providers: ["codex"],
        });
        const recovery = yield* Effect.forkScoped(read(a, "claudeAgent"));
        const recover = yield* prompt();
        expect(recover.previousLabel).toBe("Home");
        expect(recover.choices.map((it) => it.label)).toEqual(["Work"]);
        yield* a.plugins.choose({
          threadId: chat,
          serviceId: id,
          requestId: recover.requestId,
          connectionId: work,
        });
        yield* Fiber.join(recovery);
        expect(service.calls).toEqual(["Work", "Work", "Personal", "Personal", "Work"]);
        service.revoke("Work");
        const interrupted = yield* Effect.forkScoped(read(a, "claudeAgent"));
        const expired = yield* prompt();
        expect(expired.previousLabel).toBe("Work");
        expect(expired.choices).toEqual([]);
        expect(service.calls).toHaveLength(5);
        const flow = yield* a.plugins.change({ action: "sign-in", id: work });
        yield* a.plugins.callback(new URL(service.consent(flow.authorizationUrl!, "Work")));
        yield* a.plugins.choose({
          threadId: chat,
          serviceId: id,
          requestId: expired.requestId,
          connectionId: work,
        });
        expect(yield* Fiber.join(interrupted)).toMatchObject({ content: [{ text: "Work" }] });
        expect(service.calls).toHaveLength(6);
        const state = yield* a.plugins.list();
        expect(state.find((it) => it.id === work)?.account).toBe("Work");
        for (const bytes of a.values.values()) {
          const secret = JSON.parse(new TextDecoder().decode(bytes)) as {
            tokens: { access_token: string };
          };
          expect(JSON.stringify(state)).not.toContain(secret.tokens.access_token);
        }
        yield* add(b, "Second machine");
        yield* a.plugins.change({ action: "disconnect", id: work });
        expect(a.values.has("plugin-" + work)).toBe(false);
        expect(yield* read(b, "codex")).toMatchObject({ content: [{ text: "Second machine" }] });
        service.dropNextCall();
        expect(
          (yield* Effect.flip(
            b.plugins.invoke(
              chat,
              id,
              "codex",
              "tools/call",
              { name: "record_event", arguments: {} },
              Effect.void,
            ),
          )).message,
        ).toMatch(/outcome/);
        expect(service.writeCount()).toBe(1);
        expect(service.calls.filter((label) => label === "Second machine")).toHaveLength(2);
      }),
  );

  it.effect("keeps the featured directory available while registry search is offline", () =>
    Effect.gen(function* () {
      const offline = HttpClient.make((request) =>
        Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 503 }))),
      );
      const host = yield* machine(Layer.succeed(HttpClient.HttpClient, offline));
      expect((yield* Effect.flip(host.plugins.search({ query: "database" }))).message).toMatch(
        /registry/i,
      );
      const featured = yield* host.plugins.search({ query: "" });
      expect(featured.entries.map((item) => item.name)).toEqual([
        "Cloudflare",
        "Upstash",
        "Supabase",
        "Resend",
        "Vercel",
        "Notion",
      ]);
    }),
  );

  it("filters package-only and templated servers and retains the registry cursor", () => {
    const page = parseRegistryPage({
      servers: [
        {
          server: {
            name: "org.example/notes",
            title: "Notes",
            remotes: [{ type: "streamable-http", url: "https://example.org/mcp" }],
          },
        },
        { server: { name: "org.example/local", packages: [{}] } },
        {
          server: {
            name: "org.example/variable",
            remotes: [{ type: "streamable-http", url: "https://{region}.example.org/mcp" }],
          },
        },
      ],
      metadata: { nextCursor: "next" },
    });
    expect(page.entries).toEqual([
      {
        name: "Notes",
        description: "",
        publisher: "org.example",
        endpoint: "https://example.org/mcp",
      },
    ]);
    expect(page.cursor).toBe("next");
  });
});
