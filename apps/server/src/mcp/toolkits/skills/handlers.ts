import { OrchestratorMcpFailure, SkillCatalogError } from "@fieldpane/contracts";
import * as Effect from "effect/Effect";
import * as SkillCatalog from "../../../provider/SkillCatalog.ts";
import * as McpToolAccess from "../../McpToolAccess.ts";
import { readCaller } from "../../threadAccess.ts";
import { SkillsToolkit } from "./tools.ts";

const catalog = readCaller().pipe(Effect.andThen(SkillCatalog.SkillCatalog));
const failed = (error: SkillCatalogError) =>
  new OrchestratorMcpFailure({ code: "invalid_request", message: error.message });
export const layer = McpToolAccess.toLayer(SkillsToolkit, {
  fieldpane_skills_search: McpToolAccess.reads((input) =>
    catalog.pipe(Effect.flatMap((service) => service.search(input).pipe(Effect.mapError(failed)))),
  ),
  fieldpane_skills_preview: McpToolAccess.reads((input) =>
    catalog.pipe(Effect.flatMap((service) => service.preview(input).pipe(Effect.mapError(failed)))),
  ),
  fieldpane_skills_installed: McpToolAccess.reads((input) =>
    catalog.pipe(
      Effect.flatMap((service) => service.installed(input).pipe(Effect.mapError(failed))),
    ),
  ),
  fieldpane_skills_change: McpToolAccess.writesEnvironment(({ change }, check) =>
    Effect.gen(function* () {
      const service = yield* SkillCatalog.SkillCatalog;
      const services = yield* Effect.context<Effect.Services<typeof check>>();
      yield* service
        .change(
          change,
          check.pipe(
            Effect.provide(services),
            Effect.asVoid,
            Effect.mapError((error) => new SkillCatalogError({ message: error.message })),
          ),
        )
        .pipe(Effect.mapError(failed));
      return { applied: true };
    }),
  ),
});
