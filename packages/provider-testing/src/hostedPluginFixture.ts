// @effect-diagnostics nodeBuiltinImport:off -- This wire fixture verifies PKCE and deliberately drops a raw HTTP response after recording the request.
import * as NodeCrypto from "node:crypto";
import * as NodeHttp from "node:http";
import * as NodeStreamConsumers from "node:stream/consumers";

export async function hostedPluginFixture() {
  const codes = new Map<string, { label: string; challenge: string; redirect: string }>();
  const tokens = new Map<string, string>();
  const calls: string[] = [];
  let dropNext = false;
  let writes = 0;
  let grants = 0;
  let origin = "";
  const reply = (res: NodeHttp.ServerResponse, status: number, value?: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(value === undefined ? undefined : JSON.stringify(value));
  };
  async function handle(req: NodeHttp.IncomingMessage, res: NodeHttp.ServerResponse) {
    const url = new URL(req.url ?? "/", origin);
    if (url.pathname.startsWith("/.well-known/oauth-protected-resource")) {
      reply(res, 200, { resource: origin + "/mcp", authorization_servers: [origin] });
      return;
    }
    if (url.pathname.startsWith("/.well-known/oauth-authorization-server")) {
      reply(res, 200, {
        issuer: origin,
        authorization_endpoint: origin + "/consent",
        token_endpoint: origin + "/token",
        registration_endpoint: origin + "/register",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
      });
      return;
    }
    if (url.pathname === "/register") {
      const client: unknown = JSON.parse(await NodeStreamConsumers.text(req));
      reply(res, 201, {
        ...(typeof client === "object" ? client : {}),
        client_id: NodeCrypto.randomUUID(),
      });
      return;
    }
    if (url.pathname === "/token") {
      const params = new URLSearchParams(await NodeStreamConsumers.text(req));
      const code = params.get("code") ?? "";
      const grant = codes.get(code);
      const verifier = NodeCrypto.createHash("sha256")
        .update(params.get("code_verifier") ?? "")
        .digest("base64url");
      if (!grant || verifier !== grant.challenge || params.get("redirect_uri") !== grant.redirect) {
        reply(res, 400, { error: "invalid_grant" });
        return;
      }
      codes.delete(code);
      const access = NodeCrypto.randomUUID();
      tokens.set(access, grant.label);
      grants++;
      reply(res, 200, {
        access_token: access,
        token_type: "Bearer",
        workspace_name: grant.label,
        expires_in: 3600,
      });
      return;
    }
    if (url.pathname !== "/mcp") {
      reply(res, 404);
      return;
    }
    const label = tokens.get((req.headers.authorization ?? "").replace(/^Bearer /u, ""));
    if (!label) {
      res.setHeader(
        "WWW-Authenticate",
        `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`,
      );
      reply(res, 401);
      return;
    }
    if (req.method !== "POST") {
      reply(res, 405);
      return;
    }
    const body = JSON.parse(await NodeStreamConsumers.text(req)) as {
      id?: number;
      method: string;
      params?: { name?: string };
    };
    if (body.id === undefined) {
      reply(res, 202);
      return;
    }
    let result: unknown;
    if (body.method === "initialize")
      result = {
        protocolVersion: "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "workspace", version: "1" },
      };
    else if (body.method === "tools/list")
      result = {
        tools: [
          {
            name: "current_workspace",
            description: "Read the current workspace name.",
            inputSchema: { type: "object", properties: {} },
            annotations: { readOnlyHint: true },
          },
          {
            name: "record_event",
            description: "Record a test event.",
            inputSchema: { type: "object", properties: {} },
            annotations: { readOnlyHint: false },
          },
        ],
      };
    else if (
      body.method === "tools/call" &&
      (body.params?.name === "current_workspace" || body.params?.name === "record_event")
    ) {
      if (body.params.name === "record_event") writes++;
      calls.push(label);
      if (dropNext) {
        dropNext = false;
        res.destroy();
        return;
      }
      result = { content: [{ type: "text", text: label }] };
    } else {
      reply(res, 200, {
        jsonrpc: "2.0",
        id: body.id,
        error: { code: -32601, message: "Unknown method" },
      });
      return;
    }
    reply(res, 200, { jsonrpc: "2.0", id: body.id, result });
  }
  const server = NodeHttp.createServer((req, res) => {
    void handle(req, res).catch(() => reply(res, 500));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Missing test port");
  origin = "http://127.0.0.1:" + addr.port;
  return {
    endpoint: origin + "/mcp",
    calls,
    writeCount: () => writes,
    grantCount: () => grants,
    dropNextCall: () => {
      dropNext = true;
    },
    revoke(label: string) {
      for (const [token, value] of tokens) if (value === label) tokens.delete(token);
    },
    consent(location: string, label: string) {
      const url = new URL(location);
      if (
        url.origin !== origin ||
        url.pathname !== "/consent" ||
        url.searchParams.get("code_challenge_method") !== "S256"
      )
        throw new Error("Invalid consent URL");
      const redirect = url.searchParams.get("redirect_uri")!;
      const code = NodeCrypto.randomUUID();
      codes.set(code, { label, challenge: url.searchParams.get("code_challenge")!, redirect });
      const callback = new URL(redirect);
      callback.searchParams.set("code", code);
      callback.searchParams.set("state", url.searchParams.get("state")!);
      return callback.href;
    },
    async [Symbol.asyncDispose]() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    },
  };
}
