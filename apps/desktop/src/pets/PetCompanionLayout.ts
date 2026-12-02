export const petLayout = {
  compactWidth: 140,
  compactWidthWithoutVoice: 100,
  companionHeight: 148,
  expandedWidth: 388,
  inset: 6,
  trayHeaderHeight: 42,
  trayRowHeight: 48,
} as const;

export type PetPanel = "compact" | "compose" | "tray";

type Size = { width: number; height: number };
type Rect = Size & { x: number; y: number };

export function layoutPetPanel(
  rest: Rect,
  area: Rect,
  panel: PetPanel,
  threadCount: number,
  held?: Size,
) {
  const x = Math.max(area.x, Math.min(rest.x, area.x + area.width - rest.width));
  const y = Math.max(area.y, Math.min(rest.y, area.y + area.height - rest.height));
  const right = x + rest.width / 2 > area.x + area.width / 2;
  const availableWidth = right ? x + rest.width - area.x : area.x + area.width - x;
  const width = Math.min(
    availableWidth,
    Math.max(panel === "compact" ? rest.width : petLayout.expandedWidth, held?.width ?? 0),
  );
  const trayHeight =
    petLayout.inset +
    2 +
    petLayout.trayHeaderHeight +
    petLayout.trayRowHeight * Math.max(1, threadCount);
  const extra = Math.max(panel === "tray" ? trayHeight : 0, (held?.height ?? 0) - rest.height);
  const above = y - area.y;
  const spaceBelow = area.y + area.height - y - rest.height;
  const below = above < extra && spaceBelow > above;
  const height = Math.min(area.height, rest.height + Math.min(extra, Math.max(above, spaceBelow)));
  return {
    anchor: { x, y },
    right,
    below,
    bounds: {
      x: right ? x + rest.width - width : x,
      y: below ? y : y + rest.height - height,
      width,
      height,
    },
  };
}
