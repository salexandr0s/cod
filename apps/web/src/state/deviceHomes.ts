import { enabledEnvironmentIds } from "@fieldpane/client-runtime/state/connections";
import {
  AuthFilesystemReadScope,
  resolveEnvironmentMachineKind,
  type EnvironmentId,
} from "@fieldpane/contracts";
import { useAtomValue } from "@effect/atom-react";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";

import { environmentCatalog } from "../connection/catalog";
import { environmentPresentations } from "./presentation";
import { filesystemEnvironment } from "./filesystem";
import { environmentSession, sessionHasScope } from "./session";

export const environmentHomeDirectoryAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const env = get(environmentPresentations.presentationAtom(environmentId));
    if (env?.serverConfig?.homeDirectory) return env.serverConfig.homeDirectory;
    if (!env) return null;
    if (env.connection.phase !== "connected" || !env.serverConfig) {
      return Option.getOrNull(get.self<string | null>());
    }
    if (
      !sessionHasScope(
        get(environmentSession.sessionStateAtom(environmentId)),
        AuthFilesystemReadScope,
      )
    )
      return null;
    // The old picker returns the expanded parent even with no matches. A prefix avoids
    // transferring the rest of the home directory just to learn its path.
    const listing = get(
      filesystemEnvironment.browse({ environmentId, input: { partialPath: "~/.fieldpane" } }),
    );
    return AsyncResult.getOrElse(listing, () => null)?.parentPath ?? null;
  }),
);

const deviceHomesAtom = Atom.make((get) => {
  const catalog = get(environmentCatalog.catalogValueAtom);
  return Array.from(enabledEnvironmentIds(catalog), (environmentId) => {
    const env = get(environmentPresentations.presentationAtom(environmentId));
    return {
      environmentId,
      label: catalog.entries.get(environmentId)!.target.label,
      machine: resolveEnvironmentMachineKind(env?.serverConfig ?? null),
      connected: env?.connection.phase === "connected",
      workspaceRoot: get(environmentHomeDirectoryAtom(environmentId)),
    };
  });
});

export type SidebarDeviceHome = Atom.Type<typeof deviceHomesAtom>[number];
const noDeviceHomes = Atom.make<ReadonlyArray<SidebarDeviceHome>>([]);

export function useSidebarDeviceHomes(enabled: boolean) {
  return useAtomValue(enabled ? deviceHomesAtom : noDeviceHomes);
}
