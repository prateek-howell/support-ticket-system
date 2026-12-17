
import pool from "../config/db.js";
import {
  TICKET_NUMBER,
  USER_ROLES,
  TICKET_STATUS,
  ALLOWED_TICKET_STATUSES,
  COMMENT_VISIBILITY,
  TICKET_VALIDATION,
  TICKET_ACTIVITY_ACTION,
  REOPENED_BY_ROLE,
} from "../constants/ticket.constants.js";
import { calculateSlaDeadlines, calculateSlaPauseDurations } from "../utils/slaCalculator.js";
import {
  notifyTicketCreated,
  notifyTicketAssigned,
  notifyTicketReassigned,
  notifyTicketStatusChanged,
  notifyTicketReopened,
  notifyTicketWorkStarted,
  notifyTicketPending,
  notifyAdditionalInformationRequired,
  notifyEmployeeReplyToAgent,
  notifySupportAgentCommentToEmployee,
} from "../services/notification.service.js";

// ------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------

const createTicketNumber = (id) =>
  `${TICKET_NUMBER.PREFIX}${String(id).padStart(
    TICKET_NUMBER.PADDING_LENGTH,
    TICKET_NUMBER.PADDING_CHARACTER
  )}`;

const isPositiveInteger = (value) =>
  Number.isInteger(Number(value)) && Number(value) > 0;

const hasRole = (user, codes = [], names = []) => {
  const roles = user?.roles || [];

  return roles.some(
    (role) =>
      codes.includes(String(role.code || "").toUpperCase()) ||
      names.includes(String(role.name || "").toLowerCase())
  );
};

const isSupportAgent = (user) =>
  hasRole(user, [USER_ROLES.SUPPORT_AGENT.code], [USER_ROLES.SUPPORT_AGENT.name]);

const isManager = (user) =>
  Boolean(user?.isManager) ||
  hasRole(user, [USER_ROLES.MANAGER.code], [USER_ROLES.MANAGER.name]);

const isSystemAdmin = (user) =>
  Boolean(user?.isSystemAdmin) ||
  hasRole(
    user,
    [USER_ROLES.SYSTEM_ADMIN.code],
    [USER_ROLES.SYSTEM_ADMIN.name]
  );

const isEmployee = (user) =>
  hasRole(user, [USER_ROLES.EMPLOYEE.code], [USER_ROLES.EMPLOYEE.name]);

const isStaffUser = (user) =>
  isSystemAdmin(user) || isSupportAgent(user) || isManager(user);

const ticketSelectQuery = `
  SELECT
    tk.*,
    CONCAT('${TICKET_NUMBER.PREFIX}', LPAD(tk.id::text, ${TICKET_NUMBER.PADDING_LENGTH}, '${TICKET_NUMBER.PADDING_CHARACTER}')) AS ticket_number,

    t.name AS team_name,
    t.department_id AS team_department_id,

    rt.name AS request_type_name,

    requester.id AS requester_id,
    requester.first_name AS requester_first_name,
    requester.last_name AS requester_last_name,
    requester.email AS requester_email,
    requester.department_id AS requester_department_id,

    assigned.id AS assigned_user_id,
    assigned.first_name AS assigned_first_name,
    assigned.last_name AS assigned_last_name,
    assigned.email AS assigned_email

  FROM tickets tk
  JOIN teams t ON tk.team_id = t.id
  JOIN request_types rt ON tk.request_type_id = rt.id
  LEFT JOIN users requester ON tk.requester_id = requester.id
  LEFT JOIN users assigned ON tk.assigned_to = assigned.id
`;

const getTicketByIdQuery = async (client, id) => {
  const result = await client.query(
    `${ticketSelectQuery} WHERE tk.id = $1`,
    [Number(id)]
  );

  return result.rows[0] || null;
};

// ------------------------------------------------------------
// TICKET ACCESS CONTROL
// ------------------------------------------------------------

const canAccessTicket = async (ticket, user) => {
  if (!ticket || !user) return false;

  if (isSystemAdmin(user)) return true;

  if (
    isSupportAgent(user) &&
    user.team_id &&
    Number(user.team_id) === Number(ticket.team_id)
  ) {
    return true;
  }

  if (
    isManager(user) &&
    user.team_id &&
    Number(user.team_id) === Number(ticket.team_id)
  ) {
    return true;
  }

  if (
    isEmployee(user) &&
    ticket.requester_id &&
    Number(ticket.requester_id) === Number(user.id)
  ) {
    return true;
  }

  return false;
};

