import { expect, it } from "vite-plus/test";
import { catalogDocument, catalogItemTitle } from "./skillCatalogPresentation.ts";

const skill = { source: "example/skills", skillId: "ui-review" };

it("uses the publisher's heading once when it names the skill", () => {
  expect(
    catalogDocument(skill, "---\r\nname: ui-review\r\n---\r\n# UI Review\r\n\r\nCheck contrast."),
  ).toEqual({ title: "UI Review", markdown: "Check contrast." });
});

it("keeps distinct instructions, code headings, and a document containing only its title", () => {
  for (const markdown of [
    "# Checklist\n\nCheck contrast.",
    "# UI Review",
    "```md\n# UI Review\n```",
  ]) {
    expect(catalogDocument(skill, markdown)).toEqual({ title: "Ui review", markdown });
  }
  expect(catalogItemTitle({ ...skill, name: "iOS Review" })).toBe("iOS Review");
});
