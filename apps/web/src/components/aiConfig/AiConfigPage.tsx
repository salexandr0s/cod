import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  BookOpenIcon,
  BoxesIcon,
  ChevronRightIcon,
  CompassIcon,
  SearchIcon,
  XIcon,
  FileSlidersIcon,
  FolderGit2Icon,
  LibraryBigIcon,
  RefreshCwIcon,
  SquareSlashIcon,
  UsersIcon,
  WorkflowIcon,
  ExternalLinkIcon,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

import { openCommandPalette } from "~/commandPaletteBus";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { useStableCallback } from "~/hooks/useStableCallback";
import { usePrimaryEnvironmentId } from "~/state/environments";
import type { Project } from "~/types";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarInset } from "../ui/sidebar";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { useProjectEntriesQuery, useProjectFileQuery } from "../files/projectFilesQueryState";
import {
  assistantName,
  assistants,
  buildCatalog,
  searchCatalog,
  sections,
  type Assistant,
  type Section,
} from "./catalog";
import { LibrarySkillLauncher, LibrarySkillTrigger } from "./LibrarySkillLauncher";
import { PublicSkillCatalog } from "./PublicSkillCatalog";
import { CatalogReader } from "./CatalogReader";
import { libraryProjectKey, useLibraryProjects } from "./useLibraryProjects";
import { ClaudeAI, OpenAI } from "../Icons";

const sectionIcons = {
  skills: BoxesIcon,
  agents: UsersIcon,
  commands: SquareSlashIcon,
  workflows: WorkflowIcon,
  configuration: FileSlidersIcon,
  guides: BookOpenIcon,
  external: ExternalLinkIcon,
};

