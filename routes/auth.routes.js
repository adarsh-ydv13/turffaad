// src/routes/auth.routes.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Define URL patterns for authentication endpoints.
//
// ROUTES vs CONTROLLERS (beginner explanation):
//   Think of ROUTES like a receptionist in an office:
//     "POST /auth/send-otp?  Go talk to sendOTP in room auth.controller."
//   The CONTROLLER is the actual person in that room who does the work.
//
//   Routes are thin — they only:
//     1. Define the HTTP method (GET, POST, PUT, DELETE)
//     2. Define the URL path
//     3. List middlewares to run first (auth check, rate limit, etc.)
//     4. Point to the controller function
//
//   Controllers are fat — they contain all the business logic.
// ─────────────────────────────────────────────────────────────────────────────

const express = require("express");
const router = express.Router();

const {
  sendOTP,
  verifyOTPController,
  getMe,
  updateProfile,
} = require("../controllers/auth.controller");

const { protect } = require("../middleware/auth.middleware");
const { otpLimiter } = require("../middleware/rateLimiter");


// ── Public routes ─────────────────────────────────────────────────────────────
// otpLimiter runs BEFORE sendOTP to block spam (max 5 requests/15 min/IP)
router.post("/send-otp", otpLimiter, sendOTP);
router.post("/verify-otp", verifyOTPController);

// ── Protected routes (require valid JWT) ─────────────────────────────────────
// protect runs BEFORE getMe and updateProfile to ensure user is logged in
router.get("/me", protect, getMe);
router.put("/update-profile", protect, updateProfile);

module.exports = router;
