import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_chat/settings/plugins")({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/plugins",
      search: search.machine ? { machine: search.machine } : {},
      replace: true,
    });
  },
});
