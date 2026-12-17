import { useEffect, useState } from "react";
import { ArrowDownToLine, CheckCircle2, Clock3, FileText, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MetricCard, PageHeading, SectionHeading, TicketTable } from "@/components/helpdesk/common";
import { getScopedTickets } from "@/lib/helpdesk-utils";
import { useHelpdesk, getAgentName } from "@/lib/helpdesk-context";
import type { HelpdeskTicket, Priority } from "@/lib/helpdesk";
import { mapApiTicket } from "@/lib/ticket-api";
import { apiRequest } from "@/lib/api";
import type { TicketsApiResponse } from "@/lib/ticket-api";
import { priorities, statuses, completedStatuses } from "./constants";

export function ReportsPage() {
  const { currentUser, users } = useHelpdesk();

  const [tickets, setTickets] = useState<HelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [priorityFilter, setPriorityFilter] = useState<Priority | "All">("All");

  // Fetch tickets directly from the PostgreSQL-backed API.
  useEffect(() => {
    let cancelled = false;

    async function loadTickets() {
      try {
        setLoading(true);
        setError("");

        const result = await apiRequest<TicketsApiResponse>("/tickets");

        if (!result.success) {
          throw new Error(result.message || "Failed to load report data.");
        }

        const databaseTickets = Array.isArray(result.data) ? result.data.map(mapApiTicket) : [];

        if (!cancelled) {
          setTickets(databaseTickets);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load report data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadTickets();

    return () => {
      cancelled = true;
    };
  }, []);

  // Apply the same visibility rules as the Tickets page.
  const scopedTickets = getScopedTickets(tickets, currentUser);

  // Apply report filters.
  const filtered = scopedTickets
    .filter((ticket) => !fromDate || ticket.createdAt.slice(0, 10) >= fromDate)
    .filter((ticket) => !toDate || ticket.createdAt.slice(0, 10) <= toDate)
    .filter((ticket) => priorityFilter === "All" || ticket.priority === priorityFilter)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));

  const open = filtered.filter((ticket) => !completedStatuses.includes(ticket.status)).length;

  const resolved = filtered.filter((ticket) => completedStatuses.includes(ticket.status)).length;

  const breached = filtered.filter((ticket) => ticket.resolutionSlaState === "Breached").length;

  function downloadReport() {
    const columns = [
      "Ticket",
      "Title",
      "Team",
      "Type",
      "Priority",
      "Status",
      "Requester",
      "Assigned to",
      "Created",
      "SLA",
      "Escalated",
    ];

    const rows = filtered.map((ticket) => [
      ticket.id,
      ticket.title,
      ticket.domain,
      ticket.requestType,
      ticket.priority,
      ticket.status,
      ticket.requesterName ||
        users.find((user) => user.id === ticket.requesterId)?.name ||
        "Unknown",
      ticket.assignedToName || getAgentName(users, ticket.assignedToId),
      ticket.createdAt,
      ticket.resolutionSlaState,
      String(ticket.escalated),
    ]);

    const csv = [columns, ...rows]
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], {
        type: "text/csv;charset=utf-8",
      }),
    );

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "howell-service-desk-report.csv";
    anchor.click();

    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-7">
      <PageHeading
        eyebrow="Service operations"
        title="Reports & analytics"
        description="A clear view of requests, service levels, and team performance."
        action={
          <Button onClick={downloadReport} disabled={loading || !!error}>
            <ArrowDownToLine />
            Export CSV
          </Button>
        }
      />

      <div className="flex flex-col gap-3 border-y border-border py-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Label htmlFor="report-from">From</Label>
          <Input
            id="report-from"
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="report-to">Through</Label>
          <Input
            id="report-to"
            type="date"
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="report-priority">Priority</Label>

          <Select
            value={priorityFilter}
            onValueChange={(value) =>
              setPriorityFilter(
                value === "All"
                  ? "All"
                  : (priorities.find((priority) => priority === value) ?? "All"),
              )
            }
          >
            <SelectTrigger id="report-priority" className="sm:w-44">
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="All">All priorities</SelectItem>

              {priorities.map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {priority}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-muted-foreground sm:ml-auto">
          {loading ? "Loading tickets..." : `${filtered.length} tickets included`}
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Failed to load reports: {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading report data from the database...
        </div>
      ) : !error ? (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard label="Total requests" value={filtered.length} icon={FileText} />

            <MetricCard label="Open" value={open} icon={Clock3} tone="orange" />

            <MetricCard label="Resolved" value={resolved} icon={CheckCircle2} tone="green" />

            <MetricCard
              label="SLA breached"
              value={breached}
              icon={ShieldAlert}
              tone={breached ? "red" : "green"}
            />
          </div>

          <div className="grid gap-8 xl:grid-cols-2">
            <section>
              <SectionHeading
                title="Requests by status"
                detail="Current distribution for the selected period."
              />

              <div className="space-y-4 border-y border-border py-5">
                {statuses.map((status) => {
                  const count = filtered.filter((ticket) => ticket.status === status).length;

                  const percent = filtered.length ? Math.round((count / filtered.length) * 100) : 0;

                  return (
                    <div
                      key={status}
                      className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-3"
                    >
                      <span className="text-sm">{status}</span>

                      <Progress value={percent} aria-label={`${status}: ${count}`} />

                      <span className="text-right text-sm tabular-nums text-muted-foreground">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <SectionHeading
                title="Requests by priority"
                detail="Includes all tickets in the selected period."
              />

              <div className="space-y-4 border-y border-border py-5">
                {priorities.map((priority) => {
                  const count = filtered.filter((ticket) => ticket.priority === priority).length;

                  const percent = filtered.length ? Math.round((count / filtered.length) * 100) : 0;

                  return (
                    <div
                      key={priority}
                      className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-3"
                    >
                      <span className="text-sm">{priority}</span>

                      <Progress value={percent} aria-label={`${priority}: ${count}`} />

                      <span className="text-right text-sm tabular-nums text-muted-foreground">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <section>
            <SectionHeading
              title="Ticket detail"
              detail="The export includes all visible ticket fields."
            />

            <TicketTable tickets={filtered} users={users} />
          </section>
        </>
      ) : null}
    </div>
  );
}
