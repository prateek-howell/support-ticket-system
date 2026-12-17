
import { TICKET_STATUS } from "./ticket.constants.js";

export const SLA_MONITOR_CONFIG = Object.freeze({
  CRON_SCHEDULE: "* * * * *",
  MILLISECONDS_PER_SECOND: 1000,
  MILLISECONDS_PER_MINUTE: 60 * 1000,
});

export const SLA_EXCLUDED_TICKET_STATUSES = Object.freeze([
  TICKET_STATUS.RESOLVED,
  TICKET_STATUS.CLOSED,
  TICKET_STATUS.PENDING,
]);
