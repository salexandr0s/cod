import * as Digest from "effect/crypto/Digest";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Schema from "effect/Schema";
import {
  CommandId,
  ThreadId,
  isProviderAvailable,
  isProviderTextGenerationCapable,
  resolveProjectProviderInstanceEnabled,
  type ModelSelection,
  type OrchestrationV2AppThread,
  type ReviewerPass,
  type RunId,
  type ServerProvider,
  type ServerSettings,
} from "@fieldpane/contracts";
import { exhaustedUsageWindow } from "@fieldpane/shared/usageLimits";
import { resolveProjectSettings } from "@fieldpane/shared/projectSettings";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FiberMap from "effect/FiberMap";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as SqlClient from "effect/sql/SqlClient";
import * as CheckpointDiffQuery from "../checkpointing/CheckpointDiffQuery.ts";
import * as ProviderInstanceRegistry from "../provider/ProviderInstanceRegistry.ts";
import * as ProviderInstallationGate from "../provider/ProviderInstallationGate.ts";
import * as ServerSettingsService from "../serverSettings.ts";
import { forkParked } from "../serverActivation.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";

export function reviewerSelections(
  thread: Pick<OrchestrationV2AppThread, "projectId" | "modelSelection">,
  settings: ServerSettings,
  providers: readonly ServerProvider[],
  now: number,
): ModelSelection[] {
  const coding = thread.modelSelection;
  const current = providers.find((p) => p.instanceId === coding.instanceId);
  const preferred = settings.reviewerModelSelection;
  const candidates: ModelSelection[] = [];
  function add(selection: ModelSelection) {
    const p = providers.find((p) => p.instanceId === selection.instanceId);
    if (
      !p ||
      !p.enabled ||
      !p.installed ||
      p.status === "error" ||
      p.auth.status === "unauthenticated" ||
      !isProviderAvailable(p) ||
      !isProviderTextGenerationCapable(p) ||
      !resolveProjectProviderInstanceEnabled(settings, thread.projectId, p.instanceId) ||
      exhaustedUsageWindow(p, now, selection.model)
    )
      return;
    if (p.models.find((m) => m.slug === selection.model)?.supportsTextGeneration === false) return;
    if (
      !candidates.some((c) => c.instanceId === selection.instanceId && c.model === selection.model)
    )
      candidates.push(selection);
  }
  if (preferred) add(preferred);
  else {
    const partner = current?.driver === "codex" ? "claudeAgent" : "codex";
    const alternatives = providers
      .filter((p) => p.instanceId !== coding.instanceId && p.driver !== current?.driver)
      .toSorted((a, b) => Number(b.driver === partner) - Number(a.driver === partner));
    for (const p of alternatives) {
      if (
        (current?.driver === "codex" || current?.driver === "claudeAgent") &&
        p.driver !== partner
      )
        continue;
      const models = p.models.filter((m) => !m.isLegacy && m.supportsTextGeneration !== false);
      const model = models.find((m) => m.isDefault) ?? models[0];
      if (model) add({ instanceId: p.instanceId, model: model.slug });
      if (candidates.length) break;
    }
  }
  add(coding);
  return candidates;
}