const getAuthorizedTicket = async (id, user, client = pool) => {
  const ticket = await getTicketByIdQuery(client, id);

  if (!ticket) {
    return { ticket: null, allowed: false };
  }

  const allowed = await canAccessTicket(ticket, user);

  return { ticket, allowed };
};

const requireTicketAccess = async (id, user, res, client = pool) => {
  const result = await getAuthorizedTicket(id, user, client);

  if (!result.ticket) {
    res.status(404).json({
      success: false,
      message: "Ticket not found.",
    });

    return null;
  }

  if (!result.allowed) {
    res.status(403).json({
      success: false,
      message: "You are not authorized to access this ticket.",
    });

    return null;
  }

  return result.ticket;
};

// ------------------------------------------------------------
// ACTIVITY LOGGING
// ------------------------------------------------------------

const addTicketActivity = async (
  client,
  {
    ticketId,
    actorId,
    action,
    oldValue = null,
    newValue = null,
    description,
  }
) => {
  await client.query(
    `INSERT INTO ticket_activity (
      ticket_id,
      actor_id,
      action,
      old_value,
      new_value,
      description
    )
    VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      ticketId,
      actorId || null,
      action,
      oldValue,
      newValue,
      description,
    ]
  );
};

// ------------------------------------------------------------
// GET TICKET LIST
// GET /api/v1/tickets
// ------------------------------------------------------------

export const getTickets = async (req, res) => {
  try {
    const user = req.user;

    let whereClause = "";
    const params = [];

    if (isSystemAdmin(user)) {
      // System Administrator can view all tickets.
    } else if (isSupportAgent(user) && user.team_id) {
      params.push(Number(user.team_id));
      whereClause = `WHERE tk.team_id = $1`;
    } else if (isManager(req.user)) {
      params.push(req.user.team_id);
      whereClause += ` WHERE tk.team_id = $1`;
    } else if (isEmployee(user)) {
      params.push(Number(user.id));
      whereClause = `WHERE tk.requester_id = $1`;
    } else {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view tickets.",
      });
    }

    const result = await pool.query(
      `${ticketSelectQuery}
       ${whereClause}
       ORDER BY tk.created_at DESC`,
      params
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get tickets error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve tickets.",
    });
  }
};

// ------------------------------------------------------------
// CREATE TICKET
// POST /api/v1/tickets
// ------------------------------------------------------------

export const createTicket = async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      title,
      team_id,
      request_type_id,
      priority,
      impact,
      urgency,
      description,
      location,
      contact_email,
    } = req.body;

    const requesterId = req.user?.id;

    if (!requesterId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to create a ticket.",
      });
    }

    const requiredFields = {
      title,
      team_id,
      request_type_id,
      priority,
      impact,
      urgency,
      description,
      location,
      contact_email,
    };

    const missingFields = Object.entries(requiredFields)
      .filter(
        ([, value]) =>
          value === undefined ||
          value === null ||
          String(value).trim() === ""
      )
      .map(([field]) => field);

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required ticket details.",
        missingFields,
      });
    }

    if (!isPositiveInteger(team_id) || !isPositiveInteger(request_type_id)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid support team and request type.",
      });
    }

    if (String(title).trim().length > TICKET_VALIDATION.TITLE_MAX_LENGTH) {
      return res.status(400).json({
        success: false,
        message: "Ticket title cannot exceed 120 characters.",
      });
    }

    if (
      String(description).trim().length < TICKET_VALIDATION.DESCRIPTION_MIN_LENGTH ||
      String(description).trim().length > TICKET_VALIDATION.DESCRIPTION_MAX_LENGTH
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must be between 8 and 2000 characters.",
      });
    }

    await client.query("BEGIN");

    const teamResult = await client.query(
      `SELECT id
       FROM teams
       WHERE id = $1 AND is_active = TRUE`,
      [Number(team_id)]
    );

    if (teamResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "The selected support team is unavailable or inactive.",
      });
    }

    const requestTypeResult = await client.query(
      `SELECT id
       FROM request_types
       WHERE id = $1
         AND team_id = $2
         AND is_active = TRUE`,
      [Number(request_type_id), Number(team_id)]
    );

    if (requestTypeResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "The selected request type is invalid for this support team.",
      });
    }

    const { responseDeadline, resolutionDeadline } =
      await calculateSlaDeadlines(client, priority);

    const insertResult = await client.query(
      `INSERT INTO tickets (
        title,
        team_id,
        request_type_id,
        priority,
        impact,
        urgency,
        description,
        location,
        contact_email,
        requester_id,
        response_deadline,
        resolution_deadline
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        String(title).trim(),
        Number(team_id),
        Number(request_type_id),
        String(priority).trim(),
        String(impact).trim(),
        String(urgency).trim(),
        String(description).trim(),
        String(location).trim(),
        String(contact_email).trim(),
        requesterId,
        responseDeadline,
        resolutionDeadline,
      ]
    );

    const ticket = insertResult.rows[0];

    await addTicketActivity(client, {
      ticketId: ticket.id,
      actorId: requesterId,
      action: TICKET_ACTIVITY_ACTION.CREATED,
      newValue: TICKET_STATUS.OPEN,
      description: "Ticket was created.",
    });

    const detailResult = await getTicketByIdQuery(client, ticket.id);

    // Create notifications for the ticket creator and System Administrators.
    await notifyTicketCreated(
      client,
      detailResult,
      req.user.id
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Ticket created successfully.",
      data: {
        ...detailResult,
        ticket_number: createTicketNumber(ticket.id),
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Create ticket error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create ticket.",
    });
  } finally {
    client.release();
  }
};

