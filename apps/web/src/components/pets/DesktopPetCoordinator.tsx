import { desktopPetThreads } from "@fieldpane/client-runtime/pets";
import type { PetThreads } from "@fieldpane/contracts/settings";
import { useEffect } from "react";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useVisibleThreadShells } from "../../state/entities";
import { useEnvironments } from "../../state/environments";

export function DesktopPetCoordinator() {
  const enabled = useClientSettings((settings) => settings.pets.enabled);
  return enabled ? <PublishThreads /> : null;
}

function PublishThreads() {
  const now = useNowMinute();
  const threads = useVisibleThreadShells();
  const { environments } = useEnvironments();
  const connected = new Map(
    environments
      .filter((env) => env.connection.phase === "connected")
      .map((env) => [env.environmentId, env.label]),
  );
  const payload = JSON.stringify(
    connected.size ? desktopPetThreads(threads, connected, now) : null,
  );
  // oxlint-disable-next-line fieldpane/no-unreasoned-state-sync -- Publish only visible changes to the independent native pet.
  useEffect(() => {
    void window.desktopBridge
      ?.setPetThreads?.(JSON.parse(payload) as PetThreads | null)
      .catch(() => {});
  }, [payload]);
  return null;
}
