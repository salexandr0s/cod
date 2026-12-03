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
  WorkflowIcon,
} from "lucide-react";
import type { ComponentProps } from "react";

import { updateClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { useIssuesSupported, usePullRequestsSupported } from "../../state/environments";
import { IssueGlyph } from "../issue/issuePresentation";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { SidebarContent, SidebarMenuButton, useSidebar } from "../ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { useWorkflowEnvironmentIds } from "../workflows/useWorkflowEnvironmentIds";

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
      <TooltipPopup side="right">{label}</TooltipPopup>
    </Tooltip>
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
      to: "/settings/scheduled-tasks",
      label: gt("Scheduled tasks"),
      icon: CalendarClockIcon,
      show: true,
    },
    { to: "/usage", label: gt("Usage"), icon: ChartNoAxesColumnIcon, show: true },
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
  const { isMobile, open, setOpen } = useSidebar();
  const iconOnly = !isMobile && !open;
  const views = [
    { label: gt("Projects view"), icon: FolderClosedIcon, grouped: true },
    { label: gt("Activity view"), icon: ActivityIcon, grouped: false },
  ];

  return (
    <div className={cn("flex min-h-0 flex-1", !iconOnly && "@max-[16rem]/sidebar:flex-col")}>
      <div
        className={cn(
          "my-2 flex min-h-0 w-(--sidebar-width-icon) shrink-0 flex-col items-center gap-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&>*]:shrink-0 pointer-coarse:gap-3",
          !iconOnly &&
            "border-e border-sidebar-border @max-[16rem]/sidebar:my-0 @max-[16rem]/sidebar:max-h-[45%] @max-[16rem]/sidebar:w-auto @max-[16rem]/sidebar:flex-row @max-[16rem]/sidebar:flex-wrap @max-[16rem]/sidebar:border-0 @max-[16rem]/sidebar:px-2 @max-[16rem]/sidebar:py-1",
        )}
      >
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
        <div
          aria-hidden
          className={cn(
            "my-1 h-px w-5 bg-sidebar-border",
            !iconOnly && "@max-[16rem]/sidebar:hidden",
          )}
        />
        <SidebarTools />
      </div>
      <div
        inert={iconOnly}
        className="flex min-h-0 min-w-0 flex-1 flex-col group-data-[collapsible=icon]:invisible group-data-[collapsible=icon]:opacity-0 @max-[16rem]/sidebar:group-data-[collapsible=icon]:duration-0! [[data-panel-animations=true]_&]:transition-[opacity,visibility] [[data-panel-animations=true]_&]:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:ease-out"
      >
        <SidebarContent {...content} />
      </div>
    </div>
  );
}
