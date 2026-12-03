import { createFileRoute } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { MonitorIcon } from "lucide-react";
import { isElectron } from "~/env";
import { useEnvironments, usePrimaryEnvironmentId } from "~/state/environments";
import { PluginBrowser } from "~/components/plugins/PluginBrowser";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { Select, SelectItem, SelectPopup, SelectTrigger } from "~/components/ui/select";
import { SidebarInset } from "~/components/ui/sidebar";

export const Route = createFileRoute("/_chat/plugins")({
  validateSearch: (input): { machine?: string } =>
    typeof input.machine === "string" ? { machine: input.machine } : {},
  component: PluginsPage,
});

function PluginsPage() {
  const gt = useGT();
  const { machine } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { environments, isReady } = useEnvironments();
  const primary = usePrimaryEnvironmentId();
  const target =
    environments.find((item) => item.environmentId === (machine ?? primary)) ??
    (machine ? undefined : environments[0]);
  const machinePicker = (
    <div className="w-fit max-w-48 shrink-0">
      <Select
        value={target?.environmentId ?? ""}
        onValueChange={(value) => {
          if (value) void navigate({ search: { machine: value } });
        }}
      >
        <SelectTrigger aria-label={gt("Select machine")}>
          <MonitorIcon aria-hidden className="size-4" />
          {target?.label ?? gt("Select machine")}
        </SelectTrigger>
        <SelectPopup>
          {environments.map((item) => (
            <SelectItem key={item.environmentId} value={item.environmentId}>
              {item.label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  );
  return (
    <SidebarInset aria-label={gt("Plugins")} className="h-dvh min-h-0 overflow-hidden">
      <WorkspacePageHeader electron={isElectron}>
        <WorkspaceBreadcrumb ariaLabel={gt("Plugins")}>
          <WorkspaceBreadcrumbItem current>
            <h1>{gt("Plugins")}</h1>
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>
      </WorkspacePageHeader>
      <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
        <WorkspacePageContainer width="expanded" className="min-h-full gap-4">
          {target ? (
            <PluginBrowser
              key={target.environmentId}
              environmentId={target.environmentId}
              machinePicker={machinePicker}
            />
          ) : (
            isReady && (
              <>
                {machinePicker}
                <p className="text-sm text-muted-foreground">
                  {gt("Connect a machine to manage its plugins.")}
                </p>
              </>
            )
          )}
        </WorkspacePageContainer>
      </div>
    </SidebarInset>
  );
}
