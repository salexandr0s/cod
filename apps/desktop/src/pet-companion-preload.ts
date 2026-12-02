import { attachPetMotion } from "@fieldpane/client-runtime/pet-motion-dom";
import { ipcRenderer } from "electron";
import type { PetUpdate } from "./pets/PetCompanionDocument.ts";
import type { PetPanel } from "./pets/PetCompanionLayout.ts";

window.addEventListener("DOMContentLoaded", () => {
  const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!;
  const figure = document.querySelector("figure")!;
  const art = document.querySelector<HTMLElement>("#art")!;
  const dock = document.querySelector<HTMLElement>("#dock")!;
  const nav = document.querySelector("nav")!;
  const composer = document.querySelector("form")!;
  const prompt = document.querySelector("input")!;
  const tray = document.querySelector<HTMLElement>("#activity")!;
  const cards = document.querySelector<HTMLElement>("#cards")!;
  const badge = document.querySelector<HTMLElement>("#badge")!;
  let state: PetUpdate | undefined;
  let panel: PetPanel = "compact";
  let motion: ReturnType<typeof attachPetMotion> | undefined;
  let sending = false;
  let dragging: { pointer: number; x: number; y: number } | undefined;
  art.onpointerdown = (e) => {
    if (e.button !== 0) return;
    dragging = { pointer: e.pointerId, x: e.screenX, y: e.screenY };
    art.setPointerCapture(e.pointerId);
    ipcRenderer.send("pet:drag", "start");
  };
  art.onpointermove = (e) => {
    if (dragging?.pointer !== e.pointerId) return;
    const dx = e.screenX - dragging.x,
      dy = e.screenY - dragging.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
    if (Math.abs(dx) >= 4) motion?.setDrag(dx > 0 ? "right" : "left");
    dragging.x = e.screenX;
    dragging.y = e.screenY;
    ipcRenderer.send("pet:drag", "move");
  };
  art.onlostpointercapture = () => {
    if (dragging) {
      dragging = undefined;
      motion?.setDrag(null);
      ipcRenderer.send("pet:drag", "end");
    }
  };
  window.addEventListener("pagehide", () => motion?.dispose(), { once: true });
  const action = (name: string, value?: unknown) => ipcRenderer.invoke("pet:action", name, value);
  window.addEventListener("online", () => void action("retry-art"));
  let transition = 0;
  async function show(next: PetPanel) {
    if (next === panel) return;
    const previous = panel;
    panel = next;
    const current = ++transition;
    const resized = action("panel", next);
    const composing = next === "compose";
    const expanded = next === "tray";
    document.body.dataset.panel = next;
    tray.inert = !expanded;
    composer.inert = !composing;
    nav.inert = composing;
    button("compose").setAttribute("aria-expanded", String(composing));
    button("tray").setAttribute("aria-expanded", String(expanded));
    if (composing) prompt.focus({ preventScroll: true });
    else if (next === "compact")
      button(previous === "tray" ? "tray" : "compose").focus({ preventScroll: true });
    else if (button("tray").matches(":focus-visible"))
      (cards.querySelector("button") ?? button("open")).focus({ preventScroll: true });
    await resized;
    if (current !== transition) return;
    const animations = [...dock.getAnimations(), ...tray.getAnimations()];
    await Promise.allSettled(animations.map((animation) => animation.finished));
    if (current === transition) await action("panel-settled", next);
  }
  button("compose").onclick = () => void show("compose");
  button("voice").onclick = () => {
    void show("compose");
    void action("dictate");
  };
  button("tray").onclick = () => void show(panel === "tray" ? "compact" : "tray");
  button("open").onclick = () => void action("open");
  button("close").onclick = () => void action("close");
  button("back").onclick = () => void show("compact");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.isComposing && panel !== "compact") {
      e.preventDefault();
      void show("compact");
    }
  });
  prompt.oninput = () => {
    prompt.setCustomValidity("");
    button("send").disabled = sending || !prompt.value.trim();
  };
  composer.onsubmit = async (e) => {
    e.preventDefault();
    if (sending || !prompt.value.trim()) return;
    prompt.setCustomValidity("");
    sending = true;
    composer.setAttribute("aria-busy", "true");
    button("send").disabled = true;
    const draft = prompt.value;
    try {
      if (await action("send", draft)) {
        if (prompt.value === draft) {
          prompt.value = "";
          if (panel === "compose") void show("compact");
        }
      } else if (state) {
        prompt.setCustomValidity(state.retry);
        prompt.reportValidity();
        prompt.setCustomValidity("");
      }
    } catch {
      if (state) {
        prompt.setCustomValidity(state.retry);
        prompt.reportValidity();
        prompt.setCustomValidity("");
      }
    } finally {
      sending = false;
      composer.removeAttribute("aria-busy");
      button("send").disabled = !prompt.value.trim();
    }
  };
  ipcRenderer.on("pet:side", (_event, right: boolean, below: boolean) => {
    document.body.classList.toggle("right", right);
    document.body.classList.toggle("below", below);
  });
  ipcRenderer.on("pet:state", (_event, next: PetUpdate) => {
    const awake = !state;
    const changed =
      !state ||
      state.activity !== next.activity ||
      state.name !== next.name ||
      next.art !== undefined;
    state = next;
    document.title = figure.title = next.name + " · " + next.status;
    figure.setAttribute("aria-label", document.title);
    if (changed) {
      if (next.art !== undefined)
        art.style.backgroundImage = next.art ? `url("${next.art}")` : "none";
      art.style.backgroundSize = next.rows ? `800% ${next.rows * 100}%` : "100% 100%";
      motion?.dispose();
      motion = attachPetMotion(art, next.activity, next.rows, awake, undefined, () => prompt);
    }
    for (const id of ["open", "close", "compose", "voice", "tray", "back", "send"] as const) {
      button(id).title = next[id];
      button(id).setAttribute("aria-label", next[id]);
    }
    document.body.classList.toggle("without-voice", !next.voiceAvailable);
    button("voice").hidden = !next.voiceAvailable;
    prompt.placeholder = next.compose;
    prompt.setAttribute("aria-label", next.compose);
    const count = next.threads.length;
    document.querySelector("#activity-title")!.textContent = next.tray;
    badge.textContent = String(count);
    badge.hidden = count === 0;
    button("tray").setAttribute("aria-label", count ? `${next.tray} (${count})` : next.tray);
    const empty = document.querySelector<HTMLElement>("#empty")!;
    empty.textContent = next.empty;
    empty.hidden = count > 0;
    const focus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.dataset.key
        : undefined;
    cards.replaceChildren(
      ...next.threads.map((thread) => {
        const row = document.createElement("button");
        row.className = "card";
        const dot = document.createElement("span");
        dot.className = "dot " + thread.activity;
        const copy = document.createElement("span"),
          title = document.createElement("strong"),
          status = document.createElement("small");
        title.textContent = thread.title;
        status.textContent = [next.lastSeen, thread.status, thread.environment]
          .filter(Boolean)
          .join(" · ");
        copy.append(title, status);
        row.append(dot, copy);
        row.dataset.key = JSON.stringify([thread.environmentId, thread.threadId]);
        row.onclick = async () => {
          if (await action("thread", row.dataset.key)) void show("compact");
        };
        return row;
      }),
    );
    if (focus)
      Array.from(cards.querySelectorAll("button"))
        .find((row) => row.dataset.key === focus)
        ?.focus();
  });
});