// ------------------------------------------------------------
// GET TICKET BY ID
// GET /api/v1/tickets/:id
// ------------------------------------------------------------

export const getTicketById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    const ticket = await requireTicketAccess(id, req.user, res);

    if (!ticket) return;

    return res.status(200).json({
      success: true,
      data: {
        ...ticket,
        ticket_number: createTicketNumber(ticket.id),
      },
    });
  } catch (error) {
    console.error("Get ticket by ID error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve ticket details.",
    });
  }
};

// ------------------------------------------------------------
// UPDATE TEAM AND REQUEST TYPE
// PATCH /api/v1/tickets/:id
// ------------------------------------------------------------

export const updateTicket = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;
    const { team_id, request_type_id } = req.body;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    if (!isPositiveInteger(team_id) || !isPositiveInteger(request_type_id)) {
      return res.status(400).json({
        success: false,
        message: "A valid team and request type are required.",
      });
    }

    await client.query("BEGIN");

    const ticket = await requireTicketAccess(id, req.user, res, client);

    if (!ticket) {
      await client.query("ROLLBACK");
      return;
    }

    if (!isSystemAdmin(req.user)) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "Only System Administrators can change the ticket team or request type.",
      });
    }

    const teamResult = await client.query(
      `SELECT id, name
       FROM teams
       WHERE id = $1 AND is_active = TRUE`,
      [Number(team_id)]
    );

    if (teamResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "The selected team is unavailable or inactive.",
      });
    }

    const requestTypeResult = await client.query(
      `SELECT id, name
       FROM request_types
       WHERE id = $1
         AND team_id = $2
         AND is_active = TRUE`,
      [Number(request_type_id), Number(team_id)]
    );

    if (requestTypeResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "The selected request type does not belong to the selected team.",
      });
    }

    const oldTeamId = Number(ticket.team_id);
    const newTeamId = Number(team_id);
    const oldRequestTypeId = Number(ticket.request_type_id);
    const newRequestTypeId = Number(request_type_id);

    const teamChanged = oldTeamId !== newTeamId;
    const requestTypeChanged = oldRequestTypeId !== newRequestTypeId;

    if (!teamChanged && !requestTypeChanged) {
      await client.query("ROLLBACK");

      return res.status(200).json({
        success: true,
        message: "No changes were required.",
        data: ticket,
      });
    }

    await client.query(
      `
        UPDATE tickets
        SET team_id = $1,
            request_type_id = $2,
            assigned_to = CASE
              WHEN $3::boolean = TRUE THEN NULL
              ELSE assigned_to
            END,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $4
      `,
      [
        newTeamId,
        newRequestTypeId,
        teamChanged,
        Number(id),
      ]
    );

    if (teamChanged) {
      await addTicketActivity(client, {
        ticketId: Number(id),
        actorId: req.user.id,
        action: TICKET_ACTIVITY_ACTION.TEAM_CHANGED,
        oldValue: ticket.team_name,
        newValue: teamResult.rows[0].name,
        description: `Team changed from ${ticket.team_name} to ${teamResult.rows[0].name}.`,
      });

      if (ticket.assigned_to) {
        await addTicketActivity(client, {
          ticketId: Number(id),
          actorId: req.user.id,
          action: TICKET_ACTIVITY_ACTION.ASSIGNMENT_REMOVED,
          oldValue: String(ticket.assigned_to),
          newValue: null,
          description: "Previous assignment was removed because the ticket team changed.",
        });
      }
    }

    if (requestTypeChanged) {
      await addTicketActivity(client, {
        ticketId: Number(id),
        actorId: req.user.id,
        action: TICKET_ACTIVITY_ACTION.REQUEST_TYPE_CHANGED,
        oldValue: ticket.request_type_name,
        newValue: requestTypeResult.rows[0].name,
        description: `Request type changed from ${ticket.request_type_name} to ${requestTypeResult.rows[0].name}.`,
      });
    }

    const updatedTicket = await getTicketByIdQuery(client, Number(id));

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Ticket details updated successfully.",
      data: updatedTicket,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Update ticket error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update ticket details.",
    });
  } finally {
    client.release();
  }
};

