import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, SettingsIcon } from "lucide-react";
import type { EnvironmentMachineKind } from "@fieldpane/contracts";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { T, useGT } from "gt-react";
import { memo } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";

import { useAtomValue } from "@effect/atom-react";
import { useEnvironmentIdentificationMode } from "../../hooks/useSettings";
import { shortcutLabelForCommand } from "../../keybindings";
import {
  navigateHistory,
  useCanNavigateHistory,
  type HistoryDirection,
} from "../../navigationHistory";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { cn } from "../../lib/utils";
import {
  resolveEnvironmentIdentificationPillLabel,
  resolveSidebarStageBackdropVariant,
  SidebarStageBackdrop,
  useEnvironmentStageLabel,
} from "../SidebarStageBackdrop";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "../ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { isSidebarUtilityPage, useNavigateToMainApp } from "./mainAppLocation";
import { SidebarThreadUndoNotice } from "./SidebarThreadUndoNotice";
import { SidebarProviderUpdatePill } from "./SidebarProviderUpdatePill";
import { SidebarUpdateArchitectureWarning, SidebarUpdatePill } from "./SidebarUpdatePill";
import { observeResize } from "~/lib/observeResize";

export const SidebarChromeHeader = memo(function SidebarChromeHeader({
  isElectron,
  environment,
}: {
  isElectron: boolean;
  environment: { label: string; machine: EnvironmentMachineKind } | null;
}) {
  const stageLabel = useEnvironmentStageLabel();
  const environmentIdentificationMode = useEnvironmentIdentificationMode();
  const { open, isMobile } = useSidebar();
  const iconOnly = !isMobile && !open;
  const gt = useGT();
  const backdropVariant = iconOnly
    ? null
    : resolveSidebarStageBackdropVariant(stageLabel, environmentIdentificationMode);
  const pillLabel =
    environmentIdentificationMode === "pill"
      ? resolveEnvironmentIdentificationPillLabel(stageLabel)
      : null;

  return (
    <div
      className={cn(
        "relative flex h-[var(--workspace-topbar-height)] shrink-0 flex-row items-center pr-3 md:min-w-(--workspace-sidebar-titlebar-width) md:pl-(--workspace-titlebar-content-left)",
        isElectron && "drag-region",
      )}
    >
      {backdropVariant ? <SidebarStageBackdrop variant={backdropVariant} /> : null}
      <div className="relative top-[calc(var(--workspace-controls-top)-env(safe-area-inset-top))] z-10 ml-[calc(var(--workspace-controls-left)+1px-env(safe-area-inset-left))] flex shrink-0 items-center md:hidden">
        <SidebarTrigger
          variant={backdropVariant ? "media-navigation" : "ghost"}
          className="relative top-auto translate-y-0"
          aria-label={gt("Toggle main sidebar")}
        />
      </div>
      <div className="relative z-10 min-w-0 flex-1 overflow-clip group-data-[collapsible=icon]:invisible">
        <div className="flex items-center gap-2 md:w-[max(0px,calc(var(--sidebar-width)-var(--workspace-sidebar-titlebar-width)))]">
          {pillLabel ? (
            <div className="ml-1 flex h-7 items-center">
              <Badge data-environment-identification="pill" size="sm" variant="secondary">
                {pillLabel}
              </Badge>
            </div>
          ) : null}
          {environment?.label && (
            <Tooltip>
              <TooltipTrigger
                render={<span />}
                className={cn(
                  "ms-auto me-1 flex h-6 min-w-0 items-center gap-1.5 text-xs [-webkit-app-region:no-drag]",
                  backdropVariant
                    ? "rounded-md bg-black/45 px-1.5 text-white"
                    : "text-sidebar-muted-foreground",
                )}
              >
                <EnvironmentMachineIcon
                  kind={environment.machine}
                  aria-hidden
                  className="size-3.5 shrink-0"
                />
                <span className="truncate">{environment.label}</span>
              </TooltipTrigger>
              <TooltipPopup side="bottom">{environment.label}</TooltipPopup>
            </Tooltip>
          )}
        </div>
      </div>
      {isElectron && (
        <div className="relative z-10 hidden shrink-0 items-center gap-1 md:flex">
          <HistoryNavigationButton direction="back" onBackdrop={backdropVariant !== null} />
          <HistoryNavigationButton direction="forward" onBackdrop={backdropVariant !== null} />
        </div>
      )}
    </div>
  );
});

