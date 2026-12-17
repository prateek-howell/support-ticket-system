import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useHelpdesk } from "@/lib/helpdesk-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  EmptyState,
  PageHeading,
  PriorityBadge,
  SectionHeading,
} from "@/components/helpdesk/common";
import { formatDateTime } from "@/lib/helpdesk-utils";
import { apiRequest } from "@/lib/api";
import { statuses } from "./constants";

// ------------------------------------------------------------
// TYPES
// ------------------------------------------------------------

interface ApiTicket {
  id: number;
  ticket_number?: string;
  title: string;
  team_id: number;
  team_name: string;
  request_type_id: number;
  request_type_name: string;
  priority: string;
  impact: string;
  urgency: string;
  description: string;
  location: string | null;
  contact_email: string | null;
  status: string;
  assigned_to: number | null;
  assigned_first_name?: string | null;
  assigned_last_name?: string | null;
  assigned_email?: string | null;
  requester_id?: number | null;
  requester_first_name?: string | null;
  requester_last_name?: string | null;
  requester_email?: string | null;
  created_at: string;
  updated_at: string;
}

interface TicketDetail {
  id: string;
  ticketNumber: string;
  title: string;
  teamId: number;
  team: string;
  requestTypeId: number;
  requestType: string;
  priority: "Low" | "Normal" | "High" | "Critical";
  description: string;
  location: string;
  contact: string;
  status: string;
  createdAt: string;
  requester: string;
  assignedTo: string;
  assignedToId: string | null;
}

interface Team {
  id: number;
  name: string;
  code?: string;
  department_id?: number;
  department_name?: string | null;
  is_active: boolean;
}

interface RequestType {
  id: number;
  name: string;
  description?: string | null;
  team_id: number;
  team_name?: string;
  is_active: boolean;
}

interface SupportAgent {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string;
  team_id: number;
  team_name: string | null;
}

interface AgentsApiResponse {
  success: boolean;
  data?: SupportAgent[];
  message?: string;
}

interface AssignmentApiResponse {
  success: boolean;
  data?: {
    id: number;
    assigned_to: number | null;
    updated_at?: string;
  };
  message?: string;
}

interface ApiResponse {
  success: boolean;
  data?: ApiTicket;
  message?: string;
}

interface ListApiResponse<T> {
  success: boolean;
  data?: T[];
  message?: string;
}

interface TicketComment {
  id: number;
  ticket_id: number;
  author_id: number | null;
  message: string;
  visibility: "public" | "internal";
  created_at: string;
  author_first_name?: string | null;
  author_last_name?: string | null;
  author_email?: string | null;
}

interface TicketActivity {
  id: number;
  ticket_id: number;
  actor_id: number | null;
  action: string;
  old_value: string | null;
  new_value: string | null;
  description: string | null;
  created_at: string;
  actor_first_name?: string | null;
  actor_last_name?: string | null;
  actor_email?: string | null;
}

interface SlaInformation {
  priority?: string;
  response_target?: string | null;
  resolution_target?: string | null;
  response_deadline?: string | null;
  resolution_deadline?: string | null;
  first_response_at?: string | null;
  resolved_at?: string | null;

  policy?: {
    priority?: string;
    response_target?: string | null;
    resolution_target?: string | null;
  };

  ticket?: {
    response_deadline?: string | null;
    resolution_deadline?: string | null;
    first_response_at?: string | null;
    resolved_at?: string | null;
  };
}

interface SlaApiResponse {
  success: boolean;
  data?: SlaInformation;
  message?: string;
}

// ------------------------------------------------------------
// HELPER FUNCTIONS
// ------------------------------------------------------------

function normalizePriority(value: string): TicketDetail["priority"] {
  const normalized = value?.toLowerCase();

  if (normalized === "low") return "Low";
  if (normalized === "high") return "High";
  if (normalized === "critical") return "Critical";

  return "Normal";
}

function normalizeStatus(value: string): string {
  const validStatus = statuses.find((status) => status.toLowerCase() === value?.toLowerCase());

  return validStatus ?? value;
}

