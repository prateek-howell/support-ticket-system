import { sendEmail } from "./email.service.js";
import { TICKET_NUMBER, TICKET_STATUS, } from "../constants/ticket.constants.js";
import { USER_ROLES, REOPENED_BY_ROLE, } from "../constants/user.constants.js";
import { NOTIFICATION_EVENT, SLA_NOTIFICATION_EVENTS } from "../constants/notification.constants.js";

// --------------------------------------------------
// CREATE A SINGLE NOTIFICATION
// --------------------------------------------------

export const createNotification = async (
  client,
  { recipientId, ticketId, eventType, title, message }
) => {
  const query = `
    INSERT INTO notifications (
      recipient_id, ticket_id, event_type, title, message
    )
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *;
  `;

  const values = [recipientId, ticketId, eventType, title, message];
  const result = await client.query(query, values);
  const notification = result.rows[0];

  
  try {
    const recipientResult = await client.query(
      `
      SELECT
        u.email,
        u.first_name,
        u.last_name,
        tk.id,
        CONCAT(
          '${TICKET_NUMBER.PREFIX}',
          LPAD(
            tk.id::text,
            ${TICKET_NUMBER.PADDING_LENGTH},
            '${TICKET_NUMBER.PADDING_CHARACTER}'
          )
        ) AS ticket_number,
        tk.title,
        tk.status,
        tk.priority,
        t.name AS team_name,
        d.name AS department_name,
        rt.name AS request_type_name
      FROM users u
      LEFT JOIN tickets tk ON tk.id = $2
      LEFT JOIN teams t ON t.id = tk.team_id
      LEFT JOIN departments d ON d.id = t.department_id
      LEFT JOIN request_types rt ON rt.id = tk.request_type_id
      WHERE u.id = $1
        AND u.is_active = TRUE
      `,
      [recipientId, ticketId]
    );

    const recipient = recipientResult.rows[0];

    if (recipient?.email) {
      const recipientName = [
        recipient.first_name,
        recipient.last_name,
      ].filter(Boolean).join(" ");

      const ticket = recipient.id
        ? {
            id: recipient.id,
            ticket_number: recipient.ticket_number,
            title: recipient.title,
            status: recipient.status,
            priority: recipient.priority,
            team_name: recipient.team_name,
            department_name: recipient.department_name,
            request_type_name: recipient.request_type_name,
          }
        : null;

      void sendEmail({
        to: recipient.email,
        subject: title,
        message,
        recipientName,
        ticket,
      })
        .then(() => {
          console.log(
            `Email notification accepted by Brevo: ${eventType} to ${recipient.email}`
          );
        })
        .catch((emailError) => {
          console.error(
            `Email notification failed for ${eventType}:`,
            emailError.message
          );
        });

      console.log(
        `Email notification sent: ${eventType} to ${recipient.email}`
      );
    } else {
      console.warn(
        `Email notification skipped: no active email for recipient ${recipientId}`
      );
    }
  } catch (emailError) {
    console.error(
      `Email notification failed for ${eventType}:`,
      emailError.message
    );
  }
  return notification;
};

// --------------------------------------------------
// NOTIFY USERS WHEN A NEW TICKET IS CREATED
// --------------------------------------------------

