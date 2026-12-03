import { createFileRoute } from "@tanstack/react-router";

import { DiscoverProjectsPage } from "../components/DiscoverProjectsDialog";

export const Route = createFileRoute("/_chat/discover-projects")({
  component: DiscoverProjectsPage,
});
