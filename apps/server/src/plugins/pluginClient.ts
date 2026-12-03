// @effect-diagnostics globalFetch:off -- The MCP SDK accepts a WHATWG fetch implementation for its streaming transport.
import * as Data from "effect/Data";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { extractWWWAuthenticateParams } from "@modelcontextprotocol/sdk/client/auth.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

// @effect-diagnostics-next-line preferSchemaTaggedError:off -- A transport-local challenge carries the URL object returned by the SDK.
export class PluginSignInRequired extends Data.TaggedError("PluginSignInRequired")<{
  readonly challenge: ReturnType<typeof extractWWWAuthenticateParams> | undefined;
  readonly dispatched: boolean;
}> {
  override get message() {
    return "Reconnect this account in Plugins.";
  }
}

export async function usePluginClient<A>(
  endpoint: string,
  token: string | undefined,
  signal: AbortSignal,
  run: (client: Client) => Promise<A>,
): Promise<A> {
  const client = new Client({ name: "Fieldpane", version: "1" });
  let dispatched = false;
  let challenge: ReturnType<typeof extractWWWAuthenticateParams> | undefined;
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    requestInit: token ? { headers: { authorization: `Bearer ${token}` } } : {},
    fetch: async (target, init) => {
      const response = await fetch(target, {
        ...init,
        redirect: "error",
        signal: AbortSignal.any([
          signal,
          ...(init?.signal ? [init.signal] : []),
          ...(init?.method === "DELETE" ? [AbortSignal.timeout(3_000)] : []),
        ]),
      });
      if (response.status === 401) challenge = extractWWWAuthenticateParams(response);
      return response;
    },
  });
  try {
    await client.connect(transport, { signal, timeout: 20_000 });
    dispatched = true;
    return await run(client);
  } catch (error) {
    if (challenge || (error instanceof StreamableHTTPError && error.code === 401)) {
      throw new PluginSignInRequired({ challenge, dispatched });
    }
    throw error;
  } finally {
    if (transport.sessionId && !signal.aborted) {
      await transport.terminateSession().catch(() => undefined);
    }
    await client.close();
  }
}

export async function pluginTools(client: Client, signal: AbortSignal) {
  const tools: Tool[] = [];
  if (!client.getServerCapabilities()?.tools) return tools;
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await client.listTools(cursor ? { cursor } : {}, { signal, timeout: 20_000 });
    tools.push(...page.tools);
    cursor = page.nextCursor;
    if (tools.length > 2000 || (cursor && seen.has(cursor)))
      throw new Error("Invalid plugin tool catalog.");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return tools;
}
