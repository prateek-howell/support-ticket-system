
import pool from "../config/db.js";
import { TICKET_NUMBER } from "../constants/ticket.constants.js";

// --------------------------------------------------
// GET ALL NOTIFICATIONS FOR LOGGED-IN USER
// GET /api/v1/notifications
// --------------------------------------------------

export const getNotifications = async (req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT
        n.id,
        n.ticket_id,
        n.event_type,
        n.title,
        n.message,
        n.is_read,
        n.created_at,
        ${`'${TICKET_NUMBER.PREFIX}' || LPAD(n.ticket_id::TEXT, ${TICKET_NUMBER.PADDING_LENGTH}, '${TICKET_NUMBER.PADDING_CHARACTER}')`} AS ticket_number
      FROM notifications n
      WHERE n.recipient_id = $1
      ORDER BY n.created_at DESC
      `,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get notifications error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch notifications.",
    });
  }
};

// --------------------------------------------------
// GET UNREAD NOTIFICATION COUNT
// GET /api/v1/notifications/unread-count
// --------------------------------------------------

export const getUnreadNotificationCount = async (req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT COUNT(*)::INTEGER AS unread_count
      FROM notifications
      WHERE recipient_id = $1
        AND is_read = FALSE
      `,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      unread_count: result.rows[0].unread_count,
    });
  } catch (error) {
    console.error("Unread notification count error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch unread notification count.",
    });
  }
};

// --------------------------------------------------
// MARK SINGLE NOTIFICATION AS READ
// PATCH /api/v1/notifications/:id/read
// --------------------------------------------------

export const markNotificationAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID.",
      });
    }

    const result = await pool.query(
      `
      UPDATE notifications
      SET is_read = TRUE
      WHERE id = $1
        AND recipient_id = $2
      RETURNING id, is_read
      `,
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Notification not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Mark notification as read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notification.",
    });
  }
};

// --------------------------------------------------
// MARK ALL NOTIFICATIONS AS READ
// PATCH /api/v1/notifications/read-all
// --------------------------------------------------

export const markAllNotificationsAsRead = async (req, res) => {
  try {
    const result = await pool.query(
      `
      UPDATE notifications
      SET is_read = TRUE
      WHERE recipient_id = $1
        AND is_read = FALSE
      RETURNING id
      `,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      updated_count: result.rowCount,
    });
  } catch (error) {
    console.error("Mark all notifications as read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notifications.",
    });
  }
};
