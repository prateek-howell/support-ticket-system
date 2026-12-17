
import cron from "node-cron";
import pool from "../config/db.js";
import { notifySlaEvent } from "./notification.service.js";
import { USER_ROLES } from "../constants/user.constants.js";
import { SLA_MONITOR_CONFIG, SLA_EXCLUDED_TICKET_STATUSES, } from "../constants/sla.constants.js";
import { NOTIFICATION_EVENT } from "../constants/notification.constants.js";

// --------------------------------------------------
// FORMAT TIME REMAINING
// --------------------------------------------------

const formatTimeRemaining = (milliseconds) => {
  const totalMinutes = Math.max( 0, Math.ceil( milliseconds / SLA_MONITOR_CONFIG.MILLISECONDS_PER_MINUTE ));

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${hours} hour(s) ${minutes} minute(s)`;
  }

  return `${minutes} minute(s)`;
};

// --------------------------------------------------
// GET WARNING DURATION FOR PRIORITY
// --------------------------------------------------

const getWarningSeconds = (warningSettings, priority) => {
  if (!warningSettings || typeof warningSettings !== "object") {
    return 0;
  }

  const matchingPriority = Object.keys(warningSettings).find(
    (key) => key.toLowerCase() === String(priority).toLowerCase()
  );

  if (!matchingPriority) {
    return 0;
  }

  const seconds = Number(warningSettings[matchingPriority]);

  return Number.isInteger(seconds) && seconds > 0
    ? seconds
    : 0;
};

// --------------------------------------------------
// CHECK RESPONSE SLA
// --------------------------------------------------

const checkResponseSla = async (
  client,
  ticket,
  recipients,
  now,
  settings
) => {
  if (ticket.first_response_at || !ticket.response_deadline) {
    return;
  }

  const deadline = new Date(ticket.response_deadline);
  const remaining = deadline.getTime() - now.getTime();

  // Check response SLA breach.
  if (remaining <= 0) {
    if (
      settings.response_sla_breach_notifications_enabled === true
    ) {
      await notifySlaEvent(
        client,
        ticket,
        recipients,
        "RESPONSE_SLA_BREACHED",
        "Response SLA Breached",
        `The Response SLA has been breached for ticket ${ticket.id} – ${ticket.title}. Please review the delay and take immediate action.`,
        settings
      );
    }

    return;
  }

  // Check configured response warning duration.
  const warningSeconds = getWarningSeconds(
    settings.response_sla_warning_seconds,
    ticket.priority
  );

  if (
    warningSeconds > 0 &&
    remaining <= warningSeconds * SLA_MONITOR_CONFIG.MILLISECONDS_PER_SECOND
  ) {
    await notifySlaEvent(
      client,
      ticket,
      recipients,
      "RESPONSE_SLA_APPROACHING",
      "Response SLA Approaching Deadline",
      `The response SLA for ticket ${ticket.id} is approaching its deadline. Only ${formatTimeRemaining(remaining)} remains. Please take the necessary action to avoid an SLA breach.`,
      settings
    );
  }
};

// --------------------------------------------------
// CHECK RESOLUTION SLA
// --------------------------------------------------

const checkResolutionSla = async (
  client,
  ticket,
  recipients,
  now,
  settings
) => {
  if (ticket.resolved_at || !ticket.resolution_deadline) {
    return;
  }

  const deadline = new Date(ticket.resolution_deadline);
  const remaining = deadline.getTime() - now.getTime();

  // Check resolution SLA breach.
  if (remaining <= 0) {
    if (
      settings.resolution_sla_breach_notifications_enabled === true
    ) {
      await notifySlaEvent(
        client,
        ticket,
        recipients,
        "RESOLUTION_SLA_BREACHED",
        "Resolution SLA Breached",
        `The Resolution SLA has been breached for ticket ${ticket.id} – ${ticket.title}. Please investigate the delay and expedite the resolution.`,
        settings
      );
    }

    return;
  }

  // Check configured resolution warning duration.
  const warningSeconds = getWarningSeconds(
    settings.resolution_sla_warning_seconds,
    ticket.priority
  );

  if (
    warningSeconds > 0 &&
    remaining <= warningSeconds * SLA_MONITOR_CONFIG.MILLISECONDS_PER_SECOND
  ) {
    await notifySlaEvent(
      client,
      ticket,
      recipients,
      "RESOLUTION_SLA_APPROACHING",
      "Resolution SLA Approaching Deadline",
      `The resolution SLA for ticket ${ticket.id} is approaching its deadline. Only ${formatTimeRemaining(remaining)} remains. Please ensure the ticket is resolved within the defined SLA.`,
      settings
    );
  }
};

// --------------------------------------------------
// GET MANAGERS FOR ALL ELIGIBLE TICKET TEAMS
// --------------------------------------------------

const getManagersByTeam = async (client, teamIds) => {
  const uniqueTeamIds = [
    ...new Set(
      teamIds
        .filter(Boolean)
        .map(Number)
        .filter(Number.isInteger)
    ),
  ];

  if (uniqueTeamIds.length === 0) {
    return new Map();
  }

  const result = await client.query(
    `
    SELECT DISTINCT
      u.team_id,
      u.id
    FROM users u
    INNER JOIN user_roles ur ON ur.user_id = u.id
    INNER JOIN roles r ON r.id = ur.role_id
    WHERE u.team_id = ANY($1::integer[])
      AND u.is_active = TRUE
      AND r.is_active = TRUE
      AND UPPER(r.code) = '${USER_ROLES.MANAGER.code}'
    `,
    [uniqueTeamIds]
  );

  const managersByTeam = new Map();

  for (const row of result.rows) {
    const teamId = Number(row.team_id);

    if (!managersByTeam.has(teamId)) {
      managersByTeam.set(teamId, []);
    }

    managersByTeam.get(teamId).push(Number(row.id));
  }

  return managersByTeam;
};

// --------------------------------------------------
// GET SLA NOTIFICATION RECIPIENTS
// --------------------------------------------------

const getRecipients = (ticket, managersByTeam) => {
  const recipientIds = [];

  if (ticket.assigned_agent_id) {
    recipientIds.push(Number(ticket.assigned_agent_id));
  }

  const managers = managersByTeam.get(Number(ticket.team_id)) || [];

  recipientIds.push(...managers);

  return [...new Set(recipientIds)];
};

// --------------------------------------------------
// RUN SLA MONITORING
// --------------------------------------------------

let isMonitoring = false;

export const runSlaMonitoring = async () => {
  if (isMonitoring) {
    return;
  }

  isMonitoring = true;

  let client;

  try {
    client = await pool.connect();

    // Load the latest notification settings from the database.
    const settingsResult = await client.query(
      `
      SELECT
        response_sla_warning_seconds,
        resolution_sla_warning_seconds,
        response_sla_breach_notifications_enabled,
        resolution_sla_breach_notifications_enabled,
        notifications_enabled,
        email_notifications_enabled
      FROM helpdesk_settings
      WHERE id = 1
      `
    );

    if (settingsResult.rows.length === 0) {
      console.error(
        "[SLA Monitor] Helpdesk notification settings not found."
      );
      return;
    }

    const settings = settingsResult.rows[0];

    if (settings.notifications_enabled === false) {
      console.log(
        "[SLA Monitor] Notifications are globally disabled. Skipping this run."
      );
      return;
    }

    // Load eligible tickets.
    const result = await client.query(
      `
      SELECT
        t.id,
        t.title,
        t.team_id,
        t.priority,
        t.status,
        t.response_deadline,
        t.resolution_deadline,
        t.first_response_at,
        t.resolved_at,
        CASE
          WHEN assigned_user.is_active = TRUE
          THEN assigned_user.id
          ELSE NULL
        END AS assigned_agent_id
      FROM tickets t
      LEFT JOIN users assigned_user
        ON assigned_user.id = t.assigned_to
      WHERE LOWER(t.status) NOT IN ('resolved', 'closed', 'pending')
        AND (
          (
            t.response_deadline IS NOT NULL
            AND t.first_response_at IS NULL
          )
          OR
          (
            t.resolution_deadline IS NOT NULL
            AND t.resolved_at IS NULL
          )
        )
      `
    );

    if (result.rows.length === 0) {
      return;
    }

    // Fetch all team managers in one query instead of one query per ticket.
    const managersByTeam = await getManagersByTeam(
      client,
      result.rows.map((ticket) => ticket.team_id)
    );

    const now = new Date();

    for (const ticket of result.rows) {
      const recipients = getRecipients(ticket, managersByTeam);

      if (recipients.length === 0) {
        continue;
      }

      await checkResponseSla(
        client,
        ticket,
        recipients,
        now,
        settings
      );

      await checkResolutionSla(
        client,
        ticket,
        recipients,
        now,
        settings
      );
    }
  } catch (error) {
    console.error("[SLA Monitor] Error:", error);
  } finally {
    if (client) {
      client.release();
    }

    isMonitoring = false;
  }
};

// --------------------------------------------------
// START SCHEDULED SLA MONITORING
// --------------------------------------------------

export const startSlaMonitor = () => {
  // Run once every minute.
  cron.schedule("* * * * *", () => {
    runSlaMonitoring();
  });

  // Also run once when the backend starts.
  runSlaMonitoring();
};