export const notifyTicketCreated = async (
  client,
  ticket,
  requesterId
) => {
  const adminResult = await client.query(
    `
    SELECT DISTINCT u.id
    FROM users u
    INNER JOIN user_roles ur ON ur.user_id = u.id
    INNER JOIN roles r ON r.id = ur.role_id
    WHERE u.is_active = TRUE
      AND r.is_active = TRUE
      AND (
        UPPER(r.code) = '${USER_ROLES.SYSTEM_ADMIN.code}'
        OR LOWER(r.name) = '${USER_ROLES.SYSTEM_ADMIN.name}'
      )
      AND u.id <> $1
    `,
    [requesterId]
  );

  for (const admin of adminResult.rows) {
    await createNotification(client, {
      recipientId: admin.id,
      ticketId: ticket.id,
      eventType: NOTIFICATION_EVENT.NEW_TICKET_FOR_ADMIN,
      title: "New Ticket Requires Attention",
      message: `A new ticket ${ticket.ticket_number} has been raised for the ${ticket.team_name} team under ${ticket.request_type_name}. Please review the request and assign it to an appropriate support agent.`,
    });
  }

  await createNotification(client, {
    recipientId: requesterId,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.TICKET_CREATED_CONFIRMATION,
    title: "Ticket Created Successfully",
    message: `Your ticket ${ticket.ticket_number} – ${ticket.title} has been successfully created. Our support team will review your request and provide an update shortly.`,
  });
};

// --------------------------------------------------
// NOTIFY SUPPORT AGENT WHEN A TICKET IS ASSIGNED
// --------------------------------------------------

export const notifyTicketAssigned = async (
  client,
  ticket,
  assigneeId
) => {
  await createNotification(client, {
    recipientId: assigneeId,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.TICKET_ASSIGNED_TO_AGENT,
    title: "New Ticket Assigned to You",
    message: `Ticket ${ticket.ticket_number} – ${ticket.title} has been assigned to you. Please review the details and initiate the necessary action within the defined SLA.`,
  });
};

// --------------------------------------------------
// NOTIFY SUPPORT AGENTS WHEN A MANAGER ASSIGNS OR REASSIGNS A TICKET
// --------------------------------------------------

export const notifyTicketReassigned = async (
  client,
  ticket,
  previousAssigneeId,
  newAssigneeId,
  managerId
) => {
  const managerResult = await client.query(
    `SELECT first_name, last_name FROM users WHERE id = $1`,
    [managerId]
  );

  const managerName = managerResult.rows.length
    ? [
        managerResult.rows[0].first_name,
        managerResult.rows[0].last_name,
      ].filter(Boolean).join(" ")
    : "your Manager";

  if (
    previousAssigneeId &&
    Number(previousAssigneeId) !== Number(newAssigneeId)
  ) {
    await createNotification(client, {
      recipientId: previousAssigneeId,
      ticketId: ticket.id,
      eventType: NOTIFICATION_EVENT.TICKET_REASSIGNED_FROM_AGENT,
      title: "Ticket Reassigned",
      message: `Ticket ${ticket.ticket_number} – ${ticket.title} has been reassigned to ${ticket.assigned_first_name} ${ticket.assigned_last_name}. You are no longer responsible for this ticket.`,
    });
  }

  await createNotification(client, {
    recipientId: newAssigneeId,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.TICKET_ASSIGNED_BY_MANAGER,
    title: "New Ticket Assigned to You",
    message: `Ticket ${ticket.ticket_number} – ${ticket.title} has been assigned to you by ${managerName}. Please review the ticket and take the necessary action.`,
  });
};

// --------------------------------------------------
// NOTIFY USERS WHEN TICKET STATUS CHANGES
// --------------------------------------------------

