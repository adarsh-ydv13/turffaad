// src/app.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Create and configure the Express application.
//           This file is kept separate from server.js so the app can be
//           imported in test files without starting the HTTP server.
//
// WHAT HAPPENS HERE (in order):
//   1. Initialize Express
//   2. Register global middleware (cors, json parser, rate limiter)
//   3. Mount route files under their base paths
//   4. Register the 404 handler (for unmatched routes)
//   5. Register the global error handler (last middleware)
// ─────────────────────────────────────────────────────────────────────────────

const express = require("express");
const cors = require("cors");
const { globalLimiter } = require("./middleware/rateLimiter");


const app = express();

// ── 1. CORS ───────────────────────────────────────────────────────────────────
//    Allow only your frontend's origin to call this API.
//    In production, set CLIENT_URL to your actual frontend domain.
app.use(
  cors({
    origin: process.env.CLIENT_URL || "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ── 2. Body parsers ───────────────────────────────────────────────────────────
app.use(express.json());                     // Parse application/json
app.use(express.urlencoded({ extended: true })); // Parse form-data

// ── 3. Global rate limiter ────────────────────────────────────────────────────
//    Applied to ALL routes. Allows 100 requests / minute / IP.
app.use(globalLimiter);

// ── 4. Health check (no auth required) ───────────────────────────────────────
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "🟢 Turf Booking API is running.",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// ── 5. Mount route files ──────────────────────────────────────────────────────
//    Base path + route file = full URL
//    e.g.  "/auth"  +  "/send-otp"  →  POST /auth/send-otp
const authRoutes    = require("./routes/auth.routes");
const turfRoutes    = require("./routes/turf.routes");
const bookingRoutes = require("./routes/booking.routes");
const paymentRoutes = require("./routes/payment.routes");

app.use("/auth",    authRoutes);
app.use("/turf",    turfRoutes);
app.use("/booking", bookingRoutes);
app.use("/payment", paymentRoutes);

// ── 6. 404 handler — catch unknown routes ─────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
});

// ── 7. Global error handler ───────────────────────────────────────────────────
//    Express calls this when any middleware/controller calls next(error).
//    Four parameters (err, req, res, next) are required for Express to
//    recognise this as an error handler.
app.use((err, req, res, next) => {
  console.error("💥 Unhandled error:", err);

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ success: false, message: messages.join(", ") });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({
      success: false,
      message: `${field} already exists.`,
    });
  }

  // Default: Internal server error
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Internal server error.",
  });
});

module.exports = app;
