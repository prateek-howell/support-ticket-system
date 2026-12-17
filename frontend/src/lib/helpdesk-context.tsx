import { apiRequest } from "@/lib/api";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  createInitialState,
  type DemoUser,
  type HelpdeskState,
  type HelpdeskTicket,
  type MasterDepartment,
  type MasterTeam,
  type MasterRequestType,
  type SystemPermission,
  type RolePermissionMapping,
  type UserRole,
  type NewTicketInput,
  type NotificationRecord,
  type Priority,
  type SlaPolicy,
  type BusinessCalendar,
  type BusinessCalendarWorkingDay,
  type BusinessCalendarHoliday,
  type TicketActivity,
  type TicketComment,
  type TicketStatus,
} from "@/lib/helpdesk";

import { statuses } from "@/pages/helpdesk/constants";

import { mapApiTicket, type ApiTicket, type TicketsApiResponse } from "@/lib/ticket-api";

// ------------------------------------------------------------
// API TYPES
// ------------------------------------------------------------

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

interface NotificationApiRecord {
  id: number | string;
  ticket_id: number | string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface SlaPolicyApiRecord {
  priority: Priority;
  response_target: string;
  resolution_target: string;
}

interface SettingsApiRecord {
  response_sla_warning_seconds: Record<Priority, number>;
  resolution_sla_warning_seconds: Record<Priority, number>;
  response_sla_breach_notifications_enabled: boolean;
  resolution_sla_breach_notifications_enabled: boolean;
  notifications_enabled: boolean;
  email_notifications_enabled: boolean;
}

interface BusinessCalendarApiResponse {
  calendar: BusinessCalendar;
  workingDays: BusinessCalendarWorkingDay[];
  holidays: BusinessCalendarHoliday[];
}

interface BusinessCalendarHolidayInput {
  holiday_name: string;
  holiday_date: string;
  description?: string | null;
  is_recurring: boolean;
}

interface AuthApiUser {
  id: string | number;
  username: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  email: string;
  phone?: string | null;
  designation?: string | null;
  department_id?: number | null;
  department?: string | null;
  team_id?: number | null;
  team?: string | null;
  isActive: boolean;
  roles?: {
    id: number;
    name: string;
  }[];
  role?: string | null;
}

interface UserApiRecord {
  id: string | number;
  username: string;
  first_name: string;
  last_name?: string | null;
  email: string;
  phone?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  team_id?: number | null;
  team_name?: string | null;
  reporting_manager_id?: number | null;
  designation?: string | null;
  is_active: boolean;
  roles?: {
    id: number;
    name: string;
    code?: string;
  }[];
}

interface TeamApiRecord {
  id: number | string;
  name: string;
  code?: string | null;
  description?: string | null;
  department_id: number | string;
  department_name?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

interface RequestTypeApiRecord {
  id: number | string;
  name: string;
  description?: string | null;
  team_id: number | string;
  team_name?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

interface AuthApiResponse {
  success: boolean;
  user: AuthApiUser;
}

type SlaNotificationSettingsPatch = Partial<
  Pick<
    HelpdeskState,
    | "responseSlaWarningSeconds"
    | "resolutionSlaWarningSeconds"
    | "responseSlaBreachNotificationsEnabled"
    | "resolutionSlaBreachNotificationsEnabled"
  >
>;

// ------------------------------------------------------------
// CONTEXT INTERFACE
// ------------------------------------------------------------

interface HelpdeskContextValue extends HelpdeskState {
  currentUser: DemoUser;
  hydrated: boolean;

  authLoading: boolean;
  isAuthenticated: boolean;

  refreshCurrentUser: () => Promise<DemoUser | null>;
  logout: () => Promise<void>;

  setCurrentUser: (userId: string) => void;

  setGlobalSearch: (value: string) => void;
  globalSearch: string;

  createTicket: (input: NewTicketInput) => Promise<HelpdeskTicket>;

  updateTicket: (
    ticketId: string,
    patch: Partial<HelpdeskTicket>,
    message?: string,
  ) => Promise<void>;

  addComment: (ticketId: string, body: string, visibility: "public" | "internal") => Promise<void>;

  markNotificationRead: (notificationId: string) => Promise<void>;

  updateUser: (userId: string, patch: Partial<DemoUser>) => Promise<void>;

  addUser: (user: DemoUser) => Promise<void>;

  updateDepartment: (departmentId: string, patch: Partial<MasterDepartment>) => Promise<void>;

  addTeam: (team: MasterTeam) => Promise<void>;

  updateTeam: (teamId: string, patch: Partial<MasterTeam>) => Promise<void>;

  addPermission: (permission: SystemPermission) => void;

  updatePermission: (permissionId: string, patch: Partial<SystemPermission>) => void;