function mapTicket(data: ApiTicket): TicketDetail {
  const requesterName = [data.requester_first_name, data.requester_last_name]
    .filter(Boolean)
    .join(" ");

  const assignedName = [data.assigned_first_name, data.assigned_last_name]
    .filter(Boolean)
    .join(" ");

  return {
    id: String(data.id),
    ticketNumber: data.ticket_number ?? `TKT-${String(data.id).padStart(6, "0")}`,
    title: data.title,
    teamId: data.team_id,
    team: data.team_name,
    requestTypeId: data.request_type_id,
    requestType: data.request_type_name,
    priority: normalizePriority(data.priority),
    description: data.description,
    location: data.location || "Not provided",
    contact: data.contact_email || "Not provided",
    status: normalizeStatus(data.status),
    createdAt: data.created_at,
    requester: requesterName || data.requester_email || "Not recorded",
    assignedTo: assignedName || data.assigned_email || "Not assigned",
    assignedToId: data.assigned_to == null ? null : String(data.assigned_to),
  };
}

function getPersonName(firstName?: string | null, lastName?: string | null, email?: string | null) {
  const name = [firstName, lastName].filter(Boolean).join(" ");

  return name || email || "Unknown user";
}

function formatSlaDate(value?: string | null) {
  if (!value) return "Not recorded";
  return formatDateTime(value);
}

function formatTarget(value?: string | null) {
  if (!value) return "Not configured";
  return value;
}

// ------------------------------------------------------------
// MAIN COMPONENT
// ------------------------------------------------------------

