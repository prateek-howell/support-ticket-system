import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, PageHeading } from "@/components/helpdesk/common";
import { useHelpdesk } from "@/lib/helpdesk-context";
import { roles, canManageTeam } from "./constants";

export function TeamPage() {
  const { currentUser, users, domains, updateUser } = useHelpdesk();
  const [query, setQuery] = useState("");
  if (!canManageTeam(currentUser.role))
    return (
      <EmptyState
        title="Team management"
        detail="Choose a manager or administrator demo profile to view staff records."
      />
    );
  const departments = [
    ...new Set([...domains.map((domain) => domain.name), ...users.map((user) => user.department)]),
  ].sort();
  const filtered = users.filter((user) =>
    `${user.name} ${user.email} ${user.department} ${user.role}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  return (
    <div className="space-y-7">
      <PageHeading
        eyebrow="People & teams"
        title="Team management"
        description="Review demo staff profiles, roles, and department assignments."
      />
      <div className="flex flex-wrap items-center gap-3 border-y border-border py-4">
        <Input
          aria-label="Search staff"
          placeholder="Search staff or department"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="sm:max-w-sm"
        />
        <p className="text-xs text-muted-foreground">{filtered.length} people</p>
      </div>
      <div className="overflow-x-auto border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60">
              <TableHead className="min-w-48 pl-4">Staff member</TableHead>
              <TableHead className="min-w-40">Department</TableHead>
              <TableHead className="min-w-44">Role</TableHead>
              <TableHead className="min-w-40">Team</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="pl-4">
                  <p className="font-medium">{user.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{user.email}</p>
                </TableCell>
                <TableCell>
                  <Select
                    value={user.department}
                    onValueChange={(value) => updateUser(user.id, { department: value })}
                  >
                    <SelectTrigger aria-label={`Department for ${user.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((department) => (
                        <SelectItem key={department} value={department}>
                          {department}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Select
                    value={user.role}
                    onValueChange={(value) => {
                      const role = roles.find((candidate) => candidate === value);
                      if (role) updateUser(user.id, { role });
                    }}
                  >
                    <SelectTrigger aria-label={`Role for ${user.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Input
                    aria-label={`Team for ${user.name}`}
                    value={user.team}
                    onChange={(event) => updateUser(user.id, { team: event.target.value })}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
