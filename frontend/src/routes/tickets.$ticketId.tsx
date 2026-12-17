import { createFileRoute } from "@tanstack/react-router";

import { TicketDetailPage } from "@/pages/helpdesk";

export const Route = createFileRoute("/tickets/$ticketId")({
  head: () => ({
    meta: [
      { title: "Ticket details | Howell Service Desk" },
      {
        name: "description",
        content: "Review request details, ticket status, service levels, and updates.",
      },
      { property: "og:title", content: "Ticket details | Howell Service Desk" },
      {
        property: "og:description",
        content: "Review request details, ticket status, service levels, and updates.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TicketDetailRoute,
});

function TicketDetailRoute() {
  const { ticketId } = Route.useParams();
  return <TicketDetailPage ticketId={ticketId} />;
}
