
import pool from "../config/db.js";
import {
  ALLOWED_TICKET_PRIORITIES,
} from "../constants/priority.constants.js";

export const getSlaPolicies = async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          id,
          priority,
          response_target,
          resolution_target,
          created_at,
          updated_at
        FROM sla_policies
        ORDER BY array_position($1::text[], priority)
      `,
      [ALLOWED_TICKET_PRIORITIES]
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Error fetching SLA policies:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch SLA policies",
    });
  }
};

// UPDATE an SLA policy
export const updateSlaPolicy = async (req, res) => {
  try {
    const { priority } = req.params;
    const { response_target, resolution_target } = req.body;

    if (!ALLOWED_TICKET_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid priority",
      });
    }

    if (
      typeof response_target !== "string" ||
      !response_target.trim() ||
      typeof resolution_target !== "string" ||
      !resolution_target.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Response and resolution targets are required",
      });
    }

    const result = await pool.query(
      `
        UPDATE sla_policies
        SET
          response_target = $1,
          resolution_target = $2,
          updated_at = NOW()
        WHERE priority = $3
        RETURNING *
      `,
      [
        response_target.trim(),
        resolution_target.trim(),
        priority,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "SLA policy not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "SLA policy updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error updating SLA policy:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update SLA policy",
    });
  }
};