export function SidebarTitlebarWidthProbe({
  isElectron,
  onWidthChange,
}: {
  isElectron: boolean;
  onWidthChange: (width: number) => void;
}) {
  const observeWidth = (probe: HTMLDivElement) => {
    return observeResize(probe, ([entry]) => {
      if (entry) onWidthChange(entry.borderBoxSize[0]?.inlineSize ?? probe.offsetWidth);
    });
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none invisible fixed top-0 left-0 flex w-max border-r border-transparent pr-3"
      ref={observeWidth}
    >
      <div
        className={cn(
          "ml-[var(--workspace-titlebar-content-left)]",
          isElectron && "w-[calc(2*var(--workspace-titlebar-control-size)+0.25rem)]",
        )}
      />
    </div>
  );
}

function HistoryNavigationButton({
  direction,
  onBackdrop,
}: {
  direction: HistoryDirection;
  onBackdrop: boolean;
}) {
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const enabled = useCanNavigateHistory(direction);
  const gt = useGT();
  const label = direction === "back" ? gt("Go back") : gt("Go forward");
  const shortcutLabel = shortcutLabelForCommand(
    keybindings,
    direction === "back" ? "navigation.back" : "navigation.forward",
  );
  const Icon = direction === "back" ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            className={cn(
              "[-webkit-app-region:no-drag]",
              onBackdrop && "relative top-auto translate-y-0",
            )}
            disabled={!enabled}
            onClick={() => navigateHistory(direction)}
            size="icon-sm"
            variant={onBackdrop ? "media-navigation" : "ghost-muted"}
          />
        }
      >
        <Icon aria-hidden className="size-4" />
      </TooltipTrigger>
      <TooltipPopup side="bottom">
        {label}
        {shortcutLabel ? ` (${shortcutLabel})` : ""}
      </TooltipPopup>
    </Tooltip>
  );
}

const SidebarUtilityMenu = memo(function SidebarUtilityMenu() {
  const navigate = useNavigate();
  const navigateToMainApp = useNavigateToMainApp();
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebar();
  const isOnUtilityPage = useLocation({
    select: (location) => isSidebarUtilityPage(location.pathname),
  });
  const closeMobileSidebar = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };
  const handleSettingsClick = () => {
    closeMobileSidebar();
    void navigate({ to: "/settings" });
  };

  const handleBackClick = () => {
    closeMobileSidebar();
    void navigateToMainApp();
  };

  return (
    <SidebarMenu className="flex-row flex-wrap items-center group-data-[collapsible=icon]:[&>li~li]:hidden">
      <SidebarMenuItem className="@container/utility min-w-9 flex-1 has-[~[data-sidebar-undo]]:flex-none group-data-[collapsible=icon]:min-w-8 group-data-[collapsible=icon]:flex-none">
        <Tooltip>
          <TooltipTrigger
            render={<SidebarMenuButton aria-label={gt("Settings")} onClick={handleSettingsClick} />}
          >
            <SettingsIcon aria-hidden />
            <span className="hidden @[7rem]/utility:inline">{gt("Settings")}</span>
          </TooltipTrigger>
          <TooltipPopup side="top">{gt("Settings")}</TooltipPopup>
        </Tooltip>
      </SidebarMenuItem>
      {isOnUtilityPage ? (
        <SidebarMenuItem className="min-w-0 flex-1">
          <SidebarMenuButton onClick={handleBackClick}>
            <ArrowLeftIcon />
            <span>
              <T>Back</T>
            </span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ) : null}
      <SidebarThreadUndoNotice />
      <SidebarUpdatePill />
    </SidebarMenu>
  );
});

export const SidebarChromeFooter = memo(function SidebarChromeFooter() {
  return (
    <div className="border-t border-sidebar-border/70">
      <SidebarFooter>
        <div className="contents group-data-[collapsible=icon]:hidden">
          <SidebarProviderUpdatePill />
          <SidebarUpdateArchitectureWarning />
        </div>
        <SidebarUtilityMenu />
      </SidebarFooter>
    </div>
  );
});
