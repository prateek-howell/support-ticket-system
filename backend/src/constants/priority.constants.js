
export const TICKET_PRIORITY = Object.freeze({
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  CRITICAL: "Critical",
});

export const ALLOWED_TICKET_PRIORITIES = Object.freeze(
  Object.values(TICKET_PRIORITY)
);

export const TICKET_PRIORITY_ORDER = Object.freeze({
  [TICKET_PRIORITY.LOW]: 1,
  [TICKET_PRIORITY.NORMAL]: 2,
  [TICKET_PRIORITY.HIGH]: 3,
  [TICKET_PRIORITY.CRITICAL]: 4,
});
