
import express from "express";

import {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
} from "../controllers/users.controller.js";

import {
  authenticate,
  requireManagerOrSystemAdmin,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticate);

// Managers can view users within their own team.
// System Administrators can view all users.
router.get("/", requireManagerOrSystemAdmin, getUsers);
router.get("/:id", requireManagerOrSystemAdmin, getUserById);

// Only System Administrators can manage users.
router.post("/", requireSystemAdmin, createUser);
router.put("/:id", requireSystemAdmin, updateUser);
router.patch("/:id/status", requireSystemAdmin, updateUserStatus);

export default router;
