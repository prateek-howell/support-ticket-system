import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import pool from "./config/db.js";

import departmentRoutes from "./routes/departments.routes.js";
import teamRoutes from "./routes/teams.routes.js";
import userRoutes from "./routes/users.routes.js";
import requestTypesRoutes from "./routes/requestTypes.routes.js";
import ticketRoutes from "./routes/tickets.routes.js";
import slaPoliciesRoutes from "./routes/slaPolicies.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import authRoutes from "./routes/auth.routes.js";
import businessCalendarRoutes from "./routes/businessCalendar.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import { startSlaMonitor } from "./services/slaMonitor.service.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// ------------------------------------------------------------
// MIDDLEWARE
// ------------------------------------------------------------

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

// ------------------------------------------------------------
// API ROUTES
// ------------------------------------------------------------

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/departments", departmentRoutes);
app.use("/api/v1/teams", teamRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/request-types", requestTypesRoutes);
app.use("/api/v1/tickets", ticketRoutes);
app.use("/api/v1/sla-policies", slaPoliciesRoutes);
app.use("/api/v1/settings", settingsRoutes);
app.use("/api/v1/business-calendar", businessCalendarRoutes);
app.use("/api/v1/notifications", notificationRoutes);

// ------------------------------------------------------------
// ROOT ENDPOINT
// ------------------------------------------------------------

app.get("/", (req, res) => {
  res.json({
    message: "Support Ticket Management Backend is running!",
    status: "success",
  });
});

// ------------------------------------------------------------
// API HEALTH CHECK
// ------------------------------------------------------------

app.get("/api/v1/health", (req, res) => {
  res.json({
    status: "healthy",
    message: "Backend API is operational",
  });
});

// ------------------------------------------------------------
// POSTGRESQL CONNECTION TEST
// ------------------------------------------------------------

app.get("/api/v1/db-test", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT NOW() AS current_time, current_database() AS database_name"
    );

    res.json({
      status: "success",
      message: "PostgreSQL connected successfully!",
      database: result.rows[0].database_name,
      time: result.rows[0].current_time,
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    res.status(500).json({
      status: "error",
      message: "Database connection failed. Check backend configuration.",
    });
  }
});

// ------------------------------------------------------------
// START SERVER
// ------------------------------------------------------------

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
   // Start automatic SLA monitoring
  startSlaMonitor();
});