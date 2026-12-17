import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeading, TicketTable } from "@/components/helpdesk/common";
import { getScopedTickets } from "@/lib/helpdesk-utils";
import { useHelpdesk } from "@/lib/helpdesk-context";
import type { HelpdeskTicket, Priority, TicketStatus } from "@/lib/helpdesk";
import { mapApiTicket } from "@/lib/ticket-api";
import { apiRequest } from "@/lib/api";
import type { TicketsApiResponse } from "@/lib/ticket-api";
import { priorities, statuses } from "./constants";
import { PAGE_SIZE, TablePagination, } from "@/components/helpdesk/table-pagination";

export function TicketsPage() {
  const { currentUser, users, globalSearch, setGlobalSearch } = useHelpdesk();

  const [tickets, setTickets] = useState<HelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  const [statusFilter, setStatusFilter] = useState<TicketStatus | "All">("All");

  const [priorityFilter, setPriorityFilter] = useState<Priority | "All">("All");

  // Detect navigation between routes, including returning to Tickets.
  const currentRoute = useRouterState({
    select: (state) => state.location.href,
  });

  useEffect(() => {
    let cancelled = false;

    async function loadTickets() {
      try {
        setLoading(true);
        setError("");

        const result = await apiRequest<TicketsApiResponse>("/tickets");

        if (!result.success) {
          throw new Error(result.message || "Failed to load tickets.");
        }

        const databaseTickets = Array.isArray(result.data) ? result.data.map(mapApiTicket) : [];

        if (!cancelled) {
          setTickets(databaseTickets);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to connect to the ticket server.");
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
  }, [refreshKey, currentRoute]);

  const scopedTickets = getScopedTickets(tickets, currentUser);

  const normalizedSearch = globalSearch.trim().toLowerCase();

  const filtered = scopedTickets
    .filter((ticket) => statusFilter === "All" || ticket.status === statusFilter)
    .filter((ticket) => priorityFilter === "All" || ticket.priority === priorityFilter)
    .filter(
      (ticket) =>
        !normalizedSearch ||
        [ticket.id, ticket.title, ticket.domain, ticket.requestType, ticket.description].some(
          (value) => value.toLowerCase().includes(normalizedSearch),
        ),
    )
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));

    // Reset pagination when filters or search change
    useEffect(() => {
      setCurrentPage(1);
    }, [statusFilter, priorityFilter, normalizedSearch]);

    // Keep current page valid when filtered records are removed
    useEffect(() => {
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

      if (currentPage > totalPages) {
        setCurrentPage(totalPages);
      }
    }, [filtered.length, currentPage]);

    // Get tickets for the current page
    const paginatedTickets = filtered.slice(
      (currentPage - 1) * PAGE_SIZE,
      currentPage * PAGE_SIZE,
    );

  return (
    <div className="space-y-7">
      <PageHeading
        eyebrow={currentUser.role === "Employee" ? "My requests" : "Service operations"}
        title={currentUser.role === "Employee" ? "My tickets" : "Ticket queue"}
        description="Track ownership, priority, status, and service-level progress."
        action={
          <Button asChild>
            <Link to="/tickets/new">
              <Plus />
              Create request
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 border-y border-border py-4 sm:flex-row sm:items-center">
        <Input
          aria-label="Search tickets"
          placeholder="Search ticket number, title, or team"
          value={globalSearch}
          onChange={(event) => setGlobalSearch(event.target.value)}
          className="sm:max-w-sm"
        />

        <Select
          value={statusFilter}
          onValueChange={(value) =>
            setStatusFilter(
              value === "All" ? "All" : (statuses.find((status) => status === value) ?? "All"),
            )
          }
        >
          <SelectTrigger aria-label="Filter by status" className="sm:w-44">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="All">All statuses</SelectItem>

            {statuses.map((status) => (
              <SelectItem key={status} value={status}>
                {status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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
          <SelectTrigger aria-label="Filter by priority" className="sm:w-44">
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

        <p className="text-xs text-muted-foreground sm:ml-auto">
          {loading ? "Loading..." : `${filtered.length} results`}
        </p>
      </div>

      {error ? (
        <div className="border border-destructive/30 bg-destructive/5 p-5">
          <p className="text-sm font-medium text-destructive">Unable to load tickets</p>

          <p className="mt-1 text-sm text-muted-foreground">{error}</p>

          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          <TicketTable
            tickets={paginatedTickets}
            users={users}
            emptyMessage={
              loading ? "Loading tickets from the database..." : "No tickets match these filters."
            }
          />

          {!loading && !error && (
            <TablePagination
              currentPage={currentPage}
              totalItems={filtered.length}
              onPageChange={setCurrentPage}
            />
          )}
        </>
      )}
    </div>
  );
}