// ------------------------------------------------------------
// UPDATE TICKET STATUS
// PATCH /api/v1/tickets/:id/status
// ------------------------------------------------------------

export const updateTicketStatus = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;
    const { status, pendingReason, resolutionSummary } = req.body;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    if (!status || typeof status !== "string") {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid ticket status.",
      });
    }

    const allowedStatuses = ALLOWED_TICKET_STATUSES;

    const normalizedStatus = allowedStatuses.find(
      (item) => item.toLowerCase() === status.trim().toLowerCase()
    );

    if (!normalizedStatus) {
      return res.status(400).json({
        success: false,
        message: "Unsupported ticket status.",
        allowedStatuses,
      });
    }

    // A reason is mandatory when placing a ticket on Pending.
    if (
      normalizedStatus === TICKET_STATUS.PENDING &&
      (
        typeof pendingReason !== "string" ||
        !pendingReason.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a reason for placing the ticket on Pending.",
      });
    }

    await client.query("BEGIN");

    const ticket = await requireTicketAccess(id, req.user, res, client);

    if (!ticket) {
      await client.query("ROLLBACK");
      return;
    }

    const isClosedToOpen =
      ticket.status === TICKET_STATUS.CLOSED &&
      normalizedStatus === TICKET_STATUS.OPEN;

    // Employees can only reopen their own closed tickets.
    if (isEmployee(req.user) && !isClosedToOpen) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "Employees can only reopen closed tickets.",
      });
    }

    // Managers cannot change ticket status.
    if (isManager(req.user)) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "Managers are not allowed to change ticket status.",
      });
    }

    // Support Agents cannot reopen closed tickets.
    if (isSupportAgent(req.user) && isClosedToOpen) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "Only Employees and System Administrators can reopen closed tickets.",
      });
    }

    // Only authorized roles can change ticket status.
    if (
      !isEmployee(req.user) &&
      !isManager(req.user) &&
      !isSupportAgent(req.user) &&
      !isSystemAdmin(req.user)
    ) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "You are not authorized to change ticket status.",
      });
    }

    if (ticket.status === normalizedStatus) {
      await client.query("ROLLBACK");

      return res.status(200).json({
        success: true,
        message: "Ticket already has this status.",
        data: ticket,
      });
    }

    const previousStatus = ticket.status;
const statusChangedAt = new Date();

let nextResponseDeadline = ticket.response_deadline;
let nextResolutionDeadline = ticket.resolution_deadline;

