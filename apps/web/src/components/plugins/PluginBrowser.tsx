import type {
  EnvironmentId,
  PluginChange,
  PluginConnection,
  PluginListing,
  PluginProvider,
} from "@fieldpane/contracts";
import { useAtomValue } from "@effect/atom-react";
import { useGT, useMessages } from "gt-react";
import { PlusIcon, SearchIcon, PlugIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { pluginBrand } from "@fieldpane/shared/pluginBrand";
import { useDebouncedValue } from "~/state/queries";
import { randomUUID } from "~/lib/utils";
import { ensureLocalApi } from "~/localApi";
import { formatEnvironmentQueryError, useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";

type Editor = {
  item: PluginConnection | null;
  name: string;
  label: string;
  endpoint: string;
  providers: readonly PluginProvider[];
  id: string;
};
function PluginLogo({ endpoint }: { endpoint: string }) {
  const logo = pluginBrand(endpoint);
  return logo ? (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-6 shrink-0"
      fill={logo.color ?? "currentColor"}
    >
      <path d={logo.path} />
    </svg>
  ) : (
    <PlugIcon aria-hidden className="size-6 shrink-0 text-muted-foreground" />
  );
}
function GroupTitle({ children, count }: { children: ReactNode; count?: number | undefined }) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
      {children}
      {count !== undefined && <span className="tabular-nums">{count}</span>}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </h2>
  );
}
export function PluginBrowser({
  environmentId,
  machinePicker,
}: {
  environmentId: EnvironmentId;
  machinePicker: ReactNode;
}) {
  const gt = useGT();
  const messages = useMessages();
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const supported = config?.environment.capabilities.hostedPlugins === true;
  const allowed = useAtomValue(serverEnvironment.pluginsChange.permissionAtom(environmentId));
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 250);
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const [editor, edit] = useState<Editor | null>(null);
  const [signIn, setSignIn] = useState<{ id: string; url: string } | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [disconnect, setDisconnect] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connections = useEnvironmentQuery(
    supported && allowed ? serverEnvironment.pluginsWatch({ environmentId, input: {} }) : null,
    messages,
  );
  const cursor = cursors.at(-1);
  const entries = useEnvironmentQuery(
    supported && allowed && !editor
      ? serverEnvironment.pluginsSearch({
          environmentId,
          input: { query: search, ...(cursor ? { cursor } : {}) },
        })
      : null,
    messages,
  );
  const change = useAtomCommand(serverEnvironment.pluginsChange, { reportFailure: false });
  const save = async (input: PluginChange) => {
    setBusy(true);
    setError(null);
    const result = await change({ environmentId, input });
    setBusy(false);
    if (result._tag === "Failure") {
      setError(formatEnvironmentQueryError(result.cause, messages));
      return;
    }
    setDisconnect(false);
    setSignIn(
      result.value.authorizationUrl ? { id: input.id, url: result.value.authorizationUrl } : null,
    );
    setCallbackUrl("");
    edit(null);
  };
  const makeEditor = (item: PluginConnection | null, listing?: PluginListing) => {
    const name = item?.serviceName ?? listing?.name ?? "";
    edit({
      item,
      id: item?.id ?? randomUUID(),
      name,
      endpoint: item?.endpoint ?? listing?.endpoint ?? "",
      label: item?.label ?? name,
      providers: item?.providers ?? ["codex", "claudeAgent"],
    });
    setSignIn(null);
    setDisconnect(false);
    setError(null);
  };
  const authorize =
    signIn && connections.data?.find((item) => item.id === signIn.id)?.status !== "connected"
      ? signIn
      : null;
  const displayedError =
    error ?? connections.error ?? (!editor && !authorize ? entries.error : null);
  const rows = connections.data ?? [];
  const visibleConnections = rows.filter((item) =>
    [item.label, item.account, item.serviceName, item.endpoint].some((value) =>
      value?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  if (!config) return machinePicker;
  if (!supported || !allowed)
    return (
      <>
        {machinePicker}
        <p className="text-sm text-muted-foreground">
          {supported
            ? gt("You need permission to manage providers on this machine.")
            : gt("Update this machine to use hosted plugins.")}
        </p>
      </>
    );
  return (
    <div className="flex flex-col gap-5">
      {editor || authorize ? (
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex min-w-0 flex-1 items-center gap-3 text-base font-medium">
            {editor && <PluginLogo endpoint={editor.endpoint} />}
            {editor?.item?.label || editor?.name || (authorize ? gt("Connect") : gt("Add by URL"))}
          </h2>
          {machinePicker}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-48 flex-1 basis-full sm:basis-0">
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon aria-hidden className="size-4" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label={gt("Search plugins")}
                placeholder={gt("Search plugins")}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCursors([]);
                }}
              />
            </InputGroup>
          </div>
          {machinePicker}
          <Button variant="outline" onClick={() => makeEditor(null)}>
            <PlusIcon aria-hidden />
            {gt("Add by URL")}
          </Button>
        </div>
      )}
      {displayedError && (
        <p role="alert" className="text-sm text-destructive">
          {displayedError}
        </p>
      )}
      {authorize ? (
        <div className="grid max-w-xl gap-3">
          <Button
            render={<a href={authorize.url} target="_blank" rel="noreferrer" />}
            onClick={(event) => {
              event.preventDefault();
              void ensureLocalApi()
                .shell.openExternal(authorize.url)
                .catch(() => setError(gt("Could not open the sign-in page.")));
            }}
          >
            {gt("Open sign-in page")}
          </Button>
          <label className="grid gap-1 text-sm">
            {gt("If you signed in from another device, paste the final browser URL here.")}
            <Input
              aria-label={gt("Callback URL")}
              value={callbackUrl}
              onChange={(e) => setCallbackUrl(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="flex gap-2">
            <Button
              disabled={busy || !callbackUrl.trim()}
              onClick={() =>
                void save({
                  action: "finish",
                  id: authorize.id,
                  callbackUrl: callbackUrl.trim(),
                })
              }
            >
              {gt("Finish sign-in")}
            </Button>
            <Button variant="outline" onClick={() => setSignIn(null)}>
              {gt("Close")}
            </Button>
          </div>
        </div>
      ) : editor ? (
        <form
          className="grid max-w-xl gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (editor.item)
              void save({
                action: "edit",
                id: editor.id,
                label: editor.label,
                providers: editor.providers,
              });
            else
              void save({
                action: "add",
                id: editor.id,
                name: editor.name.trim() || new URL(editor.endpoint).hostname,
                label: editor.label,
                endpoint: editor.endpoint,
                providers: editor.providers,
              });
          }}
        >
          <label className="grid gap-1 text-sm">
            {gt("Server URL")}
            <Input
              type="url"
              required
              readOnly={!!editor.item}
              value={editor.endpoint}
              onChange={(e) => edit({ ...editor, endpoint: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {gt("Connection name")}
            <Input
              required
              maxLength={120}
              value={editor.label}
              onChange={(e) => edit({ ...editor, label: e.target.value })}
            />
          </label>
          {(["claudeAgent", "codex"] as const).map((provider) => (
            <label key={provider} className="flex items-center justify-between gap-4 text-sm">
              {provider === "codex" ? "Codex" : "Claude Code"}
              <Switch
                aria-label={provider === "codex" ? "Codex" : "Claude Code"}
                checked={editor.providers.includes(provider)}
                onCheckedChange={(on) =>
                  edit({
                    ...editor,
                    providers: on
                      ? [...editor.providers, provider]
                      : editor.providers.filter((p) => p !== provider),
                  })
                }
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !editor.label.trim()}>
              {editor.item ? gt("Save changes") : gt("Connect")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                edit(null);
                setError(null);
              }}
            >
              {gt("Cancel")}
            </Button>
            {editor.item && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void save({ action: "sign-in", id: editor.id })}
              >
                {gt("Reconnect")}
              </Button>
            )}
            {editor.item && (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() =>
                  disconnect
                    ? void save({ action: "disconnect", id: editor.id })
                    : setDisconnect(true)
                }
              >
                {disconnect ? gt("Confirm disconnect") : gt("Disconnect")}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <>
          {visibleConnections.length > 0 && (
            <section className="space-y-2">
              <GroupTitle count={visibleConnections.length}>{gt("Connections")}</GroupTitle>
              <ul>
                {visibleConnections.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 rounded-md py-2.5 sm:px-2">
                    <PluginLogo endpoint={item.endpoint} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="font-medium">{item.label}</span>
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            aria-hidden
                            className={
                              item.status === "connected"
                                ? "size-1.5 rounded-full bg-success"
                                : "size-1.5 rounded-full bg-warning"
                            }
                          />
                          {item.status === "connected" ? gt("Connected") : gt("Sign-in required")}
                        </span>
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {[
                          item.account ?? item.serviceName,
                          ...item.providers.map((p) => (p === "codex" ? "Codex" : "Claude Code")),
                        ].join(" · ")}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">{item.endpoint}</div>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => makeEditor(item)}>
                      {gt("Manage")}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="space-y-2">
            <GroupTitle count={entries.data?.entries.length}>
              {search ? gt("Search results") : gt("Directory")}
            </GroupTitle>
            <ul>
              {entries.data?.entries.map((item) => (
                <li key={item.endpoint} className="flex items-center gap-3 rounded-md py-3 sm:px-2">
                  <PluginLogo endpoint={item.endpoint} />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{item.name}</div>
                    {item.description && (
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    )}
                    <p className="truncate text-xs text-muted-foreground">
                      {item.publisher} · {item.endpoint}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => makeEditor(null, item)}>
                    {gt("Add")}
                  </Button>
                </li>
              ))}
            </ul>
            {entries.isSuccess && !entries.data?.entries.length && (
              <p className="py-3 text-sm text-muted-foreground">
                {gt("No hosted plugins on this page.")}
              </p>
            )}
            {(cursor || entries.data?.cursor) && (
              <div className="flex gap-2">
                {cursor && (
                  <Button variant="ghost" onClick={() => setCursors(cursors.slice(0, -1))}>
                    {gt("Previous")}
                  </Button>
                )}
                {entries.data?.cursor && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (entries.data?.cursor) setCursors([...cursors, entries.data.cursor]);
                    }}
                  >
                    {gt("Next")}
                  </Button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
