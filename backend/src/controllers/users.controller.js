
import pool from "../config/db.js";
import bcrypt from "bcrypt";
import { sendEmail } from "../services/email.service.js";

const SALT_ROUNDS = 12;

// Ensure only one user can have the System Administrator role.
const checkSystemAdminLimit = async (
  client,
  roleId,
  excludeUserId = null
) => {
  const roleResult = await client.query(
    `
    SELECT id
    FROM roles
    WHERE id = $1
      AND (
        LOWER(code) = 'system_admin'
        OR LOWER(name) = 'system administrator'
      )
    `,
    [roleId]
  );

  // This is not the System Administrator role.
  if (roleResult.rows.length === 0) {
    return true;
  }

  // Serialize administrator assignments to prevent simultaneous requests.
  await client.query(
    "SELECT pg_advisory_xact_lock(74125, 1)"
  );

  const existingAdmin = await client.query(
    `
    SELECT COUNT(DISTINCT user_id)::int AS total
    FROM user_roles
    WHERE role_id = $1
      AND ($2::int IS NULL OR user_id <> $2)
    `,
    [roleId, excludeUserId]
  );

  return existingAdmin.rows[0].total === 0;
};

// GET ALL USERS
export const getUsers = async (req, res) => {
  try {
    // Managers without an assigned team must not see any users.
    if (req.user.isManager && !req.user.team_id) {
      return res.status(200).json({ 
        success: true,
        data: [],
      });
    }

    let query = `
      SELECT
        u.id,
        u.username,
        u.first_name,
        u.last_name,
        u.email,
        u.phone,
        u.department_id,
        d.name AS department_name,
        u.team_id,
        t.name AS team_name,
        u.reporting_manager_id,
        u.designation,
        u.is_active,
        u.created_at,
        u.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', r.id,
              'name', r.name,
              'code', r.code
            )
          ) FILTER (WHERE r.id IS NOT NULL),
          '[]'
        ) AS roles
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      LEFT JOIN teams t ON t.id = u.team_id
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
    `;

    const values = [];

    if (req.user.isManager) {
      query += ` WHERE u.team_id = $1`;
      values.push(req.user.team_id);
    }

    query += `
      GROUP BY u.id, d.name, t.name
      ORDER BY u.id DESC
    `;

    const result = await pool.query(query, values);

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get users error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch users.",
    });
  }
};


