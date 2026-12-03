import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  BookOpenIcon,
  BoxesIcon,
  Plug2Icon,
  CompassIcon,
  SearchIcon,
  XIcon,
  FileSlidersIcon,
  FolderGit2Icon,
  LibraryBigIcon,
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
import { WorkspaceIconButton } from "../WorkspaceIconButton";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarInset } from "../ui/sidebar";
import { RefreshIcon } from "../ui/refresh-icon";
import { WorkspaceListHeading } from "../WorkspaceListHeading";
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

const assistantIcons = { claude: ClaudeAI, codex: OpenAI };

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
            size={search.discover || search.file ? "sm" : "default"}
            className="min-w-0 max-w-full"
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
      <WorkspacePageHeader electron={isElectron} className="@container/titlebar">
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium">
          {search.discover ? gt("Discover skills") : gt("Configuration library")}
        </h1>
        <Button
          size="sm"
          variant="ghost"
          className="[-webkit-app-region:no-drag]"
          title={search.discover ? gt("Configuration library") : gt("Discover skills")}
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
          <span className="sr-only @xs/titlebar:not-sr-only">
            {search.discover ? gt("Configuration library") : gt("Discover skills")}
          </span>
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
  const HeadingIcon = active === "all" ? SearchIcon : sectionIcons[active];
  const AssistantIcon = assistant ? assistantIcons[assistant] : Plug2Icon;
  const assistantOptions = [
    { value: "all", label: gt("All"), Icon: Plug2Icon },
    ...assistants.map((value) => ({
      value,
      label: assistantName[value],
      Icon: assistantIcons[value],
    })),
  ];
  const refreshing = list.isPending || (hasManifest && manifest.isPending);
  return (
    <div className="@container/library flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-gutter-both shrink-0 overflow-hidden">
        <WorkspacePageContainer width="expanded" className="pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 basis-full items-center gap-2 @2xl/library:basis-0 @2xl/library:flex-1">
              <div className="min-w-0 flex-1">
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
                      <WorkspaceIconButton
                        variant="ghost"
                        size="icon-xs"
                        label={gt("Clear search")}
                        onClick={clearSearch}
                      >
                        <XIcon />
                      </WorkspaceIconButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>
              </div>
              <div className="min-w-0 max-w-[45%] @2xl/library:max-w-56">{projectPicker}</div>
            </div>
            <div className="min-w-0 max-w-full">
              <Select
                items={options}
                value={active}
                onValueChange={(value) => {
                  if (value) chooseSection(value);
                }}
              >
                <SelectTrigger aria-label={gt("Library sections")} className="min-w-0 max-w-full">
                  <HeadingIcon aria-hidden />
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false}>
                  {options.map(({ value, label, count: n, Icon }) => (
                    <SelectItem key={value} value={value}>
                      <span className="flex items-center gap-2">
                        <Icon aria-hidden />
                        {label}
                        <span className="ms-auto ps-3 text-xs tabular-nums text-muted-foreground">
                          {n}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
            <div className="min-w-0">
              <Select
                items={assistantOptions}
                value={assistant ?? "all"}
                onValueChange={(value) => {
                  if (!value) return;
                  resetScroll();
                  setAssistant(assistants.find((a) => a === value) ?? null);
                }}
              >
                <SelectTrigger aria-label={gt("Assistant")} className="min-w-0">
                  <AssistantIcon aria-hidden />
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false}>
                  {assistantOptions.map(({ value, label, Icon }) => (
                    <SelectItem key={value} value={value}>
                      <span className="flex items-center gap-2">
                        <Icon aria-hidden />
                        {label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
            <WorkspaceIconButton
              size="icon"
              variant="outline"
              label={gt("Refresh")}
              disabled={refreshing}
              onClick={refresh}
            >
              <RefreshIcon size="md" refreshing={refreshing} />
            </WorkspaceIconButton>
          </div>
        </WorkspacePageContainer>
      </div>
      <div
        ref={mountResults}
        className="scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <WorkspacePageContainer width="expanded" className="pt-4">
          <section className="space-y-0.5">
            <WorkspaceListHeading
              icon={HeadingIcon}
              label={currentLabel}
              count={count}
              announceCount
            />
            {(manifest.error || catalog.invalidManifest || list.data.truncated) && (
              <p
                role="status"
                className="rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-sm text-warning-foreground"
              >
                {manifest.error ??
                  (catalog.invalidManifest
                    ? gt("The skill manifest could not be read. Showing indexed files.")
                    : gt("The project index is incomplete."))}
              </p>
            )}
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
                  (!assistant || a === assistant) && item.editions.some((e) => e.assistant === a),
              );
              const Icon = sectionIcons[item.section];
              return (
                <div
                  key={item.section + "/" + item.title}
                  className="flex items-center gap-2 rounded-md px-3 focus-within:bg-accent/50 hover:bg-accent/50"
                >
                  <Link
                    to="/ai-config"
                    search={{ project: key, file: item.first.path }}
                    data-file={item.first.path}
                    onClick={(event) => {
                      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                        libraryScroll.current = results.current?.scrollTop ?? 0;
                        returnToFile.current = item.first.path;
                      }
                    }}
                    className="flex min-w-0 flex-1 items-start gap-2 rounded-md py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-muted" />
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className="truncate text-sm">{title}</span>
                        {active === "all" && (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {labels[item.section]}
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "line-clamp-2 wrap-anywhere text-xs leading-4 text-muted-foreground @xl/library:line-clamp-1",
                          !item.first.description && "font-mono",
                        )}
                      >
                        {item.first.description || item.first.path}
                      </span>
                    </span>
                    {providers.length > 0 && (
                      <span className="flex shrink-0 items-center gap-2 self-center text-xs text-muted-foreground">
                        {providers.map((a) => {
                          const ProviderIcon = assistantIcons[a];
                          return (
                            <span key={a} className="inline-flex items-center gap-1">
                              <ProviderIcon aria-hidden className="size-3" />
                              <span className="sr-only @2xl/library:not-sr-only">
                                {assistantName[a]}
                              </span>
                            </span>
                          );
                        })}
                      </span>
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
              <article key={entry.id} className="flex items-start gap-2 px-3 py-2.5">
                <ExternalLinkIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-muted" />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm">{entry.id}</h3>
                  <p className="text-xs leading-4 text-muted-foreground">{entry.reason}</p>
                </div>
                {/^https?:\/\//iu.test(entry.source) && (
                  <a
                    className="max-w-[35%] self-center truncate text-xs text-secondary-label hover:underline"
                    target="_blank"
                    rel="noreferrer"
                    href={entry.source}
                  >
                    {entry.source_label}
                  </a>
                )}
              </article>
            ))}
          </section>
        </WorkspacePageContainer>
      </div>
    </div>
  );
}
