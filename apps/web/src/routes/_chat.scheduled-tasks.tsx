import { createFileRoute } from "@tanstack/react-router";

import { ScheduledTasksSettings } from "../components/settings/ScheduledTasksSettings";
import { validateScheduledTasksSearch } from "../components/settings/scheduledTasksSettings.logic";
import { SettingsScopeProvider } from "../components/settings/SettingsScopeContext";
import { validateSettingsScopeSearch } from "../components/settings/settingsScope";

export const Route = createFileRoute("/_chat/scheduled-tasks")({
  validateSearch: (raw: Record<string, unknown>) => ({
    ...validateSettingsScopeSearch(raw),
    ...validateScheduledTasksSearch(raw),
    ...(raw.view === "new" || raw.view === "deliveries" ? ({ view: raw.view } as const) : {}),
  }),
  component: ScheduledTasksPage,
});

function ScheduledTasksPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SettingsScopeProvider search={search} onChange={(scope) => void navigate({ search: scope })}>
      <ScheduledTasksSettings
        key={JSON.stringify([
          search.machine,
          search.project,
          search.checkout,
          search.environmentId,
          search.taskId,
          search.view,
        ])}
        {...search}
        workspace
      />
    </SettingsScopeProvider>
  );
}
