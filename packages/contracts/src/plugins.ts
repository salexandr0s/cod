import * as Schema from "effect/Schema";
import { ThreadId, TrimmedNonEmptyString } from "./baseSchemas.ts";

const PluginLabel = TrimmedNonEmptyString.check(Schema.isMaxLength(120));
const Endpoint = TrimmedNonEmptyString.check(Schema.isMaxLength(2048));
export const PluginProvider = Schema.Literals(["codex", "claudeAgent"]);
export type PluginProvider = typeof PluginProvider.Type;

export const PluginListing = Schema.Struct({
  name: PluginLabel,
  publisher: Schema.String,
  endpoint: Endpoint,
  description: Schema.String,
});
export type PluginListing = typeof PluginListing.Type;

export const PluginConnection = Schema.Struct({
  id: Schema.String,
  serviceId: Schema.String,
  serviceName: PluginLabel,
  label: PluginLabel,
  endpoint: Endpoint,
  providers: Schema.Array(PluginProvider),
  status: Schema.Literals(["connected", "needs-sign-in"]),
  account: Schema.NullOr(Schema.String),
});
export type PluginConnection = typeof PluginConnection.Type;

export const PluginSearch = Schema.Struct({
  query: Schema.String.check(Schema.isMaxLength(120)),
  cursor: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(1024))),
});

export const PluginSearchResult = Schema.Struct({
  entries: Schema.Array(PluginListing),
  cursor: Schema.NullOr(Schema.String),
});

export const PluginChange = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("add"),
    id: Schema.String.check(Schema.isUUID()),
    name: PluginLabel,
    endpoint: Endpoint,
    label: PluginLabel,
    providers: Schema.Array(PluginProvider),
  }),
  Schema.Struct({
    action: Schema.Literal("edit"),
    id: Schema.String,
    label: PluginLabel,
    providers: Schema.Array(PluginProvider),
  }),
  Schema.Struct({ action: Schema.Literal("disconnect"), id: Schema.String }),
  Schema.Struct({ action: Schema.Literal("sign-in"), id: Schema.String }),
  Schema.Struct({
    action: Schema.Literal("finish"),
    id: Schema.String,
    callbackUrl: Schema.String.check(Schema.isMaxLength(8192)),
  }),
]);
export type PluginChange = typeof PluginChange.Type;
export const PluginChangeResult = Schema.Struct({
  authorizationUrl: Schema.NullOr(Schema.String),
});

export const PluginAccountPrompt = Schema.Struct({
  serviceId: Schema.String,
  serviceName: Schema.String,
  previousLabel: Schema.NullOr(Schema.String),
  choices: Schema.Array(Schema.Struct({ id: Schema.String, label: Schema.String })),
});
export type PluginAccountPrompt = typeof PluginAccountPrompt.Type;
export const PluginChoose = Schema.Struct({
  threadId: ThreadId,
  serviceId: Schema.String,
  connectionId: Schema.NullOr(Schema.String),
  requestId: Schema.String,
});
export const PluginPrompt = Schema.Struct({
  ...PluginAccountPrompt.fields,
  requestId: Schema.String,
});

export class PluginError extends Schema.TaggedError<PluginError>()("PluginError", {
  message: Schema.String,
}) {}
