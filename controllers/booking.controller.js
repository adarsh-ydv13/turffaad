// src/controllers/booking.controller.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Manage turf slot bookings by users.
//
// BOOKING FLOW (step-by-step):
//   1. User browses GET /turf/all → picks a turf
//   2. User picks a date and slot from turf.availableSlots
//   3. POST /booking/create → server checks for double-booking via unique index
//   4. If slot is free → Booking created with status: "pending"
//   5. POST /payment/create-order → Razorpay order created
//   6. Client completes payment → POST /payment/verify
//   7. On successful payment → booking.status = "confirmed", booking.paymentStatus = "paid"
//   8. User can view their bookings via GET /booking/my-bookings
//   9. User can cancel via POST /booking/cancel (if not already played)
//
// DOUBLE-BOOKING PREVENTION:
//   The unique compound index { turfId, date, slot } in booking.model.js means
//   MongoDB will throw an E11000 (duplicate key) error if two requests try to
//   book the same slot simultaneously. We catch this specific error and return
//   a clean 409 Conflict response.
// ─────────────────────────────────────────────────────────────────────────────

const Booking = require("../models/booking.model");
const Turf = require("../models/turf.model");

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /booking/create
// @access  Private — logged-in users only
// @body    { turfId, date, slot }
//          date format: "YYYY-MM-DD"
//          slot format: "HH:MM-HH:MM" (must exist in turf.availableSlots)
// ─────────────────────────────────────────────────────────────────────────────
const createBooking = async (req, res) => {
  try {
    const { turfId, date, slot } = req.body;

    // ── Validation ────────────────────────────────────────────────────────────
    if (!turfId || !date || !slot) {
      return res.status(400).json({
        success: false,
        message: "turfId, date, and slot are required.",
      });
    }

    // Validate date format (YYYY-MM-DD)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        success: false,
        message: "Date must be in YYYY-MM-DD format.",
      });
    }

    // Prevent booking for past dates
    const bookingDate = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (bookingDate < today) {
      return res.status(400).json({ success: false, message: "Cannot book for a past date." });
    }

    // ── Check turf exists and is active ───────────────────────────────────────
    const turf = await Turf.findById(turfId);
    if (!turf || !turf.isActive) {
      return res.status(404).json({ success: false, message: "Turf not found." });
    }

    // ── Ensure the slot exists in turf's available slots ──────────────────────
    if (!turf.availableSlots.includes(slot)) {
      return res.status(400).json({
        success: false,
        message: `Slot "${slot}" is not available for this turf.`,
        availableSlots: turf.availableSlots,
      });
    }

    // ── Attempt to create booking ─────────────────────────────────────────────
    //    The unique compound index handles race conditions atomically.
    const booking = await Booking.create({
      userId: req.user._id,
      turfId,
      date,
      slot,
      totalAmount: turf.pricePerHour,  // 1-hour slot = pricePerHour
      status: "pending",
      paymentStatus: "unpaid",
    });

    return res.status(201).json({
      success: true,
      message: "Booking created. Please complete payment to confirm.",
      booking,
    });
  } catch (error) {
    // ── E11000 = MongoDB duplicate key error (double-booking attempt) ──────────
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This slot is already booked. Please choose a different slot or date.",
      });
    }

    console.error("createBooking error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /booking/my-bookings
// @access  Private
// @query   ?status=confirmed&page=1&limit=10
// ─────────────────────────────────────────────────────────────────────────────
const getMyBookings = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;

    const filter = { userId: req.user._id };
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate("turfId", "turfName location pricePerHour images")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Booking.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
      bookings,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /booking/cancel
// @access  Private
// @body    { bookingId }
// ─────────────────────────────────────────────────────────────────────────────
const cancelBooking = async (req, res) => {
  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      return res.status(400).json({ success: false, message: "bookingId is required." });
    }

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found." });
    }

    // Only the booking owner can cancel it
    if (booking.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Not authorized to cancel this booking." });
    }

    // Cannot cancel an already cancelled booking
    if (booking.status === "cancelled") {
      return res.status(400).json({ success: false, message: "Booking is already cancelled." });
    }

    // ── Business rule: cannot cancel if the slot date has passed ──────────────
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (new Date(booking.date) < today) {
      return res.status(400).json({
        success: false,
        message: "Cannot cancel a past booking.",
      });
    }

    booking.status = "cancelled";
    // If paid, mark for refund (actual refund logic goes in payment controller)
    if (booking.paymentStatus === "paid") {
      booking.paymentStatus = "refunded";
    }
    await booking.save();

    return res.status(200).json({ success: true, message: "Booking cancelled successfully.", booking });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /booking/owner-bookings
// @access  Private — Owner only
// Shows all bookings for turfs owned by this owner
// ─────────────────────────────────────────────────────────────────────────────
const getOwnerBookings = async (req, res) => {
  try {
    // First find all turfs owned by this user
    const Turf = require("../models/turf.model");
    const ownerTurfs = await Turf.find({ ownerId: req.user._id }, "_id");
    const turfIds = ownerTurfs.map((t) => t._id);

    const { status, page = 1, limit = 20 } = req.query;
    const filter = { turfId: { $in: turfIds } };
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate("turfId", "turfName location")
        .populate("userId", "name phone")
        .sort({ date: 1, slot: 1 })
        .skip(skip)
        .limit(Number(limit)),
      Booking.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
      bookings,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /booking/available-slots/:turfId
// @access  Public
// @query   ?date=2024-12-25
// Returns which slots are still available for a given turf on a given date
// ─────────────────────────────────────────────────────────────────────────────
const getAvailableSlots = async (req, res) => {
  try {
    const { turfId } = req.params;
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({ success: false, message: "Query param 'date' (YYYY-MM-DD) is required." });
    }

    const turf = await Turf.findById(turfId);
    if (!turf) {
      return res.status(404).json({ success: false, message: "Turf not found." });
    }

    // Find all booked (non-cancelled) slots for this turf on this date
    const bookedBookings = await Booking.find({
      turfId,
      date,
      status: { $ne: "cancelled" },
    }).select("slot");

    const bookedSlots = bookedBookings.map((b) => b.slot);

    // Filter out booked slots from the turf's full slot list
    const availableSlots = turf.availableSlots.filter(
      (slot) => !bookedSlots.includes(slot)
    );

    return res.status(200).json({
      success: true,
      date,
      turfId,
      allSlots: turf.availableSlots,
      bookedSlots,
      availableSlots,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  cancelBooking,
  getOwnerBookings,
  getAvailableSlots,
};
