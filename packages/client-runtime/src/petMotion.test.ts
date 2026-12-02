import { afterEach, expect, it, vi } from "vite-plus/test";
import { lookAtPet, playPetMotion } from "./petMotion.ts";

afterEach(() => vi.useRealTimers());
it("plays all five authored jump frames three times before returning to slow idle", () => {
  vi.useFakeTimers();
  const draw = vi.fn();
  const stop = playPetMotion("jumping", draw);
  vi.advanceTimersByTime(3 * (4 * 140 + 280));
  expect(draw.mock.calls.flat()).toEqual([
    ...Array.from({ length: 15 }, (_, i) => ({ row: 4, column: i % 5 })),
    { row: 0, column: 0 },
  ]);
  vi.advanceTimersByTime(1679);
  expect(draw).toHaveBeenCalledTimes(16);
  vi.advanceTimersByTime(1);
  expect(draw).toHaveBeenLastCalledWith({ row: 0, column: 1 });
  stop();
  vi.advanceTimersByTime(30000);
  expect(draw).toHaveBeenCalledTimes(17);
});
it("freezes the current state on its first frame and uses the two authored gaze rows", () => {
  vi.useFakeTimers();
  const draw = vi.fn();
  playPetMotion("review", draw, true);
  expect(draw).toHaveBeenCalledWith({ row: 8, column: 0 });
  expect(vi.getTimerCount()).toBe(0);
  expect(lookAtPet(0, -10)).toEqual({ row: 9, column: 0 });
  expect(lookAtPet(10, 0)).toEqual({ row: 9, column: 4 });
  expect(lookAtPet(0, 10)).toEqual({ row: 10, column: 0 });
  expect(lookAtPet(0, 0)).toBeNull();
});
