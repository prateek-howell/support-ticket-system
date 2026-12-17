import { Link } from "@tanstack/react-router";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { formatDate } from "@/lib/helpdesk-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DemoUser, HelpdeskTicket, Priority, TicketStatus } from "@/lib/helpdesk";
import { getAgentName } from "@/lib/helpdesk-context";

const priorityStyles: Record<Priority, string> = {
  Low: "border-priority-low/20 bg-priority-low/10 text-priority-low",
  Normal: "border-priority-normal/20 bg-priority-normal/10 text-priority-normal",
  High: "border-priority-high/20 bg-priority-high/10 text-priority-high",
  Critical: "border-priority-critical/20 bg-priority-critical/10 text-priority-critical",
};

const statusStyles: Record<TicketStatus, string> = {
  Open: "border-status-todo/20 bg-status-todo/10 text-status-todo",
  "In Progress": "border-status-progress/20 bg-status-progress/10 text-status-progress",
  Pending: "border-status-pending/20 bg-status-pending/10 text-status-pending",
  Resolved: "border-status-resolved/20 bg-status-resolved/10 text-status-resolved",
  Closed: "border-status-done/20 bg-status-done/10 text-status-done",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge variant="outline" className={`rounded-md px-2 py-0.5 ${priorityStyles[priority]}`}>
      {priority}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <Badge variant="outline" className={`rounded-md px-2 py-0.5 ${statusStyles[status]}`}>
      {status}
    </Badge>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="mb-2 text-xs font-semibold uppercase tracking-normal text-primary">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  detail?: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: "default" | "orange" | "red" | "green";
}) {
  const toneStyles = {
    default: "bg-muted text-foreground",
    orange: "bg-primary/10 text-primary",
    red: "bg-priority-critical/10 text-priority-critical",
    green: "bg-status-resolved/10 text-status-resolved",
  };
  return (
    <div className="min-w-0 border-l-2 border-border bg-card px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold leading-none tabular-nums text-foreground">
            {value}
          </p>
          {detail ? <p className="mt-2 text-xs text-muted-foreground">{detail}</p> : null}
        </div>
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-md ${toneStyles[tone]}`}
        >
          <Icon className="size-4" />
        </span>
      </div>
    </div>
  );
}

export function SectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {detail ? <p className="mt-1 text-sm text-muted-foreground">{detail}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function TicketTable({
  tickets,
  users,
  emptyMessage = "No tickets match these filters.",
}: {
  tickets: HelpdeskTicket[];
  users: DemoUser[];
  emptyMessage?: string;
}) {
  return (
    <div className="overflow-hidden border border-border bg-card">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="min-w-32 pl-4">Ticket</TableHead>
              <TableHead className="min-w-52">Request</TableHead>
              <TableHead className="min-w-36">Requester</TableHead>
              <TableHead className="min-w-32">Domain</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="min-w-36">Assigned to</TableHead>
              <TableHead className="min-w-28">SLA</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tickets.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-28 text-center text-sm text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              tickets.map((ticket) => {
                const requester = users.find((user) => user.id === ticket.requesterId);

                const requesterDisplay =
                  ticket.requesterName || ticket.requesterEmail || requester?.name || "Unknown";
                return (
                  <TableRow
                    key={ticket.id}
                    className={ticket.escalated ? "bg-priority-critical/5" : undefined}
                  >
                    <TableCell className="pl-4 align-top">
                      <Link
                        to="/tickets/$ticketId"
                        params={{ ticketId: ticket.id }}
                        className="font-semibold text-primary hover:underline"
                      >
                        {ticket.id}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDate(ticket.createdAt)}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <Link
                        to="/tickets/$ticketId"
                        params={{ ticketId: ticket.id }}
                        className="line-clamp-2 font-medium text-foreground hover:text-primary"
                      >
                        {ticket.title}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">{ticket.requestType}</p>
                    </TableCell>
                    <TableCell className="align-top text-sm">{requesterDisplay}</TableCell>
                    <TableCell className="align-top text-sm">{ticket.domain}</TableCell>
                    <TableCell className="align-top">
                      <PriorityBadge priority={ticket.priority} />
                    </TableCell>
                    <TableCell className="align-top">
                      <StatusBadge status={ticket.status} />
                    </TableCell>
                    <TableCell className="align-top text-sm">
                      {ticket.assignedToId == null
                        ? "Unassigned"
                        : ticket.assignedToName ||
                          ticket.assignedToEmail ||
                          getAgentName(users, ticket.assignedToId)}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col gap-2">
                        {/* Response SLA */}
                        <div>
                          <p className="mb-0.5 text-[10px] text-muted-foreground">Response</p>

                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              ticket.responseSlaState === "Breached"
                                ? "text-priority-critical"
                                : ticket.responseSlaState === "Met"
                                  ? "text-status-resolved"
                                  : "text-muted-foreground"
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${
                                ticket.responseSlaState === "Breached"
                                  ? "bg-priority-critical"
                                  : ticket.responseSlaState === "Met"
                                    ? "bg-status-resolved"
                                    : "bg-primary"
                              }`}
                            />

                            {ticket.responseSlaState}
                          </span>
                        </div>

                        {/* Resolution SLA */}
                        <div>
                          <p className="mb-0.5 text-[10px] text-muted-foreground">Resolution</p>

                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              ticket.resolutionSlaState === "Breached"
                                ? "text-priority-critical"
                                : ticket.resolutionSlaState === "Met"
                                  ? "text-status-resolved"
                                  : "text-muted-foreground"
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${
                                ticket.resolutionSlaState === "Breached"
                                  ? "bg-priority-critical"
                                  : ticket.resolutionSlaState === "Met"
                                    ? "bg-status-resolved"
                                    : "bg-primary"
                              }`}
                            />

                            {ticket.resolutionSlaState}
                          </span>
                        </div>

                        {ticket.escalated && (
                          <span className="text-[10px] font-medium text-priority-critical">
                            Escalated
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {tickets.length > 0 ? (
        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span>Showing {tickets.length} records</span>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/tickets">View queue</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center border border-dashed border-border px-6 py-10 text-center">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{detail}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
