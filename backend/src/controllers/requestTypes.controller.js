
import pool from "../config/db.js";

// GET: Fetch all request types with their team and department names
export const getRequestTypes = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        rt.id,
        rt.name,
        rt.description,
        rt.team_id,
        t.name AS team_name,
        t.department_id,
        d.name AS department_name,
        rt.is_active,
        rt.created_at,
        rt.updated_at
      FROM request_types rt
      JOIN teams t ON rt.team_id = t.id
      LEFT JOIN departments d ON t.department_id = d.id
      ORDER BY rt.name ASC
    `);

    res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get request types error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch request types.",
    });
  }
};

// POST: Create a request type
export const createRequestType = async (req, res) => {
  try {
    const { name, description, team_id } = req.body;

    if (!name?.trim() || !team_id) {
      return res.status(400).json({
        success: false,
        message: "Name and team are required.",
      });
    }

    const teamId = Number(team_id);

    if (!Number.isInteger(teamId) || teamId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid team.",
      });
    }

    const team = await pool.query(
      "SELECT id FROM teams WHERE id = $1 AND is_active = TRUE",
      [teamId]
    );

    if (team.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "Selected team does not exist or is inactive.",
      });
    }

    const result = await pool.query(
      `INSERT INTO request_types
        (name, description, team_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [
        name.trim(),
        description?.trim() || null,
        teamId,
      ]
    );

    res.status(201).json({
      success: true,
      message: "Request type created successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create request type error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A request type with this name already exists for this team.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to create request type.",
    });
  }
};

// PUT: Update a request type
export const updateRequestType = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, team_id } = req.body;

    if (!name?.trim() || !team_id) {
      return res.status(400).json({
        success: false,
        message: "Name and team are required.",
      });
    }

    const requestTypeId = Number(id);
    const teamId = Number(team_id);

    if (
      !Number.isInteger(requestTypeId) ||
      requestTypeId <= 0 ||
      !Number.isInteger(teamId) ||
      teamId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request type or team ID.",
      });
    }

    const team = await pool.query(
      "SELECT id FROM teams WHERE id = $1 AND is_active = TRUE",
      [teamId]
    );

    if (team.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "Selected team does not exist or is inactive.",
      });
    }

    const result = await pool.query(
      `UPDATE request_types
       SET name = $1,
           description = $2,
           team_id = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [
        name.trim(),
        description?.trim() || null,
        teamId,
        requestTypeId,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Request type not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Request type updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update request type error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A request type with this name already exists for this team.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to update request type.",
    });
  }
};

// PATCH: Activate or deactivate a request type
export const updateRequestTypeStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    const requestTypeId = Number(id);

    if (!Number.isInteger(requestTypeId) || requestTypeId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid request type ID.",
      });
    }

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false.",
      });
    }

    const result = await pool.query(
      `UPDATE request_types
       SET is_active = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [is_active, requestTypeId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Request type not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Request type status updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update request type status error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update request type status.",
    });
  }
};