// GET USER BY ID
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.isManager && !req.user.team_id) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    let query = `
      SELECT
        u.id,
        u.username,
        u.first_name,
        u.last_name,
        u.email,
        u.phone,
        u.department_id,
        d.name AS department_name,
        u.team_id,
        t.name AS team_name,
        u.reporting_manager_id,
        u.designation,
        u.is_active,
        u.created_at,
        u.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', r.id,
              'name', r.name,
              'code', r.code
            )
          ) FILTER (WHERE r.id IS NOT NULL),
          '[]'
        ) AS roles
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      LEFT JOIN teams t ON t.id = u.team_id
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      WHERE u.id = $1
    `;

    const values = [id];

    if (req.user.isManager) {
      query += ` AND u.team_id = $2`;
      values.push(req.user.team_id);
    }

    query += `
      GROUP BY u.id, d.name, t.name
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch user.",
    });
  }
};


// CREATE USER
export const createUser = async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      username,
      first_name,
      last_name,
      email,
      password,
      phone,
      department_id,
      team_id,
      reporting_manager_id,
      designation,
      role_id,
    } = req.body;

    console.log("CREATE USER ROLE DEBUG:", {
      receivedRoleId: role_id,
      receivedDesignation: designation,
    });

    if (!username || !first_name || !email || !password || !role_id) {
      return res.status(400).json({
        success: false,
        message:
          "Username, first name, email, password and role are required.",
      });
    }

    if (String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    await client.query("BEGIN");

    const adminRoleAllowed = await checkSystemAdminLimit(
      client,
      role_id
    );

    if (!adminRoleAllowed) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message:
          "A System Administrator already exists. Only one System Administrator is allowed.",
      });
    }

    const userResult = await client.query(
      `
      INSERT INTO users (
        username,
        first_name,
        last_name,
        email,
        password_hash,
        phone,
        department_id,
        team_id,
        reporting_manager_id,
        designation
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING id, username, first_name, last_name, email
      `,
      [
        username.trim(),
        first_name.trim(),
        last_name?.trim() || null,
        email.trim().toLowerCase(),
        passwordHash,
        phone || null,
        department_id || null,
        team_id || null,
        reporting_manager_id || null,
        designation || null,
      ]
    );

    const user = userResult.rows[0];

    await client.query(
      `
      INSERT INTO user_roles (user_id, role_id)
      VALUES ($1, $2)
      `,
      [user.id, role_id]
    );

    await client.query("COMMIT");

    // Send account creation email after successful database commit.
    try {
      await sendEmail({
        to: user.email,
        recipientName: `${user.first_name} ${user.last_name || ""}`.trim(),
        subject: "Your Howell Support Desk Account Has Been Created",
        message:
          `Your Howell Support Desk account has been created successfully.\n\n` +
          `Your login details are:\n\n` +
          `Username: ${user.username}\n` +
          `Email: ${user.email}\n` +
          `Password: ${password}\n\n` +
          `Please log in using these credentials and change your password as soon as possible.\n\n` +
          `You can access the Howell Support Desk here:\n` +
          `${process.env.FRONTEND_URL}`,
      });
    } catch (emailError) {
      console.error(
        "Account creation email failed:",
        emailError.message
      );
    }

    return res.status(201).json({
      success: true,
      message: "User created successfully.",
      data: user,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create user error:", error);

    if (error.message?.includes("Only one System Administrator")) {
      return res.status(409).json({
        success: false,
        message:
          "A System Administrator already exists. Only one System Administrator is allowed.",
      });
    }

    if (error.code === "23514") {
      return res.status(409).json({
        success: false,
        message:
          "A System Administrator already exists. Only one System Administrator is allowed.",
      });
    }

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Username or email already exists.",
      });
    }

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Invalid department, team, manager or role.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to create user.",
    });
  } finally {
    client.release();
  }
};

// UPDATE USER
export const updateUser = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;

    const {
      username,
      first_name,
      last_name,
      email,
      password,
      phone,
      department_id,
      team_id,
      reporting_manager_id,
      designation,
      role_id,
    } = req.body;

    console.log("UPDATE USER ROLE DEBUG:", {
      userId: id,
      receivedRoleId: role_id,
      receivedDesignation: designation,
    });

    if (!username || !first_name || !email || !role_id) {
      return res.status(400).json({
        success: false,
        message: "Username, first name, email and role are required.",
      });
    }

    await client.query("BEGIN");

    const adminRoleAllowed = await checkSystemAdminLimit(
      client,
      role_id,
      id
    );

    if (!adminRoleAllowed) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message:
          "Another System Administrator already exists. Only one System Administrator is allowed.",
      });
    }

    const values = [
      username.trim(),
      first_name.trim(),
      last_name?.trim() || null,
      email.trim().toLowerCase(),
      phone || null,
      department_id || null,
      team_id || null,
      reporting_manager_id || null,
      designation || null,
      id,
    ];

    let passwordSql = "";

    if (password) {
      if (String(password).length < 8) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message: "Password must contain at least 8 characters.",
        });
      }

      const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
      values.push(passwordHash);
      passwordSql = `, password_hash = $${values.length}`;
    }

    const userResult = await client.query(
      `
      UPDATE users
      SET
        username = $1,
        first_name = $2,
        last_name = $3,
        email = $4,
        phone = $5,
        department_id = $6,
        team_id = $7,
        reporting_manager_id = $8,
        designation = $9,
        updated_at = NOW()
        ${passwordSql}
      WHERE id = $10
      RETURNING id, username, first_name, last_name, email
      `,
      values
    );

    if (userResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    await client.query(
      "DELETE FROM user_roles WHERE user_id = $1",
      [id]
    );

    await client.query(
      `
      INSERT INTO user_roles (user_id, role_id)
      VALUES ($1, $2)
      `,
      [id, role_id]
    );

    await client.query("COMMIT");

    res.status(200).json({
      success: true,
      message: "User updated successfully.",
      data: userResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update user error:", error);

    if (error.message?.includes("Only one System Administrator")) {
      return res.status(409).json({
        success: false,
        message:
          "Another System Administrator already exists. Only one System Administrator is allowed.",
      });
    }

    if (error.code === "23514") {
      return res.status(409).json({
        success: false,
        message:
          "Another System Administrator already exists. Only one System Administrator is allowed.",
      });
    }

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Username or email already exists.",
      });
    }

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Invalid department, team, manager or role.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to update user.",
    });
  } finally {
    client.release();
  }
};


// ACTIVATE / DEACTIVATE USER
export const updateUserStatus = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false.",
      });
    }

    await client.query("BEGIN");

    // Check whether the target user has the System Administrator role.
    const userResult = await client.query(
      `
      SELECT
        u.id,
        u.username,
        u.first_name,
        u.last_name,
        u.email,
        u.is_active,
        EXISTS (
          SELECT 1
          FROM user_roles ur
          INNER JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id
            AND (
              LOWER(r.name) = 'system administrator'
              OR LOWER(r.code) = 'system_admin'
            )
        ) AS is_system_admin
      FROM users u
      WHERE u.id = $1
      FOR UPDATE
      `,
      [id]
    );

    if (userResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const user = userResult.rows[0];

    // System Administrator accounts must always remain active.
    if (user.is_system_admin && is_active === false) {
      await client.query("ROLLBACK");

      return res.status(403).json({
        success: false,
        message: "System Administrator accounts cannot be deactivated.",
      });
    }

    const result = await client.query(
      `
      UPDATE users
      SET is_active = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING id, username, is_active
      `,
      [is_active, id]
    );

   await client.query("COMMIT");

  // Send email only when an active account is deactivated.
  if (is_active === false && user.is_active === true) {
    try {
      await sendEmail({
        to: user.email,
        recipientName:
          `${user.first_name} ${user.last_name || ""}`.trim(),
        subject: "Your Howell Support Desk Account Has Been Deactivated",
        message:
          `Your Howell Support Desk account has been deactivated by the system administrator.\n\n` +
          `Username: ${user.username}\n` +
          `Email: ${user.email}\n\n` +
          `You will no longer be able to log in or access the Support Desk.\n\n` +
          `If you believe this deactivation was made in error, please contact your system administrator.`,
      });
    } catch (emailError) {
      console.error(
        "Account deactivation email failed:",
        emailError.message
      );
    }
  }

  return res.status(200).json({
    success: true,
    message: "User status updated successfully.",
    data: result.rows[0],
  });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Update user status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user status.",
    });
  } finally {
    client.release();
  }
};
