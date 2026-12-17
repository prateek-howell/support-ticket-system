import type {
  ImpactUrgency,
  HelpdeskTicket,
  Priority,
  SlaState,
  TicketStatus,
} from "@/lib/helpdesk";

export interface ApiTicket {
  id: number | string;
  ticket_number?: string;
  title: string;

  team_id?: number | string;
  team_name?: string;

  request_type_id?: number | string;
  request_type_name?: string;

  requester_id?: number | string | null;
  requester_first_name?: string | null;
  requester_last_name?: string | null;
  requester_email?: string | null;

  assigned_to?: number | string | null;
  assigned_user_id?: number | string | null;
  assigned_first_name?: string | null;
  assigned_last_name?: string | null;
  assigned_email?: string | null;

  priority?: string;
  impact?: string;
  urgency?: string;
  description?: string;
  status?: string;
  created_at?: string;
  location?: string;
  contact_email?: string;

  response_deadline?: string | null;
  resolution_deadline?: string | null;
  first_response_at?: string | null;
  resolved_at?: string | null;
}

export interface TicketsApiResponse {
  success: boolean;
  message?: string;
  count?: number;
  data?: ApiTicket[];
}

function normalizePriority(value?: string): Priority {
  switch (value?.trim().toLowerCase()) {
    case "low":
      return "Low";
    case "high":
      return "High";
    case "critical":
      return "Critical";
    case "normal":
      return "Normal";
    default:
      return "Normal";
  }
}

function normalizeImpactOrUrgency(value?: string): ImpactUrgency {
  switch (value?.trim().toLowerCase()) {
    case "low":
      return "Low";
    case "high":
      return "High";
    case "medium":
      return "Medium";
    default:
      return "Medium";
  }
}

function normalizeStatus(value?: string): TicketStatus {
  switch (value?.trim().toLowerCase()) {
    case "open":
      return "Open";
    case "in progress":
      return "In Progress";
    case "pending":
      return "Pending";
    case "resolved":
      return "Resolved";
    case "closed":
      return "Closed";
    default:
      return "Open";
  }
}

function calculateSlaState(deadline?: string | null, completedAt?: string | null): SlaState {
  if (!deadline) {
    return "On track";
  }

  const deadlineTime = new Date(deadline).getTime();

  if (Number.isNaN(deadlineTime)) {
    return "On track";
  }

  const completedTime = completedAt ? new Date(completedAt).getTime() : Date.now();

  if (Number.isNaN(completedTime)) {
    return "On track";
  }

  if (completedAt) {
    return completedTime <= deadlineTime ? "Met" : "Breached";
  }

  return completedTime <= deadlineTime ? "On track" : "Breached";
}

function getFullName(firstName?: string | null, lastName?: string | null): string {
  return [firstName, lastName].filter(Boolean).join(" ").trim();
}

export function mapApiTicket(ticket: ApiTicket): HelpdeskTicket {
  const teamName = ticket.team_name || "Unassigned";

  const requesterName = getFullName(ticket.requester_first_name, ticket.requester_last_name);

  const assignedToName = getFullName(ticket.assigned_first_name, ticket.assigned_last_name);

  // The backend query returns assigned_user_id.
  // assigned_to is retained as a fallback because tk.*
  // may also expose the original database column.
  const assignedId = ticket.assigned_user_id ?? ticket.assigned_to ?? null;

  return {
    id: String(ticket.id),
    ...(ticket.ticket_number ? { ticketNumber: ticket.ticket_number } : {}),

    title: ticket.title,
    domain: teamName,
    requestType: ticket.request_type_name || "General Request",
    description: ticket.description || "",

    priority: normalizePriority(ticket.priority),
    impact: normalizeImpactOrUrgency(ticket.impact),
    urgency: normalizeImpactOrUrgency(ticket.urgency),
    status: normalizeStatus(ticket.status),

    requesterId: ticket.requester_id == null ? "" : String(ticket.requester_id),

    requesterName,
    requesterEmail: ticket.requester_email || "",

    assignedToId: assignedId == null ? null : String(assignedId),

    assignedToName,
    assignedToEmail: ticket.assigned_email || "",

    team: teamName,
    createdAt: ticket.created_at || "",

    responseDeadline: ticket.response_deadline || "",
    resolutionDeadline: ticket.resolution_deadline || "",

    responseSlaState: calculateSlaState(ticket.response_deadline, ticket.first_response_at),

    resolutionSlaState: calculateSlaState(ticket.resolution_deadline, ticket.resolved_at),

    escalated: false,

    pendingReason: "",
    waitingFor: "",
    followUpAt: "",
    resolutionSummary: "",

    location: ticket.location || "",
    contact: ticket.contact_email || "",

    comments: [],
    activity: [],
    reminders: [],
  };
}
