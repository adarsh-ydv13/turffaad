// src/models/user.model.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Single User model that handles both CUSTOMERS and OWNERS through
//           a "role" field.  No separate Owner/Customer collections needed.
//
// ROLE-BASED ARCHITECTURE
//   role: "user"  → regular customer who books turfs
//   role: "owner" → turf owner who lists and manages turfs
//
// The role is set during OTP verification.  Middleware (owner.middleware.js)
// checks req.user.role before allowing owner-only actions.
// ─────────────────────────────────────────────────────────────────────────────

const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    // ── Identity ────────────────────────────────────────────────────────────
    name: {
      type: String,
      trim: true,
      default: "",           // Name can be filled in after first login
    },

    phone: {
      type: String,
      required: [true, "Phone number is required"],
      unique: true,          // One account per phone number
      trim: true,
      match: [/^\d{10}$/, "Phone must be exactly 10 digits"],
    },

    // ── Role ────────────────────────────────────────────────────────────────
    role: {
      type: String,
      enum: ["user", "owner"],
      default: "user",
    },

    // ── Status ──────────────────────────────────────────────────────────────
    isVerified: {
      type: Boolean,
      default: false,        // Set to true after first successful OTP verify
    },
  },
  {
    timestamps: true,        // Adds createdAt and updatedAt automatically
  }
);

module.exports = mongoose.model("User", userSchema);
