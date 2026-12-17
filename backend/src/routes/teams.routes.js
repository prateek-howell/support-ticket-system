
import express from "express";

import {
  getTeams,
  getTeamById,
  createTeam,
  updateTeam,
  updateTeamStatus,
} from "../controllers/teams.controller.js";

import {
  authenticate,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticate);

router.get("/", getTeams);
router.get("/:id", getTeamById);

router.post("/", requireSystemAdmin, createTeam);
router.put("/:id", requireSystemAdmin, updateTeam);
router.patch("/:id/status", requireSystemAdmin, updateTeamStatus);

export default router;