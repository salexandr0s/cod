import { useAtomValue } from "@effect/atom-react";
import { errorDisplayMessage } from "@fieldpane/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@fieldpane/client-runtime/state/runtime";
import { presentReview, reviewFixRequest } from "@fieldpane/client-runtime/thread-reviewer";
import {
  reviewerModelLabel,
  type EnvironmentId,
  type ReviewerControl as Action,
  type ServerProvider,
  type ThreadId,
  type ThreadReviewer,
  type TimestampFormat,
} from "@fieldpane/contracts";
import { useGT, useMessages } from "gt-react";
import {
  CheckIcon,
  ChevronDownIcon,
  CircleDotIcon,
  CircleCheckIcon,
  CircleMinusIcon,
  Clock3Icon,
  EyeIcon,
  FileCode2Icon,
  MessageSquarePlusIcon,
  RotateCcwIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { m } from "~/i18n/messages";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { formatDateTimeTimestamp } from "~/timestampFormat";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { toastManager } from "../ui/toast";
import { reviewerDialogThreadAtom, showReviewerDialog } from "./reviewerDialogState";

export function ReviewerControl({
  providers,
  environmentId,
  threadId,
  reviewer,
  canOperate,
  timestampFormat,
  onDraftFix,
}: {
  providers: readonly ServerProvider[];
  environmentId: EnvironmentId;
  threadId: ThreadId;
  reviewer: ThreadReviewer | undefined;
  canOperate: boolean;
  timestampFormat: TimestampFormat;
  onDraftFix: (request: string) => boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const target = useAtomValue(reviewerDialogThreadAtom);
  const open = target?.environmentId === environmentId && target.threadId === threadId;
  const setOpen = (value: boolean) =>
    showReviewerDialog(value ? { environmentId, threadId } : null);
  const [closed, setClosed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const prefix = useId();
  const update = useAtomCommand(threadEnvironment.updateMetadata, "chat reviewer");
  async function change(action: Action) {
    setPending(true);
    const result = await update({ environmentId, input: { threadId, reviewer: action } });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: gt("Review findings"),
        description:
          errorDisplayMessage(squashAtomCommandFailure(result), m) ?? gt("An error occurred."),
      });
    } else if (result._tag === "Success" && action.type === "resolve") {
      setExpanded(null);
    }
    setPending(false);
  }
  const view = presentReview(reviewer, closed, messages);
  const buttonLabel = view.enabled
    ? reviewer?.phase === "watching"
      ? gt("Reviewer on")
      : view.status
    : reviewer
      ? gt("Review findings")
      : gt("Start reviewer");
  if (!canOperate && !reviewer) return null;
  return (
    <div className="shrink-0 [-webkit-app-region:no-drag]">
      <Button
        size="xs"
        variant="ghost"
        aria-label={buttonLabel}
        title={buttonLabel}
        onClick={() => {
          setOpen(true);
          if (!reviewer && canOperate) void change({ type: "start" });
        }}
      >
        <EyeIcon />
        <span className="hidden sm:inline">{buttonLabel}</span>
        {view.openCount > 0 && (
          <span className="rounded-full bg-warning-surface px-1.5 font-mono text-xs text-warning-foreground tabular-nums">
            {view.openCount}
          </span>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{gt("Review findings")}</DialogTitle>
            <DialogDescription>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={`size-2 rounded-full ${view.failed ? "bg-warning" : view.enabled ? "bg-success" : "bg-muted-foreground"}`}
                />
                {view.status}
              </span>
              {reviewer?.modelSelection && (
                <span> · {reviewerModelLabel(reviewer.modelSelection, providers)}</span>
              )}
            </DialogDescription>
            <div className="mt-2 flex gap-1" role="group" aria-label={gt("Filter findings")}>
              {[false, true].map((history) => (
                <Button
                  key={String(history)}
                  size="sm"
                  variant={closed === history ? "secondary" : "ghost-muted"}
                  aria-pressed={closed === history}
                  onClick={() => {
                    setClosed(history);
                    setExpanded(null);
                  }}
                >
                  {history ? gt("Closed") : gt("Open")}{" "}
                  <span className="font-mono text-xs tabular-nums">
                    {history ? view.closedCount : view.openCount}
                  </span>
                </Button>
              ))}
            </div>
          </DialogHeader>
          <DialogPanel>
            {view.failure && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-surface px-3 py-2.5 text-sm text-warning-foreground"
              >
                <span className="min-w-40 flex-1">{view.failure}</span>
                {canOperate && (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={pending}
                    onClick={() => void change({ type: "retry" })}
                  >
                    <RotateCcwIcon />
                    {gt("Retry review")}
                  </Button>
                )}
              </div>
            )}
            {view.visible.length > 0 ? (
              <ul className="space-y-2">
                {view.visible.map((finding) => {
                  const shown = expanded === finding.id;
                  const Icon =
                    finding.status === "open"
                      ? CircleDotIcon
                      : finding.status === "fixed"
                        ? CircleCheckIcon
                        : CircleMinusIcon;
                  const id = `${prefix}-${finding.id}`;
                  return (
                    <li
                      key={finding.id}
                      className="overflow-hidden rounded-xl border border-border"
                    >
                      <button
                        type="button"
                        aria-expanded={shown}
                        aria-controls={id}
                        onClick={() => setExpanded(shown ? null : finding.id)}
                        className="flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-start hover:bg-accent/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                      >
                        <Icon
                          aria-hidden
                          className={`mt-0.5 size-4 shrink-0 ${finding.status === "open" ? "text-warning-foreground" : finding.status === "fixed" ? "text-success-foreground" : "text-muted-foreground"}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block wrap-anywhere text-sm font-semibold">
                            {finding.title}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            {finding.location && (
                              <span className="inline-flex min-w-0 items-center gap-1">
                                <FileCode2Icon aria-hidden className="size-3 shrink-0" />
                                <span
                                  className={
                                    shown ? "wrap-anywhere font-mono" : "truncate font-mono"
                                  }
                                >
                                  {finding.location}
                                </span>
                              </span>
                            )}
                            {closed && (
                              <span>
                                {finding.status === "fixed" ? gt("Fixed") : gt("Dismissed")}
                              </span>
                            )}
                          </span>
                        </span>
                        <ChevronDownIcon
                          aria-hidden
                          className={`mt-0.5 size-4 shrink-0 text-muted-foreground ${shown ? "rotate-180" : ""}`}
                        />
                      </button>
                      <div id={id} hidden={!shown}>
                        {shown && (
                          <div className="space-y-3 px-4 pb-4 sm:pl-11">
                            <p className="wrap-anywhere text-sm leading-relaxed whitespace-pre-wrap">
                              {finding.explanation}
                            </p>
                            <div className="rounded-md bg-muted/65 px-3 py-2.5">
                              <p className="mb-1 text-xs font-medium text-muted-foreground">
                                {gt("Evidence")}
                              </p>
                              <p className="wrap-anywhere font-mono text-xs leading-relaxed whitespace-pre-wrap">
                                {finding.evidence}
                              </p>
                            </div>
                            {finding.reason && (
                              <p className="wrap-anywhere text-sm text-muted-foreground">
                                {finding.reason}
                              </p>
                            )}
                            {canOperate && (
                              <div className="flex flex-wrap gap-1.5">
                                {closed ? (
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    disabled={pending}
                                    onClick={() =>
                                      void change({
                                        type: "resolve",
                                        id: finding.id,
                                        status: "open",
                                      })
                                    }
                                  >
                                    <RotateCcwIcon />
                                    {gt("Reopen")}
                                  </Button>
                                ) : (
                                  <>
                                    <Button
                                      size="xs"
                                      disabled={pending}
                                      onClick={() => {
                                        if (onDraftFix(reviewFixRequest(finding))) setOpen(false);
                                      }}
                                    >
                                      <MessageSquarePlusIcon />
                                      {gt("Draft fix request")}
                                    </Button>
                                    <Button
                                      size="xs"
                                      variant="outline"
                                      disabled={pending}
                                      onClick={() =>
                                        void change({
                                          type: "resolve",
                                          id: finding.id,
                                          status: "fixed",
                                        })
                                      }
                                    >
                                      <CheckIcon />
                                      {gt("Mark fixed")}
                                    </Button>
                                    <Button
                                      size="xs"
                                      variant="ghost-muted"
                                      disabled={pending}
                                      onClick={() =>
                                        void change({
                                          type: "resolve",
                                          id: finding.id,
                                          status: "dismissed",
                                        })
                                      }
                                    >
                                      {gt("Dismiss")}
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              view.empty && (
                <div
                  role="status"
                  className="grid min-h-28 place-content-center justify-items-center gap-2 rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground"
                >
                  <EyeIcon aria-hidden className="size-5" />
                  {view.empty}
                </div>
              )
            )}
          </DialogPanel>
          <DialogFooter>
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {reviewer?.lastCheckedAt && (
                  <>
                    <Clock3Icon aria-hidden className="size-3.5" />
                    {gt("Last checked {time}", {
                      time: formatDateTimeTimestamp(reviewer.lastCheckedAt, timestampFormat),
                    })}
                  </>
                )}
              </span>
              {canOperate && (
                <Button
                  variant={view.enabled ? "ghost-muted" : "outline"}
                  size="xs"
                  disabled={pending}
                  onClick={() => void change({ type: view.enabled ? "stop" : "start" })}
                >
                  {view.enabled ? gt("Stop reviewer") : gt("Start reviewer")}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </div>
  );
}
