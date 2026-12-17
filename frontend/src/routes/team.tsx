import { createFileRoute } from "@tanstack/react-router";

import { TeamPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/team")({
  head: () => ({
    meta: [
      { title: "Team management | Howell Service Desk" },
      {
        name: "description",
        content: "Review Howell demo staff profiles, roles, and department assignments.",
      },
      { property: "og:title", content: "Team management | Howell Service Desk" },
      {
        property: "og:description",
        content: "Review Howell demo staff profiles, roles, and department assignments.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TeamPage,
});
