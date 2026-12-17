import pool from "../config/db.js";

// GET teams
export const getTeams = async (req, res) => {
  try {
    let result;

    if (req.user.isManager) {
      // A Manager without a team must not see all teams.
      if (!req.user.team_id) {
        return res.status(200).json({
          success: true,
          data: [],
        });
      }

      result = await pool.query(
        `
        SELECT
          t.id,
          t.name,
          t.code,
          t.description,
          t.department_id,
          d.name AS department_name,
          t.is_active,
          t.created_at,
          t.updated_at
        FROM teams t
        LEFT JOIN departments d ON t.department_id = d.id
        WHERE t.id = $1
        ORDER BY t.id ASC
        `,
        [req.user.team_id]
      );
    } else {
      // System Administrator and other authenticated roles retain
      // the existing full list.
      result = await pool.query(`
        SELECT
          t.id,
          t.name,
          t.code,
          t.description,
          t.department_id,
          d.name AS department_name,
          t.is_active,
          t.created_at,
          t.updated_at
        FROM teams t
        LEFT JOIN departments d ON t.department_id = d.id
        ORDER BY t.id ASC
      `);
    }

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Error fetching teams:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch teams",
    });
  }
};


// GET team by ID
export const getTeamById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `
      SELECT
        t.id,
        t.name,
        t.code,
        t.description,
        t.department_id,
        d.name AS department_name,
        t.is_active,
        t.created_at,
        t.updated_at
      FROM teams t
      LEFT JOIN departments d ON t.department_id = d.id
      WHERE t.id = $1
      ${req.user.isManager ? "AND t.id = $2" : ""}
      `,
      req.user.isManager
        ? [id, req.user.team_id]
        : [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error fetching team:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch team",
    });
  }
};

// CREATE team
export const createTeam = async (req, res) => {
  try {
    const { name, code, description, department_id } = req.body;

    if (!name || !department_id) {
      return res.status(400).json({
        success: false,
        message: "Team name and department are required",
      });
    }

    const existingTeam = await pool.query(
      `
      SELECT id
      FROM teams
      WHERE LOWER(name) = LOWER($1)
        AND department_id = $2
      `,
      [name.trim(), department_id]
    );

    if (existingTeam.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "A team with this name already exists in this department",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO teams (name, code, description, department_id)
      VALUES ($1, $2, $3, $4)
      RETURNING *
      `,
      [
        name.trim(),
        code || null,
        description || null,
        department_id,
      ]
    );

    res.status(201).json({
      success: true,
      message: "Team created successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error creating team:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create team",
    });
  }
};

// UPDATE team
export const updateTeam = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, description, department_id } = req.body;

    if (!name || !department_id) {
      return res.status(400).json({
        success: false,
        message: "Team name and department are required",
      });
    }

    const existingTeam = await pool.query(
      `
      SELECT id
      FROM teams
      WHERE LOWER(name) = LOWER($1)
        AND department_id = $2
        AND id != $3
      `,
      [name.trim(), department_id, id]
    );

    if (existingTeam.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "A team with this name already exists in this department",
      });
    }

    const result = await pool.query(
      `
      UPDATE teams
      SET
        name = $1,
        code = $2,
        description = $3,
        department_id = $4,
        updated_at = NOW()
      WHERE id = $5
      RETURNING *
      `,
      [
        name.trim(),
        code || null,
        description || null,
        department_id,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Team updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error updating team:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update team",
    });
  }
};

// ACTIVATE / DEACTIVATE team
export const updateTeamStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false",
      });
    }

    const result = await pool.query(
      `
      UPDATE teams
      SET is_active = $1,
          updated_at = NOW()
      WHERE id = $2
      RETURNING *
      `,
      [is_active, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    res.status(200).json({
      success: true,
      message: `Team ${is_active ? "activated" : "deactivated"} successfully`,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error updating team status:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update team status",
    });
  }
};