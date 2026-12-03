import { useAtomValue } from "@effect/atom-react";
import { PROVIDER_DISPLAY_NAMES } from "@fieldpane/contracts";
import {
  collectHttpQuotaSources,
  collectLimitAccounts,
  remainingPercent,
} from "@fieldpane/shared/usageLimits";
import { collectLimitNotices, limitsNotice } from "@fieldpane/shared/usageLimitsCopy";
import { useGT, useMessages } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";

import { ensureLocalApi } from "../../localApi";
import { environmentPresentations } from "../../state/presentation";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { RedactedSensitiveText } from "../settings/RedactedSensitiveText";
import { Button } from "../ui/button";

export function UsageSidebarSummary() {
  const gt = useGT();
  const messages = useMessages();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const accounts = collectLimitAccounts(presentations, { includeUnreported: true });
  const groups = [
    ...accounts.map((account) => {
      const provider = PROVIDER_DISPLAY_NAMES[account.driver] ?? account.driver;
      const instance =
        account.redeem && "instanceId" in account.redeem.input
          ? account.redeem.input.instanceId
          : undefined;
      const name =
        account.displayName?.toLowerCase() !== provider.toLowerCase() ? account.displayName : null;
      const identity =
        name ??
        account.email ??
        (instance && String(instance) !== String(account.driver) ? instance : null) ??
        account.sourceLabel ??
        account.environments.map((entry) => entry.label).join(", ");
      return {
        key: account.key,
        driver: account.driver,
        label: provider,
        plan: account.plan,
        identity,
        windows: account.limits.windows,
        credits: account.limits.resetCredits?.availableCount,
        notice: limitsNotice(account.limits, messages),
        external: account.limits.externalUsage,
      };
    }),
    ...collectHttpQuotaSources(presentations).flatMap((source) =>
      (source.quotaAccounts ?? []).map((account) => ({
        key: JSON.stringify([source.key, account.id]),
        driver: undefined,
        label: source.label,
        plan: undefined,
        identity: account.label,
        windows: account.windows,
        credits: undefined,
        notice: account.windows.length ? null : gt("No limits reported."),
        external: undefined,
      })),
    ),
  ];

  return (
    <div className="max-h-80 divide-y overflow-y-auto overscroll-contain border-t">
      {groups.map(({ external, ...group }) => (
        <section key={group.key} className="px-3 py-2">
          <h3 className="flex items-center gap-1.5 text-xs font-medium">
            {group.driver && (
              <ProviderInstanceIcon
                driverKind={group.driver}
                displayName={group.label}
                size="compact"
              />
            )}
            <span className="min-w-0 break-words">{group.label}</span>
            {group.identity && (
              <>
                <span aria-hidden className="text-muted-foreground">
                  ·
                </span>
                {group.identity.includes("@") ? (
                  <RedactedSensitiveText
                    value={group.identity}
                    ariaLabel={gt("Toggle account label visibility")}
                    revealTooltip={gt("Click to reveal account")}
                    hideTooltip={gt("Click to hide account")}
                    className="truncate text-xs"
                  />
                ) : (
                  <span className="min-w-0 break-words">{group.identity}</span>
                )}
              </>
            )}
          </h3>
          {group.plan && <p className="break-words text-xs text-muted-foreground">{group.plan}</p>}
          {(group.windows.length > 0 || group.credits !== undefined) && (
            <dl className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 text-sm">
              {group.windows.map((window) => (
                <div key={JSON.stringify([window.kind, window.id])} className="contents">
                  <dt>{window.label}</dt>
                  <dd className="text-end tabular-nums">
                    {gt("{remaining}% left", { remaining: remainingPercent(window) })}
                  </dd>
                </div>
              ))}
              {group.credits !== undefined && (
                <>
                  <dt>{gt("Reset credits")}</dt>
                  <dd className="text-end tabular-nums">{group.credits}</dd>
                </>
              )}
            </dl>
          )}
          {group.notice && <p className="mt-1 text-xs text-muted-foreground">{group.notice}</p>}
          {external && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void ensureLocalApi().shell.openExternal(external.url)}
            >
              {gt("Manage usage")} <ExternalLinkIcon aria-hidden />
            </Button>
          )}
        </section>
      ))}
      {groups.length === 0 && (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          {collectLimitNotices(presentations, messages)[0] ?? gt("No limits reported.")}
        </p>
      )}
    </div>
  );
}
