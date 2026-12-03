import type { PluginListing } from "@fieldpane/contracts";
import * as Schema from "effect/Schema";

export const featuredPlugins: ReadonlyArray<PluginListing> = [
  {
    name: "Cloudflare",
    publisher: "Cloudflare",
    endpoint: "https://mcp.cloudflare.com/mcp",
    description: "Manage Workers, DNS and Cloudflare resources.",
  },
  {
    name: "Upstash",
    publisher: "Upstash",
    endpoint: "https://mcp.upstash.com/mcp",
    description: "Work with Redis databases, queues and workflows.",
  },
  {
    name: "Supabase",
    publisher: "Supabase",
    endpoint: "https://mcp.supabase.com/mcp",
    description: "Manage projects and query databases.",
  },
  {
    name: "Resend",
    publisher: "Resend",
    endpoint: "https://mcp.resend.com/mcp",
    description: "Send email and manage domains and templates.",
  },
  {
    name: "Vercel",
    publisher: "Vercel",
    endpoint: "https://mcp.vercel.com/",
    description: "Inspect projects, deployments and build logs.",
  },
  {
    name: "Notion",
    publisher: "Notion",
    endpoint: "https://mcp.notion.com/mcp",
    description: "Find and update workspace pages and databases.",
  },
];

export function pluginEndpoint(input: string): URL {
  const url = new URL(input);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error("Enter an HTTPS server URL without embedded credentials or a fragment.");
  }
  return url;
}

const decodePage = Schema.decodeUnknownSync(
  Schema.Struct({
    servers: Schema.Array(Schema.Unknown),
    metadata: Schema.Struct({ nextCursor: Schema.optionalKey(Schema.NullOr(Schema.String)) }),
  }),
);
const decodeServer = Schema.decodeUnknownOption(
  Schema.Struct({
    server: Schema.Struct({
      name: Schema.String,
      title: Schema.optionalKey(Schema.String),
      description: Schema.optionalKey(Schema.String),
      remotes: Schema.optionalKey(
        Schema.Array(Schema.Struct({ type: Schema.String, url: Schema.String })),
      ),
    }),
  }),
);

export function parseRegistryPage(value: unknown) {
  const page = decodePage(value);
  const entries = new Map<string, PluginListing>();
  for (const row of page.servers) {
    const decoded = decodeServer(row);
    if (decoded._tag === "None") continue;
    const { server } = decoded.value;
    for (const remote of server.remotes ?? []) {
      if (remote.type !== "streamable-http" || /[{}]/u.test(remote.url)) continue;
      const endpoint = URL.parse(remote.url);
      if (
        !endpoint ||
        endpoint.protocol !== "https:" ||
        endpoint.username ||
        endpoint.password ||
        endpoint.hash
      )
        continue;
      entries.set(endpoint.href, {
        name: (server.title?.trim() || server.name).slice(0, 120),
        publisher: server.name.split("/")[0] ?? server.name,
        endpoint: endpoint.href,
        description: (server.description ?? "").slice(0, 300),
      });
    }
  }
  return { entries: [...entries.values()], cursor: page.metadata.nextCursor ?? null };
}
