export type UserRole = "Employee" | "Support Agent" | "Manager" | "System Administrator";
export type Priority = "Low" | "Normal" | "High" | "Critical";
export type TicketStatus = "Open" | "In Progress" | "Pending" | "Resolved" | "Closed";
export type ImpactUrgency = "Low" | "Medium" | "High";
export type SlaState = "On track" | "Met" | "Breached";

// --------------------------------------------------
// USER
// --------------------------------------------------

export type DemoUser = {
  id: string;
  username: string;
  name: string;
  email: string;
  department: string;
  role: UserRole;
  team: string;
  isActive: boolean;
};

// --------------------------------------------------
// MASTER DATA
// --------------------------------------------------

export interface MasterDepartment {
  id: string;
  name: string;
  isActive: boolean;
  createdBy?: string;
  createdAt?: string;
  lastModifiedBy?: string;
  updatedAt?: string;
}

export interface MasterTeam {
  id: string;
  name: string;
  departmentId: string;
  description?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt?: string;
  lastModifiedBy?: string;
  updatedAt?: string;
}

export interface MasterRequestType {
  id: string;
  name: string;
  description?: string;
  teamId: string;
  teamName?: string;
  departmentId?: string;
  departmentName?: string;
  isActive: boolean;
}

// --------------------------------------------------
// PERMISSIONS
// --------------------------------------------------

export interface SystemPermission {
  id: string;
  name: string;
  description: string;
  category: string;
}

export interface RolePermissionMapping {
  role: UserRole;
  permissionIds: string[];
}

// --------------------------------------------------
// HELP DESK CONFIGURATION
// --------------------------------------------------

export interface HelpdeskDomain {
  name: string;
  requestTypes: string[];
}

export interface SlaPolicy {
  response: string;
  resolution: string;
}

export interface BusinessCalendar {
  id: number;
  name: string;
  timezone: string;
  is_default: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BusinessCalendarWorkingDay {
  id: number;
  calendar_id: number;
  day_of_week: number; // Monday = 1 ... Sunday = 7
  occurrence_in_month: number | null; // null = every occurrence
  is_working_day: boolean;
  start_time: string | null;
  end_time: string | null;
}

export interface BusinessCalendarHoliday {
  id: number;
  calendar_id: number;
  holiday_name: string;
  holiday_date: string; // YYYY-MM-DD
  description: string | null;
  is_recurring: boolean;
  created_at?: string;
}

// --------------------------------------------------
// TICKET COMMENTS AND ACTIVITY
// --------------------------------------------------

export interface TicketComment {
  id: string;
  authorId: string;
  body: string;
  visibility: "public" | "internal";
  createdAt: string;
}

export interface TicketActivity {
  id: string;
  actorId: string;
  message: string;
  visibility: "public" | "internal";
  createdAt: string;
}

export interface ReminderRecord {
  sentAt: string;
  recipient: string;
  message: string;
}

// --------------------------------------------------
// TICKET
// --------------------------------------------------

export interface HelpdeskTicket {
  id: string;
  ticketNumber?: string;
  title: string;
  domain: string;
  requestType: string;
  description: string;

  priority: Priority;
  impact: ImpactUrgency;
  urgency: ImpactUrgency;

  status: TicketStatus;

  requesterId: string;
  requesterName?: string;
  requesterEmail?: string;

  assignedToId: string | null;
  assignedToName?: string;
  assignedToEmail?: string;

  team: string;
  createdAt: string;

  responseDeadline: string;
  resolutionDeadline: string;

  responseSlaState: SlaState;
  resolutionSlaState: SlaState;

  escalated: boolean;

  pendingReason: string;
  waitingFor: string;
  followUpAt: string;
  resolutionSummary: string;

  location: string;
  contact: string;

  comments: TicketComment[];
  activity: TicketActivity[];
  reminders: ReminderRecord[];
}

// --------------------------------------------------
// NOTIFICATIONS
// --------------------------------------------------

export interface NotificationRecord {
  id: string;
  title: string;
  detail: string;
  ticketId: string;
  createdAt: string;
  read: boolean;
}

// --------------------------------------------------
// APPLICATION STATE
// --------------------------------------------------

export interface HelpdeskState {
  currentUserId: string;

