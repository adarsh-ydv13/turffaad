// src/controllers/auth.controller.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Handle OTP-based authentication (send OTP + verify OTP).
//
// CONTROLLERS vs ROUTES — quick explanation:
//   • ROUTES   : Define URL patterns and HTTP methods; they wire a URL to a handler.
//                Example: router.post("/send-otp", sendOTP)
//   • CONTROLLERS : Contain the actual business logic — what happens when that
//                   URL is hit.  Controllers are functions that receive (req, res).
//
// OTP FLOW (complete picture):
//   Client                      Server
//   ──────                      ──────
//   POST /auth/send-otp ──────► Generate 6-digit OTP
//   { phone, role }             Save OTP in-memory (otpStore)
//                               [In production: send via SMS gateway]
//                    ◄────────  Return { message: "OTP sent" }
//
//   POST /auth/verify-otp ────► Look up OTP in otpStore
//   { phone, otp }              Validate (exists? expired? correct?)
//                               Find or create User in MongoDB
//                               Generate JWT
//                    ◄────────  Return { token, user }
//
//   All subsequent requests carry:
//     Authorization: Bearer <token>
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require("crypto");
const User = require("../models/user.model");
const { saveOTP, verifyOTP } = require("../utils/otpStore");
const generateToken = require("../utils/generateToken");

// ── Helper: Generate a cryptographically random 6-digit OTP ──────────────────
const generateOTP = () => {
  // crypto.randomInt is safer than Math.random() for security-sensitive codes
  return crypto.randomInt(100000, 999999).toString();
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /auth/send-otp
// @access  Public
// @body    { phone: "9876543210", role: "user" | "owner" }
// ─────────────────────────────────────────────────────────────────────────────
const sendOTP = async (req, res) => {
  try {
    const { phone, role } = req.body;

    // ── Validation ────────────────────────────────────────────────────────────
    if (!phone) {
      return res.status(400).json({ success: false, message: "Phone number is required." });
    }

    if (!/^\d{10}$/.test(phone)) {
      return res.status(400).json({ success: false, message: "Phone number must be exactly 10 digits." });
    }

    if (role && !["user", "owner"].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role must be "user" or "owner".' });
    }

    // ── Generate and store OTP ────────────────────────────────────────────────
    const otp = generateOTP();
    saveOTP(phone, otp);

    // ── In production: Send OTP via SMS gateway ───────────────────────────────
    // Example integrations:
    //   • Twilio: twilio.messages.create({ to: "+91" + phone, from: TWILIO_FROM, body: `Your OTP: ${otp}` })
    //   • MSG91: axios.post("https://api.msg91.com/api/v5/otp", { mobile: phone, otp })
    //   • Fast2SMS, TextLocal, etc.
    //
    // For development we just log it:
    console.log(`📱  OTP for ${phone}: ${otp}`);

    return res.status(200).json({
      success: true,
      message: "OTP sent successfully.",
      // ⚠️ REMOVE 'otp' from this response in production!
      // Included here only for development/testing convenience.
      ...(process.env.NODE_ENV === "development" && { otp }),
    });
  } catch (error) {
    console.error("sendOTP error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /auth/verify-otp
// @access  Public
// @body    { phone: "9876543210", otp: "482910", role: "user" | "owner", name: "Rahul" }
// ─────────────────────────────────────────────────────────────────────────────
const verifyOTPController = async (req, res) => {
  try {
    const { phone, otp, role, name } = req.body;

    // ── Validation ────────────────────────────────────────────────────────────
    if (!phone || !otp) {
      return res.status(400).json({ success: false, message: "Phone and OTP are required." });
    }

    // ── Verify OTP against the in-memory store ────────────────────────────────
    const result = verifyOTP(phone, otp);

    if (!result.success) {
      return res.status(400).json({ success: false, message: result.message });
    }

    // ── Find existing user or create a new one (upsert pattern) ──────────────
    let user = await User.findOne({ phone });

    if (!user) {
      // First-time login → create account
      user = await User.create({
        phone,
        role: role || "user",    // Default to customer role if not specified
        name: name || "",
        isVerified: true,
      });
    } else {
      // Returning user → mark as verified (if not already)
      if (!user.isVerified) {
        user.isVerified = true;
        await user.save();
      }
    }

    // ── Issue JWT ──────────────────────────────────────────────────────────────
    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    console.error("verifyOTP error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /auth/me
// @access  Private (requires valid JWT)
// ─────────────────────────────────────────────────────────────────────────────
const getMe = async (req, res) => {
  try {
    // req.user is attached by auth.middleware.js
    return res.status(200).json({
      success: true,
      user: {
        id: req.user._id,
        name: req.user.name,
        phone: req.user.phone,
        role: req.user.role,
        isVerified: req.user.isVerified,
        createdAt: req.user.createdAt,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   PUT /auth/update-profile
// @access  Private
// @body    { name: "Rahul Kumar" }
// ─────────────────────────────────────────────────────────────────────────────
const updateProfile = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || name.trim() === "") {
      return res.status(400).json({ success: false, message: "Name is required." });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name: name.trim() },
      { new: true }             // Return the updated document
    );

    return res.status(200).json({
      success: true,
      message: "Profile updated.",
      user: { id: user._id, name: user.name, phone: user.phone, role: user.role },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

module.exports = { sendOTP, verifyOTPController, getMe, updateProfile };
