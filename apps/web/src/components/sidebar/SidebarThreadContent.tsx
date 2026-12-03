import { useLocation, useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  ActivityIcon,
  BookOpenIcon,
  CalendarClockIcon,
  ChartNoAxesColumnIcon,
  FolderClosedIcon,
  HouseIcon,
  PlugIcon,
  SettingsIcon,
  WorkflowIcon,
} from "lucide-react";
import { type ComponentProps, useState } from "react";

import { updateClientSettings } from "../../hooks/useSettings";
import { useIssuesSupported, usePullRequestsSupported } from "../../state/environments";
import { IssueGlyph } from "../issue/issuePresentation";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SidebarContent, SidebarMenuButton, SidebarMenuItem, useSidebar } from "../ui/sidebar";
import { Tooltip, TooltipPopup, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { UsageSidebarSummary } from "../usage/UsageSidebarSummary";
import { useWorkflowEnvironmentIds } from "../workflows/useWorkflowEnvironmentIds";
import { SidebarChromeFooter } from "./SidebarChrome";
import { SidebarUpdatePill } from "./SidebarUpdatePill";

function RailButton({
  label,
  children,
  ...props
}: ComponentProps<typeof SidebarMenuButton> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<SidebarMenuButton size="icon" aria-label={label} {...props} />}>
        {children}
      </TooltipTrigger>
      <TooltipPopup variant="rail">{label}</TooltipPopup>
    </Tooltip>
  );
}

function UsageRailButton({ active }: { active: boolean }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const [open, setOpen] = useState(false);
  const openUsage = () => {
    setOpen(false);
    if (isMobile) setOpenMobile(false);
    void navigate({ to: "/usage" });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <SidebarMenuButton
                  size="icon"
                  type="button"
                  isActive={active || open}
                  className="touch-manipulation"
                />
              }
              aria-label={gt("Usage")}
              aria-current={active ? "page" : undefined}
              onDoubleClick={openUsage}
            />
          }
        >
          <ChartNoAxesColumnIcon aria-hidden />
        </TooltipTrigger>
        {!open && <TooltipPopup variant="rail">{gt("Usage")}</TooltipPopup>}
      </Tooltip>
      <PopoverPopup
        side="right"
        align="end"
        sideOffset={8}
        width="sm"
        padding="none"
        initialFocus={(type) => type === "keyboard"}
      >
        <div className="flex items-center justify-between gap-2 ps-3 pe-1.5 py-1.5">
          <PopoverTitle>{gt("Usage limits")}</PopoverTitle>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt("Open usage")}
            title={gt("Open usage")}
            onClick={openUsage}
          >
            <ChartNoAxesColumnIcon aria-hidden />
          </Button>
        </div>
        <UsageSidebarSummary />
      </PopoverPopup>
    </Popover>
  );
}

function SidebarTools() {
  const gt = useGT();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const { isMobile, setOpenMobile } = useSidebar();
  const workflowsEnabled = useWorkflowEnvironmentIds().length > 0;
  const pullRequestsSupported = usePullRequestsSupported();
  const issuesSupported = useIssuesSupported();
  const tools = [
    {
      to: "/scheduled-tasks",
      label: gt("Scheduled tasks"),
      icon: CalendarClockIcon,
      show: true,
    },
    { to: "/ai-config", label: gt("AI configuration"), icon: BookOpenIcon, show: true },
    { to: "/plugins", label: gt("Plugins"), icon: PlugIcon, show: true },
    { to: "/workflows", label: gt("Workflows"), icon: WorkflowIcon, show: workflowsEnabled },
    {
      to: "/pull-requests",
      label: gt("Pull requests"),
      icon: PullRequestGlyph.pullRequest,
      show: pullRequestsSupported,
    },
    {
      to: "/issues",
      label: gt("Issues", { $context: "sidebar link to the list of issues" }),
      icon: IssueGlyph.issue,
      show: issuesSupported,
    },
  ] as const;

  return tools
    .filter((tool) => tool.show)
    .map(({ to, label, icon: Icon }) => (
      <RailButton
        key={to}
        label={label}
        type="button"
        isActive={pathname === to}
        aria-current={pathname === to ? "page" : undefined}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          if (to === "/pull-requests") {
            void navigate({ to, search: readPullRequestListPreferences() });
          } else if (to === "/issues") {
            void navigate({ to, search: readIssueListPreferences() });
          } else {
            void navigate({ to });
          }
        }}
      >
        <Icon aria-hidden />
      </RailButton>
    ));
}

export function SidebarThreadContent({
  groupedByProject,
  homeActive,
  onHome,
  ...content
}: ComponentProps<typeof SidebarContent> & {
  groupedByProject: boolean;
  homeActive: boolean;
  onHome: () => void;
}) {
  const gt = useGT();
  const { isMobile, open, setOpen, setOpenMobile } = useSidebar();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const iconOnly = !isMobile && !open;
  const views = [
    { label: gt("Projects view"), icon: FolderClosedIcon, grouped: true },
    { label: gt("Activity view"), icon: ActivityIcon, grouped: false },
  ];

  return (
    <div className="flex min-h-0 flex-1">
      <TooltipProvider delay={250} timeout={400}>
        <div
          data-slot="sidebar-icon-rail"
          className="flex min-h-0 w-(--sidebar-width-icon) shrink-0 flex-col items-center border-e border-sidebar-border py-2"
        >
          <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&>*]:shrink-0 pointer-coarse:gap-2">
            <RailButton
              label={gt("Fieldpane home")}
              type="button"
              aria-current={homeActive ? "page" : undefined}
              isActive={homeActive}
              onClick={onHome}
            >
              <HouseIcon aria-hidden />
            </RailButton>
            {views.map(({ label, icon: Icon, grouped }) => (
              <RailButton
                key={grouped ? "projects" : "activity"}
                label={label}
                type="button"
                aria-pressed={groupedByProject === grouped}
                isActive={groupedByProject === grouped}
                onClick={() => {
                  if (iconOnly) setOpen(true);
                  if (groupedByProject !== grouped) {
                    void updateClientSettings({ boringSidebarEnabled: grouped });
                  }
                }}
              >
                <Icon aria-hidden />
              </RailButton>
            ))}
            <div aria-hidden className="my-1 h-px w-5 bg-sidebar-border" />
            <SidebarTools />
          </div>
          <ul className="mt-2 flex w-full shrink-0 flex-col items-center gap-1 border-t border-sidebar-border pt-2 pointer-coarse:gap-2">
            <SidebarUpdatePill />
            <SidebarMenuItem>
              <UsageRailButton key={pathname} active={pathname === "/usage"} />
            </SidebarMenuItem>
            <SidebarMenuItem>
              <RailButton
                label={gt("Settings")}
                type="button"
                isActive={pathname === "/settings" || pathname.startsWith("/settings/")}
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                  void navigate({ to: "/settings" });
                }}
              >
                <SettingsIcon aria-hidden />
              </RailButton>
            </SidebarMenuItem>
          </ul>
        </div>
      </TooltipProvider>
      <div
        inert={iconOnly}
        className="flex min-h-0 min-w-0 flex-1 flex-col group-data-[collapsible=icon]:invisible group-data-[collapsible=icon]:opacity-0 @max-[16rem]/sidebar:group-data-[collapsible=icon]:duration-0! [[data-panel-animations=true]_&]:transition-[opacity,visibility] [[data-panel-animations=true]_&]:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:ease-out"
      >
        <SidebarContent {...content} />
        <SidebarChromeFooter />
      </div>
    </div>
  );
}
