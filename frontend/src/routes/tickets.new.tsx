import { createFileRoute } from "@tanstack/react-router";

import { NewTicketPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/tickets/new")({
  head: () => ({
    meta: [
      { title: "Create a request | Howell Service Desk" },
      { name: "description", content: "Submit a service request to a Howell support team." },
      { property: "og:title", content: "Create a request | Howell Service Desk" },
      { property: "og:description", content: "Submit a service request to a Howell support team." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewTicketPage,
});