export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const engine = yield* Orchestrator.OrchestratorV2;
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const diff = yield* CheckpointDiffQuery.CheckpointDiffQuery;
    const registry = yield* ProviderInstanceRegistry.ProviderInstanceRegistry;
    const gate = yield* ProviderInstallationGate.ProviderInstallationGate;
    const settingsService = yield* ServerSettingsService.ServerSettingsService;
    const digest = yield* Digest.Digest;
    const random = yield* SecureRandom.SecureRandom;
    const fs = yield* FileSystem.FileSystem;
    const sql = yield* SqlClient.SqlClient;
    const active = new Map<ThreadId, string>();
    const pending = new Map<ThreadId, Set<RunId | undefined>>();
    const workers = yield* FiberMap.make<ThreadId, void>();
    const record = Effect.fn("ThreadReviewer.record")(function* (
      threadId: ThreadId,
      reviewerPass: ReviewerPass,
    ) {
      yield* engine.dispatch({
        type: "thread.metadata.update",
        threadId,
        commandId: CommandId.make(yield* random.uuidV4()),
        reviewerPass,
      });
    });

    const review = Effect.fn("ThreadReviewer.review")(function* (
      threadId: ThreadId,
      runId: RunId | undefined,
    ) {
      const thread = yield* store.getThread(threadId);
      const reviewer = thread.reviewer;
      if (!reviewer?.enabled || thread.archivedAt || thread.deletedAt) return;
      const target =
        runId ??
        (reviewer.lastPass === null || reviewer.phase === "reviewing"
          ? reviewer.lastRunId
          : undefined);
      const run =
        target === undefined
          ? (yield* store.getThreadRecords(threadId, ["runs"], {
              runStatuses: [],
              includeLatestExecutedRun: true,
            })).runs.at(-1)
          : yield* store.getRun(threadId, target);
      if (!run) return;
      const message = yield* store.getRunMessage(threadId, run.id);
      const turnItems = yield* store.getReviewActivity(threadId, run.id);
      const { checkpoints } = yield* store.getThreadRecords(threadId, ["checkpoints"], {
        checkpointRunId: run.id,
      });
      const activity = turnItems
        .filter((item) => item.type === "file_change")
        .map((item) => ({
          file: item.fileName,
          change: (item.diffStr ?? item.newStr ?? "").slice(0, 3200),
        }));
      const commands = turnItems
        .filter((item) => item.type === "command_execution")
        .map((item) => ({
          command: item.input.slice(0, 350),
          output: item.output?.slice(-1200),
          exitCode: item.exitCode,
        }));
      const checkpoint = checkpoints.findLast(
        (c) => c.runId === run.id && c.status === "ready" && c.ordinalWithinScope > 0,
      );
      const patch = checkpoint
        ? yield* diff
            .getTurnDiff({ threadId, fromTurnCount: run.ordinal - 1, toTurnCount: run.ordinal })
            .pipe(
              Effect.map((d) => d.diff.slice(0, 24000)),
              Effect.orElseSucceed(() => ""),
            )
        : "";
      if (!activity.length && !commands.length && !patch) return;
      const encode = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
      const firstRequest = yield* store.getFirstUserText(threadId);
      const evidence = yield* encode({
        originalRequest: firstRequest === message?.text ? undefined : firstRequest?.slice(0, 4500),
        request: message?.text.slice(0, 4500),
        threadTitle: thread.title,
        changes: activity,
        commands,
        patch,
      });
      const key = Buffer.from(
        yield* digest.digest(Digest.sha256, new TextEncoder().encode(run.id + evidence)),
      ).toString("hex");
      if (reviewer.lastPass === key && reviewer.phase !== "reviewing") return;
      const existing = yield* encode(
        reviewer.findings.map((f) => ({ title: f.title, location: f.location, status: f.status })),
      );
      const base = { session: reviewer.session, key, runId: run.id, findings: [] };
      const settings = resolveProjectSettings(
        yield* settingsService.getSettings,
        thread.projectId,
      ).settings;
      const instances = yield* registry.listInstances;
      const snapshots = yield* Effect.forEach(instances, (i) => i.snapshot.getSnapshot);
      const selections = reviewerSelections(
        thread,
        settings,
        snapshots,
        DateTime.toEpochMillis(yield* DateTime.now),
      );
      const cwd = yield* fs.makeTempDirectoryScoped({ prefix: "fieldpane-reviewer-" });
      let last: ModelSelection | null = null;
      for (const selection of selections) {
        const generate = instances.find((i) => i.instanceId === selection.instanceId)
          ?.textGeneration.generateThreadReview;
        if (!generate) continue;
        last = selection;
        yield* record(threadId, { ...base, phase: "reviewing", modelSelection: selection });
        const result = yield* gate
          .execute(
            selection.instanceId,
            generate({
              cwd,
              modelSelection: selection,
              context: evidence + "\nExisting findings: " + existing,
            }),
          )
          .pipe(Effect.timeout("3 minutes"), Effect.option);
        if (result._tag === "Some") {
          yield* record(threadId, {
            ...base,
            phase: "watching",
            modelSelection: selection,
            findings: result.value.findings,
          });
          return;
        }
      }
      if (!last) yield* record(threadId, { ...base, phase: "reviewing", modelSelection: null });
      yield* record(threadId, { ...base, phase: "failed", modelSelection: last });
    }, Effect.scoped);
    const schedule = Effect.fn("ThreadReviewer.schedule")(function* (
      id: ThreadId,
      runId: RunId | undefined,
    ) {
      const queue = pending.get(id) ?? new Set<RunId | undefined>();
      pending.set(id, queue);
      queue.add(runId);
      yield* FiberMap.run(workers, id, { onlyIfMissing: true })(
        Effect.gen(function* () {
          while (queue.size > 0 && active.has(id)) {
            if (!queue.has(undefined)) yield* Effect.sleep("12 seconds");
            const batch = Array.from(queue);
            queue.clear();
            for (const next of batch) {
              yield* review(id, next).pipe(
                Effect.catchCause((cause) =>
                  Effect.logWarning("Thread reviewer pass failed", { threadId: id, cause }),
                ),
              );
            }
          }
          pending.delete(id);
        }),
      );
    });
    const sync = Effect.fn("ThreadReviewer.sync")(function* (thread: OrchestrationV2AppThread) {
      const session =
        thread.reviewer?.enabled && !thread.archivedAt && !thread.deletedAt
          ? thread.reviewer.session
          : undefined;
      if (active.get(thread.id) === session) return;
      active.delete(thread.id);
      pending.delete(thread.id);
      yield* FiberMap.remove(workers, thread.id);
      if (session) {
        active.set(thread.id, session);
        yield* schedule(thread.id, undefined);
      }
    });
    yield* forkParked(
      Stream.runForEach(engine.streamDomainEvents, (event) => {
        if (
          event.type === "thread.metadata-updated" ||
          event.type === "thread.archived" ||
          event.type === "thread.deleted" ||
          event.type === "thread.unarchived"
        )
          return sync(event.payload);
        if (!active.has(event.threadId)) return Effect.void;
        if (
          (event.type === "checkpoint.captured" && event.payload.status === "ready") ||
          (event.type === "turn-item.updated" &&
            event.payload.completedAt &&
            (event.payload.type === "file_change" || event.payload.type === "command_execution"))
        )
          return event.payload.runId === null
            ? Effect.void
            : schedule(event.threadId, event.payload.runId);
        return Effect.void;
      }).pipe(
        Effect.catchCause((cause) =>
          Effect.logError("Thread reviewer subscription failed", { cause }),
        ),
      ),
    );
    const rows = yield* sql<{
      thread_id: string;
    }>`SELECT thread_id FROM orchestration_v2_projection_threads WHERE archived_at IS NULL AND deleted_at IS NULL AND json_extract(payload_json, '$.reviewer.enabled') = 1`;
    for (const row of rows)
      yield* store.getThread(ThreadId.make(row.thread_id)).pipe(Effect.flatMap(sync));
  }),
);
