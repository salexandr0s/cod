import * as Schema from "effect/Schema";
import { NonNegativeInt, ProjectId, TrimmedNonEmptyString } from "./baseSchemas.ts";
import { ProviderInstanceId } from "./providerInstance.ts";

export const SkillCatalogQuery = Schema.Struct({
  query: TrimmedNonEmptyString.check(Schema.isMinLength(2), Schema.isMaxLength(100)),
});
const segment = /^[a-z0-9][a-z0-9._-]*$/i;
export const SkillCatalogKey = Schema.Struct({
  source: Schema.String.check(
    Schema.isMaxLength(200),
    Schema.isPattern(/^[\w-][\w.-]*\/[\w-][\w.-]*$/),
  ),
  skillId: Schema.String.check(Schema.isMaxLength(128), Schema.isPattern(segment)),
});
export type SkillCatalogKey = typeof SkillCatalogKey.Type;
export const SkillCatalogEntry = Schema.Struct({
  ...SkillCatalogKey.fields,
  name: TrimmedNonEmptyString,
  installs: NonNegativeInt,
});
export const SkillCatalogPreview = Schema.Struct({
  description: Schema.String,
  markdown: Schema.String,
  digest: Schema.String,
  files: Schema.Array(Schema.String),
});
export const SkillCatalogTarget = Schema.Struct({
  projectId: ProjectId,
  instanceId: ProviderInstanceId,
});
export type SkillCatalogTarget = typeof SkillCatalogTarget.Type;
export const SkillCatalogChange = Schema.Union([
  Schema.Struct({
    ...SkillCatalogTarget.fields,
    ...SkillCatalogKey.fields,
    action: Schema.Literal("install"),
    digest: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
  }),
  Schema.Struct({
    ...SkillCatalogTarget.fields,
    ...SkillCatalogKey.fields,
    action: Schema.Literal("remove"),
  }),
]);
export type SkillCatalogChange = typeof SkillCatalogChange.Type;
export class SkillCatalogError extends Schema.TaggedError<SkillCatalogError>()(
  "SkillCatalogError",
  {
    message: Schema.String,
  },
) {}

const projectDirectories = new Map([
  ["codex", ".agents/skills"],
  ["claudeAgent", ".claude/skills"],
  ["cursor", ".cursor/skills"],
  ["grok", ".grok/skills"],
  ["opencode", ".opencode/skills"],
  ["antigravity", ".agents/skills"],
  ["kiro", ".kiro/skills"],
  ["pi", ".pi/skills"],
  ["muse", ".agents/skills"],
  ["fx", ".fx/skills"],
]);

export function projectSkillDirectory(driver: string) {
  return projectDirectories.get(driver);
}
