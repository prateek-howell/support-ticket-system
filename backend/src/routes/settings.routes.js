
import express from "express";

import {
  getSettings,
  updateSettings,
} from "../controllers/settings.controller.js";

import {
  authenticate,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticate);
router.use(requireSystemAdmin);

router.get("/", getSettings);
router.put("/", updateSettings);

export default router;