export function TicketDetailPage({ ticketId }: { ticketId: string }) {
  const { currentUser } = useHelpdesk();
  const isSupportAgent = currentUser.role === "Support Agent";
  const [ticket, setTicket] = useState<TicketDetail | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ----------------------------------------------------------
  // TEAM AND REQUEST TYPE
  // ----------------------------------------------------------

  const [teams, setTeams] = useState<Team[]>([]);
  const [requestTypes, setRequestTypes] = useState<RequestType[]>([]);

  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [selectedRequestTypeId, setSelectedRequestTypeId] = useState("");

  const [referenceLoading, setReferenceLoading] = useState(false);
  const [referenceError, setReferenceError] = useState("");

  const [savingDetails, setSavingDetails] = useState(false);

  // ----------------------------------------------------------
  // STATUS
  // ----------------------------------------------------------

  const [updatingStatus, setUpdatingStatus] = useState(false);

  // ----------------------------------------------------------
  // ASSIGNMENT
  // ----------------------------------------------------------

  const [agents, setAgents] = useState<SupportAgent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [agentsError, setAgentsError] = useState("");
  const [assigning, setAssigning] = useState(false);

  // ----------------------------------------------------------
  // CONVERSATION
  // ----------------------------------------------------------

  const [comments, setComments] = useState<TicketComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [commentMessage, setCommentMessage] = useState("");

  const [commentVisibility, setCommentVisibility] = useState<"public" | "internal">("public");

  const [requestAdditionalInfo, setRequestAdditionalInfo] = useState(false);

  const [postingComment, setPostingComment] = useState(false);

  // ----------------------------------------------------------
  // ACTIVITY
  // ----------------------------------------------------------

  const [activities, setActivities] = useState<TicketActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");

  // ----------------------------------------------------------
  // SLA
  // ----------------------------------------------------------

  const [sla, setSla] = useState<SlaInformation | null>(null);
  const [slaLoading, setSlaLoading] = useState(false);
  const [slaError, setSlaError] = useState("");

  // ----------------------------------------------------------
  // LOAD TICKET
  // ----------------------------------------------------------

  async function fetchTicketDetails() {
    const result = await apiRequest<ApiResponse>(`/tickets/${encodeURIComponent(ticketId)}`);

    if (!result.success || !result.data) {
      throw new Error(result.message || "Unable to load ticket details.");
    }

    const mappedTicket = mapTicket(result.data);

    setTicket(mappedTicket);
    setSelectedTeamId(String(mappedTicket.teamId));
    setSelectedRequestTypeId(String(mappedTicket.requestTypeId));

    return mappedTicket;
  }

  // ----------------------------------------------------------
  // LOAD SUPPORT AGENTS
  // ----------------------------------------------------------

  async function loadAgents() {
    setAgentsLoading(true);
    setAgentsError("");

    try {
      const result = await apiRequest<AgentsApiResponse>(
        `/tickets/${encodeURIComponent(ticketId)}/assignees`,
      );

      if (!result.success) {
        throw new Error(result.message || "Unable to load Support Agents.");
      }

      setAgents(result.data || []);
    } catch (err) {
      setAgents([]);
      setAgentsError(err instanceof Error ? err.message : "Unable to load Support Agents.");
    } finally {
      setAgentsLoading(false);
    }
  }

  // ----------------------------------------------------------
  // INITIAL LOAD: TICKET AND AGENTS
  // ----------------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function loadInitialData() {
      setLoading(true);
      setError("");
      setTicket(null);

      setAgents([]);
      setAgentsError("");

      try {
        const result = await apiRequest<ApiResponse>(`/tickets/${encodeURIComponent(ticketId)}`);

        if (!result.success || !result.data) {
          throw new Error(result.message || "Unable to load ticket details.");
        }

        if (cancelled) return;

        const mappedTicket = mapTicket(result.data);

        setTicket(mappedTicket);
        setSelectedTeamId(String(mappedTicket.teamId));
        setSelectedRequestTypeId(String(mappedTicket.requestTypeId));

        setLoading(false);

        try {
          const agentsResult = await apiRequest<AgentsApiResponse>(
            `/tickets/${encodeURIComponent(ticketId)}/assignees`,
          );

          if (!agentsResult.success) {
            throw new Error(agentsResult.message || "Unable to load Support Agents.");
          }

          if (!cancelled) {
            setAgents(agentsResult.data || []);
            setAgentsError("");
          }
        } catch (agentError) {
          if (!cancelled) {
            setAgents([]);
            setAgentsError(
              agentError instanceof Error ? agentError.message : "Unable to load Support Agents.",
            );
          }
        } finally {
          if (!cancelled) setAgentsLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Something went wrong while loading the ticket.",
          );
          setLoading(false);
          setAgentsLoading(false);
        }
      }
    }

    if (!ticketId) {
      setLoading(false);
      setError("Invalid ticket ID.");
    } else {
      loadInitialData();
    }

    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  // ----------------------------------------------------------
  // LOAD TEAMS AND REQUEST TYPES
  // ----------------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function loadReferenceData() {
      setReferenceLoading(true);
      setReferenceError("");

      try {
        const [teamsResult, typesResult] = await Promise.all([
          apiRequest<ListApiResponse<Team>>("/teams"),
          apiRequest<ListApiResponse<RequestType>>("/request-types"),
        ]);

        if (!teamsResult.success) {
          throw new Error(teamsResult.message || "Unable to load teams.");
        }

        if (!typesResult.success) {
          throw new Error(typesResult.message || "Unable to load request types.");
        }

        setTeams(teamsResult.data || []);
        setRequestTypes(typesResult.data || []);
      } catch (err) {
        if (!cancelled) {
          setReferenceError(
            err instanceof Error ? err.message : "Unable to load teams and request types.",
          );
        }
      } finally {
        if (!cancelled) setReferenceLoading(false);
      }
    }

    loadReferenceData();

    return () => {
      cancelled = true;
    };
  }, []);

  // ----------------------------------------------------------
  // FILTER REQUEST TYPES BY SELECTED TEAM
  // ----------------------------------------------------------

  const availableTeams = teams.filter(
    (team) => team.is_active || team.id === Number(selectedTeamId),
  );

  const availableRequestTypes = requestTypes.filter(
    (requestType) =>
      requestType.team_id === Number(selectedTeamId) &&
      (requestType.is_active || requestType.id === Number(selectedRequestTypeId)),
  );

  // ----------------------------------------------------------
  // LOAD COMMENTS
  // ----------------------------------------------------------

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    setCommentsError("");

    try {
      const result = await apiRequest<ListApiResponse<TicketComment>>(
        `/tickets/${encodeURIComponent(ticketId)}/comments`,
      );

      if (!result.success) {
        throw new Error(result.message || "Unable to load conversation.");
      }

      setComments(result.data || []);
    } catch (err) {
      setCommentsError(err instanceof Error ? err.message : "Unable to load conversation.");
    } finally {
      setCommentsLoading(false);
    }
  }, [ticketId]);

  // ----------------------------------------------------------
  // LOAD ACTIVITY
  // ----------------------------------------------------------

  const loadActivity = useCallback(async () => {
    setActivityLoading(true);
    setActivityError("");

    try {
      const result = await apiRequest<ListApiResponse<TicketActivity>>(
        `/tickets/${encodeURIComponent(ticketId)}/activity`,
      );

      if (!result.success) {
        throw new Error(result.message || "Unable to load activity history.");
      }

      setActivities(result.data || []);
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : "Unable to load activity history.");
    } finally {
      setActivityLoading(false);
    }
  }, [ticketId]);

  // ----------------------------------------------------------
  // LOAD SLA
  // ----------------------------------------------------------

  const loadSla = useCallback(async () => {
    setSlaLoading(true);
    setSlaError("");

    try {
      const result = await apiRequest<SlaApiResponse>(
        `/tickets/${encodeURIComponent(ticketId)}/sla`,
      );

      if (!result.success) {
        throw new Error(result.message || "Unable to load SLA information.");
      }

      setSla(result.data || null);
    } catch (err) {
      setSlaError(err instanceof Error ? err.message : "Unable to load SLA information.");
    } finally {
      setSlaLoading(false);
    }
  }, [ticketId]);

  // ----------------------------------------------------------
  // LOAD RELATED INFORMATION AFTER TICKET LOAD
  // ----------------------------------------------------------

  useEffect(() => {
    if (!ticketId || loading || error || !ticket) return;

    loadComments();
    loadActivity();
    loadSla();
  }, [ticketId, loading, error, ticket, loadComments, loadActivity, loadSla]);

  // ----------------------------------------------------------
  // CHANGE SELECTED TEAM
  // ----------------------------------------------------------

  function handleTeamChange(value: string) {
    if (value === selectedTeamId) return;

    setSelectedTeamId(value);

    // A request type belongs to a specific team.
    // Therefore, clear it when the team changes.
    setSelectedRequestTypeId("");
  }

  // ----------------------------------------------------------
  // SAVE TEAM AND REQUEST TYPE
  // ----------------------------------------------------------

  async function saveTicketDetails() {
    if (!ticket || savingDetails) return;

    const newTeamId = Number(selectedTeamId);
    const newRequestTypeId = Number(selectedRequestTypeId);

    if (!Number.isInteger(newTeamId) || newTeamId <= 0) {
      toast.error("Please select a valid team.");
      return;
    }

    if (!Number.isInteger(newRequestTypeId) || newRequestTypeId <= 0) {
      toast.error("Please select a request type.");
      return;
    }

    const selectedTeam = teams.find((team) => team.id === newTeamId);

    const selectedRequestType = requestTypes.find(
      (type) => type.id === newRequestTypeId && type.team_id === newTeamId && type.is_active,
    );

    if (!selectedTeam) {
      toast.error("The selected team is not available.");
      return;
    }

    if (!selectedRequestType) {
      toast.error("Please select a valid request type for the selected team.");
      return;
    }

    const teamChanged = newTeamId !== ticket.teamId;
    const requestTypeChanged = newRequestTypeId !== ticket.requestTypeId;

    if (!teamChanged && !requestTypeChanged) {
      toast.info("No changes to save.");
      return;
    }

    setSavingDetails(true);

    try {
      const result = await apiRequest<ApiResponse>(`/tickets/${encodeURIComponent(ticket.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          team_id: newTeamId,
          request_type_id: newRequestTypeId,
        }),
      });

      if (!result.success) {
        throw new Error(result.message || "Unable to update ticket details.");
      }

      // Update the displayed ticket details.
      setTicket((previous) =>
        previous
          ? {
              ...previous,
              teamId: newTeamId,
              team: selectedTeam.name,
              requestTypeId: newRequestTypeId,
              requestType: selectedRequestType.name,

              // Backend clears the assignment if team changes.
              assignedTo: teamChanged ? "Not assigned" : previous.assignedTo,

              assignedToId: teamChanged ? null : previous.assignedToId,
            }
          : previous,
      );

      // Refresh agents for the newly selected team.
      if (teamChanged) {
        setAgents([]);
        await loadAgents();
      }

      toast.success("Ticket details updated successfully.");

      // Refresh activity and ticket data from the database.
      await Promise.all([fetchTicketDetails(), loadActivity()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update ticket details.");
    } finally {
      setSavingDetails(false);
    }
  }

  // ----------------------------------------------------------
  // ADD COMMENT OR INTERNAL NOTE
  // ----------------------------------------------------------

  async function submitComment() {
    const message = commentMessage.trim();

    if (!message) {
      toast.error("Please enter a message.");
      return;
    }

    if (requestAdditionalInfo && commentVisibility !== "public") {
      toast.error("Additional information requests must be public replies.");
      return;
    }

    if (postingComment) return;

    setPostingComment(true);

    try {
      const result = await apiRequest<{ success: boolean; message?: string }>(
        `/tickets/${encodeURIComponent(ticketId)}/comments`,
        {
          method: "POST",
          body: JSON.stringify({
            message,
            visibility: commentVisibility,
            requestAdditionalInfo,
          }),
        },
      );

      if (!result.success) {
        throw new Error(result.message || "Unable to post your message.");
      }

      setCommentMessage("");
      setCommentVisibility("public");
      setRequestAdditionalInfo(false);

      toast.success(
        requestAdditionalInfo
          ? "Additional information request sent successfully."
          : commentVisibility === "internal"
            ? "Internal note added successfully."
            : "Reply added successfully.",
      );

      await Promise.all([loadComments(), loadActivity(), loadSla()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to post your message.");
    } finally {
      setPostingComment(false);
    }
  }

  // ----------------------------------------------------------
  // UPDATE TICKET STATUS
  // ----------------------------------------------------------

  async function changeStatus(newStatus: string) {
    if (!ticket || updatingStatus || newStatus === ticket.status) {
      return;
    }

    const pendingReason = commentMessage.trim();

    const resolutionSummary = commentVisibility === "public" ? commentMessage.trim() : "";

    // A public reply is mandatory when moving a ticket to Pending.
    if (newStatus === "Pending") {
      if (!pendingReason) {
        window.alert(
          "Pending status cannot be applied without a reason.\n\nPlease enter a public comment in the Conversation section explaining why this ticket is being placed on hold.",
        );
        return;
      }

      if (commentVisibility !== "public") {
        window.alert(
          "Please select 'Public reply' instead of 'Internal note' when providing the Pending reason.",
        );
        return;
      }
    }

    setUpdatingStatus(true);

    try {
      const result = await apiRequest<ApiResponse>(
        `/tickets/${encodeURIComponent(ticket.id)}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: newStatus,
            ...(newStatus === "Pending" ? { pendingReason } : {}),
            ...(newStatus === "Resolved" && resolutionSummary ? { resolutionSummary } : {}),
          }),
        },
      );

      if (!result.success || !result.data) {
        throw new Error(result.message || "Unable to update ticket status.");
      }

      setTicket((previous) =>
        previous
          ? {
              ...previous,
              status: normalizeStatus(result.data!.status),
            }
          : previous,
      );

      // The backend has already saved this as a public comment.
      if (newStatus === "Pending" || (newStatus === "Resolved" && resolutionSummary)) {
        setCommentMessage("");
        setCommentVisibility("public");
      }

      toast.success("Ticket status updated successfully.");

      await Promise.all([loadComments(), loadActivity(), loadSla()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update ticket status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  // ----------------------------------------------------------
  // ASSIGN OR UNASSIGN TICKET
  // ----------------------------------------------------------

  async function changeAssignee(value: string) {
    if (!ticket || assigning || agentsError) return;

    if (value === ticket.assignedToId) return;

    const newAssigneeId = value === "unassigned" ? null : Number(value);

    if (newAssigneeId !== null && (!Number.isInteger(newAssigneeId) || newAssigneeId <= 0)) {
      toast.error("Please select a valid Support Agent.");
      return;
    }

    setAssigning(true);

    try {
      const result = await apiRequest<AssignmentApiResponse>(
        `/tickets/${encodeURIComponent(ticket.id)}/assignee`,
        {
          method: "PATCH",
          body: JSON.stringify({
            assigned_to: newAssigneeId,
          }),
        },
      );

      if (!result.success || !result.data) {
        throw new Error(result.message || "Unable to assign ticket.");
      }

      const selectedAgent =
        newAssigneeId === null ? undefined : agents.find((agent) => agent.id === newAssigneeId);

      const assignedName = selectedAgent
        ? [selectedAgent.first_name, selectedAgent.last_name].filter(Boolean).join(" ")
        : newAssigneeId === null
          ? "Not assigned"
          : `Support Agent #${newAssigneeId}`;

      setTicket((previous) =>
        previous
          ? {
              ...previous,
              assignedTo: assignedName,
              assignedToId:
                result.data!.assigned_to == null ? null : String(result.data!.assigned_to),
            }
          : previous,
      );

      toast.success(
        newAssigneeId === null
          ? "Ticket assignment removed successfully."
          : "Ticket assigned successfully.",
      );

      await loadActivity();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign ticket.");
    } finally {
      setAssigning(false);
    }
  }

  // ----------------------------------------------------------
  // LOADING STATE
  // ----------------------------------------------------------

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        Loading ticket details...
      </div>
    );
  }

  // ----------------------------------------------------------
  // ERROR STATE
  // ----------------------------------------------------------

  if (error) {
    return (
      <div className="space-y-4 py-10">
        <EmptyState
          title="Unable to load ticket"
          detail={error}
          action={
            <div className="flex gap-2">
              <Button onClick={() => window.location.reload()}>Retry</Button>

              <Button variant="outline" asChild>
                <Link to="/tickets">Return to tickets</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  // ----------------------------------------------------------
  // TICKET NOT FOUND
  // ----------------------------------------------------------

  if (!ticket) {
    return (
      <EmptyState
        title="Ticket not found"
        detail="This ticket does not exist in the database."
        action={
          <Button asChild>
            <Link to="/tickets">Return to tickets</Link>
          </Button>
        }
      />
    );
  }

  // ----------------------------------------------------------
  // SLA NORMALIZATION
  // ----------------------------------------------------------

  const slaPolicy = sla?.policy ?? sla;
  const slaTicket = sla?.ticket ?? sla;

  const ticketDetailsChanged =
    Number(selectedTeamId) !== ticket.teamId ||
    Number(selectedRequestTypeId) !== ticket.requestTypeId;

  // ----------------------------------------------------------
  // TICKET DETAIL PAGE
  // ----------------------------------------------------------

  return (
    <div className="space-y-7">
      {/* BREADCRUMB */}

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link to="/tickets" className="hover:text-foreground">
          Tickets
        </Link>

        <span>/</span>

        <span>{ticket.ticketNumber}</span>
      </div>

      {/* PAGE HEADING */}

      <PageHeading
        eyebrow={`${ticket.team} · ${ticket.requestType}`}
        title={ticket.title}
        description={ticket.ticketNumber}
        action={<PriorityBadge priority={ticket.priority} />}
      />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.8fr)]">
        {/* ================================================== */}
        {/* LEFT COLUMN */}
        {/* ================================================== */}

        <div className="space-y-8">
          {/* REQUEST DETAILS */}

          <section className="space-y-3 border-y border-border py-5">
            <SectionHeading title="Request details" />

            <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
              {ticket.description}
            </p>

            <div className="grid gap-4 pt-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Requested by</p>
                <p className="mt-1 font-medium">{ticket.requester}</p>
              </div>

              <div>
                <p className="text-xs text-muted-foreground">Submitted</p>
                <p className="mt-1 font-medium">{formatDateTime(ticket.createdAt)}</p>
              </div>

              <div>
                <p className="text-xs text-muted-foreground">Location</p>
                <p className="mt-1 font-medium">{ticket.location}</p>
              </div>

              <div>
                <p className="text-xs text-muted-foreground">Contact</p>
                <p className="mt-1 font-medium">{ticket.contact}</p>
              </div>
            </div>
          </section>

          {/* CONVERSATION */}

          <section className="space-y-5">
            <SectionHeading
              title="Conversation"
              detail="Replies and internal notes for this request."
            />

            {commentsLoading && (
              <p className="text-sm text-muted-foreground">Loading conversation...</p>
            )}

            {commentsError && (
              <div className="space-y-2">
                <p className="text-sm text-destructive">{commentsError}</p>

                <Button variant="outline" size="sm" onClick={loadComments}>
                  Retry
                </Button>
              </div>
            )}

            {!commentsLoading && !commentsError && comments.length === 0 && (
              <div className="rounded-lg border border-dashed border-border p-6 text-center">
                <p className="text-sm text-muted-foreground">No conversation messages yet.</p>
              </div>
            )}

            <div className="space-y-4">
              {comments.map((comment) => (
                <div key={comment.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">
                      {getPersonName(
                        comment.author_first_name,
                        comment.author_last_name,
                        comment.author_email,
                      )}
                    </p>

                    <div className="flex items-center gap-2">
                      {comment.visibility === "internal" && (
                        <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
                          Internal note
                        </span>
                      )}

                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(comment.created_at)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                    {comment.message}
                  </p>
                </div>
              ))}
            </div>

            {/* ADD REPLY */}

            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="space-y-2">
                <Label htmlFor="comment-visibility">Message type</Label>

                <Select
                  value={commentVisibility}
                  onValueChange={(value) => setCommentVisibility(value as "public" | "internal")}
                >
                  <SelectTrigger id="comment-visibility">
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="public">Public reply</SelectItem>

                    <SelectItem value="internal">Internal note</SelectItem>
                  </SelectContent>
                </Select>

                <p className="text-xs text-muted-foreground">
                  Public replies are visible to the requester. Internal notes are restricted to
                  authorized staff.
                </p>
              </div>

              {isSupportAgent && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={requestAdditionalInfo}
                    onChange={(event) => {
                      setRequestAdditionalInfo(event.target.checked);

                      if (event.target.checked) {
                        setCommentVisibility("public");
                      }
                    }}
                    disabled={postingComment}
                  />
                  Request Additional Information
                </label>
              )}

              <div className="space-y-2">
                <Label htmlFor="ticket-comment">Your message</Label>

                <textarea
                  id="ticket-comment"
                  value={commentMessage}
                  onChange={(event) => setCommentMessage(event.target.value)}
                  placeholder="Write a reply or internal note..."
                  rows={4}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={postingComment}
                />
              </div>

              <div className="flex justify-end">
                <Button onClick={submitComment} disabled={postingComment || !commentMessage.trim()}>
                  {postingComment
                    ? "Sending..."
                    : requestAdditionalInfo
                      ? "Request Information"
                      : commentVisibility === "internal"
                        ? "Add internal note"
                        : "Send reply"}
                </Button>
              </div>
            </div>
          </section>

          {/* ACTIVITY */}

          <section className="space-y-4 border-t border-border pt-5">
            <SectionHeading title="Activity" detail="A record of changes made to this ticket." />

            {activityLoading && (
              <p className="text-sm text-muted-foreground">Loading activity...</p>
            )}

            {activityError && (
              <div className="space-y-2">
                <p className="text-sm text-destructive">{activityError}</p>

                <Button variant="outline" size="sm" onClick={loadActivity}>
                  Retry
                </Button>
              </div>
            )}

            {!activityLoading && !activityError && activities.length === 0 && (
              <p className="text-sm text-muted-foreground">No activity has been recorded yet.</p>
            )}

            <div className="space-y-4">
              {activities.map((activity) => (
                <div key={activity.id} className="relative border-l-2 border-border pb-2 pl-4">
                  <div className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-primary" />

                  <p className="text-sm font-medium">
                    {activity.description || activity.action.replaceAll("_", " ")}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {getPersonName(
                      activity.actor_first_name,
                      activity.actor_last_name,
                      activity.actor_email,
                    )}
                    {" · "}
                    {formatDateTime(activity.created_at)}
                  </p>

                  {(activity.old_value || activity.new_value) && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {activity.old_value || "—"}
                      {" → "}
                      {activity.new_value || "—"}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* ================================================== */}
        {/* RIGHT COLUMN */}
        {/* ================================================== */}

        <aside className="space-y-6">
          <section className="space-y-4 border-y border-border py-5">
            <SectionHeading title="Ticket information" />

            {/* TICKET ID */}

            <div>
              <p className="text-xs text-muted-foreground">Ticket ID</p>

              <p className="mt-1 text-sm font-medium">{ticket.id}</p>
            </div>

            {/* STATUS */}

            <div className="space-y-2">
              <Label htmlFor="ticket-status">Status</Label>

              <Select value={ticket.status} onValueChange={changeStatus} disabled={updatingStatus}>
                <SelectTrigger id="ticket-status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>

                <SelectContent>
                  {statuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {updatingStatus && (
                <p className="text-xs text-muted-foreground">Updating status...</p>
              )}
            </div>

            {/* ASSIGNED SUPPORT AGENT */}

            <div className="space-y-2">
              <Label htmlFor="ticket-assignee">Assigned To</Label>

              {!isSupportAgent ? (
                <Select
                  value={ticket.assignedToId || "unassigned"}
                  onValueChange={changeAssignee}
                  disabled={assigning || agentsLoading || Boolean(agentsError)}
                >
                  <SelectTrigger id="ticket-assignee">
                    <SelectValue placeholder="Select Support Agent" />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>

                    {ticket.assignedToId &&
                      !agents.some((agent) => String(agent.id) === ticket.assignedToId) && (
                        <SelectItem value={ticket.assignedToId}>
                          Current assignee ({ticket.assignedTo})
                        </SelectItem>
                      )}

                    {agents.map((agent) => {
                      const agentName = [agent.first_name, agent.last_name]
                        .filter(Boolean)
                        .join(" ");

                      return (
                        <SelectItem key={agent.id} value={String(agent.id)}>
                          {agentName || agent.email}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              ) : (
                <p className="mt-1 text-sm font-medium">{ticket.assignedTo}</p>
              )}

              {agentsLoading && (
                <p className="text-xs text-muted-foreground">Loading Support Agents...</p>
              )}

              {assigning && <p className="text-xs text-muted-foreground">Updating assignment...</p>}

              {agentsError && <p className="text-xs text-destructive">{agentsError}</p>}

              {!agentsLoading && !agentsError && agents.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No active Support Agents are available in this team.
                </p>
              )}
            </div>

            {/* TEAM DROPDOWN */}

            <div className="space-y-2">
              <Label htmlFor="ticket-team">Team</Label>

              {!isSupportAgent ? (
                <Select
                  value={selectedTeamId}
                  onValueChange={handleTeamChange}
                  disabled={referenceLoading || savingDetails}
                >
                  <SelectTrigger id="ticket-team">
                    <SelectValue placeholder="Select team" />
                  </SelectTrigger>

                  <SelectContent>
                    {availableTeams.map((team) => (
                      <SelectItem key={team.id} value={String(team.id)}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="mt-1 text-sm font-medium">{ticket.team}</p>
              )}
            </div>

            {/* REQUEST TYPE DROPDOWN */}

            <div className="space-y-2">
              <Label htmlFor="ticket-request-type">Request Type</Label>

              {!isSupportAgent ? (
                <Select
                  value={selectedRequestTypeId}
                  onValueChange={setSelectedRequestTypeId}
                  disabled={
                    referenceLoading ||
                    savingDetails ||
                    !selectedTeamId ||
                    availableRequestTypes.length === 0
                  }
                >
                  <SelectTrigger id="ticket-request-type">
                    <SelectValue placeholder="Select request type" />
                  </SelectTrigger>

                  <SelectContent>
                    {availableRequestTypes.map((requestType) => (
                      <SelectItem key={requestType.id} value={String(requestType.id)}>
                        {requestType.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="mt-1 text-sm font-medium">{ticket.requestType}</p>
              )}

              {selectedTeamId && !referenceLoading && availableRequestTypes.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No request types are available for this team.
                </p>
              )}
            </div>

            {/* REFERENCE DATA ERRORS */}

            {referenceLoading && (
              <p className="text-xs text-muted-foreground">Loading teams and request types...</p>
            )}

            {referenceError && <p className="text-xs text-destructive">{referenceError}</p>}

            {/* SAVE BUTTON */}
            {!isSupportAgent && (
              <div className="space-y-2 border-t border-border pt-4">
                <Button
                  className="w-full"
                  onClick={saveTicketDetails}
                  disabled={
                    savingDetails ||
                    referenceLoading ||
                    Boolean(referenceError) ||
                    !ticketDetailsChanged ||
                    !selectedTeamId ||
                    !selectedRequestTypeId
                  }
                >
                  {savingDetails ? "Saving changes..." : "Save Changes"}
                </Button>

                {ticketDetailsChanged && (
                  <p className="text-xs text-muted-foreground">
                    You have unsaved ticket detail changes.
                  </p>
                )}
              </div>
            )}

            {/* SLA INFORMATION */}

            <div className="space-y-4 border-t border-border pt-4">
              <SectionHeading title="SLA information" />

              {slaLoading && (
                <p className="text-sm text-muted-foreground">Loading SLA information...</p>
              )}

              {slaError && (
                <div className="space-y-2">
                  <p className="text-xs text-destructive">{slaError}</p>

                  <Button variant="outline" size="sm" onClick={loadSla}>
                    Retry
                  </Button>
                </div>
              )}

              {!slaLoading && !slaError && (
                <>
                  <div>
                    <p className="text-xs text-muted-foreground">Response target</p>

                    <p className="mt-1 text-sm font-medium">
                      {formatTarget(slaPolicy?.response_target)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">Resolution target</p>

                    <p className="mt-1 text-sm font-medium">
                      {formatTarget(slaPolicy?.resolution_target)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">Response deadline</p>

                    <p className="mt-1 text-sm font-medium">
                      {formatSlaDate(slaTicket?.response_deadline)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">Resolution deadline</p>

                    <p className="mt-1 text-sm font-medium">
                      {formatSlaDate(slaTicket?.resolution_deadline)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">First response</p>

                    <p className="mt-1 text-sm font-medium">
                      {formatSlaDate(slaTicket?.first_response_at)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">Resolved at</p>

                    <p className="mt-1 text-sm font-medium">
                      {formatSlaDate(slaTicket?.resolved_at)}
                    </p>
                  </div>
                </>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
