import type { EnvironmentId, ThreadId } from "@fieldpane/contracts";
import { useVisibleThreadShells } from "../../state/entities";
import { otherActivePetThreads, PET_ACTIVITY, selectedPet } from "@fieldpane/client-runtime/pets";
import { useEffect, useState } from "react";
import { useGT, useMessages } from "gt-react";
import { useClientSettings } from "../../hooks/useSettings";
import { PetSprite } from "./PetSprite";

type PetThreadLinks = {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  onOpenThread: (threadId: ThreadId, environmentId: EnvironmentId) => void;
};

function OtherActiveThreads({ environmentId, threadId, onOpenThread }: PetThreadLinks) {
  const shells = useVisibleThreadShells();
  const m = useMessages();
  return otherActivePetThreads(shells, environmentId, threadId).map((thread) => (
    <button
      type="button"
      className="pointer-events-auto min-w-0 rounded-2xl border border-border bg-popover px-3 py-1 text-start shadow-sm hover:bg-accent focus-visible:outline-ring"
      key={thread.id}
      onClick={() => onOpenThread(thread.id, environmentId)}
    >
      <span className="block truncate font-medium">{thread.title}</span>
      <span className="text-muted-foreground">{m(PET_ACTIVITY[thread.activity].label)}</span>
    </button>
  ));
}

export function PetDock({
  activity,
  title,
  ...links
}: {
  activity: keyof typeof PET_ACTIVITY;
  title: string;
} & PetThreadLinks) {
  const prefs = useClientSettings((settings) => settings.pets);
  const [expanded, setExpanded] = useState(false);
  const gt = useGT();
  const m = useMessages();
  // oxlint-disable-next-line fieldpane/no-unreasoned-state-sync -- Mirror the visible chat to the separate desktop companion process.
  useEffect(() => {
    if (!prefs.enabled || !window.desktopBridge?.setPetActivity) return;
    const publish = () => {
      if (!document.hidden) void window.desktopBridge?.setPetActivity?.(activity).catch(() => {});
    };
    publish();
    window.addEventListener("focus", publish);
    return () => {
      window.removeEventListener("focus", publish);
      void window.desktopBridge?.setPetActivity?.("idle").catch(() => {});
    };
  }, [activity, prefs.enabled]);
  if (!prefs.enabled) return null;
  const pet = selectedPet(prefs);
  const status = m(PET_ACTIVITY[activity].label);
  return (
    <div className="pointer-events-none flex items-end gap-2 px-3">
      <button
        type="button"
        className="pointer-events-auto relative grid h-14 w-16 cursor-pointer place-items-end justify-center rounded-lg -outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        aria-expanded={expanded}
        aria-label={gt("{name} · {status}", { name: pet.name, status })}
        onClick={() => setExpanded(!expanded)}
      >
        <PetSprite pet={pet} activity={activity} animated />
        <span
          aria-hidden="true"
          className="absolute -end-1 top-0 rounded-full border border-border bg-popover px-1.5 font-mono text-3xs font-bold text-popover-foreground shadow-sm"
        >
          {PET_ACTIVITY[activity].mark}
        </span>
      </button>
      {expanded && (
        <div className="mb-1 grid min-w-0 max-w-64 gap-1 text-xs text-popover-foreground">
          <div className="rounded-2xl border border-border bg-popover px-3 py-1 shadow-sm">
            <p className="truncate font-medium">{title}</p>
            <p className="text-muted-foreground">{status}</p>
          </div>
          {activity !== "offline" && <OtherActiveThreads {...links} />}
        </div>
      )}
    </div>
  );
}
