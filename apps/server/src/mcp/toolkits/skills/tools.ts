import {
  OrchestratorMcpEnvironmentTarget,
  OrchestratorMcpFailure,
  SkillCatalogChange,
  SkillCatalogEntry,
  SkillCatalogKey,
  SkillCatalogPreview,
  SkillCatalogQuery,
  SkillCatalogTarget,
} from "@fieldpane/contracts";
import { Tool, Toolkit } from "effect/ai";
import * as Schema from "effect/Schema";
import * as SkillCatalog from "../../../provider/SkillCatalog.ts";
import * as ThreadManagementService from "../../../orchestration-v2/ThreadManagementService.ts";
import * as McpInvocationContext from "../../McpInvocationContext.ts";

const shared = {
  failure: OrchestratorMcpFailure,
  failureMode: "return" as const,
  dependencies: [
    SkillCatalog.SkillCatalog,
    ThreadManagementService.ThreadManagementService,
    McpInvocationContext.McpInvocationContext,
  ],
};
const environmentId = OrchestratorMcpEnvironmentTarget;
export const SkillsToolkit = Toolkit.make(
  Tool.make("fieldpane_skills_search", {
    ...shared,
    description: "Search skills.sh by keyword. Results identify the source and skillId.",
    parameters: Schema.Struct({ environmentId, ...SkillCatalogQuery.fields }),
    success: Schema.Array(SkillCatalogEntry),
  }).annotate(Tool.Readonly, true),
  Tool.make("fieldpane_skills_preview", {
    ...shared,
    description:
      "Read a public skill's instructions and file list before installing. Returns the bundle digest.",
    parameters: Schema.Struct({ environmentId, ...SkillCatalogKey.fields }),
    success: SkillCatalogPreview,
  }).annotate(Tool.Readonly, true),
  Tool.make("fieldpane_skills_installed", {
    ...shared,
    description: "List public skills installed by Fieldpane for a project and provider instance.",
    parameters: Schema.Struct({ environmentId, ...SkillCatalogTarget.fields }),
    success: Schema.Array(SkillCatalogKey),
  }).annotate(Tool.Readonly, true),
  Tool.make("fieldpane_skills_change", {
    ...shared,
    description:
      "Install the previewed skill bundle or remove an installed skill in the selected checkout. Requires full access.",
    parameters: Schema.Struct({ environmentId, change: SkillCatalogChange }),
    success: Schema.Struct({ applied: Schema.Boolean }),
  }).annotate(Tool.Destructive, true),
);
