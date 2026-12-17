import type { DemoUser, HelpdeskTicket } from "./helpdesk";

export function formatDate(date: string) {
  if (!date) return "—";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(date));
}

export function formatDateTime(date: string) {
  if (!date) return "—";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(date));
}

export function getScopedTickets(tickets: HelpdeskTicket[], user: DemoUser) {
  if (user.role === "System Administrator") {
    return tickets;
  }

  if (user.role === "Employee") {
    return tickets.filter((ticket) => ticket.requesterId === user.id);
  }

  if (user.role === "Manager") {
    const managerTeam = user.team?.trim().toLowerCase();

    if (!managerTeam) return [];

    return tickets.filter((ticket) => ticket.team.trim().toLowerCase() === managerTeam);
  }

  return tickets.filter(
    (ticket) => ticket.assignedToId === user.id || ticket.domain === user.department,
  );
}
