// @effect-diagnostics globalTimers:off - A discrete atlas needs one timer per frame and none when paused.
import type { PetActivity } from "@fieldpane/contracts/settings";

export const petState = {
  idle: "idle",
  offline: "idle",
  working: "running",
  attention: "waiting",
  failed: "failed",
  done: "review",
} as const satisfies Record<PetActivity, string>;
const clips = {
  idle: [0, 6, 0, 0],
  right: [1, 8, 120, 220],
  left: [2, 8, 120, 220],
  waving: [3, 4, 140, 280],
  jumping: [4, 5, 140, 280],
  failed: [5, 8, 140, 240],
  waiting: [6, 6, 150, 260],
  running: [7, 6, 120, 220],
  review: [8, 6, 150, 280],
} as const;
export type PetMotionState = keyof typeof clips;
export type PetFrame = { row: number; column: number };
const idleDurations = [1680, 660, 660, 840, 840, 1920];

export function firstPetFrame(state: PetMotionState): PetFrame {
  return { row: clips[state][0], column: 0 };
}

export function playPetMotion(
  state: PetMotionState,
  draw: (frame: PetFrame) => void,
  paused = false,
) {
  let phase = state,
    column = 0,
    passes = 0;
  let timer: ReturnType<typeof setTimeout>;
  function tick() {
    const [row, count, duration, last] = clips[phase];
    draw({ row, column });
    if (paused) return;
    const wait = phase === "idle" ? idleDurations[column]! : column === count - 1 ? last : duration;
    column++;
    if (column === count) {
      column = 0;
      if (++passes === 3) phase = "idle";
    }
    timer = setTimeout(tick, wait);
  }
  tick();
  return () => clearTimeout(timer);
}

export function lookAtPet(dx: number, dy: number): PetFrame | null {
  if (Math.hypot(dx, dy) <= 1) return null;
  const direction = (Math.round((Math.atan2(dx, -dy) * 8) / Math.PI) + 16) % 16;
  return { row: 9 + Math.floor(direction / 8), column: direction % 8 };
}

export function drawnPetPose(frame: PetFrame, size: number) {
  if (frame.row === 0 || frame.row >= 9) return { y: 0, tilt: 0 };
  const angle = Math.sin((frame.column * Math.PI) / 4);
  return { y: -Math.abs(angle) * size * 0.07, tilt: angle * 4 };
}
