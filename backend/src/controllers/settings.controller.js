import pool from "../config/db.js";

const priorities = ["Low", "Normal", "High", "Critical"];

// Validate duration settings stored as total seconds.
const validateWarningSettings = (settings) =>
  settings &&
  typeof settings === "object" &&
  !Array.isArray(settings) &&
  Object.keys(settings).length === priorities.length &&
  priorities.every(
    (priority) =>
      Number.isInteger(settings[priority]) &&
      settings[priority] >= 1
  );

// GET helpdesk settings
export const getSettings = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        response_sla_warning_seconds,
        resolution_sla_warning_seconds,
        response_sla_breach_notifications_enabled,
        resolution_sla_breach_notifications_enabled,
        notifications_enabled,
        email_notifications_enabled,
        created_at,
        updated_at
      FROM helpdesk_settings
      WHERE id = 1
    `);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Helpdesk settings not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error fetching helpdesk settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch helpdesk settings",
    });
  }
};

// UPDATE helpdesk settings
export const updateSettings = async (req, res) => {
  try {
    const {
      response_sla_warning_seconds,
      resolution_sla_warning_seconds,
      response_sla_breach_notifications_enabled,
      resolution_sla_breach_notifications_enabled,
      notifications_enabled,
      email_notifications_enabled,
    } = req.body;

    if (
      !validateWarningSettings(response_sla_warning_seconds) ||
      !validateWarningSettings(resolution_sla_warning_seconds)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Response and resolution warning settings must contain positive whole-second durations for all four priorities.",
      });
    }

    if (
      typeof response_sla_breach_notifications_enabled !== "boolean" ||
      typeof resolution_sla_breach_notifications_enabled !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "Breach notification settings must be true or false.",
      });
    }

    if (
      notifications_enabled !== undefined &&
      typeof notifications_enabled !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "In-app notification setting must be true or false.",
      });
    }

    if (
      email_notifications_enabled !== undefined &&
      typeof email_notifications_enabled !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "Email notification setting must be true or false.",
      });
    }

    const result = await pool.query(
      `
      UPDATE helpdesk_settings
      SET
        response_sla_warning_seconds = $1::jsonb,
        resolution_sla_warning_seconds = $2::jsonb,
        response_sla_breach_notifications_enabled = $3,
        resolution_sla_breach_notifications_enabled = $4,
        notifications_enabled = COALESCE($5, notifications_enabled),
        email_notifications_enabled = COALESCE($6, email_notifications_enabled),
        updated_at = NOW()
      WHERE id = 1
      RETURNING *
      `,
      [
        JSON.stringify(response_sla_warning_seconds),
        JSON.stringify(resolution_sla_warning_seconds),
        response_sla_breach_notifications_enabled,
        resolution_sla_breach_notifications_enabled,
        notifications_enabled ?? null,
        email_notifications_enabled ?? null,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Helpdesk settings not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "SLA notification settings updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error updating helpdesk settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update helpdesk settings",
    });
  }
};