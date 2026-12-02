import type { PetActivity, PetThreads } from "@fieldpane/contracts/settings";

import { petLayout } from "./PetCompanionLayout.ts";

export interface PetPresentation {
  activity: PetActivity;
  name: string;
  status: string;
  art: string;
  rows: number;
  voiceAvailable: boolean;
  open: string;
  close: string;
  compose: string;
  voice: string;
  tray: string;
  empty: string;
  send: string;
  back: string;
  retry: string;
  lastSeen: string;
  threads: ReadonlyArray<PetThreads[number] & { status: string }>;
}

const paths = {
  compose:
    '<path d="M12 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-6"/><path d="m18 3 3 3-10 10-4 1 1-4z"/>',
  voice: '<path d="M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4"/>',
  tray: '<path class="bell" d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 10h18c0-2-3-3-3-10M10 21h4"/><path class="chevron" d="m6 9 6 6 6-6"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  send: '<path class="arrow" d="M12 20V4m-7 7 7-7 7 7"/><path class="pending" d="M5 12h.1m6.9 0h.1m6.9 0h.1"/>',
  open: '<path d="M7 17 18 6M8 6h10v10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

function button(id: keyof typeof paths, extra = "") {
  return `<button id="${id}" type="${id === "send" ? "submit" : "button"}" ${extra}><svg aria-hidden="true" viewBox="0 0 24 24">${paths[id]}</svg>${id === "tray" ? '<span id="badge" hidden></span>' : ""}</button>`;
}

export type PetUpdate = Omit<PetPresentation, "art"> & { art?: string };

export const petDocument = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<style>
* { box-sizing: border-box }
[hidden] { display: none !important }
:root {
  color-scheme: dark;
  font: 14px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #f5f6fa;
  --inset: ${petLayout.inset}px;
  --compact: ${petLayout.compactWidth - 2 * petLayout.inset}px;
  --expanded: ${petLayout.expandedWidth - 2 * petLayout.inset}px;
  --companion-height: ${petLayout.companionHeight}px;
  --surface: linear-gradient(155deg, #36373ded, #24252bfa 65%, #202127fa);
  --edge: #ffffff29;
  --muted: #bec0cb;
  --accent: #a9bdff;
  --ease: cubic-bezier(.22, 1, .32, 1);
}
body { margin: 0; overflow: hidden; user-select: none }
body.without-voice { --compact: ${petLayout.compactWidthWithoutVoice - 2 * petLayout.inset}px }
button, input { font: inherit; color: inherit }
button {
  display: grid; place-items: center; padding: 0; border: 0;
  background: transparent; cursor: pointer; border-radius: 999px;
  transition: background-color 100ms, color 100ms;
}
button:hover { background-color: #ffffff13 }
button:active { background-color: #ffffff21 }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px }
button svg {
  width: 18px; height: 18px; stroke: currentColor; fill: none;
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
#companion {
  position: absolute; inset: auto 0 0; height: var(--companion-height);
  display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start;
  padding: var(--inset);
}
.right #companion { align-items: flex-end }
.below #companion { inset: 0 0 auto }
figure {
  flex: none; width: 84px; height: 91px; margin: 0 calc((var(--compact) - 84px) / 2) 3px;
  touch-action: none; cursor: grab;
}
figure:active { cursor: grabbing }
#art { width: 100%; height: 100%; background-repeat: no-repeat; transform-origin: 50% 95% }
#dock, #activity {
  border: 1px solid var(--edge); background: var(--surface);
  box-shadow: inset 0 1px 0 #ffffff0f, 0 2px 4px #0004;
}
#dock {
  position: relative; flex: none; width: var(--compact); max-width: 100%; height: 44px;
  overflow: clip; border-radius: 24px;
  transition: width 240ms var(--ease), border-color 140ms;
}
[data-panel="compose"] #dock { width: var(--expanded) }
#dock:has(input:focus-visible) { border-color: #a9bdff70 }
nav, form {
  position: absolute; inset: 0 auto 0 0; display: flex; align-items: center;
  visibility: visible; transition: opacity 115ms ease, transform 180ms var(--ease), visibility 0s;
}
.right :is(nav, form) { inset: 0 0 0 auto }
nav { width: calc(var(--compact) - 2px); padding: 3px; justify-content: space-evenly }
nav button { position: relative; width: 38px; height: 36px }
nav button:not([hidden]) ~ button::before {
  content: ""; position: absolute; width: 1px; height: 14px; left: -2px; background: #ffffff19;
}
#badge {
  position: absolute; top: 0; right: 0; border-radius: 99px; padding: 0 3px; min-width: 14px;
  background: #b6c8ff; color: #16233c; font: 700 10px/14px system-ui; box-shadow: 0 0 0 1.5px #292a31;
}
.chevron, #tray[aria-expanded="true"] .bell, #tray[aria-expanded="true"] #badge { display: none }
#tray[aria-expanded="true"] .chevron { display: block }
.below .chevron { transform: rotate(180deg); transform-origin: center }
#tray[aria-expanded="true"] { background: #ffffff14 }
form {
  width: min(calc(var(--expanded) - 2px), calc(100vw - 2 * var(--inset) - 2px));
  padding: 4px; gap: 7px;
}
form button { flex: 0 0 32px; height: 32px }
#back { color: #dddfe7; background-color: #ffffff0b }
#back:hover { background-color: #ffffff1b }
#back svg { width: 15px; height: 15px }
input {
  min-width: 0; width: 0; flex: 1; background: transparent; border: 0;
  padding: 4px 1px; outline: 0; caret-color: #c1cfff; user-select: text;
}
input::placeholder { color: #b6b8c2 }
#send { background-color: #b8c9ff; color: #172644 }
#send:hover:enabled { background-color: #cfdbff }
#send:disabled { background-color: #454852; color: #989da9; cursor: default }
#send svg { stroke-width: 2 }
.pending, form[aria-busy="true"] .arrow { display: none }
form[aria-busy="true"] .pending { display: block; stroke-width: 3 }
form[aria-busy="true"] #send { color: #ceD8ff; background-color: #3b445d }
form[inert], nav[inert] {
  opacity: 0; visibility: hidden; pointer-events: none; transform: translateY(3px);
  transition-delay: 0s, 0s, 115ms;
}
#activity {
  position: absolute; bottom: var(--companion-height); inset-inline: var(--inset);
  max-height: calc(100vh - var(--companion-height) - var(--inset));
  display: flex; flex-direction: column; overflow: hidden; border-radius: 18px;
  transition: opacity 150ms ease, transform 185ms var(--ease), visibility 0s;
}
.below #activity { bottom: auto; top: var(--companion-height) }
#activity[inert] { opacity: 0; visibility: hidden; transform: translateY(7px); pointer-events: none; transition-delay: 0s, 0s, 185ms }
.below #activity[inert] { transform: translateY(-7px) }
header {
  flex: none; height: ${petLayout.trayHeaderHeight}px; display: flex; align-items: center; gap: 3px;
  padding: 0 8px 0 14px; border-bottom: 1px solid #ffffff12;
}
header h2 { flex: 1; margin: 0; font-size: 13px; font-weight: 600 }
header button { width: 28px; height: 28px; color: var(--muted) }
header button svg { width: 15px; height: 15px }
#cards { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; min-height: 0 }
.card {
  width: 100%; height: ${petLayout.trayRowHeight}px; display: flex; gap: 11px; align-items: center;
  justify-content: start; padding: 0 15px; border-radius: 0; text-align: start;
}
.card + .card { border-top: 1px solid #ffffff0d }
.card::after {
  content: ""; flex: none; width: 5px; height: 5px; border: solid #8e929e; border-width: 1.5px 1.5px 0 0;
  transform: rotate(45deg); margin-inline-start: auto;
}
.card > span:last-child { min-width: 0 }
.card strong, .card small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.card strong { font-size: 13px; font-weight: 570 }
.card small { margin-top: 2px; color: var(--muted); font-size: 11px }
.dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background-color: #9cbeff }
.dot.attention { background-color: #efc680 }
.dot.failed { background-color: #f1a199 }
.dot.done { background-color: #8ad1b1 }
#empty { padding: 14px; color: var(--muted); font-size: 13px }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important } }
@media (forced-colors: active) {
  #dock, #activity { background: Canvas; border-color: ButtonText }
  #send { border: 1px solid ButtonText }
}
</style></head><body data-panel="compact">
<section id="activity" aria-labelledby="activity-title" inert>
  <header><h2 id="activity-title"></h2>${button("open")}${button("close")}</header>
  <div id="empty" hidden></div><div id="cards"></div>
</section>
<div id="companion">
  <figure role="img"><div id="art"></div></figure>
  <div id="dock">
    <nav>${button("compose", 'aria-expanded="false" aria-controls="composer"')}${button("voice", "hidden")}${button("tray", 'aria-expanded="false" aria-controls="activity"')}</nav>
    <form id="composer" inert>${button("back")}<input type="text" maxlength="8000" autocomplete="off" spellcheck="true">${button("send", "disabled")}</form>
  </div>
</div>
</body></html>`;
