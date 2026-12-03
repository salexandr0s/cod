import { PluginError } from "@fieldpane/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { parseBearerToken } from "../auth/EnvironmentAuth.ts";
import * as McpSessionRegistry from "../mcp/McpSessionRegistry.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ProviderInstances from "../provider/ProviderInstanceRegistry.ts";
import { requestUrl } from "../requestUrl.ts";
import * as HostedPlugins from "./HostedPlugins.ts";
import { pluginCallbackPath } from "./pluginOAuth.ts";

const decode = Schema.decodeUnknownOption(
  Schema.Struct({
    jsonrpc: Schema.Literal("2.0"),
    id: Schema.optionalKey(Schema.Union([Schema.String, Schema.Number])),
    method: Schema.String,
    params: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  }),
);
const errorResponse = (id: number | string | null, code: number, message: string, status = 200) =>
  HttpServerResponse.jsonUnsafe({ jsonrpc: "2.0", id, error: { code, message } }, { status });

const route = HttpRouter.add(
  "POST",
  "/mcp/plugins/:serviceId",
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const registry = yield* McpSessionRegistry.McpSessionRegistry;
    const token = parseBearerToken(request);
    if (!token || request.headers.origin) return HttpServerResponse.empty({ status: 401 });
    const session = yield* registry.resolve(token);
    if (!session) return HttpServerResponse.empty({ status: 401 });
    const { threadId, providerInstanceId } = session.thread;
    const instances = yield* ProviderInstances.ProviderInstanceRegistry;
    const instance = yield* instances.getInstance(providerInstanceId);
    const provider =
      instance?.driverKind === "codex"
        ? "codex"
        : instance?.driverKind === "claudeAgent"
          ? "claudeAgent"
          : null;
    if (!provider) return HttpServerResponse.empty({ status: 403 });
    const projections = yield* ProjectionStore.ProjectionStoreV2;
    const checkSession = Effect.gen(function* () {
      const current = yield* registry.resolve(token);
      const thread = yield* projections
        .getThreadShell(threadId)
        .pipe(Effect.orElseSucceed(() => null));
      if (
        !current ||
        !thread ||
        thread.linkOrigin ||
        thread.providerInstanceId !== providerInstanceId
      )
        return yield* new PluginError({
          message: "This provider session cannot use the connection.",
        });
    });
    const allowed = yield* Effect.result(checkSession);
    if (allowed._tag === "Failure") return HttpServerResponse.empty({ status: 403 });
    const parsed = decode(yield* request.json.pipe(Effect.orElseSucceed(() => null)));
    if (Option.isNone(parsed)) return errorResponse(null, -32600, "Invalid MCP request.", 400);
    const { id, method, params = {} } = parsed.value;
    if (id === undefined) return HttpServerResponse.empty({ status: 202 });
    const ok = (result: unknown) => HttpServerResponse.jsonUnsafe({ jsonrpc: "2.0", id, result });
    const serviceId = (yield* HttpRouter.RouteContext).params.serviceId ?? "";
    const plugins = yield* HostedPlugins.HostedPlugins;
    if (method === "initialize") {
      const supported = ["2025-03-26", "2025-06-18", "2025-11-25"];
      const offered = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return ok({
        protocolVersion: supported.includes(offered) ? offered : "2025-11-25",
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: serviceId, version: "1" },
      });
    }
    if (method === "ping") return ok({});
    if (method === "tools/list")
      return yield* plugins.toolsForService(threadId, serviceId, provider).pipe(
        Effect.map((tools) => ok({ tools })),
        Effect.catch((e) => Effect.succeed(errorResponse(id, -32603, e.message))),
      );
    // Resource reads can originate from an interactive app. Discovery must never open an account chooser at startup.
    if (method === "resources/list") return ok({ resources: [] });
    if (method === "resources/templates/list") return ok({ resourceTemplates: [] });
    if (method !== "tools/call" && method !== "resources/read")
      return errorResponse(id, -32601, "Method not supported.");
    return yield* plugins.invoke(threadId, serviceId, provider, method, params, checkSession).pipe(
      Effect.map(ok),
      Effect.catch((e) => Effect.succeed(errorResponse(id, -32000, e.message))),
    );
  }),
);

const callback = HttpRouter.add(
  "GET",
  pluginCallbackPath,
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const parsed = requestUrl(request);
    if (Option.isNone(parsed)) return HttpServerResponse.empty({ status: 400 });
    const plugins = yield* HostedPlugins.HostedPlugins;
    const outcome = yield* Effect.result(plugins.callback(parsed.value));
    return HttpServerResponse.text(
      outcome._tag === "Success"
        ? "Connected. You can return to Fieldpane."
        : "Return to Fieldpane to finish signing in.",
      {
        status: outcome._tag === "Success" ? 200 : 400,
        headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
      },
    );
  }),
);
export const layer = Layer.merge(route, callback.pipe(Layer.provide(HttpRouter.disableLogger)));
