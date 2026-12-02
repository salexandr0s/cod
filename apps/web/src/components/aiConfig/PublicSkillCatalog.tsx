import {
  catalogDocument,
  catalogItemTitle,
  catalogTopics,
  firstCatalogQuery,
  type CatalogItem,
} from "@fieldpane/client-runtime/skill-catalog-presentation";
import { skillCatalogProviders } from "@fieldpane/client-runtime/provider-clients";
import { squashAtomCommandFailure } from "@fieldpane/client-runtime/state/runtime";
import { type EnvironmentId } from "@fieldpane/contracts";
import { useAtomValue } from "@effect/atom-react";
import { useGT, useLocale, useMessages } from "gt-react";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ChevronDownIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  DownloadIcon,
  FileTextIcon,
  FolderIcon,
  LayersIcon,
  SearchIcon,
  ServerIcon,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import type { Project } from "~/types";
import ChatMarkdown from "../ChatMarkdown";
import { Button } from "../ui/button";
import { InputGroup, InputGroupInput, InputGroupAddon } from "../ui/input-group";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import catalogArt from "./catalog-index.webp";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { WorkspacePageContainer } from "../WorkspacePageContainer";

const catalogMarkdown = { inert: true };

export function PublicSkillCatalog({
  environmentId,
  project,
  projectPicker,
}: {
  environmentId: EnvironmentId;
  project?: Project | undefined;
  projectPicker: ReactNode;
}) {
  const gt = useGT();
  const messages = useMessages();
  const locale = useLocale();
  const counts = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const [editDestination, setEditDestination] = useState(false);
  const [view, setView] = useState<"directory" | "installed">("directory");
  const [section, setSection] = useState<"instructions" | "files">("instructions");
  const browser = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const listScroll = useRef(0);
  const [text, setText] = useState("");
  const [query, setQuery] = useState<string>(firstCatalogQuery);
  const [selected, select] = useState<CatalogItem | null>(null);
  const [picked, pick] = useState<string | null>(null);
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const supported = config?.environment.capabilities.skillCatalog === true;
  const options = config
    ? skillCatalogProviders(config.providers, config.settings, project?.id ?? null)
    : [];
  const provider =
    options.find((p) => p.value === picked) ?? options.find((p) => p.directory) ?? options[0];
  const results = useEnvironmentQuery(
    supported && view === "directory" && query
      ? serverEnvironment.skillCatalogSearch({ environmentId, input: { query } })
      : null,
    messages,
  );
  const preview = useEnvironmentQuery(
    supported && selected
      ? serverEnvironment.skillCatalogPreview({
          environmentId,
          input: { source: selected.source, skillId: selected.skillId },
        })
      : null,
    messages,
  );
  const target =
    project && provider?.directory ? { projectId: project.id, instanceId: provider.value } : null;
  const installed = useEnvironmentQuery(
    supported && target
      ? serverEnvironment.skillCatalogInstalled({ environmentId, input: target })
      : null,
    messages,
  );
  const canChange = useAtomValue(
    serverEnvironment.skillCatalogChange.permissionAtom(environmentId),
  );
  const change = useAtomCommand(serverEnvironment.skillCatalogChange, { reportFailure: false });
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const [busy, setBusy] = useState(false);
  const [changeError, setChangeError] = useState<{ destination: string; message: string } | null>(
    null,
  );
  const destination = JSON.stringify([environmentId, project?.id, provider?.value]);
  const error = changeError?.destination === destination ? changeError.message : null;
  const isInstalled = installed.data?.some(
    (item) => selected?.source === item.source && selected.skillId === item.skillId,
  );
  const open = (item: CatalogItem, row: HTMLButtonElement) => {
    listScroll.current = browser.current?.scrollTop ?? 0;
    browser.current?.scrollTo({ top: 0 });
    trigger.current = row;
    setEditDestination(false);
    select(item);
    setSection("instructions");
    setChangeError(null);
  };
  const back = () => {
    select(null);
    setChangeError(null);
    requestAnimationFrame(() => {
      browser.current?.scrollTo({ top: listScroll.current });
      const returnTo = trigger.current?.isConnected
        ? trigger.current
        : browser.current?.querySelector<HTMLInputElement>('input[type="search"]');
      returnTo?.focus({ preventScroll: true });
    });
  };
  const search = (value: string) => {
    const term = value.trim();
    if (term.length < 2) return;
    if (query === term) results.refresh();
    setQuery(term);
    setView("directory");
    setChangeError(null);
  };
  const apply = async () => {
    if (!project || !target || !selected || !canChange || busy || (!isInstalled && !preview.data))
      return;
    setBusy(true);
    setChangeError(null);
    const action = isInstalled
      ? { action: "remove" as const }
      : { action: "install" as const, digest: preview.data!.digest };
    const result = await change({
      environmentId,
      input: { ...target, source: selected.source, skillId: selected.skillId, ...action },
    });
    if (result._tag === "Failure") {
      const cause = squashAtomCommandFailure(result);
      setChangeError({
        destination,
        message: cause instanceof Error ? cause.message : gt("The environment request failed."),
      });
    } else {
      installed.refresh();
      void refreshProviders({
        environmentId,
        input: { instanceId: target.instanceId, cwd: project.workspaceRoot, fresh: true },
      });
    }
    setBusy(false);
  };
  if (!supported)
    return (
      <WorkspacePageContainer>
        <p role="status">
          {config ? gt("Update this server to browse public skills.") : gt("Loading…")}
        </p>
      </WorkspacePageContainer>
    );

  const document = selected ? catalogDocument(selected, preview.data?.markdown ?? "") : null;
  const directory = view === "directory";
  const rows: ReadonlyArray<CatalogItem> | null = directory ? results.data : installed.data;
  const topic = catalogTopics.find((item) => item.query === query);
  const blockedReason = !project
    ? gt("Choose a destination project.")
    : !provider?.directory
      ? gt("This provider has no supported project skill directory.")
      : !canChange
        ? gt("Installing or removing skills requires provider management and project write access.")
        : null;
  const controls = (
    <>
      {projectPicker && (
        <div className="min-w-0">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
            {gt("Project")}
          </span>
          {projectPicker}
        </div>
      )}
      {project && (
        <div className="min-w-0">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
            {gt("Provider")}
          </span>
          <Select
            items={options}
            value={provider?.value ?? null}
            onValueChange={(value) => {
              pick(value);
              setChangeError(null);
            }}
          >
            <SelectTrigger size="sm" disabled={busy || !options.length} aria-label={gt("Provider")}>
              <ServerIcon />
              <SelectValue placeholder={gt("Choose provider")} />
            </SelectTrigger>
            <SelectPopup>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
      )}
    </>
  );
  const problem = (message: string, retry: () => void, label = gt("Retry")) => (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm"
    >
      <CircleAlertIcon aria-hidden className="size-4 shrink-0" />
      <span className="min-w-36 flex-1">{message}</span>
      <Button size="sm" variant="outline" onClick={retry}>
        {label}
      </Button>
    </div>
  );

  return (
    <div ref={browser} className="@container min-h-0 flex-1 overflow-auto">
      <WorkspacePageContainer width="expanded" className="gap-5">
        <div hidden={!!selected} className="space-y-5">
          <div className="relative isolate overflow-hidden rounded-2xl bg-catalog-cover text-white">
            <img
              alt=""
              src={catalogArt}
              width={800}
              height={533}
              className="pointer-events-none absolute top-0 right-1 -z-10 h-[58%] w-1/4 object-contain object-center mask-l-from-65% @md:right-0 @md:h-full @md:w-[42%]"
            />
            <div className="max-w-xl px-5 py-6 @md:w-[67%] @lg:px-8 @lg:py-8">
              <a
                href="https://skills.sh"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-sm font-mono text-xs text-white/80 hover:text-white"
              >
                skills.sh <ArrowUpRightIcon className="size-3" aria-hidden />
              </a>
              <h2 className="mt-2 mb-5 text-3xl leading-none font-semibold tracking-tight @lg:text-4xl">
                {gt("Discover skills")}
              </h2>
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  search(text);
                }}
              >
                <div className="min-w-0 flex-1 rounded-lg bg-background text-foreground">
                  <InputGroup>
                    <InputGroupAddon>
                      <SearchIcon aria-hidden />
                    </InputGroupAddon>
                    <InputGroupInput
                      type="search"
                      aria-label={gt("Search skills.sh")}
                      placeholder={gt("Search skills.sh")}
                      maxLength={100}
                      value={text}
                      onChange={(event) => {
                        setText(event.target.value);
                        if (!event.target.value.trim() && directory) setQuery(firstCatalogQuery);
                      }}
                    />
                  </InputGroup>
                </div>
                <Button type="submit" variant="outline" disabled={text.trim().length < 2}>
                  {gt("Search")}
                </Button>
              </form>
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b pb-4">
            <ToggleGroup
              aria-label={gt("Skills")}
              value={[view]}
              onValueChange={(values) => {
                const next = values[0];
                if (next === "directory" || next === "installed") setView(next);
              }}
            >
              <Toggle value="directory">
                <LayersIcon />
                {gt("Directory")}
              </Toggle>
              <Toggle value="installed">
                <ArchiveIcon />
                {gt("Installed skills")}
                {installed.data && installed.data.length > 0 && (
                  <span className="font-mono text-xs">{installed.data.length}</span>
                )}
              </Toggle>
            </ToggleGroup>
            <div className="flex min-w-0 max-w-full flex-wrap items-end gap-3">{controls}</div>
          </div>
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              {directory && (
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label={gt("Browse by topic")}
                >
                  {catalogTopics.map((item) => (
                    <Button
                      key={item.query}
                      size="sm"
                      variant={topic === item ? "default" : "outline"}
                      aria-pressed={topic === item}
                      onClick={() => {
                        setText("");
                        search(item.query);
                      }}
                    >
                      {messages(item.label)}
                    </Button>
                  ))}
                </div>
              )}
              <h3
                className={directory && topic ? "sr-only" : "text-lg font-semibold tracking-tight"}
              >
                {directory
                  ? topic
                    ? messages(topic.label)
                    : gt("Search results")
                  : gt("Installed skills")}
              </h3>
              {rows && (
                <span role="status" className="tabular-nums text-xs text-muted-foreground">
                  {gt("{count, plural, one {{count} skill} other {{count} skills}}", {
                    count: rows.length,
                  })}
                </span>
              )}
            </div>
            {directory && results.error ? (
              problem(results.error, results.refresh)
            ) : !directory && installed.error ? (
              problem(installed.error, installed.refresh)
            ) : !directory && !target ? (
              <CatalogEmpty text={blockedReason ?? gt("Choose a destination project.")} />
            ) : !rows ? (
              <p role="status" className="p-5 text-sm text-muted-foreground">
                {gt("Loading…")}
              </p>
            ) : rows.length === 0 ? (
              <CatalogEmpty
                text={directory ? gt("No matching entries.") : gt("No skills installed here yet.")}
              >
                {!directory && (
                  <Button variant="outline" size="sm" onClick={() => setView("directory")}>
                    {gt("Discover skills")}
                  </Button>
                )}
              </CatalogEmpty>
            ) : (
              <ul className="grid min-w-0 grid-cols-1 gap-2.5 @xl:grid-cols-2">
                {rows.map((item) => {
                  const present = installed.data?.some(
                    (key) => key.source === item.source && key.skillId === item.skillId,
                  );
                  return (
                    <li key={item.source + "/" + item.skillId} className="min-w-0">
                      <button
                        type="button"
                        className="group flex h-full w-full items-center gap-3 rounded-xl border bg-card p-3.5 text-start transition-colors hover:border-primary/35 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-inset @lg:p-4"
                        onClick={(event) => open(item, event.currentTarget)}
                      >
                        <PublisherMark source={item.source} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {catalogItemTitle(item)}
                          </span>
                          <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">
                            {item.source}
                          </span>
                        </span>
                        {present ? (
                          <CheckIcon aria-label={gt("Installed")} className="size-4 text-success" />
                        ) : (
                          item.installs !== undefined && (
                            <span
                              aria-label={gt(
                                "{count, plural, one {{count} install} other {{count} installs}}",
                                { count: item.installs },
                              )}
                              className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground"
                            >
                              <DownloadIcon aria-hidden className="size-3" />
                              {counts.format(item.installs)}
                            </span>
                          )
                        )}
                        <ChevronRightIcon
                          aria-hidden
                          className="size-3.5 shrink-0 text-muted-foreground"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        {selected && (
          <>
            <div>
              <Button variant="ghost" size="sm" disabled={busy} onClick={back}>
                <ArrowLeftIcon />
                {directory ? gt("Search results") : gt("Installed skills")}
              </Button>
            </div>
            <header className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 border-b pb-5">
              <PublisherMark source={selected.source} large />
              <div className="min-w-0 space-y-2">
                <h2
                  tabIndex={-1}
                  ref={focusDetail}
                  className="break-words text-3xl leading-tight font-semibold tracking-tight outline-none"
                >
                  {document?.title}
                </h2>
                <a
                  href={`https://skills.sh/${selected.source}/${selected.skillId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-full items-center gap-1.5 break-all font-mono text-xs text-muted-foreground hover:text-foreground"
                >
                  {selected.source}
                  <ArrowUpRightIcon aria-hidden className="size-3 shrink-0" />
                </a>
              </div>
              {preview.data?.description && (
                <p className="col-span-full max-w-prose text-sm leading-relaxed text-muted-foreground @lg:col-span-1 @lg:col-start-2 @lg:text-base">
                  {preview.data.description}
                </p>
              )}
            </header>
            <div className="grid min-w-0 grid-cols-1 items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_16rem]">
              <aside className="min-w-0 space-y-4 rounded-xl border bg-muted/30 p-4 @3xl:sticky @3xl:top-5 @3xl:col-start-2 @3xl:row-start-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <DownloadIcon aria-hidden className="size-4 text-muted-foreground" />
                  {gt("Installation")}
                </h3>
                {project && provider && (
                  <div className="@3xl:hidden">
                    <Button
                      size="sm"
                      variant="outline"
                      className="max-w-full"
                      aria-expanded={editDestination}
                      onClick={() => setEditDestination(!editDestination)}
                      disabled={busy}
                    >
                      <span className="min-w-0 truncate">
                        {project.title} · {provider.label}
                      </span>
                      <ChevronDownIcon />
                    </Button>
                  </div>
                )}
                <fieldset
                  disabled={busy}
                  className={`${editDestination || !project || !provider ? "grid" : "hidden"} min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3 @3xl:grid`}
                >
                  {controls}
                </fieldset>
                {project && provider?.directory && (
                  <div className="flex items-start gap-2 border-t pt-3 text-xs text-muted-foreground">
                    <FolderIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                    <code className="min-w-0 wrap-anywhere">
                      {provider.directory}/<wbr />
                      {selected.skillId}
                    </code>
                  </div>
                )}
                {blockedReason && (
                  <p className="text-xs leading-relaxed text-muted-foreground">{blockedReason}</p>
                )}
                {isInstalled && (
                  <p
                    role="status"
                    className="flex items-center gap-1.5 text-sm font-medium text-success"
                  >
                    <CheckIcon className="size-4" />
                    {gt("Installed")}
                  </p>
                )}
                <div className="grid">
                  <Button
                    variant={isInstalled ? "outline" : "default"}
                    disabled={
                      busy ||
                      !canChange ||
                      !target ||
                      !installed.data ||
                      (!isInstalled && !preview.data)
                    }
                    onClick={() => void apply()}
                  >
                    {!isInstalled && <DownloadIcon />}
                    {busy ? gt("Working…") : isInstalled ? gt("Remove skill") : gt("Install skill")}
                  </Button>
                </div>
                {error &&
                  problem(
                    error,
                    () => {
                      setChangeError(null);
                      installed.refresh();
                      preview.refresh();
                    },
                    gt("Refresh"),
                  )}
                {installed.error && problem(installed.error, installed.refresh)}
              </aside>
              <section className="min-w-0 space-y-4 @3xl:col-start-1 @3xl:row-start-1">
                <ToggleGroup
                  aria-label={gt("Skill details")}
                  value={[section]}
                  onValueChange={(values) => {
                    const next = values[0];
                    if (next === "files" || next === "instructions") setSection(next);
                  }}
                >
                  <Toggle value="instructions">
                    <BookOpenIcon />
                    {gt("Instructions")}
                  </Toggle>
                  <Toggle value="files">
                    <FileTextIcon />
                    {gt("Included files")}
                    {preview.data && (
                      <span className="font-mono text-xs">{preview.data.files.length}</span>
                    )}
                  </Toggle>
                </ToggleGroup>
                {preview.error ? (
                  problem(preview.error, preview.refresh)
                ) : !preview.data ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    {gt("Loading…")}
                  </p>
                ) : section === "files" ? (
                  <ul className="divide-y rounded-xl border px-4">
                    {preview.data.files.map((file) => (
                      <li key={file} className="flex items-center gap-3 py-3 font-mono text-xs">
                        <FileTextIcon
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                        <span className="break-all">{file}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <article className="min-w-0 rounded-xl border bg-card px-4 py-4 @lg:px-6 @lg:py-5">
                    <ChatMarkdown
                      cwd={undefined}
                      parseRawHtml={false}
                      extensions={catalogMarkdown}
                      text={document?.markdown ?? ""}
                    />
                  </article>
                )}
              </section>
            </div>
          </>
        )}
      </WorkspacePageContainer>
    </div>
  );
}

function focusDetail(node: HTMLHeadingElement | null) {
  node?.focus({ preventScroll: true });
}

const publisherColors = [
  "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
] as const;

function PublisherMark({ source, large = false }: { source: string; large?: boolean }) {
  const owner = source.split("/")[0]!;
  const color = publisherColors[owner.charCodeAt(0) % publisherColors.length];
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-lg font-mono font-semibold uppercase ${color} ${large ? "size-12 text-xl" : "size-9 text-sm"}`}
    >
      {owner.slice(0, 2)}
    </span>
  );
}
function CatalogEmpty({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-muted/20 px-4 py-8 text-center">
      <ArchiveIcon aria-hidden className="size-6 text-muted-foreground" />
      <p role="status" className="text-sm text-muted-foreground">
        {text}
      </p>
      {children}
    </div>
  );
}
