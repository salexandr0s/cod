import { maskMarkdownFrontmatter } from "@fieldpane/shared/markdownFrontmatter";
import { msg } from "gt-i18n";
import type { SkillCatalogEntry, SkillCatalogKey } from "@fieldpane/contracts";

export const catalogTopics = [
  { query: "design", label: msg("Design") },
  { query: "development", label: msg("Development") },
  { query: "testing", label: msg("Testing") },
  { query: "documentation", label: msg("Documentation") },
] as const;

export const firstCatalogQuery = catalogTopics[0].query;
export type CatalogItem = SkillCatalogKey &
  Partial<Pick<typeof SkillCatalogEntry.Type, "name" | "installs">>;

export function catalogItemTitle(item: CatalogItem) {
  const name = item.name ?? item.skillId;
  if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(name)) return name;
  const words = name.replace(/[-_]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function catalogDocument(item: CatalogItem, raw: string) {
  const title = catalogItemTitle(item);
  const markdown = maskMarkdownFrontmatter(raw).trimStart();
  const firstLine = markdown.split("\n", 1)[0] ?? "";
  const heading = firstLine.startsWith("# ") ? firstLine.slice(2).trim() : "";
  if (heading && heading.toLowerCase() === title.toLowerCase()) {
    const body = markdown.slice(firstLine.length).trimStart();
    if (body) return { title: heading, markdown: body };
  }
  return { title, markdown };
}