export const notifyTicketStatusChanged = async (
  client,
  ticket,
  previousStatus,
  newStatus,
  agentName,
  resolutionSummary = ""
) => {
  const adminResult = await client.query(
    `
    SELECT DISTINCT u.id
    FROM users u
    INNER JOIN user_roles ur ON ur.user_id = u.id
    INNER JOIN roles r ON r.id = ur.role_id
    WHERE u.is_active = TRUE
      AND r.is_active = TRUE
      AND (
        UPPER(r.code) = '${USER_ROLES.SYSTEM_ADMIN.code}'
        OR LOWER(r.name) = '${USER_ROLES.SYSTEM_ADMIN.name}'
      )
      AND u.id <> $1
    `,
    [ticket.requester_id]
  );

  let eventType = NOTIFICATION_EVENT.TICKET_STATUS_UPDATED;
  let title = "Ticket Status Updated";

  const employeeMessage =
    newStatus === TICKET_STATUS.RESOLVED
      ? `Ticket ${ticket.ticket_number} – ${ticket.title} has been marked as Resolved by ${agentName}. Resolution details: ${resolutionSummary || "No resolution details provided."}`
      : newStatus === TICKET_STATUS.CLOSED
        ? `Ticket ${ticket.ticket_number} has been successfully closed. Thank you for using the Howell Support Desk.`
        : `The status of ticket ${ticket.ticket_number} – ${ticket.title} has been updated from ${previousStatus} to ${newStatus} by ${agentName}.`;

  const adminMessage =
    newStatus === TICKET_STATUS.RESOLVED
      ? `Ticket ${ticket.ticket_number} – ${ticket.title} has been marked as Resolved by ${agentName}. Resolution details: ${resolutionSummary || "No resolution details provided."} Please review the resolution.`
      : newStatus === TICKET_STATUS.CLOSED
        ? `Ticket ${ticket.ticket_number} has been successfully closed. Please review the ticket status.`
        : `The status of ticket ${ticket.ticket_number} – ${ticket.title} has been updated from ${previousStatus} to ${newStatus} by ${agentName}.`;

  if (newStatus === TICKET_STATUS.RESOLVED) {
    eventType = NOTIFICATION_EVENT.TICKET_RESOLVED;
    title = "Ticket Resolved";
  } else if (newStatus === TICKET_STATUS.CLOSED) {
    eventType = NOTIFICATION_EVENT.TICKET_CLOSED;
    title = "Ticket Closed";
  }

  if (newStatus !== TICKET_STATUS.IN_PROGRESS && newStatus !== TICKET_STATUS.PENDING) {
    await createNotification(client, {
      recipientId: ticket.requester_id,
      ticketId: ticket.id,
      eventType,
      title,
      message: employeeMessage,
    });
  }

  for (const admin of adminResult.rows) {
    await createNotification(client, {
      recipientId: admin.id,
      ticketId: ticket.id,
      eventType,
      title,
      message: adminMessage,
    });
  }
};

// --------------------------------------------------
// NOTIFY EMPLOYEE AND SUPPORT AGENT WHEN TICKET IS REOPENED
// --------------------------------------------------

export const notifyTicketReopened = async (
  client,
  ticket,
  reopenedBy,
  actorName = "Employee"
) => {
  const ticketNumber = ticket.ticket_number;
  const notifiedRecipients = new Set();

  if (reopenedBy === REOPENED_BY_ROLE.SYSTEM_ADMIN) {
    if (ticket.requester_id) {
      await createNotification(client, {
        recipientId: ticket.requester_id,
        ticketId: ticket.id,
        eventType: NOTIFICATION_EVENT.TICKET_REOPENED,
        title: "Ticket Reopened",
        message:
          `Ticket ${ticketNumber} has been reopened. ` +
          `The assigned support team will review the request and continue working on it.`,
      });

      notifiedRecipients.add(Number(ticket.requester_id));
    }

    if (
      ticket.assigned_to &&
      !notifiedRecipients.has(Number(ticket.assigned_to))
    ) {
      await createNotification(client, {
        recipientId: ticket.assigned_to,
        ticketId: ticket.id,
        eventType: NOTIFICATION_EVENT.TICKET_REOPENED,
        title: "Ticket Reopened",
        message:
          `Ticket ${ticketNumber} has been reopened. ` +
          `Kindly review the details and work on it.`,
      });

      notifiedRecipients.add(Number(ticket.assigned_to));
    }
  } else if (reopenedBy === REOPENED_BY_ROLE.EMPLOYEE) {
    if (ticket.assigned_to) {
      await createNotification(client, {
        recipientId: ticket.assigned_to,
        ticketId: ticket.id,
        eventType: NOTIFICATION_EVENT.TICKET_REOPENED,
        title: "Ticket Reopened",
        message:
          `Ticket ${ticketNumber} has been reopened by ${actorName}. ` +
          `Kindly review the details and work on it.`,
      });

      notifiedRecipients.add(Number(ticket.assigned_to));
    }

    const adminResult = await client.query(
      `
      SELECT DISTINCT u.id
      FROM users u
      INNER JOIN user_roles ur ON ur.user_id = u.id
      INNER JOIN roles r ON r.id = ur.role_id
      WHERE u.is_active = TRUE
        AND r.is_active = TRUE
        AND (
          UPPER(r.code) = '${USER_ROLES.SYSTEM_ADMIN.code}'
          OR LOWER(r.name) = '${USER_ROLES.SYSTEM_ADMIN.name}'
        )
        AND u.id <> $1
      `,
      [ticket.requester_id]
    );

    for (const admin of adminResult.rows) {
      if (notifiedRecipients.has(Number(admin.id))) {
        continue;
      }

      await createNotification(client, {
        recipientId: admin.id,
        ticketId: ticket.id,
        eventType: NOTIFICATION_EVENT.TICKET_REOPENED,
        title: "Ticket Reopened",
        message: `Ticket ${ticketNumber} has been reopened by ${actorName}.`,
      });

      notifiedRecipients.add(Number(admin.id));
    }
  }
};