export function AiConfigPage() {
  const gt = useGT();
  const sources = useLibraryProjects();
  const primary = usePrimaryEnvironmentId();
  const search = useSearch({ from: "/_chat/ai-config" });
  const navigate = useNavigate();
  const matches = sources.filter(({ project }) =>
    [project.title, project.workspaceRoot.split(/[/\\]/u).filter(Boolean).at(-1)].some(
      (name) => name && /^ai[ _-]?config$/iu.test(name),
    ),
  );
  const source = search.project
    ? sources.find(({ value }) => value === search.project)
    : search.discover
      ? sources.length === 1
        ? sources[0]
        : undefined
      : (matches.find(({ project }) => project.environmentId === primary) ?? matches[0]);
  const project = source?.project;
  const catalogEnvironment = project?.environmentId ?? primary ?? sources[0]?.project.environmentId;
  const projectPicker =
    sources.length > 0 ? (
      <div className="min-w-0 max-w-full [-webkit-app-region:no-drag]">
        <Select
          items={sources}
          value={source?.value ?? null}
          onValueChange={(value) => {
            if (value)
              void navigate({
                to: "/ai-config",
                search: { project: value, ...(search.discover ? { discover: true } : {}) },
              });
          }}
        >
          <SelectTrigger
            aria-label={search.discover ? gt("Destination project") : gt("Configuration project")}
            variant={search.file && !search.discover ? "ghost" : "default"}
            size="sm"
          >
            <FolderGit2Icon />
            <SelectValue placeholder={gt("Choose project")} />
          </SelectTrigger>
          <SelectPopup>
            {sources.map((source) => (
              <SelectItem key={source.value} value={source.value}>
                {source.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>
    ) : search.discover ? (
      <Button
        size="sm"
        variant="outline"
        onClick={() => openCommandPalette({ open: "add-project" })}
      >
        <FolderGit2Icon />
        {gt("Add project")}
      </Button>
    ) : null;
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden">
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <BookOpenIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{gt("AI configuration")}</h1>
        <Button
          size="sm"
          variant="outline"
          className="[-webkit-app-region:no-drag]"
          render={
            <Link
              to="/ai-config"
              search={{
                ...(source ? { project: source.value } : {}),
                ...(!search.discover ? { discover: true } : {}),
              }}
            />
          }
        >
          {search.discover ? <LibraryBigIcon /> : <CompassIcon />}
          {search.discover ? gt("Configuration library") : gt("Discover skills")}
        </Button>
      </WorkspacePageHeader>
      {search.discover && catalogEnvironment ? (
        <PublicSkillCatalog
          environmentId={catalogEnvironment}
          project={project}
          projectPicker={projectPicker}
        />
      ) : project ? (
        <LibrarySkillLauncher key={libraryProjectKey(project)}>
          <ConfigLibrary
            project={project}
            selectedPath={search.file}
            projectPicker={projectPicker}
          />
        </LibrarySkillLauncher>
      ) : (
        <Empty>
          <EmptyMedia variant="icon">
            <LibraryBigIcon />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>
              {search.discover
                ? gt("Choose a destination project.")
                : gt("Choose a configuration project")}
            </EmptyTitle>
            {!search.discover && (
              <EmptyDescription>
                <T>Select your Claude and Codex repository, or add it to this machine.</T>
              </EmptyDescription>
            )}
          </EmptyHeader>
          {!search.discover && projectPicker}
          <Button variant="outline" onClick={() => openCommandPalette({ open: "add-project" })}>
            {gt("Add project")}
          </Button>
        </Empty>
      )}
    </SidebarInset>
  );
}

function ConfigLibrary({
  project,
  selectedPath,
  projectPicker,
}: {
  project: Project;
  selectedPath: string | undefined;
  projectPicker: ReactNode;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [section, setSection] = useState<Section>("skills");
  const [assistant, setAssistant] = useState<Assistant | null>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Section | "all">("all");
  const searchInput = useRef<HTMLInputElement>(null);
  const libraryScroll = useRef(0);
  const results = useRef<HTMLDivElement>(null);
  const returnToFile = useRef<string | null>(null);
  const mountResults = useStableCallback((node: HTMLDivElement | null) => {
    results.current = node;
    if (!node) return;
    node.scrollTop = libraryScroll.current;
    if (returnToFile.current) {
      node
        .querySelector<HTMLElement>(`[data-file="${CSS.escape(returnToFile.current)}"]`)
        ?.focus({ preventScroll: true });
      returnToFile.current = null;
    }
  });
  const resetScroll = () => {
    libraryScroll.current = 0;
    if (results.current) results.current.scrollTop = 0;
  };
  const list = useProjectEntriesQuery(
    project.environmentId,
    project.workspaceRoot,
    undefined,
    undefined,
    messages,
  );
  const hasManifest =
    list.data?.entries.some(
      (entry) => entry.path === "skills-manifest.json" && entry.kind === "file",
    ) ?? false;
  const manifest = useProjectFileQuery(
    project.environmentId,
    project.workspaceRoot,
    "skills-manifest.json",
    hasManifest,
    messages,
  );
  const catalog = buildCatalog(list.data?.entries ?? [], manifest.data?.contents);
  const refresh = () => {
    list.refresh();
    if (hasManifest) manifest.refresh();
  };
  const labels = {
    skills: gt("Skills"),
    agents: gt("Agents"),
    commands: gt("Commands"),
    workflows: gt("Workflows"),
    configuration: gt("Configuration"),
    guides: gt("Guides"),
    external: gt("External skills"),
  };
  const key = libraryProjectKey(project);
  if (list.error || !list.data || (hasManifest && !manifest.data && !manifest.error)) {
    return (
      <Empty role={list.error ? "alert" : "status"}>
        <EmptyDescription>{list.error ?? gt("Loading…")}</EmptyDescription>
        {list.error && projectPicker}
        {list.error && (
          <Button variant="outline" onClick={refresh}>
            {gt("Retry")}
          </Button>
        )}
      </Empty>
    );
  }
  if (selectedPath) {
    return (
      <CatalogReader
        key={selectedPath}
        project={project}
        projectKey={key}
        path={selectedPath}
        catalog={catalog}
        projectPicker={projectPicker}
      />
    );
  }
  const searching = Boolean(query.trim());
  const active = searching ? scope : section;
  const { items, external } = searchCatalog(catalog, query, assistant);
  const visible = items.filter((item) => active === "all" || item.section === active);
  const visibleExternal = active === "all" || active === "external" ? external : [];
  const count = visible.length + visibleExternal.length;
  const sectionOptions = sections
    .filter((s) => s !== "external" || catalog.external.length)
    .map((value) => ({
      value,
      label: labels[value],
      count:
        value === "external"
          ? external.length
          : items.filter((entry) => entry.section === value).length,
      Icon: sectionIcons[value],
    }));
  const options = [
    ...(searching
      ? [
          {
            value: "all" as const,
            label: gt("Search results"),
            count: items.length + external.length,
            Icon: SearchIcon,
          },
        ]
      : []),
    ...sectionOptions,
  ];
  const chooseSection = (value: Section | "all") => {
    resetScroll();
    if (searching) setScope(value);
    else if (value !== "all") setSection(value);
  };
  const changeQuery = (value: string) => {
    resetScroll();
    setQuery(value);
    if (!value.trim()) setScope("all");
  };
  const clearSearch = () => {
    changeQuery("");
    searchInput.current?.focus();
  };
  const currentLabel = active === "all" ? gt("Search results") : labels[active];
  return (
    <div className="@container/library flex min-h-0 flex-1 flex-col">
      <WorkspacePageContainer
        width="expanded"
        className="min-h-0 flex-1 gap-4 px-4 pt-4 pb-3 @[42rem]/library:gap-5 @[42rem]/library:pt-7 @[42rem]/library:pb-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary @[42rem]/library:size-12">
              <LibraryBigIcon aria-hidden className="size-5 @[42rem]/library:size-6" />
            </span>
            <h2 className="text-2xl leading-tight font-semibold tracking-tight @[42rem]/library:text-3xl">
              {gt("Configuration library")}
            </h2>
          </div>
          <div className="flex min-w-0 max-w-full items-center gap-1">
            <div className="min-w-0 max-w-64">{projectPicker}</div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={gt("Refresh")}
              title={gt("Refresh")}
              onClick={refresh}
            >
              <RefreshCwIcon />
            </Button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-muted/25 p-3 @[42rem]/library:gap-3 @[42rem]/library:px-4">
            <div className="col-span-full min-w-0 @[42rem]/library:col-span-1">
              <InputGroup>
                <InputGroupAddon>
                  <SearchIcon aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  ref={searchInput}
                  type="search"
                  aria-label={gt("Search library")}
                  placeholder={gt("Search library")}
                  value={query}
                  onChange={(event) => changeQuery(event.target.value)}
                  className="[&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <InputGroupAddon align="inline-end">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={gt("Clear search")}
                      title={gt("Clear search")}
                      onClick={clearSearch}
                    >
                      <XIcon />
                    </Button>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </div>
            <div className="min-w-0 @[42rem]/library:hidden">
              <Select
                items={options}
                value={active}
                onValueChange={(value) => {
                  if (value) chooseSection(value);
                }}
              >
                <SelectTrigger
                  aria-label={gt("Library sections")}
                  size="sm"
                  variant="ghost"
                  className="max-w-full"
                >
                  <SelectValue />
                  <span
                    aria-live="polite"
                    aria-atomic="true"
                    className="shrink-0 font-mono text-xs text-muted-foreground"
                  >
                    {count}
                  </span>
                </SelectTrigger>
                <SelectPopup>
                  {options.map(({ value, label, count: n }) => (
                    <SelectItem key={value} value={value}>
                      {label} <span className="text-muted-foreground">{n}</span>
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
            <ToggleGroup
              aria-label={gt("Assistant")}
              value={[assistant ?? "all"]}
              onValueChange={(values) => {
                const value = values[0];
                if (value) {
                  resetScroll();
                  setAssistant(assistants.find((a) => a === value) ?? null);
                }
              }}
            >
              <Toggle value="all">{gt("All")}</Toggle>
              <Toggle value="claude">
                <ClaudeAI className="size-3.5" />
                <span className="sr-only @[22rem]/library:not-sr-only">Claude</span>
              </Toggle>
              <Toggle value="codex">
                <OpenAI className="size-3.5" />
                <span className="sr-only @[22rem]/library:not-sr-only">Codex</span>
              </Toggle>
            </ToggleGroup>
          </div>
          <div className="flex min-h-0 flex-1 flex-col @[42rem]/library:flex-row">
            <nav
              aria-label={gt("Library sections")}
              className="hidden w-48 shrink-0 overflow-y-auto border-e bg-muted/25 p-2.5 @[42rem]/library:block"
            >
              <div className="px-2.5 pt-2 pb-3 text-xs font-medium text-muted-foreground">
                {gt("Library sections")}
              </div>
              {options.map(({ value, label, count: n, Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-current={value === active ? "page" : undefined}
                  onClick={() => chooseSection(value)}
                  className={cn(
                    "mb-0.5 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    value === active
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {label}
                  <span className="ms-auto font-mono text-xs tabular-nums">{n}</span>
                </button>
              ))}
            </nav>
            <section className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="hidden min-h-12 items-center gap-2 border-b px-5 py-2 @[42rem]/library:flex">
                <h3 className="text-base font-semibold">{currentLabel}</h3>
                <span
                  aria-live="polite"
                  aria-atomic="true"
                  className="rounded bg-muted px-1.5 font-mono text-xs leading-5 tabular-nums text-muted-foreground"
                >
                  {count}
                </span>
              </div>
              {(manifest.error || catalog.invalidManifest || list.data.truncated) && (
                <p
                  role="status"
                  className="border-b bg-warning-surface px-4 py-2 text-sm text-warning-foreground"
                >
                  {manifest.error ??
                    (catalog.invalidManifest
                      ? gt("The skill manifest could not be read. Showing indexed files.")
                      : gt("The project index is incomplete."))}
                </p>
              )}
              <div
                ref={mountResults}
                onScroll={(event) => {
                  libraryScroll.current = event.currentTarget.scrollTop;
                }}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
              >
                {count === 0 && (
                  <Empty size="compact">
                    <EmptyMedia variant="icon">
                      <SearchIcon />
                    </EmptyMedia>
                    <EmptyTitle>
                      {searching || assistant
                        ? gt("No matching entries.")
                        : gt("This section is empty.")}
                    </EmptyTitle>
                    {!searching && !assistant && active === "skills" && (
                      <Button
                        size="sm"
                        variant="outline"
                        render={<Link to="/ai-config" search={{ project: key, discover: true }} />}
                      >
                        <CompassIcon />
                        {gt("Discover skills")}
                      </Button>
                    )}
                    {assistant && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          resetScroll();
                          setAssistant(null);
                        }}
                      >
                        {gt("Show all assistants")}
                      </Button>
                    )}
                    {query && (
                      <Button variant="outline" size="sm" onClick={clearSearch}>
                        {gt("Clear search")}
                      </Button>
                    )}
                  </Empty>
                )}
                {visible.map((item) => {
                  const title =
                    item.section === "configuration" || item.section === "guides"
                      ? item.title.split("/").at(-1)
                      : item.title;
                  const providers = assistants.filter(
                    (a) =>
                      (!assistant || a === assistant) &&
                      item.editions.some((e) => e.assistant === a),
                  );
                  const Icon = sectionIcons[item.section];
                  return (
                    <div
                      key={item.section + "/" + item.title}
                      className="flex items-center gap-3 border-b border-border/65 px-3 last:border-b-0 focus-within:bg-accent/35 hover:bg-accent/35 @[42rem]/library:px-5"
                    >
                      <Link
                        to="/ai-config"
                        search={{ project: key, file: item.first.path }}
                        data-file={item.first.path}
                        onClick={(event) => {
                          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
                            returnToFile.current = item.first.path;
                        }}
                        className="group flex min-w-0 flex-1 items-center gap-3 rounded-sm py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring @[42rem]/library:py-3.5"
                      >
                        {active === "all" && (
                          <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-secondary-label @[46rem]/library:flex">
                            <Icon aria-hidden className="size-4" />
                          </span>
                        )}
                        <span
                          className={cn(
                            "min-w-0 flex-1",
                            providers.length > 0 &&
                              "@[58rem]/library:grid @[58rem]/library:grid-cols-[minmax(0,1fr)_7.5rem] @[58rem]/library:items-center @[58rem]/library:gap-4",
                          )}
                        >
                          <span className="block min-w-0">
                            <span className="block text-sm leading-5 font-semibold wrap-anywhere group-hover:underline group-hover:underline-offset-2">
                              {title}
                            </span>
                            <span
                              className={cn(
                                "mt-0.5 line-clamp-2 break-words text-muted-foreground",
                                item.first.description
                                  ? "text-sm leading-5"
                                  : "font-mono text-xs leading-5",
                              )}
                            >
                              {item.first.description || item.first.path}
                            </span>
                            {active === "all" && (
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {labels[item.section]}
                              </span>
                            )}
                          </span>
                          {providers.length > 0 && (
                            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground @[58rem]/library:mt-0">
                              {providers.map((a) => (
                                <span key={a} className="inline-flex items-center gap-1">
                                  {a === "claude" ? (
                                    <ClaudeAI className="size-3" />
                                  ) : (
                                    <OpenAI className="size-3" />
                                  )}
                                  {assistantName[a]}
                                </span>
                              ))}
                            </span>
                          )}
                        </span>
                        {item.section !== "skills" && (
                          <ChevronRightIcon
                            aria-hidden
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                        )}
                      </Link>
                      {item.section === "skills" && (
                        <LibrarySkillTrigger
                          compact
                          item={item}
                          preferredAssistant={
                            assistant ?? (providers.length === 1 ? (providers[0] ?? null) : null)
                          }
                        />
                      )}
                    </div>
                  );
                })}
                {visibleExternal.map((entry) => (
                  <article
                    key={entry.id}
                    className="border-b border-border/65 px-4 py-3 last:border-b-0 @[42rem]/library:px-5"
                  >
                    <h4 className="text-sm font-semibold">{entry.id}</h4>
                    <p className="my-1 text-sm leading-5 text-muted-foreground">{entry.reason}</p>
                    {/^https?:\/\//iu.test(entry.source) && (
                      <a
                        className="inline-flex items-center gap-1 text-xs underline"
                        target="_blank"
                        rel="noreferrer"
                        href={entry.source}
                      >
                        {entry.source_label}
                        <ExternalLinkIcon aria-hidden className="size-3" />
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>
      </WorkspacePageContainer>
    </div>
  );
}
