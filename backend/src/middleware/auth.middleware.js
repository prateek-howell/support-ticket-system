
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { SERVER_STARTED_AT } from "../utils/serverSession.js";
import { USER_ROLES } from "../constants/user.constants.js";

const COOKIE_NAME = "howell_auth_token";

const normalizeRoleValue = (value) =>
  String(value || "").trim().toUpperCase();

const hasRole = (role, expectedRole) =>
  normalizeRoleValue(role.code) === expectedRole.code ||
  normalizeRoleValue(role.name) === normalizeRoleValue(expectedRole.name);

const isManagerRole = (role) =>
  hasRole(role, USER_ROLES.MANAGER);

const isSystemAdminRole = (role) =>
  hasRole(role, USER_ROLES.SYSTEM_ADMIN);

const isSupportAgentRole = (role) =>
  hasRole(role, USER_ROLES.SUPPORT_AGENT);

// Authenticate the session and retrieve the user's current database permissions.
export const authenticate = async (req, res, next) => {
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Authentication is not configured.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (
      error instanceof jwt.TokenExpiredError ||
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.NotBeforeError
    ) {
      return res.status(401).json({
        success: false,
        message: "Your session is invalid or has expired.",
      });
    }

    console.error("JWT verification error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to authenticate your session.",
    });
  }

  if (decoded.serverStartedAt !== SERVER_STARTED_AT) {
    return res.status(401).json({
      success: false,
      message: "Server restarted. Please log in again.",
    });
  }

  try {
    const result = await pool.query(
      `
        SELECT
          u.id,
          u.username,
          u.department_id,
          u.team_id,
          u.is_active,
          COALESCE(
            json_agg(
              json_build_object(
                'id', r.id,
                'name', r.name,
                'code', r.code
              )
            ) FILTER (WHERE r.id IS NOT NULL),
            '[]'::json
          ) AS roles
        FROM users u
        LEFT JOIN user_roles ur ON ur.user_id = u.id
        LEFT JOIN roles r ON r.id = ur.role_id
        WHERE u.id = $1
        GROUP BY u.id
      `,
      [decoded.userId]
    );

    if (result.rows.length === 0 || !result.rows[0].is_active) {
      return res.status(401).json({
        success: false,
        message: "Your account is inactive or unavailable.",
      });
    }

    const user = result.rows[0];
    const roles = user.roles || [];

    req.user = {
      id: user.id,
      username: user.username,
      department_id: user.department_id,
      team_id: user.team_id,
      roles,
      isManager: roles.some(isManagerRole),
      isSystemAdmin: roles.some(isSystemAdminRole),
      isSupportAgent: roles.some(isSupportAgentRole),
    };

    return next();
  } catch (error) {
    console.error("Authentication database error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to verify your account permissions.",
    });
  }
};

// Allow only System Administrators.
export const requireSystemAdmin = (req, res, next) => {
  if (!req.user?.isSystemAdmin) {
    return res.status(403).json({
      success: false,
      message: "Only System Administrators can perform this operation.",
    });
  }

  return next();
};

// Allow System Administrators and Managers to view Departments and Teams.
export const requireManagerOrSystemAdmin = (req, res, next) => {
  if (!req.user?.isSystemAdmin && !req.user?.isManager) {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to view Departments or Teams.",
    });
  }

  return next();
};

// Retained for compatibility with existing routes.
export const blockManagerWrites = (req, res, next) => {
  if (req.user?.isManager) {
    return res.status(403).json({
      success: false,
      message: "Managers have read-only access to Master Data.",
    });
  }

  return next();
};
