import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { workspaceAreaProps } from "../lib/workspaceFocus";
import { registerCommands } from "../shortcuts/dispatcher";
import { isElectron } from "../env";
import { useNavigateToMainApp } from "./sidebar/mainAppLocation";
import { WorkspaceIconButton } from "./WorkspaceIconButton";
import { SidebarInset } from "./ui/sidebar";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

export function WorkspaceToolPage({
  title,
  children,
  onClose,
  closeDisabled,
}: {
  title: ReactNode;
  children: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean | undefined;
}) {
  const gt = useGT();
  const headingId = useId();
  const back = useNavigateToMainApp();
  const close = onClose ?? back;
  return (
    <SidebarInset
      {...workspaceAreaProps("workspace-tool", 1)}
      className="h-dvh min-h-0 overflow-hidden"
      aria-labelledby={headingId}
      ref={(node) => {
        if (!node) return;
        return registerCommands(
          {},
          {
            observe(event, consumed) {
              if (
                consumed ||
                closeDisabled ||
                event.key !== "Escape" ||
                event.repeat ||
                event.isComposing
              )
                return;
              if (
                event.target instanceof Element &&
                event.target.closest(
                  '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-popup-open]',
                )
              )
                return;
              event.preventDefault();
              close();
            },
          },
        );
      }}
    >
      <WorkspacePageHeader electron={isElectron}>
        <h1 id={headingId} className="min-w-0 flex-1 truncate text-sm font-medium">
          {title}
        </h1>
        <WorkspaceIconButton
          className="[-webkit-app-region:no-drag]"
          label={gt("Close")}
          onClick={close}
          disabled={closeDisabled}
        >
          <XIcon aria-hidden />
        </WorkspaceIconButton>
      </WorkspacePageHeader>
      {children}
    </SidebarInset>
  );
}
