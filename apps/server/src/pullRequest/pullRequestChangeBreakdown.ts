import type { PullRequestChangeBreakdown } from "@fieldpane/contracts";
import { summarizeChangedFiles } from "@fieldpane/shared/changedFileKind";
import type { ProviderFileStats } from "@fieldpane/source-control-core/server/PullRequestProvider";

export function toChangeBreakdown(stats: ProviderFileStats): PullRequestChangeBreakdown {
  if (stats.truncated) return null;
  return summarizeChangedFiles(stats.files);
}
