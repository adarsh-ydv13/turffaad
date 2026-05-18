// src/middleware/rateLimiter.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Prevent brute-force and OTP-spam attacks using express-rate-limit.
//
// HOW IT WORKS:
//   express-rate-limit tracks requests per IP address in an in-memory store.
//   When the request count exceeds `max` within the `windowMs` period, the
//   middleware returns a 429 response and blocks further requests until the
//   window resets.
//
// TWO LIMITERS:
//   1. otpLimiter   — strict, applied only to /auth/send-otp
//                     Allows only 5 OTP requests per IP per 15 minutes
//   2. globalLimiter — lenient, applied to all routes in app.js
//                      Allows 100 requests per IP per minute
// ─────────────────────────────────────────────────────────────────────────────

const rateLimit = require("express-rate-limit");

// ── 1. OTP Rate Limiter (strict) ──────────────────────────────────────────────
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15-minute window
  max: 5,                    // Maximum 5 OTP requests per window per IP
  standardHeaders: true,     // Return rate limit info in RateLimit-* headers
  legacyHeaders: false,      // Disable the X-RateLimit-* headers

  // Custom response when limit is exceeded
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many OTP requests. Please wait 15 minutes before trying again.",
    });
  },
});

// ── 2. Global Rate Limiter (lenient, applied app-wide) ────────────────────────
const globalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1-minute window
  max: 100,                 // 100 requests per minute per IP

  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests from this IP. Please slow down.",
    });
  },
});

module.exports = { otpLimiter, globalLimiter };
