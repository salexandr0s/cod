import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE hosted_plugin_connections (
    id TEXT PRIMARY KEY, service_id TEXT NOT NULL, service_name TEXT NOT NULL,
    endpoint TEXT NOT NULL, label TEXT NOT NULL, codex INTEGER NOT NULL,
    claude INTEGER NOT NULL, status TEXT NOT NULL, account TEXT, revision INTEGER NOT NULL DEFAULT 0,
    pending_state_hash TEXT UNIQUE, tools_json TEXT NOT NULL DEFAULT '{"tools":[]}'
  )`;
  yield* sql`CREATE UNIQUE INDEX hosted_plugin_active_label ON hosted_plugin_connections(service_id,label COLLATE NOCASE)
    WHERE status != 'removed'`;
  // Keep the last label after disconnection so a chat cannot silently switch accounts.
  yield* sql`CREATE TABLE hosted_plugin_chat_choices (
    thread_id TEXT NOT NULL, service_id TEXT NOT NULL,
    connection_id TEXT NOT NULL, label TEXT NOT NULL, explicit INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (thread_id, service_id)
  ) WITHOUT ROWID`;
});