  users: DemoUser[];
  tickets: HelpdeskTicket[];
  notifications: NotificationRecord[];

  domains: HelpdeskDomain[];
  departments: MasterDepartment[];
  teams: MasterTeam[];
  requestTypes: MasterRequestType[];

  permissions: SystemPermission[];
  rolePermissionMappings: RolePermissionMapping[];

  slaPolicies: Record<Priority, SlaPolicy>;

  responseSlaWarningSeconds: Record<Priority, number>;
  resolutionSlaWarningSeconds: Record<Priority, number>;

  responseSlaBreachNotificationsEnabled: boolean;
  resolutionSlaBreachNotificationsEnabled: boolean;

  notificationsEnabled: boolean;
  emailNotificationsEnabled: boolean;
}

// --------------------------------------------------
// NEW TICKET INPUT
// --------------------------------------------------

export interface NewTicketInput {
  title: string;

  // Display names retained for compatibility with
  // existing ticket form components.
  domain: string;
  requestType: string;

  // Preferred database IDs when available.
  teamId?: string;
  requestTypeId?: string;

  description: string;
  priority: Priority;
  impact: ImpactUrgency;
  urgency: ImpactUrgency;
  location: string;
  contact: string;
}

// --------------------------------------------------
// DEFAULT CONFIGURATION
// --------------------------------------------------

export const DEFAULT_PRIORITY: Priority = "Normal";

// --------------------------------------------------
// EMPTY DATABASE-MANAGED DATA
// --------------------------------------------------

export const DEMO_USERS: DemoUser[] = [];
export const INITIAL_DEPARTMENTS: MasterDepartment[] = [];
export const INITIAL_DOMAINS: HelpdeskDomain[] = [];
export const INITIAL_PERMISSIONS: SystemPermission[] = [];
export const INITIAL_ROLE_PERMISSION_MAPPINGS: RolePermissionMapping[] = [];

// --------------------------------------------------
// DEFAULT SLA POLICIES
// --------------------------------------------------

export const DEFAULT_SLA_POLICIES: Record<Priority, SlaPolicy> = {
  Low: {
    response: "8 Business Hours",
    resolution: "3 Business Days",
  },
  Normal: {
    response: "4 Business Hours",
    resolution: "2 Business Days",
  },
  High: {
    response: "1 Business Hour",
    resolution: "8 Business Hours",
  },
  Critical: {
    response: "15 Minutes",
    resolution: "4 Business Hours",
  },
};

// --------------------------------------------------
// INITIAL HELP DESK STATE
// --------------------------------------------------

export function createInitialState(): HelpdeskState {
  return {
    currentUserId: "",

    users: [],
    tickets: [],
    notifications: [],

    domains: [],
    departments: [],
    teams: [],
    requestTypes: [],

    permissions: [],
    rolePermissionMappings: [],

    slaPolicies: {
      ...DEFAULT_SLA_POLICIES,
    },

    responseSlaWarningSeconds: {
      Low: 1800,
      Normal: 1800,
      High: 1800,
      Critical: 600,
    },

    resolutionSlaWarningSeconds: {
      Low: 1800,
      Normal: 1800,
      High: 1800,
      Critical: 600,
    },

    responseSlaBreachNotificationsEnabled: true,
    resolutionSlaBreachNotificationsEnabled: true,

    notificationsEnabled: true,
    emailNotificationsEnabled: false,
  };
}

// --------------------------------------------------
// DURATION HELPER
// --------------------------------------------------

export function durationMinutes(duration: string): number {
  const match = duration.match(/([\d.]+)\s*(minute|hour|day)/i);

  if (!match) return 0;

  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase();

  if (unit === "minute") return amount;
  if (unit === "hour") return amount * 60;
  if (unit === "day") return amount * 8 * 60;

  return 0;
}
