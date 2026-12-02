// @effect-diagnostics nodeBuiltinImport:off - The standalone companion owns its private files and starts the desktop host.
import * as Effect from "effect/Effect";
import { app, BrowserWindow, ipcMain, Menu, screen, net } from "electron";
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as Schema from "effect/Schema";
import { PetActivitySchema, PetCharacter, PetThreads } from "@fieldpane/contracts/settings";
import { findLibraryPet, petPaths } from "@fieldpane/client-runtime/pets";
import { PROMPT_LINK_MAX_PROMPT_LENGTH } from "@fieldpane/shared/promptLinks";
import { petArtwork } from "../../../../assets/pets/artwork.ts";
import * as HostProcess from "@fieldpane/shared/HostProcess";
const voiceAvailable = Effect.runSync(HostProcess.Platform) === "darwin";
import { petDocument, type PetPresentation } from "./PetCompanionDocument.ts";
import { layoutPetPanel, petLayout, type PetPanel } from "./PetCompanionLayout.ts";
import { petPromptSwitch } from "./PetPrompt.ts";

const State = Schema.Struct({
  pet: Schema.Union([PetCharacter, Schema.Struct({ id: Schema.String, name: Schema.String })]),
  activity: PetActivitySchema,
  status: Schema.String,
  open: Schema.String,
  close: Schema.String,
  compose: Schema.String,
  voice: Schema.String,
  tray: Schema.String,
  empty: Schema.String,
  send: Schema.String,
  back: Schema.String,
  retry: Schema.String,
  lastSeen: Schema.String,
  statuses: Schema.Record(Schema.String, Schema.String),
  threads: PetThreads,
});
const decode = Schema.decodeUnknownSync(Schema.fromJsonString(State));
const profile = app.commandLine.getSwitchValue("user-data-dir");
app.setPath("userData", profile);
const stateFile = NodePath.join(profile, "state.json");
const positionFile = NodePath.join(profile, "position.json");
const compact = {
  width: voiceAvailable ? petLayout.compactWidth : petLayout.compactWidthWithoutVoice,
  height: petLayout.companionHeight,
};

function coordinates() {
  const area = screen.getPrimaryDisplay().workArea;
  try {
    const { x, y } = JSON.parse(NodeFS.readFileSync(positionFile, "utf8"));
    if (Number.isSafeInteger(x) && Number.isSafeInteger(y)) return { x: Number(x), y: Number(y) };
  } catch {
    /* First launch. */
  }
  return {
    x: area.x + area.width - compact.width - 18,
    y: area.y + area.height - compact.height - 18,
  };
}

async function openFieldpane(extra?: string) {
  const args = process.defaultApp ? [app.getAppPath()] : [];
  const hostProfile = process.env.FIELDPANE_PET_HOST_PROFILE;
  if (hostProfile?.startsWith("--user-data-dir=")) args.push(hostProfile);
  args.push("--fieldpane-open-from-pet");
  if (extra) args.push(extra);
  const child = NodeChildProcess.spawn(process.execPath, args, { detached: true, stdio: "ignore" });
  child.unref();
  return new Promise<boolean>((resolve) => {
    child.once("error", (e) => {
      Effect.runSync(Effect.logWarning("Could not open Fieldpane", e));
      resolve(false);
    });
    child.once("spawn", () => resolve(true));
  });
}

async function submitPrompt(value: string) {
  const id = NodeCrypto.randomUUID();
  const file = NodePath.join(profile, `prompt-${id}`);
  NodeFS.writeFileSync(file, value, { mode: 0o600, flag: "wx" });
  try {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const watcher = NodeFS.watch(profile, (_event, name) => {
      if ((!name || String(name) === NodePath.basename(file)) && !NodeFS.existsSync(file))
        resolve(true);
    });
    try {
      if (!(await openFieldpane(petPromptSwitch + id))) return false;
      // @effect-diagnostics-next-line globalTimers:off -- Bound the file acknowledgement in the standalone Electron helper.
      const timer = setTimeout(() => resolve(!NodeFS.existsSync(file)), 30_000);
      try {
        return await promise;
      } finally {
        clearTimeout(timer);
      }
    } finally {
      watcher.close();
    }
  } finally {
    NodeFS.rmSync(file, { force: true });
  }
}