// When leaving Pending, restore only the SLA time that was paused.
if (
  previousStatus === TICKET_STATUS.PENDING &&
  ticket.pending_started_at
) {
  const {
    responsePauseMs,
    resolutionPauseMs,
  } = await calculateSlaPauseDurations(
    client,
    ticket.priority,
    ticket.pending_started_at,
    statusChangedAt
  );

  const isTerminalStatus = [
    TICKET_STATUS.RESOLVED,
    TICKET_STATUS.CLOSED,
  ].includes(normalizedStatus);

  const isFirstResponseBeingRecorded =
    normalizedStatus === TICKET_STATUS.IN_PROGRESS &&
    (isSupportAgent(req.user) || isSystemAdmin(req.user));

  // The response SLA is no longer outstanding once first response
  // has been recorded. Otherwise, restore the paused duration.
  if (
    !ticket.first_response_at &&
    !isFirstResponseBeingRecorded &&
    ticket.response_deadline
  ) {
    nextResponseDeadline = new Date(
      new Date(ticket.response_deadline).getTime() + responsePauseMs
    );
  }

  // Do not extend resolution time if the ticket is being completed.
  if (!isTerminalStatus && ticket.resolution_deadline) {
    nextResolutionDeadline = new Date(
      new Date(ticket.resolution_deadline).getTime() +
      resolutionPauseMs
    );
  }
}

await client.query(
  `
    UPDATE tickets
    SET status = $1::varchar,

        resolved_at = CASE
          WHEN $2::boolean = TRUE THEN $3::timestamptz
          ELSE NULL
        END,

        pending_started_at = CASE
          WHEN $1::varchar = $4::varchar
          THEN COALESCE(
            pending_started_at,
            $3::timestamptz
          )
          ELSE NULL
        END,

        response_deadline = $5::timestamptz,
        resolution_deadline = $6::timestamptz,

        first_response_at = CASE
          WHEN $1::varchar = $7::varchar
            AND $8::boolean = TRUE
          THEN COALESCE(
            first_response_at,
            $3::timestamptz
          )
          ELSE first_response_at
        END,

        updated_at = $3::timestamptz

    WHERE id = $9
  `,
  [
    normalizedStatus,
    [
      TICKET_STATUS.RESOLVED,
      TICKET_STATUS.CLOSED,
    ].includes(normalizedStatus),
    statusChangedAt,
    TICKET_STATUS.PENDING,
    nextResponseDeadline,
    nextResolutionDeadline,
    TICKET_STATUS.IN_PROGRESS,
    isSupportAgent(req.user) || isSystemAdmin(req.user),
    Number(id),
  ]
);

    await addTicketActivity(client, {
      ticketId: Number(id),
      actorId: req.user.id,
      action: TICKET_ACTIVITY_ACTION.STATUS_CHANGED,
      oldValue: ticket.status,
      newValue: normalizedStatus,
      description: `Status changed from ${ticket.status} to ${normalizedStatus}.`,
    });

    const updatedTicket = await getTicketByIdQuery(client, Number(id));

    // Save the Pending reason as a public comment.
    if (normalizedStatus === TICKET_STATUS.PENDING) {
      await client.query(
        `INSERT INTO ticket_comments (
          ticket_id,
          author_id,
          message,
          visibility
        )
        VALUES ($1, $2, $3, '${COMMENT_VISIBILITY.PUBLIC}')`,
        [
          Number(id),
          req.user.id,
          pendingReason.trim(),
        ]
      );
    }

    // Save the optional Resolution Summary as a public comment.
    if (
      normalizedStatus === TICKET_STATUS.RESOLVED &&
      typeof resolutionSummary === "string" &&
      resolutionSummary.trim()
    ) {
      await client.query(
        `INSERT INTO ticket_comments (
          ticket_id,
          author_id,
          message,
          visibility
        )
        VALUES ($1, $2, $3, '${COMMENT_VISIBILITY.PUBLIC}')`,
        [
          Number(id),
          req.user.id,
          resolutionSummary.trim(),
        ]
      );
    }

    // Get the name of the user who changed the status.
    const actorResult = await client.query(
      `SELECT first_name, last_name
      FROM users
      WHERE id = $1`,
      [req.user.id]
    );

    const agentName = [
      actorResult.rows[0]?.first_name,
      actorResult.rows[0]?.last_name,
    ].filter(Boolean).join(" ") ||
      (isEmployee(req.user) ? "Employee" : "Support Agent");

    // Notify the employee when work starts.
    if (
      normalizedStatus === TICKET_STATUS.IN_PROGRESS &&
      isSupportAgent(req.user)
    ) {
      await notifyTicketWorkStarted(client, updatedTicket);
    }

    // Notify the employee when the ticket is placed on Pending.
    if (
      normalizedStatus === TICKET_STATUS.PENDING &&
      isSupportAgent(req.user)
    ) {
      await notifyTicketPending(
        client,
        updatedTicket,
        pendingReason.trim()
      );
    }

    // Reopening is allowed only when a Closed ticket
    // is changed to Open by an Employee or System Administrator.
    const isReopening =
      normalizedStatus === TICKET_STATUS.OPEN &&
      (
        (
          ticket.status === TICKET_STATUS.CLOSED &&
          (isSystemAdmin(req.user) || isEmployee(req.user))
        ) ||
        (
          ticket.status === TICKET_STATUS.RESOLVED &&
          isSystemAdmin(req.user)
        )
      );

    if (isReopening) {
      await notifyTicketReopened(
        client,
        updatedTicket,
        isEmployee(req.user) ? REOPENED_BY_ROLE.EMPLOYEE : REOPENED_BY_ROLE.SYSTEM_ADMIN,
        agentName
      );
    } else {
      await notifyTicketStatusChanged(
        client,
        updatedTicket,
        ticket.status,
        normalizedStatus,
        agentName,
        typeof resolutionSummary === "string" &&
          resolutionSummary.trim()
          ? resolutionSummary.trim()
          : undefined
      );
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Ticket status updated successfully.",
      data: updatedTicket,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Update ticket status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update ticket status.",
    });
  } finally {
    client.release();
  }
};

