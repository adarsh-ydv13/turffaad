// src/middleware/auth.middleware.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Protect routes by verifying the JWT in the Authorization header.
//
// MIDDLEWARE FLOW (request lifecycle):
//   Request → auth.middleware → [owner.middleware?] → controller → Response
//
//   Every middleware function receives (req, res, next).
//   • If something is wrong  → call res.json() to end the request (no next())
//   • If everything is fine  → call next() to pass to the next middleware/controller
//
// HOW IT WORKS:
//   1. Read the "Authorization" header: "Bearer eyJhbGci..."
//   2. Split on space → token = parts[1]
//   3. jwt.verify() decodes AND validates the signature + expiry
//   4. Attach decoded payload to req.user so controllers can use it
// ─────────────────────────────────────────────────────────────────────────────

const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

/**
 * protect
 * Ensures the request carries a valid JWT.
 * Attaches the full User document to req.user on success.
 */
const protect = async (req, res, next) => {
  try {
    // ── Step 1: Extract token from header ────────────────────────────────────
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Access denied. No token provided.",
      });
    }

    const token = authHeader.split(" ")[1]; // "Bearer <token>" → "<token>"

    // ── Step 2: Verify the token ─────────────────────────────────────────────
    //    jwt.verify throws if the token is invalid or expired
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // decoded = { id, phone, role, iat, exp }

    // ── Step 3: Fetch user from DB to get latest data ─────────────────────────
    //    This catches cases where the user was deleted after the token was issued.
    const user = await User.findById(decoded.id).select("-__v");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User belonging to this token no longer exists.",
      });
    }

    // ── Step 4: Attach user to request and proceed ────────────────────────────
    req.user = user;
    next();
  } catch (error) {
    // jwt.verify throws "JsonWebTokenError" for invalid tokens
    // and "TokenExpiredError" for expired tokens
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ success: false, message: "Token has expired. Please login again." });
    }
    return res.status(401).json({ success: false, message: "Invalid token." });
  }
};

module.exports = { protect };
