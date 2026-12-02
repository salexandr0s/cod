import { describe, expect, it } from "vite-plus/test";
import { findInvocableCatalogSkill, type CatalogItem } from "./catalog";

const item: CatalogItem = {
  section: "skills",
  title: "hig-ios",
  editions: (["claude", "codex"] as const).map((assistant) => ({
    assistant,
    name: "ios-design-guidelines",
    path: "shared/skills/hig-ios/SKILL.md",
    description: "",
  })),
};
const folder = { name: "hig-ios", path: "/skills/hig-ios/SKILL.md", enabled: true };
const declared = { ...folder, name: "ios-design-guidelines" };

describe("library skill invocations", () => {
  it("uses the native name for the provider and skips disabled and agent-only entries", () => {
    const available = [
      { ...declared, enabled: false },
      { ...folder, userInvocable: false },
      declared,
      folder,
    ];
    expect(findInvocableCatalogSkill(item, "claude", available)).toBe(folder);
    expect(findInvocableCatalogSkill(item, "codex", available)).toBe(declared);
    expect(findInvocableCatalogSkill(item, "codex", available.slice(0, 2))).toBeUndefined();
  });

  it("resolves a manifestless Codex skill by its directory, only if the composer can mention it", () => {
    const windows = { ...declared, path: "C:\\repo\\.agents\\skills\\hig-ios\\SKILL.md" };
    const unbound = { ...item, editions: [] };
    expect(findInvocableCatalogSkill(unbound, "codex", [windows])).toBe(windows);
    expect(
      findInvocableCatalogSkill(unbound, "codex", [{ ...windows, name: "two words" }]),
    ).toBeUndefined();
  });
});
