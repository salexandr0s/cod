import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ThreadId } from "@fieldpane/contracts";
import { useGT } from "gt-react";
import { Link } from "@tanstack/react-router";
import { Button } from "../ui/button";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

export function PluginAccountChoices({
  environmentId,
  threadId,
}: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
}) {
  const gt = useGT();
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const allowed = useAtomValue(serverEnvironment.pluginsChoose.permissionAtom(environmentId));
  const requests = useEnvironmentQuery(
    config?.environment.capabilities.hostedPlugins && allowed
      ? serverEnvironment.pluginsWatchChoices({ environmentId, input: { threadId } })
      : null,
  );
  const choose = useAtomCommand(serverEnvironment.pluginsChoose);
  return requests.data?.map((q) => (
    <section key={q.requestId} className="my-2 rounded-lg border border-border p-3">
      <p className="text-sm font-medium">
        {gt("Choose an account for {service}", { service: q.serviceName })}
      </p>
      {q.previousLabel && (
        <p className="text-sm text-muted-foreground">
          {gt("{account} is unavailable.", { account: q.previousLabel })}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {q.choices.map((item) => (
          <Button
            size="sm"
            variant="outline"
            key={item.id}
            onClick={() =>
              void choose({
                environmentId,
                input: {
                  threadId,
                  serviceId: q.serviceId,
                  requestId: q.requestId,
                  connectionId: item.id,
                },
              })
            }
          >
            {item.label}
          </Button>
        ))}
        <Link
          to="/plugins"
          search={{ machine: environmentId }}
          className="self-center text-sm underline"
        >
          {gt("Manage plugins")}
        </Link>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            void choose({
              environmentId,
              input: {
                threadId,
                serviceId: q.serviceId,
                requestId: q.requestId,
                connectionId: null,
              },
            })
          }
        >
          {gt("Cancel")}
        </Button>
      </div>
    </section>
  ));
}
