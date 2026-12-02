export { attachPetMotion } from "./petMotionDom.ts";
export {
  playPetMotion,
  drawnPetPose,
  petState,
  firstPetFrame,
  type PetFrame,
  type PetMotionState,
} from "./petMotion.ts";
import { petGalleryData } from "./petGalleryData.ts";
import { threadRuntimeIsActive, type EnvironmentThreadShell } from "./state/models.ts";
import { effectiveSnoozed } from "./state/threadSettled.ts";
import { isThreadWorking } from "./state/threadInbox.ts";
import { msg } from "gt-i18n";
import {
  DEFAULT_PET_PREFERENCES,
  MAX_CUSTOM_PETS,
  MAX_PET_THREADS,
  type PetThreads,
  MAX_PET_NAME_LENGTH,
  PET_GRID_SIZE,
  type PetCharacter,
  type PetPreferences,
} from "@fieldpane/contracts/settings";

export const PET_COLORS = [
  ["transparent", msg("Eraser")],
  ["#263248", msg("Ink")],
  ["#fff4d6", msg("Cream")],
  ["#85ce69", msg("Leaf green")],
  ["#488263", msg("Forest green")],
  ["#f3bb64", msg("Gold")],
  ["#e67c50", msg("Tangerine")],
  ["#a95050", msg("Rust")],
  ["#f49ea6", msg("Rose")],
  ["#c59ce6", msg("Lilac")],
  ["#7664a8", msg("Violet")],
  ["#76c5de", msg("Sky blue")],
  ["#477da3", msg("Ocean blue")],
  ["#85939c", msg("Slate")],
  ["#a37456", msg("Chestnut")],
  ["#513e40", msg("Umber")],
] as const;

export interface StarterPet {
  id: string;
  name: string;
  rows: number;
  imageUrl?: string;
  creator?: string;
}
const catalog = petGalleryData.map(([slug, name, creator, path]): StarterPet => ({
  id: "gallery-" + slug,
  name,
  creator,
  rows: 9,
  imageUrl: "https://assets.codex-pet.org/" + path,
}));
const catalogById = new Map(catalog.map((p) => [p.id, p]));
export const STARTER_PETS: readonly StarterPet[] = [
  { id: "luna-and-spike", name: "Luna & Spike", rows: 11 },
  { id: "as", name: "ΑΣ", rows: 11 },
  ...["mochi-bear", "bucket-axolotl", "nimbus", "corgi"].map((slug) =>
    catalogById.get("gallery-" + slug)!,
  ),
];
export function findLibraryPet(id: string) {
  return catalogById.get(id) ?? STARTER_PETS.find((p) => p.id === id);
}

export function visiblePets(prefs: PetPreferences, search: string): DisplayPet[] {
  const query = search.trim().toLowerCase();
  const chosen = selectedPet(prefs);
  if (!query)
    return [
      ...STARTER_PETS,
      ...("rows" in chosen && !STARTER_PETS.includes(chosen) ? [chosen] : []),
      ...prefs.characters,
    ];
  return [...prefs.characters, ...STARTER_PETS.filter((p) => !p.imageUrl), ...catalog]
    .filter((p) =>
      [p.name, p.id, "creator" in p ? p.creator : ""].join(" ").toLowerCase().includes(query),
    )
    .slice(0, 12);
}
export type DisplayPet = StarterPet | PetCharacter;
export type PetActivity = keyof typeof PET_ACTIVITY;

export const BLANK_PET = "0".repeat(PET_GRID_SIZE ** 2);

export function selectedPet(prefs: PetPreferences): DisplayPet {
  return (
    findLibraryPet(prefs.selectedId) ??
    prefs.characters.find((pet) => pet.id === prefs.selectedId) ??
    STARTER_PETS.find((pet) => pet.id === DEFAULT_PET_PREFERENCES.selectedId)!
  );
}

export function paintPixel(pixels: string, index: number, ink: number) {
  if (index < 0 || index >= pixels.length || pixels[index] === ink.toString(16)) return pixels;
  return pixels.slice(0, index) + ink.toString(16) + pixels.slice(index + 1);
}

export function petPaths(pixels: string) {
  const paths = PET_COLORS.map(() => "");
  for (let index = 0; index < pixels.length; index++) {
    const color = parseInt(pixels[index]!, 16);
    if (color > 0)
      paths[color] += `M${index % PET_GRID_SIZE} ${Math.floor(index / PET_GRID_SIZE)}h1v1h-1z`;
  }
  return paths.flatMap((d, color) => (d ? [{ d, fill: PET_COLORS[color]![0] }] : []));
}

