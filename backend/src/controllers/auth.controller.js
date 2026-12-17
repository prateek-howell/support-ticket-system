import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { SERVER_STARTED_AT } from "../utils/serverSession.js";

const COOKIE_NAME = "howell_auth_token";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 24 * 60 * 60 * 1000,
};

async function getUserProfile(userId) {
  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.first_name,
       u.last_name,
       u.email,
       u.phone,
       u.designation,
       u.is_active,
       u.department_id,
       d.name AS department,
       u.team_id,
       t.name AS team
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     LEFT JOIN teams t ON t.id = u.team_id
     WHERE u.id = $1`,
    [userId]
  );

  if (result.rows.length === 0 || !result.rows[0].is_active) {
    return null;
  }

  const user = result.rows[0];

  const rolesResult = await pool.query(
    `SELECT r.id, r.name
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1
     ORDER BY r.id`,
    [userId]
  );

  const roles = rolesResult.rows;

  return {
    id: String(user.id),
    username: user.username,
    name: [user.first_name, user.last_name].filter(Boolean).join(" "),
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    phone: user.phone,
    designation: user.designation,
    department_id: user.department_id,
    department: user.department,
    team_id: user.team_id,
    team: user.team,
    isActive: user.is_active,
    roles,
    role: roles[0]?.name || null,
  };
}

// ------------------------------------------------------------
// LOGIN
// ------------------------------------------------------------

export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: "Username/email and password are required.",
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing from backend environment.");
      return res.status(500).json({
        success: false,
        message: "Authentication is not configured.",
      });
    }

    const result = await pool.query(
      `SELECT id, password_hash, is_active
       FROM users
       WHERE LOWER(username) = LOWER($1)
          OR LOWER(email) = LOWER($1)
       LIMIT 1`,
      [identifier.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password.",
      });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive. Please contact the administrator.",
      });
    }

    if (!user.password_hash) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password.",
      });
    }

    const token = jwt.sign(
      {
        userId: user.id,
        serverStartedAt: SERVER_STARTED_AT,
      },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    const profile = await getUserProfile(user.id);

    if (!profile) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive or unavailable.",
      });
    }

    res.cookie(COOKIE_NAME, token, cookieOptions);

    return res.json({
      success: true,
      message: "Login successful.",
      user: profile,
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log in. Please try again.",
    });
  }
};

// ------------------------------------------------------------
// CHECK CURRENT SESSION
// ------------------------------------------------------------

export const getCurrentUser = async (req, res) => {
  try {
    const token = req.cookies?.[COOKIE_NAME];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.serverStartedAt !== SERVER_STARTED_AT) {
      res.clearCookie(COOKIE_NAME, cookieOptions);

      return res.status(401).json({
        success: false,
        message: "Server restarted. Please log in again.",
      });
    }
    const user = await getUserProfile(decoded.userId);

    if (!user) {
      res.clearCookie(COOKIE_NAME, cookieOptions);

      return res.status(401).json({
        success: false,
        message: "Your account is inactive or unavailable.",
      });
    }

    return res.json({
      success: true,
      user,
    });
  } catch (error) {
    res.clearCookie(COOKIE_NAME, cookieOptions);

    return res.status(401).json({
      success: false,
      message: "Your session is invalid or has expired.",
    });
  }
};

// ------------------------------------------------------------
// LOGOUT
// ------------------------------------------------------------

export const logout = (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions);

  return res.json({
    success: true,
    message: "Logged out successfully.",
  });
};