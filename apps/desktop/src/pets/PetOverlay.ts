import * as Effect from "effect/Effect";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- The detached Electron companion owns its process and files outside the main app runtime.
import * as NodeChildProcess from "node:child_process";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- The detached Electron companion owns its process and files outside the main app runtime.
import * as NodeFS from "node:fs";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- The detached Electron companion owns its process and files outside the main app runtime.
import * as NodePath from "node:path";
import { PetThreads } from "@fieldpane/contracts/settings";
import * as Schema from "effect/Schema";
import { app, autoUpdater } from "electron";
import { msg } from "gt-i18n";
import { PET_ACTIVITY, selectedPet, type PetActivity } from "@fieldpane/client-runtime/pets";
import type { ClientSettings } from "@fieldpane/contracts";
import { m } from "../i18n/messages.ts";

const decodePrevious = Schema.decodeSync(
  Schema.fromJsonString(Schema.Struct({ threads: PetThreads })),
);

let settings: ClientSettings | null = null;
let activity: PetActivity = "idle";
let threads: PetThreads = [];
let stale = false;
let previous: string | undefined;
let running = false;
let installed = false;

function publish() {
  const profile = app.getPath("userData");
  const directory = NodePath.join(profile, "pet-companion");
  const statePath = NodePath.join(directory, "state.json");
  if (!settings?.pets.enabled) {
    if (previous !== "") NodeFS.rmSync(statePath, { force: true });
    threads = [];
    stale = false;
    previous = "";
    running = false;
    return;
  }
  if (previous === undefined && NodeFS.existsSync(statePath)) {
    try {
      const previousState = decodePrevious(NodeFS.readFileSync(statePath, "utf8"));
      threads = previousState.threads;
      stale = true;
    } catch {
      /* Older companions saved only the pet. */
    }
  }
  const pet = selectedPet(settings.pets);
  const state = JSON.stringify({
    pet,
    activity: stale ? "idle" : (threads[0]?.activity ?? activity),
    status: m(PET_ACTIVITY[stale ? "idle" : (threads[0]?.activity ?? activity)].label),
    lastSeen: stale ? m(msg("Last seen")) : "",
    threads,
    statuses: Object.fromEntries(
      Object.entries(PET_ACTIVITY).map(([key, value]) => [key, m(value.label)]),
    ),
    compose: m(msg("New chat")),
    voice: m(msg("Dictate a message")),
    tray: m(msg("Chat activity")),
    empty: m(msg("No recent activity")),
    send: m(msg("Send message")),
    back: m(msg("Back")),
    retry: m(msg("Could not open Fieldpane. Try again.")),
    open: m(msg("Open Fieldpane")),
    close: m(msg("Close pet")),
  });
  if (state !== previous) {
    NodeFS.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const temporary = `${statePath}.${process.pid}.tmp`;
    NodeFS.writeFileSync(temporary, state, { mode: 0o600 });
    NodeFS.renameSync(temporary, statePath);
    previous = state;
  }
  if (running) return;
  const args = process.defaultApp ? [app.getAppPath()] : [];
  const hostProfile = process.argv.find((arg) => arg.startsWith("--user-data-dir="));
  const child = NodeChildProcess.spawn(
    process.execPath,
    [...args, "--fieldpane-pet", `--user-data-dir=${directory}`],
    {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: { ...process.env, FIELDPANE_PET_HOST_PROFILE: hostProfile ?? "" },
    },
  );
  running = true;
  child.once("error", (error) => {
    running = false;
    Effect.runSync(Effect.logWarning("Could not launch desktop pet", error.message));
  });
  child.unref();
}

function refresh() {
  try {
    publish();
  } catch (error) {
    Effect.runSync(Effect.logWarning("Could not update desktop pet", error));
  }
}

export function configurePetOverlay(next: ClientSettings | null) {
  if (!installed) {
    installed = true;
    app.on("window-all-closed", clearActivity);
    autoUpdater.once("before-quit-for-update", () => {
      settings = null;
      refresh();
    });
    app.once("will-quit", () => {
      if (running) clearActivity();
    });
  }
  settings = next;
  refresh();
}

export function setPetActivity(next: PetActivity) {
  if (activity === next) return;
  activity = next;
  if (settings?.pets.enabled) refresh();
}

function clearActivity() {
  stale = true;
  activity = "idle";
  if (settings?.pets.enabled) refresh();
}

export function setPetThreads(next: PetThreads | null) {
  if (next === null) return clearActivity();
  stale = false;
  threads = next;
  if (settings?.pets.enabled) refresh();
}
