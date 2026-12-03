import { deadlineStore, toServerClock } from "@fieldpane/client-runtime/clock";
import { scopeProjectRef } from "@fieldpane/client-runtime/environment";
import { resolveProvidersForCwd } from "@fieldpane/client-runtime/providerSkills";
import {
  PROVIDER_WORKSPACE_SNAPSHOT_TTL_MS,
  ProviderInstanceId,
  isProviderWorkspaceSnapshotPending,
} from "@fieldpane/contracts";
import { resolveProjectSettings } from "@fieldpane/shared/projectSettings";
import { workspaceRelativeFilePath } from "@fieldpane/shared/path";
import { useAtomValue } from "@effect/atom-react";
import * as Schema from "effect/Schema";
import { useGT } from "gt-react";
import {
  ArrowRightIcon,
  BoxesIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  FolderGit2Icon,
  InfoIcon,
  RefreshCwIcon,
  ServerIcon,
  SquarePenIcon,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import { useDeadlinePassed } from "~/hooks/useDeadline";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import {
  getDefaultProviderInstanceModel,
  isProviderInstancePickerReady,
  providerInstanceEntriesFor,
} from "~/providerInstances";
import { useConnectedEnvironmentIds } from "~/state/environments";
import { useAtomCommand } from "~/state/use-atom-command";
import { serverEnvironment } from "~/state/server";
import type { Project } from "~/types";
import { useProviderWorkspaceSnapshotRefresh } from "../chat/useProviderWorkspaceSnapshotRefresh";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { findInvocableCatalogSkill, type Assistant, type CatalogItem } from "./catalog";
import { useLibraryProjects } from "./useLibraryProjects";

interface SkillProps {
  item: CatalogItem;
  preferredAssistant: Assistant | null;
}

const LastDestination = Schema.NullOr(
  Schema.Struct({
    projectKey: Schema.String,
    instanceId: ProviderInstanceId,
  }),
);

export function LibrarySkillLauncher({ children }: { children: ReactNode }) {
  const gt = useGT();
  return (
    <Dialog<SkillProps>>
      {({ payload }) => (
        <>
          {children}
          {payload && (
            <DialogPopup>
              <DialogHeader>
                <div className="flex min-w-0 items-center gap-3 pe-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <BoxesIcon aria-hidden className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <DialogDescription>{gt("Use in new thread")}</DialogDescription>
                    <DialogTitle>{payload.item.title}</DialogTitle>
                  </div>
                </div>
              </DialogHeader>
              <SkillDestination {...payload} />
            </DialogPopup>
          )}
        </>
      )}
    </Dialog>
  );
}

export function LibrarySkillTrigger({
  item,
  preferredAssistant,
  compact = false,
}: SkillProps & { compact?: boolean }) {
  const gt = useGT();
  return (
    <DialogTrigger
      payload={{ item, preferredAssistant }}
      aria-label={compact ? gt("Use {skill} in a new thread", { skill: item.title }) : undefined}
      render={<Button size="sm" variant={compact ? "ghost-muted" : "default"} />}
    >
      {!compact && <SquarePenIcon />}
      {compact ? gt("Use", { $context: "verb, launch a skill" }) : gt("Use in new thread")}
      {compact && <ArrowRightIcon />}
    </DialogTrigger>
  );
}

function SkillDestination(props: SkillProps) {
  const gt = useGT();
  const connected = useConnectedEnvironmentIds();
  const choices = useLibraryProjects().filter(({ project }) =>
    connected.includes(project.environmentId),
  );
  const [last, remember] = useLocalStorage(
    "fieldpane:library-skill-destination:v1",
    null,
    LastDestination,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [task, setTask] = useState("");
  const selected =
    choices.find(({ value }) => value === (chosen ?? last?.projectKey)) ??
    (chosen === null && choices.length === 1 ? choices[0] : undefined);
  const taskField = (
    <div className="col-span-full mx-5 mt-1 mb-3 grid gap-2 sm:mx-6">
      <Label htmlFor="skill-task">{gt("Task instructions (optional)")}</Label>
      <Textarea
        id="skill-task"
        placeholder={gt("What should this skill do?")}
        rows={3}
        value={task}
        onChange={(event) => setTask(event.target.value)}
      />
    </div>
  );
  return (
    <div className="grid min-h-0 grid-cols-1 content-start gap-y-3 overflow-y-auto overscroll-contain border-t pt-4 min-[28rem]:grid-cols-2 min-[28rem]:gap-x-3">
      <div className="mx-5 grid min-w-0 content-start gap-1.5 min-[28rem]:me-0 sm:ms-6">
        <Label htmlFor="skill-destination">{gt("Destination project")}</Label>
        <Select items={choices} value={selected?.value ?? null} onValueChange={setChosen}>
          <SelectTrigger
            id="skill-destination"
            disabled={choices.length === 0}
            aria-describedby={selected ? "skill-project-path" : undefined}
          >
            <FolderGit2Icon />
            <SelectValue
              placeholder={choices.length ? gt("Choose project") : gt("No connected projects")}
            />
          </SelectTrigger>
          <SelectPopup>
            {choices.map(({ value, label, project }) => (
              <SelectItem key={value} value={value}>
                <span className="grid gap-0.5">
                  {label}
                  <span className="truncate text-xs text-muted-foreground">
                    {project.workspaceRoot}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
        {selected && (
          <p
            id="skill-project-path"
            className="wrap-anywhere font-mono text-2xs leading-4 text-muted-foreground"
          >
            {selected.project.workspaceRoot}
          </p>
        )}
      </div>
      {selected ? (
        <ProviderSkillChoice
          key={selected.value}
          project={selected.project}
          {...props}
          task={task}
          taskField={taskField}
          lastInstanceId={last?.projectKey === selected.value ? last.instanceId : null}
          onOpened={(instanceId) => remember({ projectKey: selected.value, instanceId })}
        />
      ) : (
        <>
          {taskField}
          <DraftFooter disabled />
        </>
      )}
    </div>
  );
}

function DraftFooter({ disabled, onOpen }: { disabled: boolean; onOpen?: () => void }) {
  const gt = useGT();
  return (
    <div className="sticky bottom-0 z-1 col-span-full bg-popover">
      <DialogFooter>
        <div className="flex items-center justify-end gap-2">
          <DialogClose render={<Button variant="ghost" />}>{gt("Cancel")}</DialogClose>
          <Button disabled={disabled} onClick={onOpen}>
            <SquarePenIcon />
            {gt("Open draft")}
          </Button>
        </div>
      </DialogFooter>
    </div>
  );
}

function ProviderSkillChoice({
  item,
  project,
  preferredAssistant,
  task,
  taskField,
  lastInstanceId,
  onOpened,
}: SkillProps & {
  project: Project;
  task: string;
  taskField: ReactNode;
  lastInstanceId: ProviderInstanceId | null;
  onOpened: (instanceId: ProviderInstanceId) => void;
}) {
  const gt = useGT();
  const newThread = useNewThreadHandler();
  const { environmentId, workspaceRoot } = project;
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId));
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const canCheck = useAtomValue(serverEnvironment.refreshProviders.permissionAtom(environmentId));
  const [picked, setPicked] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState(false);
  const [opening, setOpening] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [failedInstance, setFailedInstance] = useState<string | null>(null);
  const refresh = useAtomCommand(serverEnvironment.refreshProviders);
  const scopedProviders = resolveProvidersForCwd(providers ?? [], workspaceRoot);
  const entries = settings
    ? providerInstanceEntriesFor(scopedProviders, settings, project.id).filter(
        (entry) => entry.driverKind === "codex" || entry.driverKind === "claudeAgent",
      )
    : [];
  const preferredDriver = preferredAssistant === "claude" ? "claudeAgent" : preferredAssistant;
  const readyEntries = entries.filter(isProviderInstancePickerReady);
  const preferred = readyEntries.filter(
    (entry) => !preferredDriver || entry.driverKind === preferredDriver,
  );
  const selected =
    picked === null
      ? (preferred.find((entry) => entry.instanceId === lastInstanceId) ??
        preferred[0] ??
        readyEntries[0] ??
        entries[0])
      : entries.find((entry) => entry.instanceId === picked);
  const alternate =
    readyEntries.find((entry) => entry.driverKind !== selected?.driverKind) ??
    readyEntries.find((entry) => entry.instanceId !== selected?.instanceId);
  const chooseProvider = (value: string | null) => {
    setFailedInstance(null);
    setPicked(value);
    setLaunchError(false);
  };
  const ready = selected && isProviderInstancePickerReady(selected);
  const { scanning } = useProviderWorkspaceSnapshotRefresh({
    environmentId,
    gitCwd: workspaceRoot,
    instanceId: ready && canCheck ? selected.instanceId : undefined,
  });
  const snapshot = selected?.snapshot.workspaceSnapshots?.find(
    (entry) => entry.cwd === workspaceRoot,
  );
  const expiresAt = snapshot
    ? Date.parse(snapshot.checkedAt) +
      PROVIDER_WORKSPACE_SNAPSHOT_TTL_MS -
      toServerClock(environmentId, 0)
    : null;
  const expired = useDeadlinePassed(expiresAt);
  const complete =
    ready &&
    canCheck &&
    failedInstance !== selected.instanceId &&
    snapshot &&
    !isProviderWorkspaceSnapshotPending(snapshot) &&
    !expired;
  const assistant = selected?.driverKind === "claudeAgent" ? "claude" : "codex";
  const skill = complete ? findInvocableCatalogSkill(item, assistant, snapshot.skills) : undefined;
  const recheck = async () => {
    if (!ready || !canCheck || rechecking) return;
    setRechecking(true);
    try {
      const result = await refresh({
        environmentId,
        input: { instanceId: selected.instanceId, cwd: workspaceRoot, fresh: true },
      });
      setFailedInstance(result._tag === "Failure" ? selected.instanceId : null);
    } catch {
      setFailedInstance(selected.instanceId);
    }
    setRechecking(false);
  };
  const defaultSelection =
    settings &&
    resolveProjectSettings(settings, project.id, project).settings.defaultModelSelection;
  const selection =
    selected && defaultSelection?.instanceId === selected.instanceId
      ? defaultSelection
      : selected && {
          instanceId: selected.instanceId,
          model: getDefaultProviderInstanceModel(scopedProviders, selected.instanceId),
        };
  const open = async () => {
    if (!skill || !selection?.model || scanning || rechecking || opening) return;
    const deadline = deadlineStore(expiresAt);
    deadline.refresh();
    if (deadline.getSnapshot()) {
      await recheck();
      return;
    }
    setOpening(true);
    setLaunchError(false);
    try {
      const opened = await newThread(scopeProjectRef(environmentId, project.id), {
        envMode: "local",
        worktreePath: null,
        branch: null,
        targetModelSelection: { ...selection, model: selection.model },
        prompt: `$${skill.name} ${task.trim() ? task : ""}`,
      });
      if (opened) onOpened(selection.instanceId);
      else setLaunchError(true);
    } catch {
      setLaunchError(true);
    }
    setOpening(false);
  };
  const options = entries.map((entry) => ({ value: entry.instanceId, label: entry.displayName }));
  const availabilityLabel = () => {
    if (!settings || !providers) return gt("Loading…");
    if (!selected) return gt("No providers available");
    if (!ready) return gt("Provider unavailable");
    if (!canCheck) return gt("You do not have permission to check skills on this machine.");
    if (scanning || rechecking) return gt("Checking skill availability…");
    if (!complete) return gt("Could not check skill availability.");
    return skill ? gt("Available") : gt("This skill is unavailable in this checkout.");
  };
  const available = !!skill && !rechecking && !scanning;
  const unavailable = !!providers && !!settings && !scanning && !rechecking && !skill;
  const StatusIcon = available ? CheckCircle2Icon : unavailable ? CircleAlertIcon : InfoIcon;
  return (
    <>
      <div className="mx-5 grid min-w-0 content-start gap-1.5 min-[28rem]:ms-0 sm:me-6">
        <Label htmlFor="skill-provider">{gt("Provider")}</Label>
        <Select items={options} value={selected?.instanceId ?? null} onValueChange={chooseProvider}>
          <SelectTrigger id="skill-provider" disabled={!options.length}>
            <ServerIcon />
            <SelectValue placeholder={gt("Choose provider")} />
          </SelectTrigger>
          <SelectPopup>
            {options.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>
      <div
        className={cn(
          "col-span-full mx-5 flex flex-wrap items-start gap-x-2 gap-y-1 rounded-lg border px-3 py-2 sm:mx-6",
          available
            ? "border-success/25 bg-success/5"
            : unavailable
              ? "border-warning/30 bg-warning-surface"
              : "bg-muted/40",
        )}
      >
        <StatusIcon
          aria-hidden
          className={cn(
            "mt-1 size-4 shrink-0",
            available
              ? "text-success-foreground"
              : unavailable
                ? "text-warning-foreground"
                : "text-muted-foreground",
          )}
        />
        <div role="status" className="min-w-0 flex-1 self-center">
          <p className="text-sm font-medium">{availabilityLabel()}</p>
          {available && (
            <p className="mt-0.5 wrap-anywhere font-mono text-xs text-muted-foreground">
              {workspaceRelativeFilePath(skill.path, workspaceRoot) ?? skill.path}
            </p>
          )}
        </div>
        {ready && canCheck && !scanning && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt("Refresh")}
            title={gt("Refresh")}
            disabled={rechecking || opening}
            onClick={() => void recheck()}
          >
            <RefreshCwIcon />
          </Button>
        )}
        {alternate &&
          selected &&
          canCheck &&
          !rechecking &&
          !scanning &&
          (!ready || (complete && !skill)) && (
            <div className="w-full ps-6 pt-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => chooseProvider(alternate.instanceId)}
              >
                {gt("Check {provider}", { provider: alternate.displayName })}
              </Button>
            </div>
          )}
      </div>
      {taskField}
      {launchError && (
        <p role="alert" className="col-span-full mx-5 text-sm text-destructive sm:mx-6">
          {gt("Fieldpane could not open a new thread.")}
        </p>
      )}
      <DraftFooter
        disabled={!skill || !selection?.model || scanning || rechecking || opening}
        onOpen={() => void open()}
      />
    </>
  );
}