function presentation(state: typeof State.Type): PetPresentation {
  const starter = findLibraryPet(state.pet.id);
  const paths = "pixels" in state.pet ? petPaths(state.pet.pixels) : [];
  const art = starter
    ? petArtwork(starter)
    : "data:image/svg+xml;base64," +
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" shape-rendering="crispEdges">${paths.map((p) => `<path fill="${p.fill}" d="${p.d}"/>`).join("")}</svg>`,
      ).toString("base64");
  return {
    ...state,
    name: state.pet.name,
    art,
    rows: starter?.rows ?? 0,
    voiceAvailable,
    threads: state.threads.map((t) => ({
      ...t,
      status: state.statuses[t.activity] ?? state.status,
    })),
  };
}

async function show() {
  let anchor = coordinates();
  let panel: PetPanel = "compact";
  let state: PetPresentation | undefined;
  let applied: Electron.Rectangle | undefined;
  let heldSize: Pick<Electron.Rectangle, "width" | "height"> | undefined;
  const win = new BrowserWindow({
    ...anchor,
    ...compact,
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    fullscreenable: false,
    minimizable: false,
    maximizable: false,
    hasShadow: false,
    backgroundColor: "#00000000",
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      preload: NodePath.join(__dirname, "../pet-companion-preload.cjs"),
    },
  });
  function layout() {
    const rest = { ...anchor, ...compact };
    const position = layoutPetPanel(
      rest,
      screen.getDisplayMatching(rest).workArea,
      panel,
      state?.threads.length ?? 0,
      heldSize,
    );
    const { bounds } = position;
    anchor = position.anchor;
    if (
      !applied ||
      bounds.x !== applied.x ||
      bounds.y !== applied.y ||
      bounds.width !== applied.width ||
      bounds.height !== applied.height
    ) {
      applied = bounds;
      win.setBounds(bounds);
    }
    win.webContents.send("pet:side", position.right, position.below);
  }
  win.on("moved", () => {
    const actual = win.getBounds();
    if (!applied || actual.width !== applied.width || actual.height !== applied.height) return;
    if (actual.x === applied.x && actual.y === applied.y) return;
    anchor = { x: anchor.x + actual.x - applied.x, y: anchor.y + actual.y - applied.y };
    applied = actual;
    try {
      NodeFS.writeFileSync(positionFile, JSON.stringify(anchor), { mode: 0o600 });
    } catch {}
  });
  win.setAlwaysOnTop(true, "floating");
  win.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true,
  });
  win.setMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("context-menu", () => {
    if (!state) return;
    Menu.buildFromTemplate([
      { label: state.open, click: () => void openFieldpane() },
      { label: state.close, click: () => app.quit() },
    ]).popup({ window: win });
  });
  ipcMain.handle("pet:action", async (e, name: unknown, value: unknown) => {
    if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) return false;
    if (name === "panel" && (value === "compact" || value === "tray" || value === "compose")) {
      // Keep room for the outgoing surface until the renderer finishes its transition.
      heldSize = applied;
      panel = value;
      layout();
      return true;
    }
    if (name === "panel-settled" && value === panel) {
      heldSize = undefined;
      layout();
      return true;
    }
    if (name === "retry-art" && !cachedArt && !request) {
      last = "";
      render();
      return true;
    }
    if (name === "open") return openFieldpane();
    if (name === "close") {
      app.quit();
      return true;
    }
    if (name === "dictate" && voiceAvailable && panel === "compose") {
      Menu.sendActionToFirstResponder("startDictation:");
      return true;
    }
    if (name === "thread") {
      const row = state?.threads.find(
        (t) => JSON.stringify([t.environmentId, t.threadId]) === value,
      );
      return row
        ? openFieldpane(
            `fieldpane://threads/${encodeURIComponent(row.environmentId)}/${encodeURIComponent(row.threadId)}`,
          )
        : false;
    }
    if (
      name === "send" &&
      panel === "compose" &&
      typeof value === "string" &&
      value.trim() &&
      value.length <= PROMPT_LINK_MAX_PROMPT_LENGTH
    )
      return submitPrompt(value.trim());
    return false;
  });
  let drag: { x: number; y: number; cursor: Electron.Point } | null = null;
  ipcMain.on("pet:drag", (event, phase: unknown) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return;
    if (phase === "start") {
      drag = { ...anchor, cursor: screen.getCursorScreenPoint() };
      return;
    }
    if (!drag) return;
    const cursor = screen.getCursorScreenPoint();
    anchor = { x: drag.x + cursor.x - drag.cursor.x, y: drag.y + cursor.y - drag.cursor.y };
    layout();
    if (phase === "end") {
      drag = null;
      try {
        NodeFS.writeFileSync(positionFile, JSON.stringify(anchor), { mode: 0o600 });
      } catch {}
    }
  });
  let currentArt = "";
  let cachedArt = "";
  let request: AbortController | undefined;
  const displayState = (next: PetPresentation) => {
    const previousArt = state?.art;
    state = next;
    win.webContents.send(
      "pet:state",
      next.art === previousArt ? { ...next, art: undefined } : next,
    );
    layout();
  };
  async function loadGalleryArt(url: string, id: string, signal: AbortSignal) {
    const file = NodePath.join(profile, "art-" + id + ".webp");
    let bytes: Buffer;
    if (NodeFS.existsSync(file)) bytes = NodeFS.readFileSync(file);
    else {
      const response = await net.fetch(url, { signal, redirect: "error" });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/webp"))
        throw new Error("Gallery image unavailable");
      if (Number(response.headers.get("content-length")) > 20 * 1024 * 1024)
        throw new Error("Gallery atlas is too large");
      bytes = Buffer.from(await response.arrayBuffer());
      if (
        bytes.length > 20 * 1024 * 1024 ||
        bytes.toString("ascii", 0, 4) !== "RIFF" ||
        bytes.toString("ascii", 8, 12) !== "WEBP"
      )
        throw new Error("Invalid gallery atlas");
      if (signal.aborted) return;
      const temp = file + ".tmp";
      NodeFS.writeFileSync(temp, bytes, { mode: 0o600 });
      NodeFS.renameSync(temp, file);
    }
    if (!signal.aborted && url === currentArt && state) {
      cachedArt = "data:image/webp;base64," + bytes.toString("base64");
      const extended =
        bytes.toString("ascii", 12, 16) === "VP8X" &&
        (bytes.readUIntLE(27, 3) + 1) * 1536 === (bytes.readUIntLE(24, 3) + 1) * 2288;
      displayState({ ...state, rows: extended ? 11 : 9, art: cachedArt });
    }
  }
  let last = "";
  function render() {
    try {
      const raw = NodeFS.readFileSync(stateFile, "utf8");
      if (last === raw) return;
      const decoded = decode(raw);
      const next = presentation(decoded);
      const changed = next.art !== currentArt;
      if (changed) {
        request?.abort();
        currentArt = next.art;
        cachedArt = "";
      }
      last = raw;
      if (next.art.startsWith("https://assets.codex-pet.org/")) {
        displayState({ ...next, rows: !changed && state ? state.rows : next.rows, art: cachedArt });
        if (changed || (!cachedArt && !request)) {
          const controller = new AbortController();
          request = controller;
          void loadGalleryArt(currentArt, decoded.pet.id, controller.signal)
            .catch((error) => {
              if (!controller.signal.aborted)
                Effect.runSync(Effect.logWarning("Could not load gallery pet", error));
            })
            .finally(() => {
              if (request === controller) request = undefined;
            });
        }
      } else displayState(next);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") app.quit();
      else Effect.runSync(Effect.logWarning("Could not read desktop pet", error));
    }
  }
  const watcher = NodeFS.watch(profile, (_event, file) => {
    if (!file || String(file) === "state.json") render();
  });
  const displayChanged = () => layout();
  screen.on("display-removed", displayChanged);
  screen.on("display-metrics-changed", displayChanged);
  win.once("closed", () => {
    request?.abort();
    ipcMain.removeAllListeners("pet:drag");
    watcher.close();
    ipcMain.removeHandler("pet:action");
    screen.removeListener("display-removed", displayChanged);
    screen.removeListener("display-metrics-changed", displayChanged);
    app.quit();
  });
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(petDocument)}`);
  last = "";
  state = undefined;
  render();
  if (state) win.showInactive();
}

if (app.requestSingleInstanceLock()) {
  if (app.dock) app.setActivationPolicy("accessory");
  void app
    .whenReady()
    .then(show)
    .catch((error) => {
      Effect.runSync(Effect.logWarning("Could not open desktop pet", error));
      app.quit();
    });
} else app.quit();