// ------------------------------------------------------------
// GET TICKET ASSIGNEES
// GET /api/v1/tickets/:id/assignees
// ------------------------------------------------------------

export const getTicketAssignees = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    const ticket = await requireTicketAccess(id, req.user, res);

    if (!ticket) return;

    if (!isStaffUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view Support Agents.",
      });
    }

    const agentsResult = await pool.query(
      `SELECT DISTINCT
         u.id,
         u.first_name,
         u.last_name,
         u.email,
         u.team_id,
         t.name AS team_name
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       LEFT JOIN teams t ON t.id = u.team_id
       WHERE u.is_active = TRUE
         AND u.team_id = $1
         AND (
           UPPER(r.code) = UPPER('${USER_ROLES.SUPPORT_AGENT.code}')
           OR LOWER(r.name) = LOWER('${USER_ROLES.SUPPORT_AGENT.name}')
         )
       ORDER BY u.first_name, u.last_name`,
      [ticket.team_id]
    );

    return res.status(200).json({
      success: true,
      data: agentsResult.rows,
    });
  } catch (error) {
    console.error("Get ticket assignees error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve Support Agents.",
    });
  }
};

// ------------------------------------------------------------
// ASSIGN TICKET
// PATCH /api/v1/tickets/:id/assignee
// ------------------------------------------------------------

