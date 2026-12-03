// @effect-diagnostics globalFetch:off -- The OAuth SDK owns discovery, registration and exchange and accepts WHATWG fetch.
import {
  auth,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
} from "@modelcontextprotocol/sdk/client/auth.js";
import {
  OAuthClientInformationSchema,
  OAuthTokensSchema,
  type OAuthClientInformationMixed,
  type OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import * as Schema from "effect/Schema";
import { pluginEndpoint } from "./pluginDirectory.ts";

export const pluginCallbackPath = "/api/plugins/oauth/callback";
const signInLifetime = 15 * 60_000;

const GrantRecord = Schema.Struct({
  discovery: Schema.optionalKey(
    Schema.Struct({
      authorizationServerUrl: Schema.String,
      resourceMetadataUrl: Schema.optionalKey(Schema.String),
    }),
  ),
  client: Schema.optionalKey(Schema.Unknown),
  tokens: Schema.optionalKey(Schema.Unknown),
  expiresAt: Schema.optionalKey(Schema.Number),
  account: Schema.optionalKey(Schema.String),
  pending: Schema.optionalKey(
    Schema.Struct({
      state: Schema.String,
      redirectUri: Schema.String,
      expiresAt: Schema.Number,
      verifier: Schema.optionalKey(Schema.String),
      issuer: Schema.optionalKey(Schema.String),
    }),
  ),
});
const decodeGrant = Schema.decodeUnknownSync(Schema.fromJsonString(GrantRecord));

export interface PluginGrant {
  discovery?: OAuthDiscoveryState;
  client?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  expiresAt?: number;
  account?: string;
  pending?: {
    state: string;
    redirectUri: string;
    expiresAt: number;
    verifier?: string;
    issuer?: string;
  };
}

export function readPluginGrant(bytes: Uint8Array): PluginGrant {
  const grant = decodeGrant(new TextDecoder().decode(bytes));
  return {
    ...(grant.discovery ? { discovery: { ...grant.discovery } } : {}),
    ...(grant.client === undefined
      ? {}
      : { client: OAuthClientInformationSchema.parse(grant.client) }),
    ...(grant.tokens === undefined ? {} : { tokens: OAuthTokensSchema.parse(grant.tokens) }),
    ...(grant.expiresAt === undefined ? {} : { expiresAt: grant.expiresAt }),
    ...(grant.account === undefined ? {} : { account: grant.account }),
    ...(grant.pending === undefined ? {} : { pending: { ...grant.pending } }),
  };
}

export function newPluginSignIn(redirectUri: string, state: string, now: number) {
  return { state, redirectUri, expiresAt: now + signInLifetime };
}

export function pluginCallbackCode(grant: PluginGrant, input: string, now: number): string {
  const pending = grant.pending;
  const url = URL.parse(input);
  if (!pending || !pending.verifier || pending.expiresAt <= now || !url) {
    throw new Error("This sign-in has expired. Start a new sign-in.");
  }
  const redirect = new URL(pending.redirectUri);
  const values = (name: string) => url.searchParams.getAll(name);
  if (
    url.origin !== redirect.origin ||
    url.pathname !== redirect.pathname ||
    url.username ||
    url.password ||
    url.hash ||
    values("state").length !== 1 ||
    values("state")[0] !== pending.state ||
    values("iss").length > 1 ||
    (url.searchParams.has("iss") && url.searchParams.get("iss") !== pending.issuer)
  ) {
    throw new Error("The callback does not belong to this sign-in.");
  }
  const codes = values("code");
  if (url.searchParams.has("error") || codes.length !== 1 || !codes[0]) {
    throw new Error("Sign-in was not completed. Start a new sign-in.");
  }
  return codes[0];
}

type Fetcher = NonNullable<Parameters<typeof auth>[1]["fetchFn"]>;
export async function authorizePlugin(input: {
  endpoint: string;
  grant: PluginGrant;
  redirectUri: string;
  persist: () => Promise<void>;
  now: () => number;
  signal: AbortSignal;
  code?: string;
  metadataUrl?: string;
  resourceMetadataUrl?: URL;
  scope?: string;
}): Promise<string | null> {
  const { grant, persist } = input;
  let authorizationUrl: string | null = null;
  const provider: OAuthClientProvider = {
    redirectUrl: grant.pending?.redirectUri ?? input.redirectUri,
    ...(input.metadataUrl ? { clientMetadataUrl: input.metadataUrl } : {}),
    clientMetadata: {
      client_name: "Fieldpane",
      redirect_uris: [grant.pending?.redirectUri ?? input.redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    discoveryState: () => grant.discovery,
    saveDiscoveryState: async (state) => {
      grant.discovery = state;
      await persist();
    },
    clientInformation: () => grant.client,
    saveClientInformation: async (client) => {
      grant.client = client;
      await persist();
    },
    tokens: () => grant.tokens,
    saveTokens: async (tokens) => {
      grant.tokens = tokens;
      if (tokens.expires_in !== undefined) grant.expiresAt = input.now() + tokens.expires_in * 1000;
      else delete grant.expiresAt;
      delete grant.pending;
      await persist();
    },
    state: () => {
      if (!grant.pending) throw new Error("Reconnect this account in Plugins.");
      return grant.pending.state;
    },
    saveCodeVerifier: async (verifier) => {
      if (!grant.pending) throw new Error("Start sign-in from Plugins.");
      grant.pending.verifier = verifier;
      await persist();
    },
    codeVerifier: () => {
      if (!grant.pending?.verifier) throw new Error("Start sign-in from Plugins.");
      return grant.pending.verifier;
    },
    redirectToAuthorization: (url) => {
      authorizationUrl = pluginEndpoint(url.href).href;
    },
    invalidateCredentials: async (scope) => {
      if (scope === "all" || scope === "discovery") delete grant.discovery;
      if (scope === "all" || scope === "client") delete grant.client;
      if (scope === "all" || scope === "tokens") {
        delete grant.tokens;
        delete grant.expiresAt;
      }
      if ((scope === "all" || scope === "verifier") && grant.pending) delete grant.pending.verifier;
      await persist();
    },
  };
  const fetchFn: Fetcher = async (target, init) => {
    const url = pluginEndpoint(String(target instanceof Request ? target.url : target));
    const signal = AbortSignal.any([input.signal, AbortSignal.timeout(20_000)]);
    const response = await fetch(url, { ...init, signal, redirect: "error" });
    if (
      response.ok &&
      init?.method === "POST" &&
      init.body instanceof URLSearchParams &&
      init.body.has("grant_type") &&
      response.headers.get("content-type")?.includes("json")
    ) {
      const body: unknown = await response.clone().json();
      if (
        body &&
        typeof body === "object" &&
        "workspace_name" in body &&
        typeof body.workspace_name === "string"
      )
        grant.account = body.workspace_name.slice(0, 120);
    }
    return response;
  };
  const outcome = await auth(provider, {
    serverUrl: input.endpoint,
    fetchFn,
    ...(input.code ? { authorizationCode: input.code } : {}),
    ...(input.resourceMetadataUrl ? { resourceMetadataUrl: input.resourceMetadataUrl } : {}),
    ...(input.scope ? { scope: input.scope } : {}),
  });
  if (outcome === "REDIRECT" && grant.pending) {
    if (grant.client?.issuer) grant.pending.issuer = grant.client.issuer;
    await persist();
  }
  return authorizationUrl;
}