  updateRolePermissionMapping: (role: UserRole, permissionIds: string[]) => void;

  addDomain: (name: string) => void;

  addRequestType: (domainName: string, requestType: string) => Promise<void>;

  updateSla: (priority: Priority, policy: SlaPolicy) => void;

  updateSlaNotificationSettings: (patch: SlaNotificationSettingsPatch) => void;

  saveSla: (priority: Priority, policy: SlaPolicy) => Promise<void>;

  saveSlaNotificationSettings: (patch: SlaNotificationSettingsPatch) => Promise<void>;

  // BUSINESS CALENDAR

  businessCalendar: BusinessCalendar | null;
  businessCalendarWorkingDays: BusinessCalendarWorkingDay[];
  businessCalendarHolidays: BusinessCalendarHoliday[];
  businessCalendarLoading: boolean;

  refreshBusinessCalendar: () => Promise<void>;

  saveBusinessCalendarSettings: (name: string, timezone: string) => Promise<void>;

  saveBusinessCalendarWorkingDays: (
    workingDays: Omit<BusinessCalendarWorkingDay, "id" | "calendar_id">[],
  ) => Promise<void>;

  addBusinessCalendarHoliday: (holiday: BusinessCalendarHolidayInput) => Promise<void>;

  updateBusinessCalendarHoliday: (
    id: number,
    holiday: BusinessCalendarHolidayInput,
  ) => Promise<void>;

  deleteBusinessCalendarHoliday: (id: number) => Promise<void>;
}

const HelpdeskContext = createContext<HelpdeskContextValue | null>(null);

// ------------------------------------------------------------
// COMMON HELPERS
// ------------------------------------------------------------

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function ensureSuccess<T>(response: ApiResponse<T>, fallbackMessage: string): T {
  if (!response?.success) {
    throw new Error(response?.message || fallbackMessage);
  }

  return response.data;
}

function normalizeRole(roleName?: string | null): UserRole {
  const role = roleName?.trim().toLowerCase();

  if (role === "support agent") return "Support Agent";
  if (role === "manager") return "Manager";

  if (role === "system administrator" || role === "system_admin" || role === "system admin") {
    return "System Administrator";
  }

  return "Employee";
}

function mapAuthUserToDemoUser(user: AuthApiUser): DemoUser {
  const fullName = user.name || [user.first_name, user.last_name].filter(Boolean).join(" ");

  return {
    id: String(user.id),
    username: user.username,
    name: fullName || user.username,
    email: user.email,
    department: user.department || "",
    team: user.team || "",
    role: normalizeRole(user.roles?.[0]?.name ?? user.role),
    isActive: user.isActive,
  };
}

function mapApiUserToDemoUser(user: UserApiRecord): DemoUser {
  return {
    id: String(user.id),
    username: user.username,
    name: [user.first_name, user.last_name].filter(Boolean).join(" "),
    email: user.email,
    department: user.department_name || "",
    team: user.team_name || "",
    role: normalizeRole(user.roles?.[0]?.name),
    isActive: user.is_active,
  };
}

function mapApiTeam(team: TeamApiRecord): MasterTeam {
  return {
    id: String(team.id),
    name: team.name,
    departmentId: String(team.department_id),
    description: team.description || "",
    isActive: team.is_active,

    ...(team.created_at != null ? { createdAt: team.created_at } : {}),

    ...(team.updated_at != null ? { updatedAt: team.updated_at } : {}),
  };
}

function mapApiRequestType(requestType: RequestTypeApiRecord): MasterRequestType {
  return {
    id: String(requestType.id),
    name: requestType.name,
    description: requestType.description || "",
    teamId: String(requestType.team_id),
    teamName: requestType.team_name || "",
    departmentName: requestType.department_name || "",
    isActive: requestType.is_active,

    ...(requestType.department_id != null
      ? { departmentId: String(requestType.department_id) }
      : {}),
  };
}

function mapTeamsToDepartments(teams: TeamApiRecord[]): MasterDepartment[] {
  const departments = new Map<string, MasterDepartment>();

  teams.forEach((team) => {
    const id = String(team.department_id);

    if (!departments.has(id)) {
      departments.set(id, {
        id,
        name: team.department_name || "Unnamed Department",
        isActive: true,
      });
    }
  });

  return Array.from(departments.values());
}

function mapRequestTypesToDomains(requestTypes: MasterRequestType[]) {
  const domains = new Map<string, string[]>();

  requestTypes
    .filter((item) => item.isActive)
    .forEach((item) => {
      const current = domains.get(item.teamName || "");

      if (current) {
        current.push(item.name);
      } else {
        domains.set(item.teamName || "", [item.name]);
      }
    });

  return Array.from(domains.entries()).map(([name, requestTypes]) => ({
    name,
    requestTypes,
  }));
}

function requireNumericId(id: string, label: string): number {
  const numericId = Number(id);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error(`${label} has an invalid database ID.`);
  }

