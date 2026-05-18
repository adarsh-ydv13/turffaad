// src/utils/generateToken.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Create and sign a JWT for a given user document.
//
// JWT FLOW (end-to-end):
//   1. User verifies OTP → auth.controller calls generateToken(user)
//   2. Token is returned to the client (mobile app / browser)
//   3. Client stores token (AsyncStorage / localStorage / cookie)
//   4. Every protected request includes: Authorization: Bearer <token>
//   5. auth.middleware.js extracts the token, calls jwt.verify()
//   6. If valid, req.user = decoded payload and the request proceeds
//   7. If invalid/expired → 401 Unauthorized
//
// PAYLOAD STORED IN TOKEN:
//   { id, phone, role }
//   Keeping it small reduces token size.  We intentionally do NOT store
//   sensitive data (no name, no full profile).
// ─────────────────────────────────────────────────────────────────────────────

const jwt = require("jsonwebtoken");

/**
 * generateToken
 *
 * @param {Object} user - Mongoose User document
 * @returns {string}      Signed JWT string
 */
const generateToken = (user) => {
  const payload = {
    id: user._id,        // MongoDB ObjectId — used to fetch full user in middleware
    phone: user.phone,
    role: user.role,     // "user" | "owner" — checked in owner.middleware
  };

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
};

module.exports = generateToken;
