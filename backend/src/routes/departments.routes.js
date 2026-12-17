
import express from "express";

import {
  getDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  updateDepartmentStatus,
} from "../controllers/departments.controller.js";

import {
  authenticate,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticate);

router.get("/", getDepartments);
router.get("/:id", getDepartmentById);

router.post("/", requireSystemAdmin, createDepartment);
router.put("/:id", requireSystemAdmin, updateDepartment);
router.patch("/:id/status", requireSystemAdmin, updateDepartmentStatus);

export default router;
