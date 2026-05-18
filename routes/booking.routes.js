// src/routes/booking.routes.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Define all booking-related endpoints.
//           All routes require authentication (protect middleware).
// ─────────────────────────────────────────────────────────────────────────────

const express = require("express");
const router = express.Router();

const {
  createBooking,
  getMyBookings,
  cancelBooking,
  getOwnerBookings,
  getAvailableSlots,
} = require("../controllers/booking.controller");

const { protect } = require("../middleware/auth.middleware");
const { isOwner } = require("../middleware/owner.middleware");

// ── Public route ──────────────────────────────────────────────────────────────
// Check which slots are already taken for a turf on a given date
router.get("/available-slots/:turfId", getAvailableSlots);

// ── User routes (any logged-in user) ─────────────────────────────────────────
router.post("/create", protect, createBooking);
router.get("/my-bookings", protect, getMyBookings);
router.post("/cancel", protect, cancelBooking);

// ── Owner routes ──────────────────────────────────────────────────────────────
// Owners can see all bookings for their turfs
router.get("/owner-bookings", protect, isOwner, getOwnerBookings);

module.exports = router;
