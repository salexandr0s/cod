import { expect, it } from "vite-plus/test";
import { layoutPetPanel } from "./PetCompanionLayout.ts";

const display = { x: -1280, y: 28, width: 1280, height: 800 };
const rest = { x: -160, y: 660, width: 140, height: 148 };

it("keeps the dock anchored through closing and an interrupted reopen on a second display", () => {
  const tray = layoutPetPanel(rest, display, "tray", 4);
  expect(tray.right).toBe(true);
  expect(tray.below).toBe(false);
  expect(tray.bounds.x + tray.bounds.width).toBe(rest.x + rest.width);
  expect(tray.bounds.y + tray.bounds.height).toBe(rest.y + rest.height);
  const closing = layoutPetPanel(rest, display, "compact", 0, tray.bounds);
  expect(closing.bounds).toEqual(tray.bounds);
  expect(layoutPetPanel(rest, display, "compose", 0, closing.bounds).bounds).toEqual(tray.bounds);
  expect(layoutPetPanel(rest, display, "compose", 0).bounds.height).toBe(rest.height);
  expect(layoutPetPanel(rest, display, "compact", 0).bounds).toEqual(rest);
});

it("opens the tray below a pet near the top and fits a narrow work area", () => {
  const area = { ...display, width: 360, height: 400 };
  const top = { ...rest, x: area.x + 8, y: area.y + 3 };
  const { bounds, below, right } = layoutPetPanel(top, area, "tray", 5);
  expect(below).toBe(true);
  expect(right).toBe(false);
  expect(bounds).toEqual({ x: top.x, y: top.y, width: area.width - 8, height: area.height - 3 });
});
