import { scopedProjectKey, scopeProjectRef } from "@fieldpane/client-runtime/environment";
import { useProjects } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import type { Project } from "~/types";

export const libraryProjectKey = (project: Project) =>
  scopedProjectKey(scopeProjectRef(project.environmentId, project.id));

export function useLibraryProjects() {
  const projects = useProjects().filter((project) => !project.isScratch && !project.archivedAt);
  const { environments } = useEnvironments();
  return projects
    .map((project) => ({
      project,
      value: libraryProjectKey(project),
      label:
        environments.length > 1
          ? `${project.title} · ${environments.find((env) => env.environmentId === project.environmentId)?.label ?? project.environmentId}`
          : project.title,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
