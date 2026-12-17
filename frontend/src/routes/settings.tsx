import { createFileRoute } from "@tanstack/react-router";

import { SettingsPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Service desk settings | Howell Service Desk" },
      {
        name: "description",
        content: "Manage Howell demo teams, request types, service levels, and reminders.",
      },
      { property: "og:title", content: "Service desk settings | Howell Service Desk" },
      {
        property: "og:description",
        content: "Manage Howell demo teams, request types, service levels, and reminders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});
