import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, TicketCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PageHeading } from "@/components/helpdesk/common";
import { useHelpdesk } from "@/lib/helpdesk-context";
import type { NewTicketInput, Priority } from "@/lib/helpdesk";
import { impactOptions, priorities, urgencyOptions } from "./constants";
import { apiRequest } from "@/lib/api";

interface TeamOption {
  id: number;
  name: string;
  department_name: string | null;
  is_active: boolean;
}

interface RequestTypeOption {
  id: number;
  name: string;
  team_id: number;
  is_active: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

interface CreatedTicket {
  id: string;
  ticketNumber: string;
}

export function NewTicketPage() {
  const { currentUser } = useHelpdesk();

  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [requestTypes, setRequestTypes] = useState<RequestTypeOption[]>([]);

  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [selectedRequestTypeId, setSelectedRequestTypeId] = useState("");

  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [createdTicket, setCreatedTicket] = useState<CreatedTicket | null>(null);

  const [form, setForm] = useState<NewTicketInput>({
    title: "",
    domain: "",
    requestType: "",
    description: "",
    priority: "Normal",
    impact: "Medium",
    urgency: "Medium",
    location: "Howell Delhi",
    contact: currentUser.email,
  });

  // Load active teams and request types from PostgreSQL.
  useEffect(() => {
    async function loadMasterData() {
      try {
        setLoadingData(true);
        setError("");

        const [teamsResult, requestTypesResult] = await Promise.all([
          apiRequest<ApiResponse<TeamOption[]>>("/teams"),
          apiRequest<ApiResponse<RequestTypeOption[]>>("/request-types"),
        ]);

        if (!teamsResult.success || !Array.isArray(teamsResult.data)) {
          throw new Error("Unable to load support teams.");
        }

        if (!requestTypesResult.success || !Array.isArray(requestTypesResult.data)) {
          throw new Error("Unable to load request types.");
        }

        const activeTeams = teamsResult.data.filter((team) => team.is_active);

        const activeRequestTypes = requestTypesResult.data.filter((type) => type.is_active);

        setTeams(activeTeams);
        setRequestTypes(activeRequestTypes);

        // Prefer a team belonging to the current user's department.
        const startingTeam =
          activeTeams.find((team) => team.department_name === currentUser.department) ??
          activeTeams[0];

        if (startingTeam) {
          const teamId = String(startingTeam.id);

          setSelectedTeamId(teamId);

          setForm((current) => ({
            ...current,
            domain: startingTeam.name,
          }));

          const firstRequestType = activeRequestTypes.find(
            (type) => type.team_id === startingTeam.id,
          );

          if (firstRequestType) {
            setSelectedRequestTypeId(String(firstRequestType.id));

            setForm((current) => ({
              ...current,
              domain: startingTeam.name,
              requestType: firstRequestType.name,
            }));
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load form data.");
      } finally {
        setLoadingData(false);
      }
    }

    loadMasterData();
  }, [currentUser.department]);

  const filteredRequestTypes = requestTypes.filter(
    (type) => String(type.team_id) === selectedTeamId,
  );

  function handleTeamChange(value: string) {
    const selectedTeam = teams.find((team) => String(team.id) === value);

    setSelectedTeamId(value);
    setSelectedRequestTypeId("");

    const firstRequestType = requestTypes.find((type) => String(type.team_id) === value);

    setSelectedRequestTypeId(firstRequestType ? String(firstRequestType.id) : "");

    setForm((current) => ({
      ...current,
      domain: selectedTeam?.name ?? "",
      requestType: firstRequestType?.name ?? "",
    }));
  }

  function handleRequestTypeChange(value: string) {
    const selectedType = filteredRequestTypes.find((type) => String(type.id) === value);

    setSelectedRequestTypeId(value);

    setForm((current) => ({
      ...current,
      requestType: selectedType?.name ?? "",
    }));
  }

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedTeamId || !selectedRequestTypeId) {
      setError("Please select a support team and request type.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const result = await apiRequest<
        ApiResponse<{
          id: number;
          ticket_number: string;
        }>
      >("/tickets", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          team_id: Number(selectedTeamId),
          request_type_id: Number(selectedRequestTypeId),
          priority: form.priority,
          impact: form.impact,
          urgency: form.urgency,
          description: form.description,
          location: form.location,
          contact_email: form.contact,
        }),
      });

      if (!result.success) {
        throw new Error(result.message || "Failed to submit request.");
      }

      setCreatedTicket({
        id: String(result.data.id),
        ticketNumber: result.data.ticket_number,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong while submitting your request.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdTicket) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <div className="border-y-2 border-primary py-8">
          <span className="flex size-12 items-center justify-center rounded-full bg-status-resolved/10 text-status-resolved">
            <CheckCircle2 className="size-6" />
          </span>

          <p className="mt-5 text-xs font-semibold uppercase text-primary">Request submitted</p>

          <h1 className="mt-2 text-2xl font-semibold">Your request is in the queue</h1>

          <p className="mt-2 text-sm text-muted-foreground">
            The Howell team will share progress here.
          </p>

          <p className="mt-4 text-sm font-medium">Ticket Number: {createdTicket.ticketNumber}</p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/tickets/$ticketId" params={{ ticketId: createdTicket.id }}>
                Open {createdTicket.ticketNumber}
                <ArrowUpRight />
              </Link>
            </Button>

            <Button variant="outline" asChild>
              <Link to="/">Back to dashboard</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <PageHeading
        eyebrow="New request"
        title="Tell us what you need"
        description="The details below help the right Howell team respond."
      />

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {loadingData ? (
        <p className="py-8 text-sm text-muted-foreground">
          Loading support teams and request types...
        </p>
      ) : (
        <form onSubmit={submitTicket} className="space-y-7">
          <section className="grid gap-5 border-y border-border py-6 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="request-title">Request title</Label>
              <Input
                id="request-title"
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
                required
                maxLength={120}
                placeholder="A short summary of the issue or request"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="request-domain">Support team</Label>
              <Select
                value={selectedTeamId}
                onValueChange={handleTeamChange}
                disabled={teams.length === 0}
              >
                <SelectTrigger id="request-domain">
                  <SelectValue placeholder="Choose a team" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={String(team.id)}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="request-type">Request type</Label>
              <Select
                value={selectedRequestTypeId}
                onValueChange={handleRequestTypeChange}
                disabled={!selectedTeamId || filteredRequestTypes.length === 0}
              >
                <SelectTrigger id="request-type">
                  <SelectValue placeholder="Choose a request type" />
                </SelectTrigger>
                <SelectContent>
                  {filteredRequestTypes.map((type) => (
                    <SelectItem key={type.id} value={String(type.id)}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedTeamId && filteredRequestTypes.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No active request types are available for this team.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="request-priority">Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(value) => {
                  const priority = priorities.find((item) => item === value);
                  if (priority) {
                    setForm((current) => ({ ...current, priority }));
                  }
                }}
              >
                <SelectTrigger id="request-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {priorities.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {priority}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="request-impact">Impact</Label>
              <Select
                value={form.impact}
                onValueChange={(value) => {
                  const impact = impactOptions.find((item) => item === value);
                  if (impact) {
                    setForm((current) => ({ ...current, impact }));
                  }
                }}
              >
                <SelectTrigger id="request-impact">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {impactOptions.map((impact) => (
                    <SelectItem key={impact} value={impact}>
                      {impact}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="request-urgency">Urgency</Label>
              <Select
                value={form.urgency}
                onValueChange={(value) => {
                  const urgency = urgencyOptions.find((item) => item === value);
                  if (urgency) {
                    setForm((current) => ({ ...current, urgency }));
                  }
                }}
              >
                <SelectTrigger id="request-urgency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {urgencyOptions.map((urgency) => (
                    <SelectItem key={urgency} value={urgency}>
                      {urgency}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="request-description">Description</Label>
              <Textarea
                id="request-description"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                required
                minLength={8}
                maxLength={2000}
                rows={5}
                placeholder="Include the details the support team will need."
              />
            </div>
          </section>

          <section className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="request-location">Location</Label>
              <Input
                id="request-location"
                value={form.location}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="request-contact">Contact email</Label>
              <Input
                id="request-contact"
                type="email"
                value={form.contact}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    contact: event.target.value,
                  }))
                }
                required
              />
            </div>
          </section>

          <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-5">
            <Button type="button" variant="outline" asChild>
              <Link to="/">Cancel</Link>
            </Button>

            <Button
              type="submit"
              disabled={submitting || !selectedTeamId || !selectedRequestTypeId}
            >
              <TicketCheck />
              {submitting ? "Submitting..." : "Submit request"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
