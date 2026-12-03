import { ChevronRightIcon } from "lucide-react";
import type { ElementType, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Separator } from "./ui/separator";

export function WorkspaceListHeading({
  id,
  icon: Icon,
  label,
  count,
  announceCount = false,
  action,
  disclosure,
}: {
  id?: string;
  icon?: ElementType<{ className?: string }>;
  label: string;
  count: number | string;
  announceCount?: boolean;
  action?: ReactNode;
  disclosure?: { expanded: boolean; controls: string; toggle: () => void } | undefined;
}) {
  const title = (
    <>
      {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
      <span className="min-w-0 wrap-anywhere">{label}</span>
      <span
        aria-live={announceCount ? "polite" : undefined}
        aria-atomic={announceCount || undefined}
        className="shrink-0 font-normal tabular-nums"
      >
        {count}
      </span>
    </>
  );
  return (
    <div className="flex min-w-0 items-center gap-2 px-3 pb-1 text-xs text-muted-foreground">
      <h2 id={id} className="flex min-w-0 items-center gap-2 font-medium">
        {disclosure ? (
          <button
            type="button"
            aria-expanded={disclosure.expanded}
            aria-controls={disclosure.controls}
            onClick={disclosure.toggle}
            className="flex min-h-7 min-w-0 cursor-pointer items-center gap-2 rounded-sm text-start outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn("size-3.5 shrink-0", disclosure.expanded && "rotate-90")}
            />
            {title}
          </button>
        ) : (
          title
        )}
      </h2>
      <Separator aria-hidden className="min-w-2 flex-1" />
      {action}
    </div>
  );
}
