import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ActivityIcon, FolderClosedIcon, HouseIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { updateClientSettings } from "../../hooks/useSettings";
import { SidebarContent, SidebarMenuButton, useSidebar } from "../ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

export function SidebarThreadContent({
  groupedByProject,
  ...content
}: ComponentProps<typeof SidebarContent> & { groupedByProject: boolean }) {
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebar();
  const views = [
    { label: gt("Projects view"), icon: FolderClosedIcon, grouped: true },
    { label: gt("Activity view"), icon: ActivityIcon, grouped: false },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col @[16rem]/sidebar:flex-row">
      <div className="flex shrink-0 items-center gap-1 px-2 py-1 @[16rem]/sidebar:my-2 @[16rem]/sidebar:flex-col @[16rem]/sidebar:border-e @[16rem]/sidebar:border-sidebar-border @[16rem]/sidebar:px-1.5 @[16rem]/sidebar:py-0 pointer-coarse:gap-3">
        <Tooltip>
          <TooltipTrigger
            render={
              <SidebarMenuButton
                size="icon"
                aria-label={gt("Fieldpane home")}
                render={<Link to="/" />}
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                }}
              />
            }
          >
            <HouseIcon aria-hidden />
          </TooltipTrigger>
          <TooltipPopup side="right">{gt("Fieldpane home")}</TooltipPopup>
        </Tooltip>
        {views.map(({ label, icon: Icon, grouped }) => (
          <Tooltip key={grouped ? "projects" : "activity"}>
            <TooltipTrigger
              render={
                <SidebarMenuButton
                  type="button"
                  size="icon"
                  aria-label={label}
                  aria-pressed={groupedByProject === grouped}
                  isActive={groupedByProject === grouped}
                  onClick={() => {
                    if (groupedByProject !== grouped) {
                      void updateClientSettings({ boringSidebarEnabled: grouped });
                    }
                  }}
                />
              }
            >
              <Icon aria-hidden />
            </TooltipTrigger>
            <TooltipPopup side="right">{label}</TooltipPopup>
          </Tooltip>
        ))}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <SidebarContent {...content} />
      </div>
    </div>
  );
}
