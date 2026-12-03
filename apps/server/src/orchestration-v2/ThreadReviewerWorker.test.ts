import { describe, expect, it } from "@effect/vitest";
import {
  CommandId,
  DEFAULT_SERVER_SETTINGS,
  ProjectId,
  RunId,
  ProviderDriverKind,
  ProviderInstanceId,
  type ServerProvider,
} from "@fieldpane/contracts";
import { reviewerSelections } from "./ThreadReviewerWorker.ts";
import { applyReviewerPass, changeReviewer } from "./threadReviewer.ts";

function provider(id: string, driver: string, model: string): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(id),
    driver: ProviderDriverKind.make(driver),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-01-01T00:00:00.000Z",
    availability: "available",
    models: [{ slug: model, name: model, isCustom: false, isDefault: true, capabilities: null }],
    slashCommands: [],
    skills: [],
  };
}
const codex = provider("codex", "codex", "coding");
const claude = provider("claudeAgent", "claudeAgent", "reviewing");
const projectId = ProjectId.make("project");
const coding = {
  instanceId: codex.instanceId,
  model: "coding",
  options: [{ id: "effort", value: "high" }],
};
const partner = { instanceId: claude.instanceId, model: "reviewing" };
const thread = { projectId, modelSelection: coding };
describe("reviewer selection", () => {
  it("pairs available Codex and Claude in both directions and keeps the exact coding selection for fallback", () => {
    expect(reviewerSelections(thread, DEFAULT_SERVER_SETTINGS, [codex, claude], 0)).toEqual([
      partner,
      coding,
    ]);
    expect(
      reviewerSelections(
        { ...thread, modelSelection: partner },
        DEFAULT_SERVER_SETTINGS,
        [codex, claude],
        0,
      ),
    ).toEqual([{ instanceId: codex.instanceId, model: "coding" }, partner]);
    expect(
      reviewerSelections(
        thread,
        DEFAULT_SERVER_SETTINGS,
        [codex, { ...claude, auth: { status: "unauthenticated" } }],
        0,
      ),
    ).toEqual([coding]);
  });
  it("selects one available alternative before falling back to the coding model", () => {
    const other = provider("cursor", "cursor", "other");
    const selection = { instanceId: other.instanceId, model: "other" };
    expect(
      reviewerSelections(
        { projectId, modelSelection: selection },
        {
          ...DEFAULT_SERVER_SETTINGS,
          providerInstances: {
            [other.instanceId]: { driver: other.driver, enabled: true, config: {} },
          },
        },
        [other, claude, codex],
        0,
      ),
    ).toEqual([{ instanceId: codex.instanceId, model: "coding" }, selection]);
  });
  it("pairs providers which both advertise their model under the default alias", () => {
    const coder = provider("codex", "codex", "default");
    const reviewer = provider("claudeAgent", "claudeAgent", "default");
    const selection = { instanceId: coder.instanceId, model: "default" };
    expect(
      reviewerSelections(
        { projectId, modelSelection: selection },
        DEFAULT_SERVER_SETTINGS,
        [coder, reviewer],
        0,
      ),
    ).toEqual([{ instanceId: reviewer.instanceId, model: "default" }, selection]);
  });
  it("honors the explicit selection, project restrictions and disabled models", () => {
    expect(
      reviewerSelections(
        thread,
        { ...DEFAULT_SERVER_SETTINGS, reviewerModelSelection: coding },
        [codex, claude],
        0,
      ),
    ).toEqual([coding]);
    const settings = {
      ...DEFAULT_SERVER_SETTINGS,
      reviewerModelSelection: partner,
      projectSettingsOverrides: {
        [projectId]: { providerInstances: { [claude.instanceId]: { enabled: false } } },
      },
    };
    expect(reviewerSelections(thread, settings, [codex, claude], 0)).toEqual([coding]);
    expect(
      reviewerSelections(
        thread,
        DEFAULT_SERVER_SETTINGS,
        [
          codex,
          {
            ...claude,
            models: claude.models.map((m) => ({ ...m, supportsTextGeneration: false })),
          },
        ],
        0,
      ),
    ).toEqual([coding]);
  });
});
describe("reviewer lifecycle", () => {
  const id = CommandId.make("test-session");
  const started = changeReviewer(undefined, { type: "start" }, id)!;
  const draft = {
    title: "Setting is lost",
    location: "settings.ts:3",
    evidence: "Only memory changes.",
    explanation: "Restarting loses the setting.",
  };
  const pass = {
    session: id,
    key: "code1",
    phase: "reviewing" as const,
    modelSelection: partner,
    findings: [],
  };
  it("retries the failed run once and keeps the last successful check across stops and late results", () => {
    const runId = RunId.make("failed-run");
    const checkedAt = "2026-01-01T10:00:00.000Z";
    const busy = applyReviewerPass(started, pass, id, checkedAt);
    const success = applyReviewerPass(
      busy,
      { ...pass, phase: "watching", findings: [draft] },
      id,
      checkedAt,
    )!;
    const next = { ...pass, key: "code2", runId };
    const checking = applyReviewerPass(success, next, id, checkedAt);
    const failed = applyReviewerPass(
      checking,
      { ...next, phase: "failed" },
      id,
      "2026-01-01T11:00:00.000Z",
    )!;
    expect(failed.lastCheckedAt).toBe(checkedAt);
    const retry = changeReviewer(failed, { type: "retry" }, CommandId.make("retry"))!;
    expect(retry).toMatchObject({
      lastRunId: runId,
      lastPass: null,
      lastCheckedAt: checkedAt,
      findings: success.findings,
    });
    expect(changeReviewer(retry, { type: "retry" }, id)).toBe(retry);
    expect(applyReviewerPass(retry, { ...next, phase: "watching" }, id, checkedAt)).toBe(retry);
    const stopped = changeReviewer(failed, { type: "stop" }, id)!;
    expect(changeReviewer(stopped, { type: "retry" }, id)).toBe(stopped);
    expect(changeReviewer(stopped, { type: "start" }, id)?.lastCheckedAt).toBe(checkedAt);
  });
  it("preserves resolved findings on replay, allows reopening and rejects late results after a stop or restart", () => {
    const busy = applyReviewerPass(started, pass, id, "2026-01-01T10:00:00.000Z");
    const complete = { ...pass, phase: "watching" as const, findings: [draft] };
    const done = applyReviewerPass(busy, complete, id, "2026-01-01T10:00:00.000Z")!;
    const finding = done.findings[0]!;
    const fixed = changeReviewer(
      done,
      { type: "resolve", id: finding.id, status: "fixed", reason: "Persisted" },
      id,
    )!;
    expect(changeReviewer(fixed, { type: "resolve", id: finding.id, status: "fixed" }, id)).toBe(
      fixed,
    );
    expect(applyReviewerPass(fixed, complete, id, "2026-01-01T10:00:00.000Z")?.findings).toEqual(
      fixed.findings,
    );
    const stopped = changeReviewer(fixed, { type: "stop" }, id)!;
    expect(applyReviewerPass(stopped, complete, id, "2026-01-01T10:00:00.000Z")).toBe(stopped);
    const restarted = changeReviewer(stopped, { type: "start" }, CommandId.make("new-session"))!;
    expect(applyReviewerPass(restarted, complete, id, "2026-01-01T10:00:00.000Z")).toBe(restarted);
    expect(
      changeReviewer(restarted, { type: "resolve", id: finding.id, status: "open" }, id)
        ?.findings[0]?.status,
    ).toBe("open");
  });
});
