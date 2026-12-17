
import express from "express";

import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../controllers/notifications.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

// Every notification API requires authentication.
router.use(authenticate);

// Get unread count
router.get("/unread-count", getUnreadNotificationCount);

// Mark all notifications as read
router.patch("/read-all", markAllNotificationsAsRead);

// Mark an individual notification as read
router.patch("/:id/read", markNotificationAsRead);

// Get all notifications
router.get("/", getNotifications);

export default router;
