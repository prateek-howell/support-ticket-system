
import pool from "../config/db.js";

// GET ALL DEPARTMENTS
export const getDepartments = async (req, res) => {
  try {
    let result;

    if (req.user.isManager) {
      if (!req.user.team_id) {
        return res.status(200).json({
          success: true,
          data: [],
        });
      }

      result = await pool.query(
        `
        SELECT
          d.id,
          d.name,
          d.description,
          d.is_active,
          d.created_at,
          d.updated_at
        FROM departments d
        WHERE EXISTS (
          SELECT 1
          FROM teams t
          WHERE t.id = $1
            AND t.department_id = d.id
        )
        ORDER BY d.id ASC
        `,
        [req.user.team_id]
      );
    } else {
      result = await pool.query(`
        SELECT
          id,
          name,
          description,
          is_active,
          created_at,
          updated_at
        FROM departments
        ORDER BY id ASC
      `);
    }

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get departments error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch departments",
    });
  }
};


// GET DEPARTMENT BY ID
export const getDepartmentById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID",
      });
    }

    let result;

    if (req.user.isManager) {
      if (!req.user.team_id) {
        return res.status(404).json({
          success: false,
          message: "Department not found",
        });
      }

      result = await pool.query(
        `
        SELECT d.*
        FROM departments d
        WHERE d.id = $1
          AND EXISTS (
            SELECT 1
            FROM teams t
            WHERE t.id = $2
              AND t.department_id = d.id
          )
        `,
        [id, req.user.team_id]
      );
    } else {
      result = await pool.query(
        `SELECT * FROM departments WHERE id = $1`,
        [id]
      );
    }

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Department not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get department error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch department",
    });
  }
};

// CREATE DEPARTMENT
export const createDepartment = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Department name is required"
      });
    }

    const result = await pool.query(
      `INSERT INTO departments (name, description)
       VALUES ($1, $2)
       RETURNING *`,
      [
        name.trim(),
        description?.trim() || null
      ]
    );

    res.status(201).json({
      success: true,
      message: "Department created successfully",
      data: result.rows[0]
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Department name or code already exists"
      });
    }

    console.error("Create department error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to create department"
    });
  }
};


// UPDATE DEPARTMENT
export const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID"
      });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Department name is required"
      });
    }

    const result = await pool.query(
      `UPDATE departments
       SET name = $1,
           description = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [
        name.trim(),
        description?.trim() || null,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Department not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Department updated successfully",
      data: result.rows[0]
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Department name or code already exists"
      });
    }

    console.error("Update department error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to update department"
    });
  }
};


// ACTIVATE / DEACTIVATE DEPARTMENT
export const updateDepartmentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID"
      });
    }

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false"
      });
    }

    const result = await pool.query(
      `UPDATE departments
       SET is_active = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [is_active, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Department not found"
      });
    }

    res.status(200).json({
      success: true,
      message: `Department ${is_active ? "activated" : "deactivated"} successfully`,
      data: result.rows[0]
    });
  } catch (error) {
    console.error("Update department status error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to update department status"
    });
  }
};