// --------------------------------------------------
// NOTIFY EMPLOYEE WHEN SUPPORT WORK STARTS
// --------------------------------------------------

export const notifyTicketWorkStarted = async (client, ticket) => {
  await createNotification(client, {
    recipientId: ticket.requester_id,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.TICKET_WORK_STARTED,
    title: "Work Started on Your Ticket",
    message: `Your ticket ${ticket.ticket_number} is now being worked on by our support team. We will keep you informed about further progress.`,
  });
};

// --------------------------------------------------
// NOTIFY EMPLOYEE WHEN A TICKET IS PLACED ON HOLD
// --------------------------------------------------

export const notifyTicketPending = async (
  client,
  ticket,
  pendingReason
) => {
  await createNotification(client, {
    recipientId: ticket.requester_id,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.TICKET_PLACED_ON_HOLD,
    title: "Ticket Placed on Hold",
    message:
      `Your ticket ${ticket.ticket_number} has been placed on hold. ` +
      `Reason: ${pendingReason}. ` +
      `We will resume processing once the required information or action is available.`,
  });
};

// --------------------------------------------------
// NOTIFY EMPLOYEE WHEN ADDITIONAL INFORMATION IS REQUIRED
// --------------------------------------------------

export const notifyAdditionalInformationRequired = async (
  client,
  ticket,
  informationRequired
) => {
  await createNotification(client, {
    recipientId: ticket.requester_id,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.ADDITIONAL_INFORMATION_REQUIRED,
    title: "Additional Information Required",
    message:
      `Additional information is required to proceed with ticket ${ticket.ticket_number}. ` +
      `Please provide the requested details: ${informationRequired}`,
  });
};

// --------------------------------------------------
// NOTIFY SUPPORT AGENT WHEN EMPLOYEE PROVIDES AN UPDATE
// --------------------------------------------------

export const notifyEmployeeReplyToAgent = async (client, ticket) => {
  if (!ticket.assigned_to) {
    return;
  }

  await createNotification(client, {
    recipientId: ticket.assigned_to,
    ticketId: ticket.id,
    eventType: 	NOTIFICATION_EVENT.EMPLOYEE_REPLY_RECEIVED,
    title: "Employee Updated Ticket",
    message:
      `The requester has provided an update on ticket ${ticket.ticket_number}. ` +
      `Please review the latest comments and continue processing the request.`,
  });
};

// --------------------------------------------------
// NOTIFY EMPLOYEE WHEN SUPPORT AGENT ADDS AN UPDATE
// --------------------------------------------------

