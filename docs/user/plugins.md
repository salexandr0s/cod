# Connect a plugin

Open **Plugins** in the left sidebar, or **Settings → Plugins** on mobile, and select the machine that runs your agents. Connections apply to every project on that machine, including projects you create later. A phone or browser controlling the same machine shares its connections.

Browse the directory to find Cloudflare, Upstash, Supabase, Resend, Vercel, or Notion. Search for other hosted services in the MCP Registry, or use **Add by URL** for a Streamable HTTP MCP endpoint your machine can reach.

1. Choose **Add** beside the service, name the connection, and choose which agents can use it.
2. Choose **Connect**, open the sign-in page, and approve access with the service. When signing in from another device, copy the final browser address, return to Plugins, and paste it into **Callback URL**. Choose **Finish sign-in**. A server that allows anonymous access connects immediately.
3. Open a Claude Code or Codex chat and ask it to use the service. To add a second account, add the same service again and give the connection a different name.

When several accounts are available, the chat asks which one to use before sending the request. Your choice follows that chat across devices and agents. Ask the agent to change accounts to open the picker again.

Open **Manage** beside a connection to rename it, change its enabled agents, reconnect, or disconnect. If a chat remembers an unavailable account, you can reconnect it, choose an available account, or cancel. If the service may already have received a request, check the service before repeating it.

To use plugins on a second agent machine, select that machine in Plugins and sign in there. Disconnecting on one machine leaves your other machines’ connections available.
