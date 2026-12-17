import { createFileRoute } from "@tanstack/react-router";

import { ReportsPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/reports")({
  head: () => ({
    meta: [
      { title: "Reports & analytics | Howell Service Desk" },
      {
        name: "description",
        content: "Review Howell ticket volumes, status, priority, and service-level reporting.",
      },
      { property: "og:title", content: "Reports & analytics | Howell Service Desk" },
      {
        property: "og:description",
        content: "Review Howell ticket volumes, status, priority, and service-level reporting.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportsPage,
});