  return numericId;
}

function isApiTicket(value: unknown): value is ApiTicket {
  return typeof value === "object" && value !== null && "id" in value && "title" in value;
}

function unsupportedOperation(operation: string): never {
  throw new Error(
    `${operation} is not currently supported by the backend API. ` + "No changes have been saved.",
  );
}

// ------------------------------------------------------------
// PROVIDER
// ------------------------------------------------------------

export function HelpdeskProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HelpdeskState>(createInitialState);

  const [globalSearch, setGlobalSearch] = useState("");
  const [hydrated, setHydrated] = useState(false);

  const [authenticatedUser, setAuthenticatedUser] = useState<DemoUser | null>(null);

  const [authLoading, setAuthLoading] = useState(true);

  const [databaseSettingsLoaded, setDatabaseSettingsLoaded] = useState(false);

  // BUSINESS CALENDAR STATE

  const [businessCalendar, setBusinessCalendar] = useState<BusinessCalendar | null>(null);

  const [businessCalendarWorkingDays, setBusinessCalendarWorkingDays] = useState<
    BusinessCalendarWorkingDay[]
  >([]);

  const [businessCalendarHolidays, setBusinessCalendarHolidays] = useState<
    BusinessCalendarHoliday[]
  >([]);

  const [businessCalendarLoading, setBusinessCalendarLoading] = useState(false);

  // ----------------------------------------------------------
  // INITIALIZE EMPTY APPLICATION STATE
  // ----------------------------------------------------------

  useEffect(() => {
    // No browser storage is read or restored.
    // Database-managed records are loaded after authentication.
    setState(createInitialState());
    setHydrated(true);
  }, []);

  // ----------------------------------------------------------
  // AUTHENTICATION
  // ----------------------------------------------------------

  async function refreshCurrentUser(): Promise<DemoUser | null> {
    setAuthLoading(true);

    try {
      const response = await apiRequest<AuthApiResponse>("/auth/me");

      if (!response?.success || !response.user) {
        throw new Error("Unable to retrieve the authenticated user.");
      }

      const user = mapAuthUserToDemoUser(response.user);

      setAuthenticatedUser(user);

      setState((current) => ({
        ...current,
        currentUserId: user.id,
        users: [...current.users.filter((existing) => existing.id !== user.id), user],
      }));

      return user;
    } catch (error) {
      console.error("Authentication session check failed:", error);

      setAuthenticatedUser(null);
      setDatabaseSettingsLoaded(false);

      setState(createInitialState());

      return null;
    } finally {
      setAuthLoading(false);
    }
  }

