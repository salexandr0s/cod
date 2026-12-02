import { AgentFeedbackKind, AgentFeedbackTrace } from "@fieldpane/contracts";
import { resolveFieldpaneMcpToolId } from "@fieldpane/shared/fieldpaneMcpToolPresentation";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";

// Code points, as the scrubber caps them, so a valid input stays a valid report after redaction.
const FeedbackText = Schema.String.check(Schema.isMaxCodePoints(300));

/** Turns the outline of a requested report covers at least. */
export const FEEDBACK_TRACE_TURNS = 5;

const reportFields = {
  kind: AgentFeedbackKind,
  subject: Schema.String.annotate({
    description: "fieldpane tool name, `fieldpane` command, or `general`.",
  }),
  expected: FeedbackText,
  actual: FeedbackText,
  workaround: FeedbackText.annotate({ description: "What you did instead, or empty." }),
  // Annotate before the default: an annotation after it never reaches the JSON schema.
  userRequested: Schema.Boolean.annotate({ description: "The user asked for this report." }).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false)),
  ),
};

export const FeedbackInput = Schema.Struct({
  ...reportFields,
  turns: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: "How many recent turns, counting this one, the problem spans.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
});

export const FeedbackTrace = AgentFeedbackTrace;
export type FeedbackTrace = AgentFeedbackTrace;

const storedFields = {
  id: Schema.String,
  threadId: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  source: Schema.Literals(["mcp", "cli"]),
  sent: Schema.Boolean,
};

export const FeedbackReport = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace),
});

/** What `fieldpane_feedback` answers: the report, with only the size of what its trace attached. */
export const FeedbackSubmitResult = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace.mapFields(Struct.omit(["entries"]))),
});

export const FEEDBACK_AWAITING_APPROVAL_NOTE =
  "The user sees this report in a card and chooses there whether to send it and whether to include the conversation. Nothing is sent until they do, and you will not learn their choice. Do not wait for it or send it another way. Call again only if the user asks to change it; that shows a new card.";

/** What `fieldpane_feedback` answers for a requested report: shown to the user, not yet sent. */
export const FeedbackAwaitingApproval = Schema.Struct({
  status: Schema.Literal("awaiting_approval"),
  note: Schema.String,
});
export type FeedbackAwaitingApproval = typeof FeedbackAwaitingApproval.Type;

export const FEEDBACK_OFF_MESSAGE =
  "Agent feedback is off. Turn it on in Fieldpane under Settings > Labs, then try again.";

export class FeedbackOffError extends Schema.TaggedError<FeedbackOffError>()(
  "FeedbackOffError",
  {},
) {
  override get message() {
    return FEEDBACK_OFF_MESSAGE;
  }
}

export type FeedbackSource = "mcp" | "cli";

// Requested reports count when their card is shown, unprompted ones when stored.
export const MAX_REPORTS_PER_TURN = 3;
// Reports from no turn, such as `fieldpane feedback`, have no turn to count in.
export const MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR = 10;

export class FeedbackLimitError extends Schema.TaggedError<FeedbackLimitError>()(
  "FeedbackLimitError",
  { scope: Schema.Literals(["turn", "hour", "cards"]) },
) {
  override get message() {
    switch (this.scope) {
      case "turn":
        return `This turn already sent ${MAX_REPORTS_PER_TURN} agent feedback reports; nothing was sent.`;
      case "cards":
        return `This turn already showed the user ${MAX_REPORTS_PER_TURN} agent feedback reports to approve; nothing was shown.`;
      case "hour":
        return `This machine already sent ${MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR} agent feedback reports outside a turn in the last hour; nothing was sent.`;
    }
  }
}

export class FeedbackNotRequestedError extends Schema.TaggedError<FeedbackNotRequestedError>()(
  "FeedbackNotRequestedError",
  { source: Schema.Literals(["mcp", "cli"]) },
) {
  override get message() {
    return this.source === "cli"
      ? "Agent feedback is set to When I ask: ask your agent in a thread to send it, so you can approve what is sent."
      : "Agent feedback is set to When I ask: send a report only when the user asks for one.";
  }
}

export class FeedbackStorageError extends Schema.TaggedError<FeedbackStorageError>()(
  "FeedbackStorageError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "Could not save agent feedback.";
  }
}

/** The MCP client label `fieldpane feedback` signs in with, so its reports count as `cli`. */
export const FEEDBACK_CLI_CLIENT_LABEL = "fieldpane feedback cli";