export function savePet(
  prefs: PetPreferences,
  draft: PetCharacter,
  creating: boolean,
): PetPreferences {
  const { id, name, pixels } = draft;
  const trimmed = name.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_PET_NAME_LENGTH ||
    !/^[0-9a-f]{144}$/.test(pixels) ||
    pixels === BLANK_PET
  )
    return prefs;
  const exists = prefs.characters.some((pet) => pet.id === id);
  if (!creating) {
    if (!exists) return prefs;
    return {
      enabled: true,
      selectedId: id,
      characters: prefs.characters.map((pet) =>
        pet.id === id ? { id, name: trimmed, pixels } : pet,
      ),
    };
  }
  if (exists || prefs.characters.length >= MAX_CUSTOM_PETS) return prefs;
  const pet = { id, name: trimmed, pixels };
  return { enabled: true, selectedId: pet.id, characters: [...prefs.characters, pet] };
}

export function removePet(prefs: PetPreferences, id: string): PetPreferences {
  return {
    ...prefs,
    selectedId: prefs.selectedId === id ? DEFAULT_PET_PREFERENCES.selectedId : prefs.selectedId,
    characters: prefs.characters.filter((pet) => pet.id !== id),
  };
}

export function petActivity(thread: {
  connected: boolean;
  needsInput: boolean;
  working: boolean;
  runStatus?: string | undefined;
}) {
  if (!thread.connected) return "offline";
  if (thread.needsInput) return "attention";
  if (thread.working) return "working";
  if (thread.runStatus === "failed") return "failed";
  return thread.runStatus === "completed" ? "done" : "idle";
}

export const PET_ACTIVITY = {
  offline: { mark: "·", label: msg("Offline") },
  attention: { mark: "!", label: msg("Needs your input") },
  working: { mark: "•••", label: msg("Working") },
  failed: { mark: "!", label: msg("Failed") },
  done: { mark: "✓", label: msg("Finished") },
  idle: { mark: "·", label: msg("Ready") },
} as const;

export function otherActivePetThreads(
  threads: readonly EnvironmentThreadShell[],
  environmentId: string,
  currentThreadId: string,
) {
  return threads
    .flatMap((thread) => {
      if (
        thread.environmentId !== environmentId ||
        thread.id === currentThreadId ||
        thread.archivedAt ||
        thread.deletedAt
      )
        return [];
      const needsInput = thread.hasPendingApprovals || thread.hasPendingUserInput;
      if (!needsInput && !threadRuntimeIsActive(thread.runtime)) return [];
      return [
        {
          id: thread.id,
          title: thread.title,
          needsInput,
          updatedAt: thread.updatedAt,
          activity: needsInput ? ("attention" as const) : ("working" as const),
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.needsInput) - Number(a.needsInput) || b.updatedAt.localeCompare(a.updatedAt),
    )
    .slice(0, 2);
}

export function desktopPetThreads(
  threads: readonly EnvironmentThreadShell[],
  environments: ReadonlyMap<string, string>,
  now: string,
): PetThreads {
  const priority = { attention: 0, failed: 1, done: 2, working: 3 };
  return threads
    .flatMap((thread) => {
      const environment = environments.get(thread.environmentId);
      if (
        environment === undefined ||
        thread.archivedAt ||
        thread.deletedAt ||
        effectiveSnoozed(thread, { now })
      )
        return [];
      const run = thread.latestRun;
      const unread =
        run?.completedAt &&
        thread.lastVisitedAt !== undefined &&
        (!thread.lastVisitedAt || Date.parse(run.completedAt) > Date.parse(thread.lastVisitedAt));
      let activity: PetThreads[number]["activity"];
      if (
        thread.hasPendingApprovals ||
        thread.hasPendingUserInput ||
        thread.pendingSubagentRequest ||
        (thread.interactionMode === "plan" &&
          thread.hasActionableProposedPlan &&
          !isThreadWorking(thread))
      )
        activity = "attention";
      else if (unread && run.status === "failed") activity = "failed";
      else if (threadRuntimeIsActive(thread.runtime)) activity = "working";
      else if (unread && run.status === "completed") activity = "done";
      else return [];
      return [
        {
          environmentId: thread.environmentId,
          threadId: thread.id,
          title: thread.title.slice(0, 160),
          environment: environment.slice(0, 80),
          activity,
          updatedAt: thread.updatedAt,
        },
      ];
    })
    .sort(
      (a, b) =>
        priority[a.activity] - priority[b.activity] ||
        b.updatedAt.localeCompare(a.updatedAt) ||
        a.threadId.localeCompare(b.threadId),
    )
    .slice(0, MAX_PET_THREADS)
    .map(({ updatedAt: _, ...card }) => card);
}
