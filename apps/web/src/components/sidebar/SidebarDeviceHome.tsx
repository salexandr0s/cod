import { findExistingAddProject } from "@fieldpane/client-runtime/operations/projects";
import { settlePromise, squashAtomCommandFailure } from "@fieldpane/client-runtime/state/runtime";
import { thrownErrorMessage } from "@fieldpane/client-runtime/errors";
import {
  AuthOrchestrationOperateScope,
  ProjectMutationError,
  type ScopedProjectRef,
} from "@fieldpane/contracts";
import * as Schema from "effect/Schema";
import { useGT, useMessages } from "gt-react";
import { SquarePenIcon } from "lucide-react";
import { useState } from "react";

import { newProjectId } from "../../lib/utils";
import { readProjects, waitForProject } from "../../state/entities";
import type { SidebarDeviceHome } from "../../state/deviceHomes";
import { projectEnvironment } from "../../state/projects";
import { useEnvironmentScope } from "../../state/session";
import { useEnvironmentShellHasSnapshot } from "../../state/shell";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

const isProjectMutationError = Schema.is(ProjectMutationError);

export function SidebarDeviceHomeRow({
  device,
  onOpen,
}: {
  device: SidebarDeviceHome;
  onOpen: (ref: ScopedProjectRef) => Promise<unknown>;
}) {
  const gt = useGT();
  const m = useMessages();
  const { environmentId, workspaceRoot } = device;
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const loaded = useEnvironmentShellHasSnapshot(environmentId);
  const [opening, setOpening] = useState(false);
  const create = useOrchestrationCommand(projectEnvironment.create, { reportFailure: false });
  const update = useOrchestrationCommand(projectEnvironment.update, { reportFailure: false });
  const findHome = (path: string) =>
    findExistingAddProject({ projects: readProjects(), environmentId, path });

  const openHome = async (path: string) => {
    let project = findHome(path);
    if (!project) {
      const result = await create({
        environmentId,
        input: {
          projectId: newProjectId(),
          title: device.label,
          workspaceRoot: path,
        },
      });
      let projectId;
      if (result._tag === "Success") projectId = result.value.id;
      else {
        const error = squashAtomCommandFailure(result);
        // Another client can create the home between our snapshot and the command.
        projectId =
          (isProjectMutationError(error) ? error.conflictingProjectId : undefined) ??
          findHome(path)?.id;
        if (!projectId) throw error;
      }
      project = await waitForProject({ environmentId, projectId });
    }
    if (project.archivedAt) {
      const result = await update({
        environmentId,
        input: { projectId: project.id, archived: false },
      });
      if (result._tag === "Failure") throw squashAtomCommandFailure(result);
    }
    await onOpen({ environmentId, projectId: project.id });
  };

  const open = async () => {
    if (!workspaceRoot || opening) return;
    setOpening(true);
    const result = await settlePromise(() => openHome(workspaceRoot));
    setOpening(false);
    if (result._tag === "Failure") {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt("Failed to open project"),
          description:
            thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt("An error occurred."),
        }),
      );
    }
  };

  return (
    <li className="mt-1 list-none first:mt-0">
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-sidebar-row={`device:${environmentId}`}
              data-sidebar-parent="folders:devices"
              aria-label={gt("New thread in {project}", { project: device.label })}
              aria-description={workspaceRoot ?? undefined}
              disabled={!workspaceRoot || !device.connected || !canOperate || !loaded || opening}
              onClick={open}
              className="group flex h-8 w-full items-center gap-2 rounded-(--control-radius) ps-(--sidebar-row-content-inset) pe-2 text-left text-sm font-medium hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
            />
          }
        >
          <span className="size-3 shrink-0" />
          <EnvironmentMachineIcon kind={device.machine} className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{device.label}</span>
          <SquarePenIcon
            aria-hidden
            className="size-3.5 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100"
          />
        </TooltipTrigger>
        <TooltipPopup side="right">
          {device.connected ? workspaceRoot : gt("Environment unavailable")}
        </TooltipPopup>
      </Tooltip>
    </li>
  );
}
