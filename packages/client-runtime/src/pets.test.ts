import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId, RunId } from "@fieldpane/contracts";
import { presentThreadShell } from "./state/models.ts";
import { v2ThreadShell, v2Now } from "./state/orchestrationV2TestFixtures.ts";
import * as Schema from "effect/Schema";
import {
  ClientSettingsSchema,
  DEFAULT_PET_PREFERENCES,
  MAX_CUSTOM_PETS,
} from "@fieldpane/contracts/settings";
import {
  BLANK_PET,
  desktopPetThreads,
  paintPixel,
  petActivity,
  findLibraryPet,
  visiblePets,
  petPaths,
  removePet,
  savePet,
  selectedPet,
  STARTER_PETS,
} from "./pets.ts";

const decodeSettings = Schema.decodeSync(ClientSettingsSchema);
const sample = { id: "drawing", name: "Drawing", pixels: paintPixel(BLANK_PET, 13, 3) };

describe("pet preferences", () => {
  it("keeps older clients' settings valid and pets opt-in", () => {
    expect(decodeSettings({}).pets).toEqual(DEFAULT_PET_PREFERENCES);
    for (const pet of STARTER_PETS) {
      expect(selectedPet({ ...DEFAULT_PET_PREFERENCES, selectedId: pet.id })).toBe(pet);
    }
  });

  it("keeps the original extended pets and resolves gallery selections after restart", () => {
    expect(findLibraryPet("as")?.rows).toBe(11);
    expect(findLibraryPet("luna-and-spike")?.rows).toBe(11);
    const [match] = visiblePets(DEFAULT_PET_PREFERENCES, "bucket-axolotl");
    expect(match?.id).toBe("gallery-bucket-axolotl");
    expect(selectedPet({ ...DEFAULT_PET_PREFERENCES, selectedId: match!.id })).toBe(match);
    expect(visiblePets(DEFAULT_PET_PREFERENCES, "a").length).toBeLessThanOrEqual(12);
  });

  it("retains a drawing across hiding, selecting a starter, editing and deletion", () => {
    const drawing = paintPixel(BLANK_PET, 13, 3);
    const first = savePet(
      DEFAULT_PET_PREFERENCES,
      { id: "leaf", name: " Leaf ", pixels: drawing },
      true,
    );
    const hidden = { ...first, enabled: false };
    const starter = { ...hidden, enabled: true, selectedId: "gallery-corgi" };
    expect(selectedPet(hidden)).toMatchObject({ name: "Leaf", pixels: drawing });
    expect(selectedPet(starter).name).toBe("Corgi");
    const updated = savePet(
      starter,
      { id: first.selectedId, name: "Sprout", pixels: paintPixel(drawing, 14, 8) },
      false,
    );
    expect(updated.characters).toHaveLength(1);
    expect(selectedPet(updated).name).toBe("Sprout");
    expect(petPaths(updated.characters[0]!.pixels)).toHaveLength(2);
    expect(selectedPet(removePet(updated, first.selectedId))).toEqual(
      selectedPet(DEFAULT_PET_PREFERENCES),
    );
  });

  it("preserves the library when a drawing is invalid or all slots are occupied", () => {
    const prefs = DEFAULT_PET_PREFERENCES;
    for (const [name, pixels] of [
      [" ", sample.pixels],
      ["Empty", BLANK_PET],
      ["Broken", "x"],
    ]) {
      expect(savePet(prefs, { id: "invalid", name: name!, pixels: pixels! }, true)).toBe(prefs);
    }
    const full = Array.from({ length: MAX_CUSTOM_PETS }).reduce<typeof prefs>(
      (value, _, i) => savePet(value, { ...sample, id: `custom-${i}` }, true),
      prefs,
    );
    expect(full.characters).toHaveLength(MAX_CUSTOM_PETS);
    expect(savePet(full, { ...sample, id: "extra" }, true)).toBe(full);
    expect(savePet(full, { ...sample, id: "missing" }, false)).toBe(full);
  });

  it("shows a disconnected or waiting thread ahead of cached run activity", () => {
    const state = { connected: true, needsInput: false, working: false, runStatus: "completed" };
    expect(petActivity(state)).toBe("done");
    expect(petActivity({ ...state, runStatus: undefined })).toBe("idle");
    expect(petActivity({ ...state, runStatus: "failed" })).toBe("failed");
    expect(petActivity({ ...state, working: true })).toBe("working");
    expect(petActivity({ ...state, working: true, needsInput: true })).toBe("attention");
    expect(petActivity({ ...state, connected: false, working: true, needsInput: true })).toBe(
      "offline",
    );
  });
});

describe("desktop pet activity", () => {
  const local = EnvironmentId.make("local"),
    remote = EnvironmentId.make("remote");
  const connected = new Map([
    [local, "Laptop"],
    [remote, "Studio"],
  ]);
  const seed = presentThreadShell(local, {
    ...v2ThreadShell,
    latestRunId: RunId.make("run"),
    latestRunCompletedAt: v2Now,
    status: "completed",
    lastVisitedAt: null,
  });
  const now = "2026-06-20T12:00:00Z";
  const thread = (id: string, patch: Partial<typeof seed> = {}) => ({
    ...seed,
    id: ThreadId.make(id),
    ...patch,
  });
  it("orders attention, unread failures, unread completions, then running work across environments", () => {
    const running = presentThreadShell(local, {
      ...v2ThreadShell,
      status: "running",
      latestRunId: RunId.make("running"),
    });
    const rows = desktopPetThreads(
      [
        thread("d"),
        thread("r", running),
        thread("f", { latestRun: { ...seed.latestRun!, status: "failed" } }),
        thread("a", { hasPendingUserInput: true, environmentId: remote }),
      ],
      connected,
      now,
    );
    expect(rows.map((r) => [r.activity, r.environment])).toEqual([
      ["attention", "Studio"],
      ["failed", "Laptop"],
      ["done", "Laptop"],
      ["working", "Laptop"],
    ]);
  });
  it("excludes read, hidden and disconnected chats and caps a busy tray", () => {
    const { lastVisitedAt: _, ...legacy } = thread("legacy");
    const exclude = [
      thread("read", { lastVisitedAt: now }),
      legacy,
      thread("deleted", { deletedAt: now }),
      thread("archive", { archivedAt: now }),
      thread("snooze", { snoozedUntil: "2032-01-01", snoozedAt: now }),
      thread("offline", { environmentId: EnvironmentId.make("offline") }),
    ];
    expect(desktopPetThreads(exclude, connected, now)).toEqual([]);
    const many = Array.from({ length: 10 }, (_, i) =>
      thread(String(i), { title: "x".repeat(200) }),
    );
    const cards = desktopPetThreads(many, connected, now);
    expect(cards).toHaveLength(5);
    expect(cards[0]?.title).toHaveLength(160);
  });
});
