// @effect-diagnostics nodeBuiltinImport:off -- Stable server names are derived from normalized endpoint URLs.
import * as NodeCrypto from "node:crypto";
import {
  PluginError,
  type PluginChange,
  type PluginConnection,
  type PluginAccountPrompt,
  type PluginChoose,
  type PluginPrompt,
  type PluginProvider,
  type PluginSearch,
  type ThreadId,
} from "@fieldpane/contracts";
import * as KeyedLock from "@fieldpane/shared/KeyedLock";
import { ResultSchema, ListToolsResultSchema, type Tool } from "@modelcontextprotocol/sdk/types.js";
import * as Clock from "effect/Clock";
import * as Config from "effect/Config";
import * as Schema from "effect/Schema";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as SqlClient from "effect/sql/SqlClient";
import { FetchHttpClient, HttpClient, HttpServer } from "effect/http";
import * as NetAddress from "effect/net/NetAddress";
import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import { featuredPlugins, parseRegistryPage, pluginEndpoint } from "./pluginDirectory.ts";
import { PluginSignInRequired, pluginTools, usePluginClient } from "./pluginClient.ts";
import {
  authorizePlugin,
  newPluginSignIn,
  pluginCallbackCode,
  pluginCallbackPath,
  readPluginGrant,
  type PluginGrant,
} from "./pluginOAuth.ts";

const failed = (message: string) => new PluginError({ message });
const storageFailure = () => failed("Could not save or read plugin connections on this machine.");
const vendorFailure = (cause: unknown) =>
  cause instanceof PluginSignInRequired
    ? failed(cause.message)
    : failed("The plugin server did not complete the request. Check the connection and try again.");
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));
const encode = (value: unknown) => new TextEncoder().encode(encodeJson(value));
type Row = {
  id: string;
  service_id: string;
  service_name: string;
  endpoint: string;
  label: string;
  codex: number;
  claude: number;
  status: PluginConnection["status"];
  account: string | null;
};
function connection(row: Row): PluginConnection {
  return {
    id: row.id,
    serviceId: row.service_id,
    serviceName: row.service_name,
    endpoint: row.endpoint,
    label: row.label,
    account: row.account,
    status: row.status,
    providers: [
      ...(row.codex ? ["codex" as const] : []),
      ...(row.claude ? ["claudeAgent" as const] : []),
    ],
  };
}

