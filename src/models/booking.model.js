// src/models/booking.model.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Records a booking made by a user for a specific turf slot.
//
// DOUBLE-BOOKING PREVENTION
//   The compound unique index on { turfId, date, slot } ensures MongoDB itself
//   rejects a second booking for the same turf on the same date and slot,
//   even under concurrent requests — no application-level locking needed.
// ─────────────────────────────────────────────────────────────────────────────

const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    // ── References ───────────────────────────────────────────────────────────
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    turfId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Turf",
      required: true,
    },

    // ── Booking details ──────────────────────────────────────────────────────
    date: {
      type: String,          // "YYYY-MM-DD"  (easier to index than Date object)
      required: [true, "Booking date is required"],
    },

    slot: {
      type: String,          // "HH:MM-HH:MM", e.g. "10:00-11:00"
      required: [true, "Time slot is required"],
    },

    // ── Status tracking ──────────────────────────────────────────────────────
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
    },

    // ── Payment tracking ─────────────────────────────────────────────────────
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid", "refunded"],
      default: "unpaid",
    },

    // Store Razorpay order / payment IDs for reconciliation
    razorpayOrderId: {
      type: String,
      default: null,
    },

    razorpayPaymentId: {
      type: String,
      default: null,
    },

    // Total price captured at booking time (pricePerHour may change later)
    totalAmount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// ── Compound unique index — the backbone of double-booking prevention ─────────
bookingSchema.index({ turfId: 1, date: 1, slot: 1 }, { unique: true });

module.exports = mongoose.model("Booking", bookingSchema);