export const assignTicket = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;
    const { assigned_to } = req.body;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    if (
      assigned_to !== null &&
      !isPositiveInteger(assigned_to)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid Support Agent.",
      });
    }

    await client.query("BEGIN");

    const ticket = await requireTicketAccess(id, req.user, res, client);

    if (!ticket) {
      await client.query("ROLLBACK");
      return;
    }

    if (!isSystemAdmin(req.user) && !isManager(req.user)) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        success: false,
        message: "You are not allowed to assign tickets.",
      });
    }

    if (
      isManager(req.user) &&
      Number(req.user.team_id) !== Number(ticket.team_id)
    ) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        success: false,
        message: "Managers can only assign tickets belonging to their own team.",
      });
    }

    let newAssigneeName = null;

    if (assigned_to !== null) {
      const agentResult = await client.query(
        `SELECT u.id, u.first_name, u.last_name
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.id
         INNER JOIN roles r ON r.id = ur.role_id
         WHERE u.id = $1
           AND u.is_active = TRUE
           AND u.team_id = $2
           AND (
             UPPER(r.code) = UPPER('${USER_ROLES.SUPPORT_AGENT.code}')
             OR LOWER(r.name) = LOWER('${USER_ROLES.SUPPORT_AGENT.name}')
           )
         LIMIT 1`,
        [Number(assigned_to), Number(ticket.team_id)]
      );

      if (agentResult.rows.length === 0) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          success: false,
          message: "Selected user is not an active Support Agent for this ticket's team.",
        });
      }

      newAssigneeName = [
        agentResult.rows[0].first_name,
        agentResult.rows[0].last_name,
      ].filter(Boolean).join(" ");
    }

    const oldAssigneeName = [
      ticket.assigned_first_name,
      ticket.assigned_last_name,
    ].filter(Boolean).join(" ") || null;

    await client.query(
      `UPDATE tickets
       SET assigned_to = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [
        assigned_to === null ? null : Number(assigned_to),
        Number(id),
      ]
    );

    if (String(ticket.assigned_to || "") !== String(assigned_to || "")) {
      await addTicketActivity(client, {
        ticketId: Number(id),
        actorId: req.user.id,
        action: TICKET_ACTIVITY_ACTION.ASSIGNEE_CHANGED,
        oldValue: oldAssigneeName,
        newValue: newAssigneeName,
        description: assigned_to === null
          ? `Assignment removed${oldAssigneeName ? ` from ${oldAssigneeName}` : ""}.`
          : `Ticket assigned to ${newAssigneeName}.`,
      });
    }

    const updatedTicket = await getTicketByIdQuery(client, Number(id));

    // Notify the assigned Support Agent when a System Admin
    // makes a new assignment or changes the existing assignment.
    const assignmentChanged =
      String(ticket.assigned_to || "") !== String(assigned_to || "");

    // System Admin assignment notification (existing behavior).
    if (
      isSystemAdmin(req.user) &&
      assigned_to !== null &&
      assignmentChanged
    ) {
      await notifyTicketAssigned(
        client,
        updatedTicket,
        Number(assigned_to)
      );
    }

    // Manager assignment/reassignment notifications.
    if (
      isManager(req.user) &&
      assigned_to !== null &&
      assignmentChanged
    ) {
      await notifyTicketReassigned(
        client,
        updatedTicket,
        ticket.assigned_to,
        Number(assigned_to),
        req.user.id
      );
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: assigned_to === null
        ? "Ticket assignment removed successfully."
        : "Ticket assigned successfully.",
      data: updatedTicket,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Assign ticket error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to assign ticket.",
    });
  } finally {
    client.release();
  }
};

// ------------------------------------------------------------
// GET SLA INFORMATION
// GET /api/v1/tickets/:id/sla
// ------------------------------------------------------------

export const getTicketSla = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    const ticket = await requireTicketAccess(id, req.user, res);

    if (!ticket) return;

    const policyResult = await pool.query(
      `SELECT
         id,
         priority,
         response_target,
         resolution_target
       FROM sla_policies
       WHERE LOWER(priority) = LOWER($1)
       LIMIT 1`,
      [ticket.priority]
    );

    const policy = policyResult.rows[0] || null;

    return res.status(200).json({
      success: true,
      data: {
        priority: ticket.priority,
        policy,
        response_deadline: ticket.response_deadline,
        resolution_deadline: ticket.resolution_deadline,
        first_response_at: ticket.first_response_at,
        resolved_at: ticket.resolved_at,
        response_target: policy?.response_target || null,
        resolution_target: policy?.resolution_target || null,
      },
    });
  } catch (error) {
    console.error("Get ticket SLA error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve ticket SLA information.",
    });
  }
};

// ------------------------------------------------------------
// GET CONVERSATION
// GET /api/v1/tickets/:id/comments
// ------------------------------------------------------------

export const getTicketComments = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    const ticket = await requireTicketAccess(id, req.user, res);

    if (!ticket) return;

    const canViewInternal = isStaffUser(req.user);

    const result = await pool.query(
      `SELECT
         c.id,
         c.ticket_id,
         c.author_id,
         c.message,
         c.visibility,
         c.created_at,
         u.first_name AS author_first_name,
         u.last_name AS author_last_name,
         u.email AS author_email
       FROM ticket_comments c
       LEFT JOIN users u ON u.id = c.author_id
       WHERE c.ticket_id = $1
         AND ($2::boolean = TRUE OR c.visibility = '${COMMENT_VISIBILITY.PUBLIC}')
       ORDER BY c.created_at ASC`,
      [Number(id), canViewInternal]
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get ticket comments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve conversation history.",
    });
  }
};

// ------------------------------------------------------------
// ADD COMMENT / INTERNAL NOTE
// POST /api/v1/tickets/:id/comments
// ------------------------------------------------------------

export const addTicketComment = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;
    const {
      message,
      visibility = COMMENT_VISIBILITY.PUBLIC,
      requestAdditionalInfo = false,
    } = req.body;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please enter a comment.",
      });
    }

    if (message.trim().length > TICKET_VALIDATION.COMMENT_MAX_LENGTH) {
      return res.status(400).json({
        success: false,
        message: "Comment cannot exceed 5000 characters.",
      });
    }

    if (
      ![
        COMMENT_VISIBILITY.PUBLIC,
        COMMENT_VISIBILITY.INTERNAL,
      ].includes(visibility)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid comment visibility.",
      });
    }

    await client.query("BEGIN");

    const ticket = await requireTicketAccess(id, req.user, res, client);

    if (!ticket) {
      await client.query("ROLLBACK");
      return;
    }

    const staffUser = isStaffUser(req.user);

    if (requestAdditionalInfo) {
      if (!isSupportAgent(req.user)) {
        await client.query("ROLLBACK");

        return res.status(403).json({
          success: false,
          message: "Only Support Agents can request additional information.",
        });
      }

      if (visibility !== COMMENT_VISIBILITY.PUBLIC) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          success: false,
          message: "Additional information requests must be public replies.",
        });
      }
    }

    if (visibility === COMMENT_VISIBILITY.INTERNAL && !staffUser) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "You are not authorized to add internal notes.",
      });
    }

    const commentResult = await client.query(
      `INSERT INTO ticket_comments (
        ticket_id,
        author_id,
        message,
        visibility
      )
      VALUES ($1, $2, $3, $4)
      RETURNING *`,
      [
        Number(id),
        req.user.id,
        message.trim(),
        visibility,
      ]
    );

    const comment = commentResult.rows[0];

    await addTicketActivity(client, {
      ticketId: Number(id),
      actorId: req.user.id,
      action: visibility === COMMENT_VISIBILITY.INTERNAL
        ? TICKET_ACTIVITY_ACTION.INTERNAL_NOTE_ADDED
        : TICKET_ACTIVITY_ACTION.COMMENT_ADDED,
      description: visibility === COMMENT_VISIBILITY.INTERNAL
        ? "An internal note was added."
        : "A conversation reply was added.",
    });

    if (requestAdditionalInfo) {
      await notifyAdditionalInformationRequired(
        client,
        ticket,
        message
      );
    }

    if (visibility === COMMENT_VISIBILITY.PUBLIC && !staffUser) {
      await notifyEmployeeReplyToAgent(
        client,
        ticket
      );
    }

    if (visibility === COMMENT_VISIBILITY.PUBLIC && isSupportAgent(req.user)) {
      const actorResult = await client.query(
        `SELECT first_name, last_name
        FROM users
        WHERE id = $1`,
        [req.user.id]
      );

      const agentName = [
        actorResult.rows[0]?.first_name,
        actorResult.rows[0]?.last_name,
      ].filter(Boolean).join(" ") || "Support Agent";

      await notifySupportAgentCommentToEmployee(
        client,
        ticket,
        agentName
      );
    }

    // First response is recorded only for a public reply from staff.
    if (visibility === COMMENT_VISIBILITY.PUBLIC && staffUser) {
      await client.query(
        `UPDATE tickets
         SET first_response_at = COALESCE(
               first_response_at,
               CURRENT_TIMESTAMP
             ),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [Number(id)]
      );
    }

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: visibility === COMMENT_VISIBILITY.INTERNAL
        ? "Internal note added successfully."
        : "Reply added successfully.",
      data: comment,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Add ticket comment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add comment.",
    });
  } finally {
    client.release();
  }
};

// ------------------------------------------------------------
// GET ACTIVITY HISTORY
// GET /api/v1/tickets/:id/activity
// ------------------------------------------------------------

export const getTicketActivity = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket ID.",
      });
    }

    const ticket = await requireTicketAccess(id, req.user, res);

    if (!ticket) return;

    const result = await pool.query(
      `SELECT
         a.id,
         a.ticket_id,
         a.actor_id,
         a.action,
         a.old_value,
         a.new_value,
         a.description,
         a.created_at,
         u.first_name AS actor_first_name,
         u.last_name AS actor_last_name,
         u.email AS actor_email
       FROM ticket_activity a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.ticket_id = $1
       ORDER BY a.created_at DESC`,
      [Number(id)]
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get ticket activity error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve activity history.",
    });
  }
};