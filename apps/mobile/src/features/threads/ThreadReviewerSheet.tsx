import { presentReview, reviewFixRequest } from "@fieldpane/client-runtime/thread-reviewer";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { appendComposerDraftText, getComposerDraftSnapshot } from "../../state/use-composer-drafts";
import { getQueuedRunEdit, queuedEditDraftKey } from "../../state/queued-run-edit";
import { useMessageTimeFormatter } from "./useMessageTimeFormatter";
import { errorDisplayMessage } from "@fieldpane/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@fieldpane/client-runtime/state/runtime";
import * as Dialog from "../../components/ui/Dialog";
import { m } from "../../i18n/messages";
import { useAtomValue } from "@effect/atom-react";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import {
  reviewerModelLabel,
  AuthOrchestrationOperateScope,
  type EnvironmentId,
  type ReviewerControl,
  type ThreadId,
} from "@fieldpane/contracts";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Keyboard, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { SymbolView } from "../../components/ui/AppSymbol";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { useServerConfigs } from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
type Target = { environmentId: EnvironmentId; threadId: ThreadId };

function useReviewer(target: Target) {
  const projection = useAtomValue(environmentThreadDetails.quietThreadAtom(target));
  return projection?.projection.thread.reviewer;
}

function useChangeReviewer(target: Target) {
  const gt = useGT();
  const update = useAtomCommand(threadEnvironment.updateMetadata, "chat reviewer");
  return async (action: ReviewerControl) => {
    const result = await update({
      environmentId: target.environmentId,
      input: { threadId: target.threadId, reviewer: action },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      Dialog.alert(
        gt("Review findings"),
        errorDisplayMessage(squashAtomCommandFailure(result), m) ?? gt("Could not update thread"),
      );
    }
    return result._tag === "Success";
  };
}

export function ThreadReviewerButton({
  target,
  canOperate,
}: {
  target: Target;
  canOperate: boolean;
}) {
  const navigation = useNavigation();
  const gt = useGT();
  const reviewer = useReviewer(target);
  const change = useChangeReviewer(target);
  if (!reviewer && !canOperate) return null;
  const count = reviewer?.findings.filter((f) => f.status === "open").length ?? 0;
  const label = reviewer?.enabled
    ? reviewer.phase === "failed"
      ? gt("Review failed")
      : reviewer.phase === "reviewing"
        ? gt("Reviewing changes")
        : gt("Reviewer on · {count} open", { count })
    : reviewer
      ? gt("Review findings")
      : gt("Start reviewer");
  return (
    <View className="self-start px-3">
      <Button
        label={label}
        icon="eye"
        tone="text"
        size="compact"
        onPress={() => {
          Keyboard.dismiss();
          navigation.navigate("ThreadReviewer", target);
          if (!reviewer && canOperate) void change({ type: "start" });
        }}
      />
    </View>
  );
}

export function ThreadReviewerSheet({ route }: StaticScreenProps<Target>) {
  const target = route.params;
  const messages = useMessages();
  const formatTime = useMessageTimeFormatter();
  const gt = useGT();
  const navigation = useNavigation();
  const reviewer = useReviewer(target);
  const providers = useServerConfigs().get(target.environmentId)?.providers ?? [];
  const canOperate = useEnvironmentScope(target.environmentId, AuthOrchestrationOperateScope);
  const update = useChangeReviewer(target);
  const [closed, setClosed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const insets = useSafeAreaInsets();
  async function change(action: ReviewerControl) {
    setPending(true);
    const success = await update(action);
    if (success && action.type === "resolve") setExpanded(null);
    setPending(false);
  }
  const view = presentReview(reviewer, closed, messages);
  function draftFix(request: string) {
    const threadKey = scopedThreadKey(target.environmentId, target.threadId);
    const edit = getQueuedRunEdit(threadKey);
    const key = edit ? queuedEditDraftKey(threadKey, edit.runId) : threadKey;
    const prefix = getComposerDraftSnapshot(key).text.length ? "\n\n" : "";
    appendComposerDraftText(key, prefix + request);
    navigation.goBack();
  }
  return (
    <View className="flex-1 bg-sheet" accessibilityViewIsModal>
      <SheetHeader
        presentation="native"
        title={gt("Review findings")}
        onClose={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-4 px-4 py-4">
          <View className="flex-row items-center gap-3">
            <View className="size-10 items-center justify-center rounded-full bg-subtle">
              <SymbolView
                name={view.failed ? "exclamationmark.circle" : view.enabled ? "eye" : "eye.slash"}
                size={20}
                tintColorClassName={view.failed ? "accent-warning-foreground" : "accent-icon"}
              />
            </View>
            <View className="min-w-0 flex-1">
              <AppText accessibilityLiveRegion="polite" className="font-fieldpane-medium">
                {view.status}
              </AppText>
              {reviewer?.modelSelection && (
                <AppText className="text-sm text-foreground-muted">
                  {reviewerModelLabel(reviewer.modelSelection, providers)}
                </AppText>
              )}
            </View>
          </View>
          <View className="flex-row rounded-xl bg-subtle p-1">
            {[false, true].map((history) => (
              <Pressable
                key={String(history)}
                accessibilityRole="button"
                accessibilityState={{ selected: closed === history }}
                className={`min-h-[48px] flex-1 items-center justify-center rounded-lg px-2 ${closed === history ? "bg-card" : ""}`}
                onPress={() => {
                  setClosed(history);
                  setExpanded(null);
                }}
              >
                <AppText
                  className={`text-sm font-fieldpane-medium ${closed === history ? "text-foreground" : "text-foreground-muted"}`}
                >
                  {history
                    ? gt("Closed ({count})", { count: view.closedCount })
                    : gt("Open ({count})", { count: view.openCount })}
                </AppText>
              </Pressable>
            ))}
          </View>
          {view.failure && (
            <View className="gap-2 rounded-xl border border-warning-border px-3 py-3">
              <AppText className="text-sm text-warning-foreground">{view.failure}</AppText>
              {canOperate && (
                <Button
                  label={gt("Retry review")}
                  size="compact"
                  disabled={pending}
                  onPress={() => void change({ type: "retry" })}
                />
              )}
            </View>
          )}
          {view.visible.length === 0 && view.empty && (
            <View className="min-h-24 items-center justify-center rounded-xl border border-border px-4 py-3">
              <AppText className="text-center text-sm text-foreground-muted">{view.empty}</AppText>
            </View>
          )}
          {view.visible.map((finding) => {
            const shown = expanded === finding.id;
            return (
              <View
                key={finding.id}
                className="overflow-hidden rounded-2xl border border-border bg-card"
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: shown }}
                  className="min-h-14 flex-row items-start gap-2.5 px-3.5 py-3.5 active:bg-subtle"
                  onPress={() => setExpanded(shown ? null : finding.id)}
                >
                  <View className="pt-0.5">
                    <SymbolView
                      name={
                        finding.status === "open"
                          ? "circle.inset.filled"
                          : finding.status === "fixed"
                            ? "checkmark.circle"
                            : "circle.dashed"
                      }
                      size={17}
                      tintColorClassName={
                        finding.status === "open" ? "accent-warning-foreground" : "accent-icon"
                      }
                    />
                  </View>
                  <View className="min-w-0 flex-1 gap-1">
                    <AppText className="font-fieldpane-bold text-sm">{finding.title}</AppText>
                    {finding.location.length > 0 && (
                      <AppText
                        numberOfLines={shown ? undefined : 2}
                        className="font-mono text-2xs text-foreground-muted"
                      >
                        {finding.location}
                      </AppText>
                    )}
                    {closed && (
                      <AppText className="text-xs text-foreground-muted">
                        {finding.status === "fixed" ? gt("Fixed") : gt("Dismissed")}
                      </AppText>
                    )}
                  </View>
                  <SymbolView
                    name={shown ? "chevron.up" : "chevron.down"}
                    size={15}
                    tintColorClassName="accent-icon"
                  />
                </Pressable>
                {shown && (
                  <View className="gap-3 px-3.5 pb-3.5">
                    <AppText selectable className="text-sm">
                      {finding.explanation}
                    </AppText>
                    <View className="gap-1 rounded-lg bg-subtle px-3 py-2.5">
                      <AppText className="font-fieldpane-medium text-xs text-foreground-muted">
                        {gt("Evidence")}
                      </AppText>
                      <AppText selectable className="font-mono text-xs">
                        {finding.evidence}
                      </AppText>
                    </View>
                    {finding.reason && (
                      <AppText selectable className="text-sm text-foreground-muted">
                        {finding.reason}
                      </AppText>
                    )}
                    {canOperate && (
                      <View className="gap-1.5">
                        {!closed && (
                          <Button
                            label={gt("Draft fix request")}
                            icon="bubble.left"
                            tone="primary"
                            fullWidth
                            size="compact"
                            disabled={pending}
                            onPress={() => draftFix(reviewFixRequest(finding))}
                          />
                        )}
                        <View className="flex-row flex-wrap items-center gap-1">
                          <Button
                            label={closed ? gt("Reopen") : gt("Mark fixed")}
                            size="compact"
                            disabled={pending}
                            onPress={() =>
                              void change({
                                type: "resolve",
                                id: finding.id,
                                status: closed ? "open" : "fixed",
                              })
                            }
                          />
                          {!closed && (
                            <Button
                              label={gt("Dismiss")}
                              tone="text"
                              size="compact"
                              disabled={pending}
                              onPress={() =>
                                void change({
                                  type: "resolve",
                                  id: finding.id,
                                  status: "dismissed",
                                })
                              }
                            />
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })}
          <View className="flex-row flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            {reviewer?.lastCheckedAt && (
              <AppText className="shrink text-xs text-foreground-muted">
                {gt("Last checked {time}", { time: formatTime(reviewer.lastCheckedAt) })}
              </AppText>
            )}
            {canOperate && (
              <Button
                label={view.enabled ? gt("Stop reviewer") : gt("Start reviewer")}
                tone={view.enabled ? "text" : "secondary"}
                size="compact"
                disabled={pending}
                onPress={() => void change({ type: view.enabled ? "stop" : "start" })}
              />
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
