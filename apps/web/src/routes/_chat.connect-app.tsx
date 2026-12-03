import { EnvironmentId } from "@fieldpane/contracts";
import { createFileRoute } from "@tanstack/react-router";

import { UseInAnotherAppPage } from "../components/mcp/UseInAnotherAppDialog";

export const Route = createFileRoute("/_chat/connect-app")({
  validateSearch: (raw: Record<string, unknown>) =>
    typeof raw.environmentId === "string" && raw.environmentId.trim()
      ? { environmentId: EnvironmentId.make(raw.environmentId) }
      : {},
  component: ConnectAppPage,
});

function ConnectAppPage() {
  return <UseInAnotherAppPage requested={Route.useSearch().environmentId ?? null} />;
}