export const notifySupportAgentCommentToEmployee = async (
  client,
  ticket,
  agentName
) => {
  await createNotification(client, {
    recipientId: ticket.requester_id,
    ticketId: ticket.id,
    eventType: NOTIFICATION_EVENT.SUPPORT_AGENT_COMMENT_ADDED,
    title: "New Update on Your Ticket",
    message:
      `A new update has been added to your ticket ${ticket.ticket_number} by ${agentName}. ` +
      `Please log in to review the latest information.`,
  });
};

// --------------------------------------------------
// CREATE SLA NOTIFICATIONS WITHOUT DUPLICATES
// --------------------------------------------------

export const notifySlaEvent = async (
  client,
  ticket,
  recipientIds,
  eventType,
  title,
  message,
  settings = {}
) => {
  // The global notification setting is the master switch.
  if (settings.notifications_enabled === false) {
    return;
  }

  const uniqueRecipients = [
    ...new Set(
      recipientIds
        .filter(Boolean)
        .map(Number)
        .filter(Number.isInteger)
    ),
  ];

  if (uniqueRecipients.length === 0) {
    return;
  }

  // Insert all recipients in one query.
  const insertResult = await client.query(
    `
    INSERT INTO notifications (
      recipient_id,
      ticket_id,
      event_type,
      title,
      message
    )
    SELECT
      recipients.recipient_id,
      $2,
      $3,
      $4,
      $5
    FROM UNNEST($1::integer[]) AS recipients(recipient_id)
    ON CONFLICT (ticket_id, recipient_id, event_type)
    WHERE event_type IN (
      '${SLA_NOTIFICATION_EVENTS[0]}',
      '${SLA_NOTIFICATION_EVENTS[1]}',
      '${SLA_NOTIFICATION_EVENTS[2]}',
      '${SLA_NOTIFICATION_EVENTS[3]}'
    )
    DO NOTHING
    RETURNING recipient_id;
    `,
    [uniqueRecipients, ticket.id, eventType, title, message]
  );

  const newlyNotifiedIds = insertResult.rows.map(
    (row) => Number(row.recipient_id)
  );

  if (newlyNotifiedIds.length === 0) {
    return;
  }

  console.log(
    `[SLA Notification] ${eventType} created for ticket ${ticket.id}. ` +
    `New recipients: ${newlyNotifiedIds.length}.`
  );

  // Email is an independent delivery channel controlled by its setting.
  if (settings.email_notifications_enabled !== true) {
    console.log(
      `[SLA Notification] Email delivery disabled for ${eventType}.`
    );
    return;
  }

  // Fetch all recipient email addresses in one query.
  const emailResult = await client.query(
    `
    SELECT id, email, first_name, last_name
    FROM users
    WHERE id = ANY($1::integer[])
      AND is_active = TRUE
      AND email IS NOT NULL
      AND TRIM(email) <> ''
    `,
    [newlyNotifiedIds]
  );

  
  const userById = new Map(
    emailResult.rows.map((row) => [
      Number(row.id),
      row,
    ])
  );

  for (const recipientId of newlyNotifiedIds) {
    const recipient = userById.get(recipientId);

    if (!recipient?.email) {
      console.warn(
        `[SLA Notification] No active email found for user ${recipientId}.`
      );
      continue;
    }

    try {
      const recipientName = [
        recipient.first_name,
        recipient.last_name,
      ].filter(Boolean).join(" ");

      await sendEmail({
        to: recipient.email,
        subject: title,
        message,
        recipientName,
        ticket,
      });

      console.log(
        `[SLA Notification] Email sent: ${eventType} to ${recipient.email}.`
      );
    } catch (emailError) {
      console.error(
        `[SLA Notification] Email failed for ${eventType}, recipient ${recipient.email}:`,
        emailError.message
      );
    }
  }
};
