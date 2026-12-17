import type { Priority, TicketStatus, UserRole } from "@/lib/helpdesk";

export const priorities: Priority[] = ["Low", "Normal", "High", "Critical"];
export const highPriorityLevels: Priority[] = ["High", "Critical"];
export const statuses: TicketStatus[] = ["Open", "In Progress", "Pending", "Resolved", "Closed"];
export const completedStatuses: TicketStatus[] = ["Resolved", "Closed"];
export const roles: UserRole[] = ["Employee", "Support Agent", "Manager", "System Administrator"];
export const impactOptions = ["Low", "Medium", "High"] as const;
export const urgencyOptions = impactOptions;

export const navigationRoles = {
  dashboard: ["Employee", "Support Agent", "Manager", "System Administrator"],
  myTickets: ["Employee"],
  ticketQueue: ["Support Agent", "Manager", "System Administrator"],
  createRequest: ["Employee", "Support Agent", "Manager", "System Administrator"],
  reports: ["Support Agent", "Manager", "System Administrator"],
  masterData: ["System Administrator", "Manager"],
  settings: ["System Administrator"],
} satisfies Record<string, UserRole[]>;

export const isSystemAdministrator = (role: UserRole) => role === "System Administrator";

export const canManageTeam = (role: UserRole) => role === "Manager" || isSystemAdministrator(role);
