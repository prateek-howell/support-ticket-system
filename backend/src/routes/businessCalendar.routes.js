import express from "express";

import {
  getBusinessCalendar,
  updateCalendarSettings,
  updateWorkingDays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
} from "../controllers/businessCalendar.controller.js";

import {
  authenticate,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

// All calendar endpoints require authentication.
router.use(authenticate);

// Read calendar settings.
router.get("/", getBusinessCalendar);

// Only System Administrators can modify calendar settings.
router.put("/settings", requireSystemAdmin, updateCalendarSettings);
router.put("/working-days", requireSystemAdmin, updateWorkingDays);

// Holiday management.
router.post("/holidays", requireSystemAdmin, createHoliday);
router.put("/holidays/:id", requireSystemAdmin, updateHoliday);
router.delete("/holidays/:id", requireSystemAdmin, deleteHoliday);

export default router;