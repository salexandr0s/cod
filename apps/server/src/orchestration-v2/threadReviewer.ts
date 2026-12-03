import type {
  CommandId,
  ReviewerControl,
  ReviewerPass,
  ThreadReviewer,
} from "@fieldpane/contracts";

export function changeReviewer(
  current: ThreadReviewer | undefined,
  action: ReviewerControl,
  requestId: CommandId,
): ThreadReviewer | undefined {
  switch (action.type) {
    case "start":
      return current?.enabled
        ? current
        : {
            session: requestId,
            enabled: true,
            phase: "watching",
            modelSelection: null,
            lastPass: null,
            lastCheckedAt: current?.lastCheckedAt,
            findings: current?.findings ?? [],
          };
    case "retry":
      return current?.enabled && current.phase === "failed"
        ? { ...current, session: requestId, phase: "watching", lastPass: null }
        : current;
    case "stop":
      return current?.enabled ? { ...current, enabled: false, phase: "watching" } : current;
    case "resolve": {
      const match = current?.findings.find((finding) => finding.id === action.id);
      if (
        !current ||
        !match ||
        (match.status === action.status &&
          (action.reason === undefined || action.reason === match.reason))
      )
        return current;
      return {
        ...current,
        findings: current.findings.map((f) =>
          f.id === action.id ? { ...f, status: action.status, reason: action.reason } : f,
        ),
      };
    }
  }
}
export function applyReviewerPass(
  current: ThreadReviewer | undefined,
  pass: ReviewerPass,
  requestId: CommandId,
  now: string,
): ThreadReviewer | undefined {
  if (!current?.enabled || current.session !== pass.session) return current;
  if (
    pass.phase !== "reviewing" &&
    (current.phase !== "reviewing" || current.lastPass !== pass.key)
  )
    return current;
  const findings = [...current.findings];
  for (const [index, draft] of pass.findings.entries()) {
    const same = (left: string, right: string) =>
      left.trim().toLowerCase() === right.trim().toLowerCase();
    if (findings.some((f) => same(f.location, draft.location) && same(f.title, draft.title)))
      continue;
    const id = `${requestId}-${index}`;
    if (findings.length >= 40) {
      const closed = findings.findIndex((f) => f.status !== "open");
      if (closed < 0) break;
      findings.splice(closed, 1);
    }
    findings.push({ ...draft, id, status: "open" });
  }
  return {
    ...current,
    findings,
    lastPass: pass.key,
    lastRunId: pass.runId,
    lastCheckedAt: pass.phase === "watching" ? now : current.lastCheckedAt,
    phase: pass.phase,
    modelSelection: pass.modelSelection,
  };
}
