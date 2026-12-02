import { scopeThreadRef } from "@fieldpane/client-runtime/environment";
import { squashAtomCommandFailure } from "@fieldpane/client-runtime/state/runtime";
import { resolveProjectSettings } from "@fieldpane/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@fieldpane/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import { useScratchProject } from "../../hooks/useScratchProject";
import { newMessageId, newThreadId } from "../../lib/utils";
import { resolveProjectDefaultProviderModelSelection } from "../../providerInstances";
import { readEnvironment, readEnvironmentProviders } from "../../state/environments";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";

export function useStartPetChat() {
  const { scratchEnvironmentId, openScratchProject } = useScratchProject();
  const start = useOrchestrationCommand(threadEnvironment.startTurn);
  const navigate = useNavigate();
  return async (prompt: string) => {
    const environmentId = scratchEnvironmentId(null);
    const config = environmentId && readEnvironment(environmentId)?.serverConfig;
    const project = environmentId && config ? await openScratchProject(environmentId) : null;
    const fallback = () => navigate({ href: "/new?" + new URLSearchParams({ prompt }) });
    if (!environmentId || !config || !project) return fallback();
    const providers = readEnvironmentProviders(environmentId) ?? [];
    const settings = resolveProjectSettings(config.settings, project.id, project).settings;
    const { selection } = resolveNewThreadModelSelection({
      defaultSelection:
        settings.defaultModelSelection ??
        resolveProjectDefaultProviderModelSelection(providers, config.settings, project.id),
      fallbackSelection: config.settings.fallbackModelSelection ?? null,
      settings: config.settings,
      providers: providers,
      projectId: project.id,
      now: Date.now(),
    });
    if (!selection) return fallback();
    const threadId = newThreadId(),
      createdAt = new Date().toISOString();
    const options = {
      modelSelection: selection,
      runtimeMode: settings.defaultRuntimeMode,
      interactionMode: "default" as const,
      createdAt,
    };
    const result = await start({
      environmentId,
      input: {
        threadId,
        message: { messageId: newMessageId(), role: "user", text: prompt, attachments: [] },
        ...options,
        bootstrap: {
          createThread: {
            ...options,
            projectId: project.id,
            title: prompt.replace(/\s+/g, " ").slice(0, 100),
            branch: null,
            worktreePath: null,
          },
        },
      },
    });
    if (result._tag === "Failure") throw squashAtomCommandFailure(result);
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(environmentId, threadId)),
    });
  };
}
