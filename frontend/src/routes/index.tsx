import { createFileRoute } from "@tanstack/react-router";

import { DashboardPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Howell Service Desk | Dashboard" },
      {
        name: "description",
        content: "View Howell service requests, ticket progress, and support team updates.",
      },
      { property: "og:title", content: "Howell Service Desk | Dashboard" },
      {
        property: "og:description",
        content: "View Howell service requests, ticket progress, and support team updates.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});
