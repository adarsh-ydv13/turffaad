// src/middleware/owner.middleware.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Ensure that only users with role "owner" can access certain routes.
//
// IMPORTANT: This middleware must ALWAYS be used AFTER protect (auth.middleware)
//            because it reads req.user which is set by protect.
//
// Usage in routes:
//   router.post("/create", protect, isOwner, turfController.createTurf);
//              ↑ runs first     ↑ runs second
// ─────────────────────────────────────────────────────────────────────────────

/**
 * isOwner
 * Blocks the request if the logged-in user does not have the "owner" role.
 */
const isOwner = (req, res, next) => {
  // req.user is set by the protect middleware that ran before this
  if (!req.user || req.user.role !== "owner") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Only turf owners can perform this action.",
    });
  }
  next();
};

module.exports = { isOwner };
