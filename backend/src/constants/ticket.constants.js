
import {
  USER_ROLES,
  REOPENED_BY_ROLE,
} from "./user.constants.js";

// Centralized ticket-related configuration and fixed values.

export const TICKET_NUMBER = Object.freeze({
  PREFIX: "TKT-",
  PADDING_LENGTH: 6,
  PADDING_CHARACTER: "0",
});

export const TICKET_STATUS = Object.freeze({
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  PENDING: "Pending",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
});

export const ALLOWED_TICKET_STATUSES = Object.freeze(
  Object.values(TICKET_STATUS)
);

export const COMMENT_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  INTERNAL: "internal",
});

export const TICKET_VALIDATION = Object.freeze({
  TITLE_MAX_LENGTH: 120,
  DESCRIPTION_MIN_LENGTH: 8,
  DESCRIPTION_MAX_LENGTH: 2000,
  COMMENT_MAX_LENGTH: 5000,
});

export const TICKET_ACTIVITY_ACTION = Object.freeze({
  CREATED: "TICKET_CREATED",
  TEAM_CHANGED: "TEAM_CHANGED",
  ASSIGNMENT_REMOVED: "ASSIGNMENT_REMOVED",
  REQUEST_TYPE_CHANGED: "REQUEST_TYPE_CHANGED",
  STATUS_CHANGED: "STATUS_CHANGED",
  ASSIGNEE_CHANGED: "ASSIGNEE_CHANGED",
  INTERNAL_NOTE_ADDED: "INTERNAL_NOTE_ADDED",
  COMMENT_ADDED: "COMMENT_ADDED",
});

// Preserve existing imports from ticket.constants.js.
export { USER_ROLES, REOPENED_BY_ROLE };