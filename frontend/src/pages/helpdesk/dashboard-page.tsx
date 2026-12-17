import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, Clock3, FileText, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MetricCard, PageHeading, SectionHeading, TicketTable } from "@/components/helpdesk/common";
import { getScopedTickets } from "@/lib/helpdesk-utils";
import { useHelpdesk } from "@/lib/helpdesk-context";
import { mapApiTicket, type TicketsApiResponse } from "@/lib/ticket-api";
import { apiRequest } from "@/lib/api";
import type { HelpdeskTicket } from "@/lib/helpdesk";
import { completedStatuses, highPriorityLevels } from "./constants";

export function DashboardPage() {
  const { currentUser, users } = useHelpdesk();

  const [tickets, setTickets] = useState<HelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDashboardTickets() {
      try {
        setLoading(true);
        setError("");

        const result = await apiRequest<TicketsApiResponse>("/tickets");

        if (!result.success || !Array.isArray(result.data)) {
          throw new Error("The server returned an invalid ticket response.");
        }

        const databaseTickets = result.data.map(mapApiTicket);

        if (!cancelled) {
          setTickets(databaseTickets);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Something went wrong while loading tickets.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadDashboardTickets();

    return () => {
      cancelled = true;
    };
  }, []);

  const scopedTickets = getScopedTickets(tickets, currentUser);

  const openTickets = scopedTickets.filter((ticket) => !completedStatuses.includes(ticket.status));

  const resolvedTickets = scopedTickets.filter((ticket) =>
    completedStatuses.includes(ticket.status),
  );

  const waitingTickets = scopedTickets.filter((ticket) => ticket.status === "Pending");

  const highPriorityTickets = scopedTickets.filter((ticket) =>
    highPriorityLevels.includes(ticket.priority),
  );

  const unassignedTickets = scopedTickets.filter((ticket) => !ticket.assignedToId);

  const recentTickets = [...scopedTickets]
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .slice(0, 5);

  const operational = currentUser.role !== "Employee";

  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow={`${currentUser.role} workspace`}
        title={`Good day, ${currentUser.name.split(" ")[0]}`}
        description={
          operational
            ? "A view of your Howell support workload."
            : "Your requests and the latest updates from Howell support."
        }
        action={
          <Button asChild>
            <Link to="/tickets/new">
              <Plus />
              Create request
            </Link>
          </Button>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label={operational ? "Assigned / visible" : "My requests"}
          value={loading ? "—" : scopedTickets.length}
          detail="All time"
          icon={FileText}
        />
        <MetricCard
          label="Open"
          value={loading ? "—" : openTickets.length}
          detail="Needs follow-up"
          icon={Clock3}
          tone="orange"
        />
        <MetricCard
          label="Waiting on someone"
          value={loading ? "—" : waitingTickets.length}
          detail="Pending or waiting"
          icon={Users}
        />
        <MetricCard
          label="Resolved"
          value={loading ? "—" : resolvedTickets.length}
          detail="Resolved or completed"
          icon={CheckCircle2}
          tone="green"
        />
      </div>

      {operational ? (
        <section
          aria-label="Workload overview"
          className="grid gap-6 border-y border-border py-6 md:grid-cols-3"
        >
          <div>
            <p className="text-xs font-medium text-muted-foreground">High and critical priority</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {loading ? "—" : highPriorityTickets.length}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-muted-foreground">Unassigned tickets</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {loading ? "—" : unassignedTickets.length}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-muted-foreground">Team members</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {
                users.filter(
                  (user) =>
                    user.department === currentUser.department && user.role === "Support Agent",
                ).length
              }
            </p>
          </div>
        </section>
      ) : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.65fr)_minmax(16rem,0.8fr)]">
        <section className="min-w-0">
          <SectionHeading
            title={operational ? "Recent ticket activity" : "Your recent requests"}
            detail={`${scopedTickets.length} ${
              scopedTickets.length === 1 ? "request" : "requests"
            } in this view`}
            action={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/tickets">
                  View all
                  <ArrowUpRight />
                </Link>
              </Button>
            }
          />

          {loading ? (
            <p className="py-8 text-sm text-muted-foreground">
              Loading tickets from the database...
            </p>
          ) : (
            <TicketTable
              tickets={recentTickets}
              users={users}
              emptyMessage="No requests in this view yet."
            />
          )}
        </section>

        <aside className="space-y-6">
          <div className="border-y border-border py-5">
            <SectionHeading
              title="Request a service"
              detail="Start a new request for any Howell team."
            />
            <Button className="w-full justify-between" variant="outline" asChild>
              <Link to="/tickets/new">
                Create a request
                <Plus />
              </Link>
            </Button>
          </div>

          <div className="border-y border-border py-5">
            <SectionHeading
              title="Ticket tracking"
              detail="Track requests through their current status."
            />
            <div className="flex items-center gap-3 text-sm">
              <span className="flex size-8 items-center justify-center rounded-full bg-status-resolved/10 text-status-resolved">
                <CheckCircle2 className="size-4" />
              </span>
              <span>Ticket information is loaded from the service desk database.</span>
            </div>
          </div>

          {operational ? (
            <div className="border-y border-border py-5">
              <SectionHeading
                title="Attention needed"
                detail="High-priority and unassigned tickets"
              />
              <p className="text-3xl font-semibold tabular-nums">
                {loading
                  ? "—"
                  : scopedTickets.filter(
                      (ticket) =>
                        highPriorityLevels.includes(ticket.priority) || !ticket.assignedToId,
                    ).length}
              </p>
              <Button variant="link" className="mt-1 h-auto p-0" asChild>
                <Link to="/tickets">
                  Review queue
                  <ArrowUpRight />
                </Link>
              </Button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