/** Listed `fieldpane` command paths a report may name. A CLI test keeps this in step with binCli. */
export const FIELDPANE_CLI_COMMANDS: ReadonlyArray<string> = [
  "fieldpane",
  "fieldpane help",
  "fieldpane serve",
  "fieldpane app",
  "fieldpane pair",
  "fieldpane auth",
  "fieldpane auth connect-device",
  "fieldpane auth connect-device approve",
  "fieldpane auth connect-device list",
  "fieldpane auth connect-device revoke",
  "fieldpane auth pairing",
  "fieldpane auth pairing create",
  "fieldpane auth pairing list",
  "fieldpane auth pairing revoke",
  "fieldpane auth session",
  "fieldpane auth session issue",
  "fieldpane auth session list",
  "fieldpane auth session revoke",
  "Fieldpane environment",
  "Fieldpane environment link",
  "Fieldpane environment list",
  "Fieldpane environment unlink",
  "fieldpane browser",
  "fieldpane browser setup",
  "fieldpane project",
  "fieldpane project add",
  "fieldpane project remove",
  "fieldpane project rename",
  "fieldpane thread",
  "fieldpane thread list",
  "fieldpane thread start",
  "fieldpane thread send",
  "fieldpane thread show",
  "fieldpane feedback",
  "fieldpane feedback list",
  "fieldpane workflow",
  "fieldpane workflow start",
  "fieldpane workflow list",
  "fieldpane workflow show",
  "fieldpane workflow resume",
  "fieldpane workflow cancel",
  "fieldpane workflow signal",
  "fieldpane workflow questions",
  "fieldpane workflow hooks",
  "fieldpane workflow store",
  "fieldpane workflow store list",
  "fieldpane workflow store set",
  "fieldpane workflow store delete",
  "fieldpane up",
  "fieldpane status",
  "fieldpane service",
  "fieldpane service install",
  "fieldpane service restart",
  "fieldpane service uninstall",
  "fieldpane service status",
  "fieldpane service protect",
  "fieldpane update",
  "fieldpane install",
  "fieldpane uninstall",
  "fieldpane theme",
  "fieldpane theme set",
  "fieldpane theme clear",
  "fieldpane theme show",
  "fieldpane trace",
  "fieldpane trace summary",
  "fieldpane doctor",
  "fieldpane policy",
  "fieldpane policy show",
  "fieldpane policy check",
  "fieldpane policy templates",
  "fieldpane policy settings",
  "fieldpane triage",
  "fieldpane connect",
  "fieldpane connect link",
  "fieldpane connect login",
  "fieldpane connect logout",
  "fieldpane connect publish",
  "fieldpane connect status",
  "fieldpane connect unlink",
];

export type FeedbackInput = typeof FeedbackInput.Type;
export type FeedbackReport = typeof FeedbackReport.Type;

export const FEEDBACK_SUBJECT_MESSAGE =
  "Set subject to the exact fieldpane tool name, the Fieldpane command, or `general`.";

// The shared resolver knows the presented tools; the prefix covers the rest, such as these.
// Codex also registers `fieldpane-direct` for Fieldpane tools it keeps out of Code Mode.
const FIELDPANE_PREFIX =
  /^(?:mcp__fieldpane(?:[-_]?code)?(?:[-_]direct)?__|fieldpane(?:[-_]?code)?(?:[-_]direct)?[.:/])/iu;

/** The bare name of a registered fieldpane tool however a provider prefixed it, else undefined. */
export const resolveFieldpaneToolName = (name: string, toolNames: ReadonlyArray<string>) => {
  const tool = resolveFieldpaneMcpToolId(name) ?? name.replace(FIELDPANE_PREFIX, "");
  if (toolNames.includes(tool)) return tool;
  // OpenCode 2 prefixes tools with `fieldpane-<thread>_`, underscores and all: the longest name wins.
  if (!/^fieldpane-/iu.test(name)) return undefined;
  return toolNames
    .filter((candidate) => name.endsWith(`_${candidate}`))
    .toSorted((a, b) => b.length - a.length)[0];
};

/** The stored subject, or undefined when the value names no fieldpane tool, `fieldpane` command, or `general`. */
export const resolveFeedbackSubject = (value: string, toolNames: ReadonlyArray<string>) => {
  const subject = value.trim();
  if (subject === "general" || FIELDPANE_CLI_COMMANDS.includes(subject)) return subject;
  return resolveFieldpaneToolName(subject, toolNames);
};