  async function logout(): Promise<void> {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
      });
    } catch (error) {
      console.error("Logout API error:", error);
    } finally {
      setAuthenticatedUser(null);
      setDatabaseSettingsLoaded(false);
      setGlobalSearch("");
      setState(createInitialState());
    }
  }

  // ----------------------------------------------------------
  // BUSINESS CALENDAR LOADING
  // ----------------------------------------------------------

  async function refreshBusinessCalendar(): Promise<void> {
    setBusinessCalendarLoading(true);

    try {
      const response =
        await apiRequest<ApiResponse<BusinessCalendarApiResponse>>("/business-calendar");

      const data = ensureSuccess(response, "Failed to load Business Calendar.");

      setBusinessCalendar(data.calendar);
      setBusinessCalendarWorkingDays(data.workingDays);
      setBusinessCalendarHolidays(data.holidays);
    } catch (error) {
      console.error("Business Calendar loading error:", error);
      throw error;
    } finally {
      setBusinessCalendarLoading(false);
    }
  }

  // ----------------------------------------------------------
  // LOAD BUSINESS CALENDAR
  // ----------------------------------------------------------

  useEffect(() => {
    if (!hydrated || !authenticatedUser) {
      setBusinessCalendar(null);
      setBusinessCalendarWorkingDays([]);
      setBusinessCalendarHolidays([]);
      return;
    }

    void refreshBusinessCalendar().catch((error) => {
      console.error("Unable to initialize Business Calendar:", error);
    });
  }, [hydrated, authenticatedUser]);

  useEffect(() => {
    if (!hydrated) return;

    void refreshCurrentUser();
  }, [hydrated]);

  // ----------------------------------------------------------
  // LOAD NOTIFICATIONS
  // ----------------------------------------------------------

  useEffect(() => {
    if (!hydrated || !authenticatedUser) {
      setState((current) => ({
        ...current,
        notifications: [],
      }));
      return;
    }

    let cancelled = false;

    async function loadNotifications() {
      try {
        const response = await apiRequest<ApiResponse<NotificationApiRecord[]>>("/notifications");

        const records = ensureSuccess(response, "Failed to load notifications.");

        if (!Array.isArray(records)) {
          throw new Error("Invalid notifications API response.");
        }

        if (cancelled) return;

        const notifications: NotificationRecord[] = records.map((record) => ({
          id: String(record.id),
          title: record.title,
          detail: record.message,
          ticketId: String(record.ticket_id),
          createdAt: record.created_at,
          read: record.is_read,
        }));

        setState((current) => ({
          ...current,
          notifications,
        }));
      } catch (error) {
        console.error("Notifications loading error:", error);
      }
    }

    void loadNotifications();

    // Refresh periodically to show newly created notifications.
    const intervalId = window.setInterval(() => {
      void loadNotifications();
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [hydrated, authenticatedUser]);

  // ----------------------------------------------------------
  // LOAD DATABASE RECORDS
  // ----------------------------------------------------------

  useEffect(() => {
    if (!hydrated || !authenticatedUser) return;

    let cancelled = false;

    async function loadDatabaseData() {
      const [usersResult, teamsResult, requestTypesResult, ticketsResult] =
        await Promise.allSettled([
          apiRequest<ApiResponse<UserApiRecord[]>>("/users"),
          apiRequest<ApiResponse<TeamApiRecord[]>>("/teams"),
          apiRequest<ApiResponse<RequestTypeApiRecord[]>>("/request-types"),
          apiRequest<TicketsApiResponse>("/tickets"),
        ]);

      if (cancelled) return;

      // USERS

      if (usersResult.status === "fulfilled") {
        try {
          const databaseUsers = ensureSuccess(usersResult.value, "Failed to load users.");

          if (!Array.isArray(databaseUsers)) {
            throw new Error("Invalid users API response.");
          }

          const users = databaseUsers.map(mapApiUserToDemoUser);

          const validAuthenticatedUser = authenticatedUser;

          if (validAuthenticatedUser) {
            setState((current) => ({
              ...current,
              users: [
                ...users.filter((user) => user.id !== validAuthenticatedUser.id),
                validAuthenticatedUser,
              ],
              currentUserId: validAuthenticatedUser.id,
            }));
          }
        } catch (error) {
          console.error("Error processing users:", error);
        }
      } else {
        console.error("Users API error:", usersResult.reason);
      }

      // TEAMS AND DEPARTMENTS

      if (teamsResult.status === "fulfilled") {
        try {
          const databaseTeams = ensureSuccess(teamsResult.value, "Failed to load teams.");

          if (!Array.isArray(databaseTeams)) {
            throw new Error("Invalid teams API response.");
          }

          const teams = databaseTeams.map(mapApiTeam);

          setState((current) => ({
            ...current,
            teams,
            departments: mapTeamsToDepartments(databaseTeams),
          }));
        } catch (error) {
          console.error("Error processing teams:", error);
        }
      } else {
        console.error("Teams API error:", teamsResult.reason);
      }

      // REQUEST TYPES

      if (requestTypesResult.status === "fulfilled") {
        try {
          const databaseRequestTypes = ensureSuccess(
            requestTypesResult.value,
            "Failed to load request types.",
          );

          if (!Array.isArray(databaseRequestTypes)) {
            throw new Error("Invalid request types API response.");
          }

          const requestTypes = databaseRequestTypes.map(mapApiRequestType);

          setState((current) => ({
            ...current,
            requestTypes,
            domains: mapRequestTypesToDomains(requestTypes),
          }));
        } catch (error) {
          console.error("Error processing request types:", error);
        }
      } else {
        console.error("Request types API error:", requestTypesResult.reason);
      }

      // TICKETS

      if (ticketsResult.status === "fulfilled") {
        try {
          const response = ticketsResult.value;

          if (!response?.success || !Array.isArray(response.data)) {
            throw new Error(response?.message || "Failed to load tickets.");
          }

          const tickets = response.data.map(mapApiTicket);

          setState((current) => ({
            ...current,
            tickets,
          }));
        } catch (error) {
          console.error("Error processing tickets:", error);
        }
      } else {
        console.error("Tickets API error:", ticketsResult.reason);
      }
    }

    void loadDatabaseData();

    return () => {
      cancelled = true;
    };
  }, [hydrated, authenticatedUser]);

  // ----------------------------------------------------------
  // LOAD SLA POLICIES AND SETTINGS
  // ----------------------------------------------------------

  useEffect(() => {
    if (!hydrated || !authenticatedUser) return;

    let cancelled = false;

    async function loadDatabaseSettings() {
      try {
        const [slaResponse, settingsResponse] = await Promise.all([
          apiRequest<ApiResponse<SlaPolicyApiRecord[]>>("/sla-policies"),
          apiRequest<ApiResponse<SettingsApiRecord>>("/settings"),
        ]);

        if (cancelled) return;

        const slaRecords = ensureSuccess(slaResponse, "Failed to load SLA policies.");

        const settings = ensureSuccess(settingsResponse, "Failed to load automation settings.");

        const databaseSlaPolicies = {
          ...createInitialState().slaPolicies,
        };

        slaRecords.forEach((policy) => {
          if (policy.priority in databaseSlaPolicies) {
            databaseSlaPolicies[policy.priority] = {
              response: policy.response_target,
              resolution: policy.resolution_target,
            };
          }
        });

        setState((current) => ({
          ...current,

          slaPolicies: databaseSlaPolicies,

          responseSlaWarningSeconds: settings.response_sla_warning_seconds,

          resolutionSlaWarningSeconds: settings.resolution_sla_warning_seconds,

          responseSlaBreachNotificationsEnabled: settings.response_sla_breach_notifications_enabled,

          resolutionSlaBreachNotificationsEnabled:
            settings.resolution_sla_breach_notifications_enabled,

          notificationsEnabled: settings.notifications_enabled,

          emailNotificationsEnabled: settings.email_notifications_enabled,
        }));

        setDatabaseSettingsLoaded(true);
      } catch (error) {
        console.error("Error loading database settings:", error);
      }
    }

    void loadDatabaseSettings();

    return () => {
      cancelled = true;
    };
  }, [hydrated, authenticatedUser]);

  // ----------------------------------------------------------
  // CONTEXT ACTIONS
  // ----------------------------------------------------------

  const actions = useMemo(() => {
    return {
      // ------------------------------------------------------
      // CURRENT USER
      // ------------------------------------------------------

      setCurrentUser: (userId: string) => {
        if (userId !== authenticatedUser?.id) {
          throw new Error("The current user is determined by backend authentication.");
        }
      },

      // ------------------------------------------------------
      // CREATE TICKET IN POSTGRESQL
      // ------------------------------------------------------

      createTicket: async (input: NewTicketInput): Promise<HelpdeskTicket> => {
        if (!authenticatedUser) {
          throw new Error("You must be logged in to create a ticket.");
        }

        const selectedTeam = input.teamId
          ? state.teams.find((team) => team.id === input.teamId)
          : state.teams.find((team) => team.name.toLowerCase() === input.domain.toLowerCase());

        if (!selectedTeam) {
          throw new Error("Please select a valid team from the database.");
        }

        if (!selectedTeam.isActive) {
          throw new Error("The selected team is inactive.");
        }

        const selectedRequestType = input.requestTypeId
          ? state.requestTypes.find((item) => item.id === input.requestTypeId)
          : state.requestTypes.find(
              (item) =>
                item.name.toLowerCase() === input.requestType.toLowerCase() &&
                item.teamId === selectedTeam.id,
            );

        if (!selectedRequestType) {
          throw new Error("Please select a valid request type for this team.");
        }

        if (!selectedRequestType.isActive) {
          throw new Error("The selected request type is inactive.");
        }

        if (selectedRequestType.teamId !== selectedTeam.id) {
          throw new Error("The selected request type does not belong to this team.");
        }

        const payload = {
          title: input.title.trim(),
          team_id: requireNumericId(selectedTeam.id, "Team"),
          request_type_id: requireNumericId(selectedRequestType.id, "Request type"),
          priority: input.priority,
          impact: input.impact,
          urgency: input.urgency,
          description: input.description.trim(),
          location: input.location.trim(),
          contact_email: input.contact.trim(),
        };

        const response = await apiRequest<ApiResponse<ApiTicket>>("/tickets", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        const createdRecord = ensureSuccess(response, "Ticket creation failed.");

        if (!isApiTicket(createdRecord)) {
          throw new Error("The server did not return the created ticket.");
        }

        const ticket = mapApiTicket(createdRecord);

        setState((current) => ({
          ...current,
          tickets: [ticket, ...current.tickets.filter((existing) => existing.id !== ticket.id)],
        }));

        return ticket;
      },

      // ------------------------------------------------------
      // UPDATE TICKET
      // Only backend-supported operations are accepted.
      // ------------------------------------------------------

      updateTicket: async (
        ticketId: string,
        patch: Partial<HelpdeskTicket>,
        message?: string,
      ): Promise<void> => {
        if (!/^\d+$/.test(ticketId)) {
          throw new Error("Invalid ticket database ID. Refresh the ticket list.");
        }

        const allowedKeys = new Set(["status", "assignedToId"]);

        const unsupportedKeys = Object.keys(patch).filter(
          (key) => key !== "id" && !allowedKeys.has(key),
        );

        if (unsupportedKeys.length > 0) {
          throw new Error(
            `The backend does not currently support updating: ${unsupportedKeys.join(
              ", ",
            )}. No changes have been saved.`,
          );
        }

        let updatedStatus: TicketStatus | undefined;
        let updatedAssignee: string | null | undefined;

        if (patch.status !== undefined) {
          const validStatuses = statuses;

          if (!validStatuses.includes(patch.status)) {
            throw new Error("Invalid ticket status.");
          }

          // A public reason is mandatory for Pending status.
          const pendingReason = message?.trim();

          if (patch.status === "Pending" && !pendingReason) {
            throw new Error(
              "Please add a public comment explaining why this ticket is being placed on Pending. The status cannot be changed without a reason.",
            );
          }

          await apiRequest(`/tickets/${ticketId}/status`, {
            method: "PATCH",
            body: JSON.stringify({
              status: patch.status,
              ...(patch.status === "Pending" ? { pendingReason } : {}),
            }),
          });

          updatedStatus = patch.status;
        }

        if (patch.assignedToId !== undefined) {
          const assignedTo =
            patch.assignedToId === null ? null : requireNumericId(patch.assignedToId, "Assignee");

          await apiRequest(`/tickets/${ticketId}/assignee`, {
            method: "PATCH",
            body: JSON.stringify({
              assigned_to: assignedTo,
            }),
          });

          updatedAssignee = patch.assignedToId;
        }

        setState((current) => ({
          ...current,

          tickets: current.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            const assignee =
              updatedAssignee === undefined
                ? undefined
                : current.users.find((user) => user.id === updatedAssignee);

            return {
              ...ticket,
              ...(updatedStatus !== undefined ? { status: updatedStatus } : {}),
              ...(updatedAssignee !== undefined
                ? {
                    assignedToId: updatedAssignee,
                    assignedToName: assignee?.name || "Unassigned",
                    assignedToEmail: assignee?.email || "",
                  }
                : {}),
            };
          }),
        }));
      },

      // ------------------------------------------------------
      // COMMENTS
      // No comments endpoint exists in the supplied backend.
      // ------------------------------------------------------

      addComment: async (
        _ticketId: string,
        _body: string,
        _visibility: "public" | "internal",
      ): Promise<void> => {
        unsupportedOperation("Adding ticket comments");
      },

      // ------------------------------------------------------
      // NOTIFICATIONS
      // No persistent notification API was supplied.
      // ------------------------------------------------------

      // ------------------------------------------------------
      // NOTIFICATIONS
      // ------------------------------------------------------

      markNotificationRead: async (notificationId: string) => {
        const response = await apiRequest<{
          success: boolean;
          message?: string;
        }>(`/notifications/${notificationId}/read`, {
          method: "PATCH",
        });

        if (!response?.success) {
          throw new Error(response?.message || "Failed to mark notification as read.");
        }

        setState((current) => ({
          ...current,
          notifications: current.notifications.map((notification) =>
            notification.id === notificationId ? { ...notification, read: true } : notification,
          ),
        }));
      },

      // ------------------------------------------------------
      // USERS
      // ------------------------------------------------------

      updateUser: async (_userId: string, _patch: Partial<DemoUser>) => {
        unsupportedOperation("Updating users");
      },

      addUser: async (_user: DemoUser) => {
        unsupportedOperation("Creating users");
      },

      // ------------------------------------------------------
      // DEPARTMENTS
      // No department routes were supplied.
      // ------------------------------------------------------

      updateDepartment: async (_departmentId: string, _patch: Partial<MasterDepartment>) => {
        unsupportedOperation("Updating departments");
      },

      // ------------------------------------------------------
      // TEAMS
      // ------------------------------------------------------

      addTeam: async (team: MasterTeam) => {
        const departmentId = requireNumericId(team.departmentId, "Department");

        const response = await apiRequest<ApiResponse<TeamApiRecord>>("/teams", {
          method: "POST",
          body: JSON.stringify({
            name: team.name,
            description: team.description || null,
            department_id: departmentId,
          }),
        });

        const createdTeam = mapApiTeam(ensureSuccess(response, "Team creation failed."));

        setState((current) => ({
          ...current,
          teams: [...current.teams.filter((item) => item.id !== createdTeam.id), createdTeam],
        }));
      },

      updateTeam: async (teamId: string, patch: Partial<MasterTeam>) => {
        const existingTeam = state.teams.find((team) => team.id === teamId);

        if (!existingTeam) {
          throw new Error("Team not found.");
        }

        const updated = {
          ...existingTeam,
          ...patch,
        };

        const response = await apiRequest<ApiResponse<TeamApiRecord>>(`/teams/${teamId}`, {
          method: "PUT",
          body: JSON.stringify({
            name: updated.name,
            description: updated.description || null,
            department_id: requireNumericId(updated.departmentId, "Department"),
          }),
        });

        const savedTeam = mapApiTeam(ensureSuccess(response, "Team update failed."));

        setState((current) => ({
          ...current,
          teams: current.teams.map((team) => (team.id === teamId ? savedTeam : team)),
        }));
      },

      // ------------------------------------------------------
      // PERMISSIONS
      // No permission-management API was supplied.
      // ------------------------------------------------------

      addPermission: (_permission: SystemPermission) => {
        unsupportedOperation("Creating permissions");
      },

      updatePermission: (_permissionId: string, _patch: Partial<SystemPermission>) => {
        unsupportedOperation("Updating permissions");
      },

      updateRolePermissionMapping: (_role: UserRole, _permissionIds: string[]) => {
        unsupportedOperation("Updating role permission mappings");
      },

      // ------------------------------------------------------
      // DOMAINS
      // Domains are derived from database teams.
      // ------------------------------------------------------

      addDomain: (_name: string) => {
        unsupportedOperation("Creating domains without a department assignment");
      },

      // ------------------------------------------------------
      // REQUEST TYPES
      // ------------------------------------------------------

      addRequestType: async (domainName: string, requestType: string) => {
        const team = state.teams.find(
          (item) => item.name.toLowerCase() === domainName.toLowerCase(),
        );

        if (!team) {
          throw new Error("The selected team does not exist in the database.");
        }

        const response = await apiRequest<ApiResponse<RequestTypeApiRecord>>("/request-types", {
          method: "POST",
          body: JSON.stringify({
            name: requestType.trim(),
            team_id: requireNumericId(team.id, "Team"),
          }),
        });

        const createdRequestType = mapApiRequestType(
          ensureSuccess(response, "Request type creation failed."),
        );

        setState((current) => {
          const requestTypes = [
            ...current.requestTypes.filter((item) => item.id !== createdRequestType.id),
            createdRequestType,
          ];

          return {
            ...current,
            requestTypes,
            domains: mapRequestTypesToDomains(requestTypes),
          };
        });
      },

      // ------------------------------------------------------
      // BUSINESS CALENDAR
      // ------------------------------------------------------

      saveBusinessCalendarSettings: async (name: string, timezone: string) => {
        const response = await apiRequest<ApiResponse<BusinessCalendar>>(
          "/business-calendar/settings",
          {
            method: "PUT",
            body: JSON.stringify({
              name,
              timezone,
            }),
          },
        );

        const savedCalendar = ensureSuccess(response, "Failed to save Business Calendar settings.");

        setBusinessCalendar(savedCalendar);
      },

      saveBusinessCalendarWorkingDays: async (
        workingDays: Omit<BusinessCalendarWorkingDay, "id" | "calendar_id">[],
      ) => {
        const response = await apiRequest<ApiResponse<BusinessCalendarWorkingDay[]>>(
          "/business-calendar/working-days",
          {
            method: "PUT",
            body: JSON.stringify({
              workingDays: workingDays.map((day) => ({
                day_of_week: day.day_of_week,
                occurrence_in_month: day.occurrence_in_month,
                is_working_day: day.is_working_day,
                start_time: day.start_time,
                end_time: day.end_time,
              })),
            }),
          },
        );

        const savedWorkingDays = ensureSuccess(
          response,
          "Failed to save the working-day schedule.",
        );

        setBusinessCalendarWorkingDays(savedWorkingDays);
      },

      addBusinessCalendarHoliday: async (holiday: BusinessCalendarHolidayInput) => {
        const response = await apiRequest<ApiResponse<BusinessCalendarHoliday>>(
          "/business-calendar/holidays",
          {
            method: "POST",
            body: JSON.stringify(holiday),
          },
        );

        const savedHoliday = ensureSuccess(response, "Failed to add holiday.");

        setBusinessCalendarHolidays((current) =>
          [...current, savedHoliday].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)),
        );
      },

      updateBusinessCalendarHoliday: async (id: number, holiday: BusinessCalendarHolidayInput) => {
        const response = await apiRequest<ApiResponse<BusinessCalendarHoliday>>(
          `/business-calendar/holidays/${id}`,
          {
            method: "PUT",
            body: JSON.stringify(holiday),
          },
        );

        const savedHoliday = ensureSuccess(response, "Failed to update holiday.");

        setBusinessCalendarHolidays((current) =>
          current
            .map((item) => (item.id === id ? savedHoliday : item))
            .sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)),
        );
      },

      deleteBusinessCalendarHoliday: async (id: number) => {
        const response = await apiRequest<{
          success: boolean;
          message?: string;
        }>(`/business-calendar/holidays/${id}`, {
          method: "DELETE",
        });

        if (!response?.success) {
          throw new Error(response?.message || "Failed to delete holiday.");
        }

        setBusinessCalendarHolidays((current) => current.filter((holiday) => holiday.id !== id));
      },

      // ------------------------------------------------------
      // SLA
      // ------------------------------------------------------

      updateSla: (priority: Priority, policy: SlaPolicy) => {
        setState((current) => ({
          ...current,
          slaPolicies: {
            ...current.slaPolicies,
            [priority]: policy,
          },
        }));
      },

      saveSla: async (priority: Priority, policy: SlaPolicy) => {
        if (!databaseSettingsLoaded) {
          throw new Error("Database settings have not loaded.");
        }

        await apiRequest(`/sla-policies/${priority}`, {
          method: "PUT",
          body: JSON.stringify({
            response_target: policy.response,
            resolution_target: policy.resolution,
          }),
        });

        setState((current) => ({
          ...current,
          slaPolicies: {
            ...current.slaPolicies,
            [priority]: policy,
          },
        }));
      },

      // ------------------------------------------------------
      // SLA NOTIFICATION SETTINGS
      // ------------------------------------------------------

      updateSlaNotificationSettings: (patch: SlaNotificationSettingsPatch) => {
        setState((current) => ({
          ...current,
          ...patch,
        }));
      },

      saveSlaNotificationSettings: async (patch: SlaNotificationSettingsPatch) => {
        if (!databaseSettingsLoaded) {
          throw new Error("Database settings have not loaded.");
        }

        const settings = {
          responseSlaWarningSeconds:
            patch.responseSlaWarningSeconds ?? state.responseSlaWarningSeconds,

          resolutionSlaWarningSeconds:
            patch.resolutionSlaWarningSeconds ?? state.resolutionSlaWarningSeconds,

          responseSlaBreachNotificationsEnabled:
            patch.responseSlaBreachNotificationsEnabled ??
            state.responseSlaBreachNotificationsEnabled,

          resolutionSlaBreachNotificationsEnabled:
            patch.resolutionSlaBreachNotificationsEnabled ??
            state.resolutionSlaBreachNotificationsEnabled,
        };

        await apiRequest("/settings", {
          method: "PUT",
          body: JSON.stringify({
            response_sla_warning_seconds: settings.responseSlaWarningSeconds,

            resolution_sla_warning_seconds: settings.resolutionSlaWarningSeconds,

            response_sla_breach_notifications_enabled:
              settings.responseSlaBreachNotificationsEnabled,

            resolution_sla_breach_notifications_enabled:
              settings.resolutionSlaBreachNotificationsEnabled,
          }),
        });

        setState((current) => ({
          ...current,
          ...settings,
        }));
      },
    };
  }, [state, authenticatedUser, databaseSettingsLoaded]);

  // ----------------------------------------------------------
  // CURRENT USER
  // ----------------------------------------------------------

  const currentUser =
    authenticatedUser ?? state.users.find((user) => user.id === state.currentUserId)!;

  const isAuthenticated = authenticatedUser !== null;

  // ----------------------------------------------------------
  // CONTEXT VALUE
  // ----------------------------------------------------------

  const value: HelpdeskContextValue = {
    ...state,

    // BUSINESS CALENDAR
    businessCalendar,
    businessCalendarWorkingDays,
    businessCalendarHolidays,
    businessCalendarLoading,
    refreshBusinessCalendar,

    currentUser,
    hydrated,

    authLoading,
    isAuthenticated,

    refreshCurrentUser,
    logout,

    globalSearch,
    setGlobalSearch,

    ...actions,
  };

  return <HelpdeskContext.Provider value={value}>{children}</HelpdeskContext.Provider>;
}

// ------------------------------------------------------------
// CUSTOM HOOK
// ------------------------------------------------------------

export function useHelpdesk() {
  const context = useContext(HelpdeskContext);

  if (!context) {
    throw new Error("useHelpdesk must be used inside HelpdeskProvider");
  }

  return context;
}

// ------------------------------------------------------------
// HELPER: GET AGENT NAME
// ------------------------------------------------------------

export function getAgentName(users: DemoUser[], agentId: string | null) {
  return users.find((user) => user.id === agentId)?.name ?? "Unassigned";
}

// ------------------------------------------------------------
// HELPER: ADD TICKET ACTIVITY
// ------------------------------------------------------------

export function addTicketActivity(ticket: HelpdeskTicket, entry: TicketActivity) {
  return {
    ...ticket,
    activity: [...ticket.activity, entry],
  };
}

// ------------------------------------------------------------
// HELPER: NOTIFICATION
// ------------------------------------------------------------

export function toNotification(record: NotificationRecord) {
  return record;
}

// ------------------------------------------------------------
// EXPORT TYPES
// ------------------------------------------------------------

export type { TicketStatus, RolePermissionMapping };
