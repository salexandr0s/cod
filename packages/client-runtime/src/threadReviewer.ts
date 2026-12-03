import {
  resolveProjectProviderInstanceEnabled,
  type ProjectId,
  type ServerProvider,
  type ServerSettings,
  type ThreadReviewer,
} from "@fieldpane/contracts";
import { msg } from "gt-i18n";
import type { MFunctionType } from "gt-i18n/types";

export function reviewerModelOptions(
  targets: ReadonlyArray<{
    providers: readonly ServerProvider[];
    settings: ServerSettings;
    projectId: ProjectId | null;
  }>,
) {
  const catalogs = targets.map(({ providers, settings, projectId }) =>
    providers
      .filter(
        (provider) =>
          provider.enabled &&
          provider.installed &&
          provider.supportsTextGeneration !== false &&
          resolveProjectProviderInstanceEnabled(settings, projectId, provider.instanceId),
      )
      .flatMap((provider) =>
        provider.models
          .filter((model) => !model.isLegacy && model.supportsTextGeneration !== false)
          .map((model) => ({
            key: JSON.stringify([provider.instanceId, model.slug]),
            driver: provider.driver,
            providerName: provider.displayName ?? provider.driver,
            name: model.name,
            selection: { instanceId: provider.instanceId, model: model.slug },
          })),
      ),
  );
  const [first, ...others] = catalogs;
  const available = others.map(
    (catalog) => new Map(catalog.map((option) => [option.key, option.driver])),
  );
  return (
    first?.filter((option) =>
      available.every((catalog) => catalog.get(option.key) === option.driver),
    ) ?? []
  );
}

export function presentReview(
  reviewer: ThreadReviewer | undefined,
  closed: boolean,
  resolve: MFunctionType,
) {
  const enabled = reviewer?.enabled === true;
  const failed = enabled && reviewer.phase === "failed";
  const reviewing = enabled && reviewer.phase === "reviewing";
  const findings = reviewer?.findings ?? [];
  const openCount = findings.filter((finding) => finding.status === "open").length;
  const status = !enabled
    ? resolve(msg("Reviewer off"))
    : failed
      ? resolve(msg("Review failed"))
      : reviewing
        ? resolve(msg("Reviewing changes"))
        : resolve(msg("Watching for changes"));
  const failure = !failed
    ? null
    : reviewer.modelSelection
      ? resolve(msg("The model could not finish this review. You can retry the same changes."))
      : resolve(
          msg("No review model is available. Check the default reviewer in Settings, then retry."),
        );
  const empty = closed
    ? resolve(msg("No closed findings."))
    : failed
      ? null
      : !enabled
        ? resolve(msg("Start the reviewer to check this chat’s changes."))
        : reviewing
          ? resolve(msg("Checking the latest changes…"))
          : reviewer.lastCheckedAt || reviewer.lastPass
            ? resolve(msg("No open findings."))
            : resolve(msg("Waiting for the first edit or command."));
  return {
    enabled,
    failed,
    status,
    failure,
    empty,
    openCount,
    closedCount: findings.length - openCount,
    visible: findings.filter((finding) => (finding.status !== "open") === closed).reverse(),
  };
}

export function reviewFixRequest(finding: ThreadReviewer["findings"][number]): string {
  const location = finding.location ? ` (${finding.location})` : "";
  // oxlint-disable-next-line fieldpane/no-untranslated-copy -- This draft is a prompt for the coding agent.
  return `Please investigate and fix this review finding: ${finding.title}${location}.\n\n${finding.explanation}\n\nEvidence: ${finding.evidence}\n\nReview finding ID: ${finding.id}`;
}
