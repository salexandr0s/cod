import * as Schema from "effect/Schema";
import { CommandId, IsoDateTime, RunId } from "./baseSchemas.ts";
import type { ServerProvider } from "./server.ts";
import { ModelSelection } from "./modelSelection.ts";

const shortText = (limit: number) => Schema.NonEmptyString.check(Schema.isMaxLength(limit));
export const ReviewFindingStatus = Schema.Literals(["open", "fixed", "dismissed"]);
export const ReviewFindingDraft = Schema.Struct({
  title: shortText(140),
  explanation: shortText(900),
  evidence: shortText(500),
  location: Schema.String.check(Schema.isMaxLength(220)),
});
export const ReviewFinding = Schema.Struct({
  ...ReviewFindingDraft.fields,
  id: shortText(100),
  status: ReviewFindingStatus,
  reason: Schema.optional(shortText(400)),
});
export const ThreadReviewOutput = Schema.Struct({
  findings: Schema.Array(ReviewFindingDraft).check(Schema.isMaxLength(5)),
});
export const ReviewerControl = Schema.Union([
  Schema.Struct({ type: Schema.Literals(["start", "stop", "retry"]) }),
  Schema.Struct({
    type: Schema.Literal("resolve"),
    id: shortText(100),
    status: ReviewFindingStatus,
    reason: Schema.optional(shortText(400)),
  }),
]);
export type ReviewerControl = typeof ReviewerControl.Type;
export const ThreadReviewer = Schema.Struct({
  session: CommandId,
  enabled: Schema.Boolean,
  phase: Schema.Literals(["watching", "reviewing", "failed"]),
  modelSelection: Schema.NullOr(ModelSelection),
  lastPass: Schema.NullOr(shortText(300)),
  lastRunId: Schema.optional(RunId),
  lastCheckedAt: Schema.optional(IsoDateTime),
  findings: Schema.Array(ReviewFinding).check(Schema.isMaxLength(40)),
});
export type ThreadReviewer = typeof ThreadReviewer.Type;
export const ReviewerPass = Schema.Struct({
  session: CommandId,
  key: shortText(300),
  runId: Schema.optional(RunId),
  phase: ThreadReviewer.fields.phase,
  modelSelection: Schema.NullOr(ModelSelection),
  findings: ThreadReviewOutput.fields.findings,
});
export type ReviewerPass = typeof ReviewerPass.Type;

export function reviewerModelLabel(
  selection: ModelSelection,
  providers: ReadonlyArray<ServerProvider>,
): string {
  const provider = providers.find((p) => p.instanceId === selection.instanceId);
  const name = provider?.displayName ?? provider?.driver ?? selection.instanceId;
  const model = provider?.models.find((m) => m.slug === selection.model)?.name ?? selection.model;
  return selection.model === "default" || model === name ? name : `${name} · ${model}`;
}
