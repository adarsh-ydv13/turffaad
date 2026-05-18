// src/models/turf.model.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Represents a sports turf listed by an owner.
//           ownerId links back to the User model (with role "owner").
//           availableSlots is an array of time-range strings, e.g.:
//             ["06:00-07:00", "07:00-08:00", ..., "21:00-22:00"]
//           The booking model will pick from these slots.
// ─────────────────────────────────────────────────────────────────────────────

const mongoose = require("mongoose");

const turfSchema = new mongoose.Schema(
  {
    // ── Owner reference ──────────────────────────────────────────────────────
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",           // Populate with User document when needed
      required: [true, "Owner ID is required"],
    },

    // ── Basic info ───────────────────────────────────────────────────────────
    turfName: {
      type: String,
      required: [true, "Turf name is required"],
      trim: true,
    },

    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
    },

    // ── Pricing ──────────────────────────────────────────────────────────────
    pricePerHour: {
      type: Number,
      required: [true, "Price per hour is required"],
      min: [0, "Price cannot be negative"],
    },

    // ── Amenities (array of strings) ─────────────────────────────────────────
    // e.g. ["Floodlights", "Parking", "Changing Room", "Drinking Water"]
    amenities: {
      type: [String],
      default: [],
    },

    // ── Images (Cloudinary URLs) ─────────────────────────────────────────────
    images: {
      type: [String],
      default: [],
    },

    // ── Available time slots ──────────────────────────────────────────────────
    // Format: "HH:MM-HH:MM", e.g. "06:00-07:00"
    availableSlots: {
  type: [String],
  default: [
    "6AM-7AM",
    "7AM-8AM",
    "8AM-9AM",
    "9AM-10AM",
    "10AM-11AM",
    "11AM-12PM",
    "12PM-1PM",
    "1PM-2PM",
    "2PM-3PM",
    "3PM-4PM",
    "4PM-5PM",
    "5PM-6PM",
    "6PM-7PM",
    "7PM-8PM",
    "8PM-9PM"
  ]
},

    // ── Soft-delete / visibility ─────────────────────────────────────────────
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Full-text index so users can search by name or location
turfSchema.index({ turfName: "text", location: "text" });

module.exports = mongoose.model("Turf", turfSchema);
