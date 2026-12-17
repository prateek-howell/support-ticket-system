
import express from "express";

import {
  createTicket,
  getTickets,
  getTicketById,
  updateTicket,
  updateTicketStatus,
  getTicketAssignees,
  assignTicket,
  getTicketSla,
  getTicketComments,
  addTicketComment,
  getTicketActivity,
} from "../controllers/tickets.controller.js";

import {
  authenticate,
} from "../middleware/auth.middleware.js";

const router = express.Router();

// Every ticket API requires an authenticated session.
router.use(authenticate);

// Ticket queue
router.get("/", getTickets);

// Individual ticket information
router.get("/:id", getTicketById);

// Update team and request type
router.patch("/:id", updateTicket);

// Ticket assignment
router.get("/:id/assignees", getTicketAssignees);
router.patch("/:id/assignee", assignTicket);

// Ticket status
router.patch("/:id/status", updateTicketStatus);

// SLA information
router.get("/:id/sla", getTicketSla);

// Conversation and comments
router.get("/:id/comments", getTicketComments);
router.post("/:id/comments", addTicketComment);

// Activity history
router.get("/:id/activity", getTicketActivity);

// Create ticket
router.post("/", createTicket);

export default router;
