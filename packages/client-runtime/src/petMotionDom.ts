import { observePetCaret } from "./petCaret.ts";
import {
  drawnPetPose,
  firstPetFrame,
  lookAtPet,
  petState,
  playPetMotion,
  type PetFrame,
  type PetMotionState,
} from "./petMotion.ts";
import type { PetActivity } from "@fieldpane/contracts/settings";

export function attachPetMotion(
  element: HTMLElement,
  activity: PetActivity,
  rows: number,
  awake = false,
  galleryUrl?: string,
  getComposer?: () => HTMLElement | null,
) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false,
    hover = false;
  let drag: "right" | "left" | null = null,
    look: PetFrame | null = null;
  let caret: PetFrame | null = null;
  let stopCaret: (() => void) | undefined;
  let atlasRows = rows;
  let stateKey = "";
  let stop: (() => void) | undefined;
  function draw(frame: PetFrame) {
    if (rows) {
      element.style.backgroundPosition = `${(frame.column * 100) / 7}% -${frame.row * element.clientHeight}px`;
    } else {
      const pose = drawnPetPose(frame, element.clientHeight);
      element.style.transform = `translateY(${pose.y}px) rotate(${pose.tilt}deg)`;
    }
  }
  function sync() {
    const state: PetMotionState =
      drag ?? (hover ? "jumping" : awake && activity === "idle" ? "waving" : petState[activity]);
    const paused = !visible || document.hidden || reduce.matches;
    const canLook = !paused && atlasRows === 11 && !hover && !drag;
    if (getComposer && canLook) {
      stopCaret ??= observePetCaret(getComposer, (point) => {
        caret = point && lookTowards(point.x, point.y);
        sync();
      });
    } else if (stopCaret) {
      stopCaret();
      stopCaret = undefined;
      caret = null;
    }
    const followsPointer = state === "idle" || state === "running" || state === "waving";
    const gaze = canLook ? (caret ?? (followsPointer ? look : null)) : null;
    const key = [state, paused, gaze?.row, gaze?.column].join("/");
    if (key === stateKey) return;
    stateKey = key;
    stop?.();
    if (gaze) draw(gaze);
    else if (paused) draw(firstPetFrame(state));
    else stop = playPetMotion(state, draw);
  }
  function enter() {
    hover = true;
    awake = false;
    look = null;
    sync();
  }
  function leave() {
    hover = false;
    sync();
  }
  function lookTowards(x: number, y: number) {
    const r = element.getBoundingClientRect();
    return lookAtPet(x - r.left - r.width / 2, y - r.top - r.height / 2);
  }
  function move(e: PointerEvent) {
    if (!visible || reduce.matches || atlasRows !== 11 || hover || drag) return;
    look = lookTowards(e.clientX, e.clientY);
    sync();
  }
  function clear() {
    look = null;
    sync();
  }
  const image = galleryUrl ? new Image() : undefined;
  if (image && galleryUrl) {
    image.onload = () => {
      atlasRows = Math.round(((image.naturalHeight / image.naturalWidth) * 8 * 192) / 208);
      sync();
    };
    image.src = galleryUrl;
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    sync();
  });
  observer.observe(element);
  element.addEventListener("pointerenter", enter);
  element.addEventListener("pointerleave", leave);
  if (rows === 11 || galleryUrl) {
    document.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", clear);
  }
  document.addEventListener("visibilitychange", sync);
  reduce.addEventListener("change", sync);
  sync();
  return {
    setDrag(direction: typeof drag) {
      drag = direction;
      awake = false;
      sync();
    },
    dispose() {
      stopCaret?.();
      stop?.();
      observer.disconnect();
      if (image) image.onload = null;
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      element.removeEventListener("pointerenter", enter);
      element.removeEventListener("pointerleave", leave);
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", clear);
    },
  };
}
