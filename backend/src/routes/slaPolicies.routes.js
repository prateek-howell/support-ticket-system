
import express from "express";

import {
  getSlaPolicies,
  updateSlaPolicy,
} from "../controllers/slaPolicies.controller.js";

import {
  authenticate,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticate);
router.use(requireSystemAdmin);

router.get("/", getSlaPolicies);
router.put("/:priority", updateSlaPolicy);

export default router;
