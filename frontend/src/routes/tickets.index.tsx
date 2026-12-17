import { createFileRoute } from "@tanstack/react-router";

import { TicketsPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/tickets/")({
  head: () => ({
    meta: [
      { title: "Ticket queue | Howell Service Desk" },
      { name: "description", content: "Search, filter, and review Howell service desk tickets." },
      { property: "og:title", content: "Ticket queue | Howell Service Desk" },
      {
        property: "og:description",
        content: "Search, filter, and review Howell service desk tickets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TicketsPage,
});