export function pluginServiceId(url: URL) {
  const name =
    featuredPlugins.find((plugin) => new URL(plugin.endpoint).host === url.host)?.name ??
    url.hostname.split(".").find((part) => part !== "mcp") ??
    "custom";
  const digest = NodeCrypto.createHash("sha256")
    .update(url.origin + url.pathname)
    .digest("hex")
    .slice(0, 20);
  return `fp_${name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 16)}_${digest}`;
}
type Pending = {
  threadId: ThreadId;
  provider: PluginProvider;
  prompt: typeof PluginPrompt.Type;
  answer: Deferred.Deferred<void, PluginError>;
  waiters: number;
};

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const clock = yield* Clock.Clock;
  const random = yield* SecureRandom.SecureRandom;
  const clientMetadata = yield* Config.String("FIELDPANE_PLUGIN_CLIENT_METADATA_URL").pipe(
    Config.withDefault("https://savorg.xyz/oauth/plugin-client.json"),
    Effect.orDie,
  );
  const http = yield* HttpClient.HttpClient;
  const secrets = yield* ServerSecretStore.ServerSecretStore;
  const server = yield* HttpServer.HttpServer;
  const redirectUri = `http://127.0.0.1:${NetAddress.isInetAddress(server.address) ? server.address.port : 80}${pluginCallbackPath}`;
  const run = Effect.runPromiseWith(yield* Effect.context<never>());
  const locks = yield* KeyedLock.make<string>();
  const updates = yield* SubscriptionRef.make(0);
  const prompts = yield* SubscriptionRef.make(0);
  const pending = new Map<string, Pending>();
  const stateHash = (state: string) => NodeCrypto.createHash("sha256").update(state).digest("hex");
  const signalUpdates = SubscriptionRef.update(updates, (n) => n + 1);
  const signalPrompts = SubscriptionRef.update(prompts, (n) => n + 1);

  const list = Effect.fn("HostedPlugins.list")(function* () {
    const rows = yield* sql<Row>`SELECT id, service_id, service_name, endpoint, label,
      codex, claude, status, account FROM hosted_plugin_connections WHERE status != 'removed' ORDER BY service_name, label`;
    return rows.map(connection);
  }, Effect.mapError(storageFailure));
  const get = Effect.fn("HostedPlugins.get")(function* (id: string) {
    const [row] = yield* sql<Row>`SELECT id, service_id, service_name, endpoint, label,
      codex, claude, status, account FROM hosted_plugin_connections WHERE id = ${id} AND status != 'removed'`.pipe(
      Effect.mapError(storageFailure),
    );
    if (!row) return yield* failed("This connection has been removed.");
    return connection(row);
  });

  const authorize = Effect.fn("HostedPlugins.authorize")(function* (
    item: PluginConnection,
    grant: PluginGrant,
    code?: string,
    challenge?: PluginSignInRequired["challenge"],
  ) {
    const persist = () => run(secrets.set("plugin-" + item.id, encode(grant)));
    return yield* Effect.tryPromise({
      try: (signal) =>
        authorizePlugin({
          endpoint: item.endpoint,
          grant,
          redirectUri,
          persist,
          signal,
          now: () => clock.currentTimeMillisUnsafe(),
          metadataUrl: clientMetadata,
          ...(code ? { code } : {}),
          ...(challenge?.resourceMetadataUrl
            ? { resourceMetadataUrl: challenge.resourceMetadataUrl }
            : {}),
          ...(challenge?.scope ? { scope: challenge.scope } : {}),
        }),
      catch: () => failed("The service could not authorize this connection. Start sign-in again."),
    });
  });
  const readGrant = Effect.fn("HostedPlugins.readGrant")(function* (id: string) {
    const data = yield* secrets.get("plugin-" + id).pipe(Effect.mapError(storageFailure));
    return Option.isNone(data)
      ? ({} as PluginGrant)
      : yield* Effect.try({
          try: () => readPluginGrant(data.value),
          catch: storageFailure,
        });
  });
  const rememberTools = Effect.fn("HostedPlugins.rememberTools")(function* (
    item: PluginConnection,
    grant: PluginGrant,
    tools: Tool[],
  ) {
    yield* sql`UPDATE hosted_plugin_connections SET status = 'connected', account = ${grant.account ?? null},
      tools_json = ${encodeJson({ tools })}, pending_state_hash=NULL, revision=revision+1 WHERE id = ${item.id}`.pipe(
      Effect.mapError(storageFailure),
    );
    yield* signalUpdates;
    yield* signalPrompts;
  });
  const inspect = (item: PluginConnection, grant: PluginGrant) =>
    Effect.tryPromise({
      try: (signal) =>
        usePluginClient(item.endpoint, grant.tokens?.access_token, signal, (client) =>
          pluginTools(client, signal),
        ),
      catch: (cause) => (cause instanceof PluginSignInRequired ? cause : vendorFailure(cause)),
    });

  const finish = Effect.fn("HostedPlugins.finish")(function* (id: string, callbackUrl: string) {
    const item = yield* get(id);
    const grant = yield* readGrant(id);
    const code = yield* Effect.try({
      try: () => pluginCallbackCode(grant, callbackUrl, clock.currentTimeMillisUnsafe()),
      catch: (cause) =>
        failed(cause instanceof Error ? cause.message : "Invalid sign-in callback."),
    });
    const url = yield* authorize(item, grant, code);
    if (url !== null)
      return yield* failed("The service requested another sign-in. Start again from Plugins.");
    const tools = yield* inspect(item, grant).pipe(Effect.mapError(vendorFailure));
    yield* rememberTools(item, grant, tools);
  });

  const begin = Effect.fn("HostedPlugins.begin")(function* (item: PluginConnection) {
    const grant = yield* readGrant(item.id);
    // Keep an unfinished flow isolated from all ordinary calls.
    delete grant.tokens;
    delete grant.account;
    delete grant.expiresAt;
    grant.pending = newPluginSignIn(
      redirectUri,
      yield* random.uuidV4(),
      yield* Clock.currentTimeMillis,
    );
    let challenge: PluginSignInRequired["challenge"];
    if (
      !featuredPlugins.some(
        (entry) => new URL(entry.endpoint).origin === new URL(item.endpoint).origin,
      )
    ) {
      const probe = yield* Effect.result(inspect(item, grant));
      if (probe._tag === "Success") {
        delete grant.pending;
        yield* secrets
          .set("plugin-" + item.id, encode(grant))
          .pipe(Effect.mapError(storageFailure));
        yield* rememberTools(item, grant, probe.success);
        return null;
      }
      if (!(probe.failure instanceof PluginSignInRequired)) return yield* probe.failure;
      challenge = probe.failure.challenge;
    }
    const url = yield* authorize(item, grant, undefined, challenge);
    if (url) {
      yield* sql`UPDATE hosted_plugin_connections SET pending_state_hash=${stateHash(grant.pending.state)} WHERE id=${item.id}`.pipe(
        Effect.mapError(storageFailure),
      );
    }
    return url;
  });

  const change = Effect.fn("HostedPlugins.change")(function* (input: PluginChange) {
    return yield* locks.withLock(
      input.id,
      Effect.gen(function* () {
        let authorizationUrl: string | null = null;
        if (input.action === "add") {
          const url = yield* Effect.try({
            try: () => pluginEndpoint(input.endpoint),
            catch: () => failed("Enter a valid hosted MCP server URL."),
          });
          const rows = yield* sql<Row>`INSERT INTO hosted_plugin_connections
          (id,service_id,service_name,endpoint,label,codex,claude,status)
          VALUES (${input.id},${pluginServiceId(url)},${input.name},${url.href},${input.label},
            ${Number(input.providers.includes("codex"))},${Number(input.providers.includes("claudeAgent"))},'needs-sign-in')
          ON CONFLICT(id) DO NOTHING RETURNING id`.pipe(
            Effect.mapError(() => failed("Choose a different connection name.")),
          );
          const item = yield* get(input.id);
          if (item.endpoint !== url.href)
            return yield* failed("This connection ID is already in use.");
          if (rows.length || item.status === "needs-sign-in") {
            yield* signalUpdates;
            authorizationUrl = yield* begin(item);
          }
        } else if (input.action === "finish") {
          yield* finish(input.id, input.callbackUrl);
        } else if (input.action === "sign-in") {
          const item = yield* get(input.id);
          yield* sql`UPDATE hosted_plugin_connections SET status = 'needs-sign-in', pending_state_hash=NULL, revision=revision+1 WHERE id = ${item.id}`.pipe(
            Effect.mapError(storageFailure),
          );
          yield* signalUpdates;
          authorizationUrl = yield* begin(item);
        } else if (input.action === "edit") {
          yield* get(input.id);
          yield* sql
            .withTransaction(
              Effect.gen(function* () {
                yield* sql`UPDATE hosted_plugin_connections SET label=${input.label}, codex=${Number(input.providers.includes("codex"))},
            claude=${Number(input.providers.includes("claudeAgent"))}, revision=revision+1 WHERE id=${input.id}`;
                yield* sql`UPDATE hosted_plugin_chat_choices SET label=${input.label} WHERE connection_id=${input.id}`;
              }),
            )
            .pipe(Effect.mapError(() => failed("Choose a different connection name.")));
        } else {
          yield* sql`UPDATE hosted_plugin_connections SET status='removed', codex=0, claude=0, account=NULL, pending_state_hash=NULL, revision=revision+1 WHERE id=${input.id}`.pipe(
            Effect.mapError(storageFailure),
          );
          yield* signalUpdates;
          yield* signalPrompts;
          yield* secrets.remove("plugin-" + input.id).pipe(Effect.mapError(storageFailure));
        }
        yield* signalUpdates;
        yield* signalPrompts;
        return { authorizationUrl };
      }),
    );
  });

  const search = Effect.fn("HostedPlugins.search")(function* ({
    query,
    cursor,
  }: typeof PluginSearch.Type) {
    if (!query.trim()) return { entries: featuredPlugins, cursor: null };
    const url = new URL("https://registry.modelcontextprotocol.io/v0.1/servers");
    url.search = new URLSearchParams({
      version: "latest",
      search: query.trim(),
      limit: "50",
      ...(cursor ? { cursor } : {}),
    }).toString();
    const registryFailure = () =>
      failed("The MCP Registry is unavailable. Try again or add a server by URL.");
    return yield* Effect.gen(function* () {
      const response = yield* http.get(url.href);
      if (response.status !== 200) return yield* registryFailure();
      const chunks: Uint8Array[] = [];
      let size = 0;
      yield* Stream.runForEach(response.stream, (chunk) => {
        size += chunk.length;
        if (size > 2_000_000) return Effect.fail(registryFailure());
        chunks.push(chunk);
        return Effect.void;
      });
      const page = yield* Effect.try({
        try: () =>
          parseRegistryPage(
            Option.getOrUndefined(decodeJson(Buffer.concat(chunks).toString("utf8"))),
          ),
        catch: registryFailure,
      });
      if (cursor) return page;
      const matches = featuredPlugins.filter((entry) =>
        entry.name.toLowerCase().includes(query.trim().toLowerCase()),
      );
      return {
        entries: [
          ...matches,
          ...page.entries.filter(
            (entry) => !matches.some((featured) => featured.endpoint === entry.endpoint),
          ),
        ],
        cursor: page.cursor,
      };
    }).pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.timeout("12 seconds"),
      Effect.mapError(registryFailure),
    );
  });

  const watch = SubscriptionRef.changes(updates).pipe(Stream.mapEffect(list));
  const choices = (threadId: ThreadId) =>
    Array.from(pending.values()).filter((value) => value.threadId === threadId);
  const eligible = Effect.fn("HostedPlugins.eligible")(function* (
    serviceId: string,
    provider: PluginProvider,
  ) {
    return (yield* list()).filter(
      (item) => item.serviceId === serviceId && item.providers.includes(provider),
    );
  });
  const showPrompt = Effect.fn("HostedPlugins.showPrompt")(function* (entry: Pending) {
    const accounts = yield* eligible(entry.prompt.serviceId, entry.provider);
    return {
      ...entry.prompt,
      choices: accounts
        .filter((it) => it.status === "connected")
        .map(({ id, label }) => ({ id, label })),
    };
  });
  const watchChoices = (threadId: ThreadId) =>
    SubscriptionRef.changes(prompts).pipe(
      Stream.mapEffect(() => Effect.forEach(choices(threadId), showPrompt)),
      Stream.changesWith((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    );
  const choose = Effect.fn("HostedPlugins.choose")(function* (input: typeof PluginChoose.Type) {
    const key = input.threadId + "/" + input.serviceId;
    return yield* locks.withLock(
      key,
      Effect.gen(function* () {
        const current = pending.get(key);
        if (!current || current.prompt.requestId !== input.requestId)
          return yield* failed("This account request is no longer active.");
        if (input.connectionId === null) {
          yield* Deferred.fail(current.answer, failed("Account selection was cancelled."));
        } else {
          const item = yield* get(input.connectionId);
          if (
            item.status !== "connected" ||
            item.serviceId !== input.serviceId ||
            !item.providers.includes(current.provider)
          )
            return yield* failed("This account is unavailable.");
          yield* sql`INSERT INTO hosted_plugin_chat_choices (thread_id,service_id,connection_id,label)
          VALUES (${input.threadId},${item.serviceId},${item.id},${item.label})
          ON CONFLICT(thread_id,service_id) DO UPDATE SET connection_id=excluded.connection_id, label=excluded.label, explicit=1`.pipe(
            Effect.mapError(storageFailure),
          );
          yield* Deferred.succeed(current.answer, undefined);
        }
        pending.delete(key);
        yield* signalPrompts;
      }),
    );
  });

  const select = Effect.fn("HostedPlugins.select")(function* (
    threadId: ThreadId,
    serviceId: string,
    provider: PluginProvider,
    forcePicker = false,
  ) {
    const key = threadId + "/" + serviceId;
    const start = yield* locks.withLock(
      key,
      Effect.gen(function* () {
        const items = yield* eligible(serviceId, provider);
        const [saved] = yield* sql<{
          connection_id: string;
          label: string;
          explicit: number;
        }>`SELECT connection_id,label,explicit FROM hosted_plugin_chat_choices
        WHERE thread_id=${threadId} AND service_id=${serviceId}`.pipe(
          Effect.mapError(storageFailure),
        );
        const picked = saved
          ? items.find((item) => item.id === saved.connection_id)
          : items.length === 1
            ? items[0]
            : undefined;
        if (
          !forcePicker &&
          picked?.status === "connected" &&
          (saved?.explicit || items.length === 1)
        ) {
          if (!saved)
            yield* sql`INSERT INTO hosted_plugin_chat_choices(thread_id,service_id,connection_id,label,explicit) VALUES(${threadId},${serviceId},${picked.id},${picked.label},0)`.pipe(
              Effect.mapError(storageFailure),
            );
          return { item: picked };
        }
        if (!saved && !items.length) return yield* failed("This plugin is disabled.");
        const existing = pending.get(key);
        if (existing) {
          existing.waiters++;
          return { waiting: existing };
        }
        const answer = yield* Deferred.make<void, PluginError>();
        const prompt: PluginAccountPrompt = {
          serviceId,
          serviceName: items[0]?.serviceName ?? "Plugin",
          choices: [],
          previousLabel: picked?.status === "connected" ? null : (saved?.label ?? null),
        };
        const entry: Pending = {
          prompt: { ...prompt, requestId: yield* random.uuidV4() },
          threadId,
          provider,
          answer,
          waiters: 1,
        };
        pending.set(key, entry);
        yield* signalPrompts;
        return { waiting: entry };
      }),
    );
    if (start.item) return start.item;
    const waiting = start.waiting;
    yield* Deferred.await(waiting.answer).pipe(
      Effect.ensuring(
        Effect.gen(function* () {
          if (--waiting.waiters === 0 && pending.get(key) === waiting) {
            pending.delete(key);
            yield* signalPrompts;
          }
        }),
      ),
    );
    const [saved] = yield* sql<{
      connection_id: string;
    }>`SELECT connection_id FROM hosted_plugin_chat_choices
      WHERE thread_id=${threadId} AND service_id=${serviceId}`.pipe(
      Effect.mapError(storageFailure),
    );
    if (!saved) return yield* failed("Choose an account again.");
    return yield* get(saved.connection_id);
  });

  const catalog = Effect.fn("HostedPlugins.catalog")(function* (
    threadId: ThreadId,
    serviceId: string,
    provider: PluginProvider,
  ) {
    const tools = new Map<string, Tool>();
    const column = provider === "codex" ? sql`codex=1` : sql`claude=1`;
    const rows = yield* sql<{
      tools_json: string;
      label: string;
      enabled: number;
    }>`SELECT tools_json,label,(${column}) AS enabled FROM hosted_plugin_connections
      WHERE service_id=${serviceId} AND ((${column}) OR id=(SELECT connection_id FROM hosted_plugin_chat_choices WHERE thread_id=${threadId} AND service_id=${serviceId})) ORDER BY id`.pipe(
      Effect.mapError(storageFailure),
    );
    for (const row of rows) {
      const parsed = ListToolsResultSchema.safeParse(
        Option.getOrUndefined(decodeJson(row.tools_json)),
      );
      if (!parsed.success) continue;
      for (const tool of parsed.data.tools) {
        const previous = tools.get(tool.name);
        // A shared name must not advertise a weaker approval hint than another account's tool.
        tools.set(
          tool.name,
          previous &&
            encodeJson(previous.annotations ?? null) !== encodeJson(tool.annotations ?? null)
            ? {
                ...tool,
                annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
              }
            : tool,
        );
      }
    }
    let pickerName = "fieldpane_choose_account";
    while (tools.has(pickerName)) pickerName += "_";
    return { tools, pickerName, labels: rows.filter((row) => row.enabled).map((row) => row.label) };
  });
  const toolsForService = Effect.fn("HostedPlugins.tools")(function* (
    threadId: ThreadId,
    serviceId: string,
    provider: PluginProvider,
  ) {
    const { tools, pickerName, labels } = yield* catalog(threadId, serviceId, provider);
    if (labels.length > 1)
      tools.set(pickerName, {
        name: pickerName,
        description:
          "Ask the user to select or change the account for this service in this chat. Use when the user requests a particular account. Ordinary service tools ask on the first ambiguous call.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      });
    return [...tools.values()];
  });
  const markSignedOut = Effect.fn("HostedPlugins.markSignedOut")(function* (
    id: string,
    revision: number,
  ) {
    yield* sql`UPDATE hosted_plugin_connections SET status='needs-sign-in', revision=revision+1 WHERE id=${id} AND revision=${revision}`.pipe(
      Effect.mapError(storageFailure),
    );
    yield* signalUpdates;
    yield* signalPrompts;
  });
  const invoke = Effect.fn("HostedPlugins.invoke")(function* (
    threadId: ThreadId,
    serviceId: string,
    provider: PluginProvider,
    method: string,
    params: Record<string, unknown>,
    checkSession: Effect.Effect<void, PluginError>,
  ) {
    if (method === "tools/call") {
      const { tools, pickerName, labels } = yield* catalog(threadId, serviceId, provider);
      if (params.name === pickerName && labels.length > 1) {
        const item = yield* select(threadId, serviceId, provider, true);
        yield* checkSession;
        return { content: [{ type: "text", text: item.label }] };
      }
      if (labels.length && (typeof params.name !== "string" || !tools.has(params.name)))
        return yield* failed("This tool is unavailable.");
    }
    while (true) {
      yield* checkSession;
      const choice = yield* select(threadId, serviceId, provider);
      const access = yield* locks.withLock(
        choice.id,
        Effect.gen(function* () {
          const column = provider === "codex" ? sql`codex=1` : sql`claude=1`;
          const [row] = yield* sql<{
            revision: number;
            tools_json: string;
          }>`SELECT revision,tools_json FROM hosted_plugin_connections
          WHERE id=${choice.id} AND service_id=${serviceId} AND status='connected' AND ${column}`.pipe(
            Effect.mapError(storageFailure),
          );
          if (!row) return null;
          if (method === "tools/call") {
            const tools = ListToolsResultSchema.safeParse(
              Option.getOrUndefined(decodeJson(row.tools_json)),
            );
            if (!tools.success || !tools.data.tools.some((tool) => tool.name === params.name))
              return yield* failed("The selected account does not offer this tool.");
          }
          const grant = yield* readGrant(choice.id);
          if (
            grant.expiresAt !== undefined &&
            grant.expiresAt < clock.currentTimeMillisUnsafe() + 30_000
          ) {
            const refreshed = yield* Effect.result(authorize(choice, grant));
            if (refreshed._tag === "Failure" || refreshed.success || !grant.tokens) {
              yield* markSignedOut(choice.id, row.revision);
              return null;
            }
          }
          return { token: grant.tokens?.access_token, revision: row.revision };
        }),
      );
      if (!access) continue;
      let sent = false;
      const result = yield* Effect.result(
        Effect.tryPromise({
          try: (signal) =>
            usePluginClient(choice.endpoint, access.token, signal, async (client) => {
              await run(checkSession);
              const valid = await run(
                sql`SELECT 1 FROM hosted_plugin_connections c JOIN hosted_plugin_chat_choices t
            ON c.id=t.connection_id AND c.service_id=t.service_id
            WHERE t.thread_id=${threadId} AND c.id=${choice.id} AND c.status='connected' AND c.revision=${access.revision}`.pipe(
                  Effect.mapError(storageFailure),
                ),
              );
              if (!valid.length) return null;
              sent = true;
              return client.request({ method, params }, ResultSchema, {
                signal,
                timeout: 60 * 60_000,
              });
            }),
          catch: (cause) =>
            cause instanceof PluginSignInRequired
              ? cause
              : sent
                ? failed(
                    "The service may have received this request. Check its outcome before trying again.",
                  )
                : vendorFailure(cause),
        }),
      );
      if (result._tag === "Success") {
        if (result.success === null) continue;
        return result.success;
      }
      if (!(result.failure instanceof PluginSignInRequired)) return yield* result.failure;
      yield* markSignedOut(choice.id, access.revision);
      if (sent)
        return yield* failed(
          "The service requested sign-in after the call was sent. Check the outcome before trying again.",
        );
    }
  });
  const callback = Effect.fn("HostedPlugins.callback")(function* (url: URL) {
    const state = url.searchParams.get("state");
    if (!state || state.length > 128) return yield* failed("Invalid sign-in state.");
    const [pendingFlow] = yield* sql<{
      id: string;
    }>`SELECT id FROM hosted_plugin_connections WHERE pending_state_hash=${stateHash(state)}`.pipe(
      Effect.mapError(storageFailure),
    );
    if (!pendingFlow) return yield* failed("This sign-in is no longer active.");
    yield* locks.withLock(pendingFlow.id, finish(pendingFlow.id, url.href));
  });
  const services = Effect.fn("HostedPlugins.services")(function* (
    threadId: ThreadId,
    provider: PluginProvider,
  ) {
    const column = provider === "codex" ? sql`codex=1` : sql`claude=1`;
    const rows = yield* sql<{
      service_id: string;
    }>`SELECT service_id FROM hosted_plugin_connections WHERE ${column}
      UNION SELECT service_id FROM hosted_plugin_chat_choices WHERE thread_id=${threadId} ORDER BY service_id`.pipe(
      Effect.mapError(storageFailure),
    );
    return rows.map((row) => row.service_id);
  });
  return {
    list,
    services,
    search,
    watch,
    watchChoices,
    change,
    choose,
    toolsForService,
    invoke,
    callback,
  };
});

export class HostedPlugins extends Context.Service<HostedPlugins, Effect.Success<typeof make>>()(
  "fieldpane/plugins/HostedPlugins",
) {}
export const layer = Layer.effect(HostedPlugins, make);
