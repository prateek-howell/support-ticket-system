
import express from "express";

import {
  getRequestTypes,
  createRequestType,
  updateRequestType,
  updateRequestTypeStatus,
} from "../controllers/requestTypes.controller.js";

import {
  authenticate,
  requireSystemAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticate);

router.get("/", getRequestTypes);

router.post("/", createRequestType);
router.put("/:id", updateRequestType);
router.patch("/:id/status", updateRequestTypeStatus);

export default router;