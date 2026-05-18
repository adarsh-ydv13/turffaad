// src/controllers/payment.controller.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Razorpay payment integration.
//
// RAZORPAY PAYMENT FLOW:
//   ┌─────────┐    POST /payment/create-order    ┌──────────┐
//   │  Client │  ────────────────────────────►  │  Server  │ ──► Razorpay API
//   │         │  ◄────────────────────────────  │          │     creates order
//   │         │    { orderId, amount, currency } │          │
//   │         │                                  └──────────┘
//   │         │  [User completes payment in Razorpay SDK/checkout]
//   │         │
//   │         │    POST /payment/verify           ┌──────────┐
//   │         │  ────────────────────────────►  │  Server  │
//   │         │  { razorpay_order_id,            │          │ verify HMAC sig
//   │         │    razorpay_payment_id,          │          │ update booking
//   │         │    razorpay_signature }          └──────────┘
//   └─────────┘
//
// SECURITY:
//   The signature verification step (HMAC-SHA256) is CRITICAL.
//   Never confirm a payment without verifying the signature — a malicious user
//   could fake a successful payment otherwise.
// ─────────────────────────────────────────────────────────────────────────────

const Razorpay = require("razorpay");
const crypto = require("crypto");
const Booking = require("../models/booking.model");

// ── Initialize Razorpay with credentials from .env ───────────────────────────
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /payment/create-order
// @access  Private
// @body    { bookingId }
// ─────────────────────────────────────────────────────────────────────────────
const createOrder = async (req, res) => {
  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      return res.status(400).json({ success: false, message: "bookingId is required." });
    }

    // ── Fetch the booking ─────────────────────────────────────────────────────
    const booking = await Booking.findById(bookingId).populate("turfId", "turfName pricePerHour");

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found." });
    }

    // Ensure the logged-in user owns this booking
    if (booking.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Not authorized." });
    }

    if (booking.paymentStatus === "paid") {
      return res.status(400).json({ success: false, message: "This booking is already paid." });
    }

    // ── Create Razorpay order ─────────────────────────────────────────────────
    //    Amount must be in PAISE (multiply ₹ by 100)
    const options = {
      amount: booking.totalAmount * 100,   // e.g. ₹500 → 50000 paise
      currency: "INR",
      receipt: `receipt_${booking._id}`,
      notes: {
        bookingId: booking._id.toString(),
        userId: req.user._id.toString(),
        turfName: booking.turfId?.turfName || "Turf Booking",
        slot: booking.slot,
        date: booking.date,
      },
    };

    const order = await razorpay.orders.create(options);

    // ── Save Razorpay order ID to booking for later verification ──────────────
    booking.razorpayOrderId = order.id;
    await booking.save();

    return res.status(200).json({
      success: true,
      message: "Razorpay order created.",
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      booking: {
        id: booking._id,
        turfName: booking.turfId?.turfName,
        date: booking.date,
        slot: booking.slot,
        totalAmount: booking.totalAmount,
      },
      // Send key_id to client so it can initialize the Razorpay checkout
      razorpayKeyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error("createOrder error:", error);
    return res.status(500).json({ success: false, message: "Failed to create payment order." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /payment/verify
// @access  Private
// @body    { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId }
// ─────────────────────────────────────────────────────────────────────────────
const verifyPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      bookingId,
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !bookingId) {
      return res.status(400).json({ success: false, message: "All payment fields are required." });
    }

    // ── Signature verification (HMAC-SHA256) ──────────────────────────────────
    //    Razorpay signs: orderId + "|" + paymentId with your key_secret
    //    If the computed digest matches razorpay_signature → payment is authentic
    const body = razorpay_order_id + "|" + razorpay_payment_id;

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Payment verification failed. Invalid signature.",
      });
    }

    // ── Signature is valid → update booking ───────────────────────────────────
    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found." });
    }

    booking.status = "confirmed";
    booking.paymentStatus = "paid";
    booking.razorpayPaymentId = razorpay_payment_id;
    await booking.save();

    return res.status(200).json({
      success: true,
      message: "Payment verified. Booking confirmed! 🎉",
      booking,
    });
  } catch (error) {
    console.error("verifyPayment error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /payment/history
// @access  Private
// Returns all payments made by the logged-in user
// ─────────────────────────────────────────────────────────────────────────────
const getPaymentHistory = async (req, res) => {
  try {
    const bookings = await Booking.find({
      userId: req.user._id,
      paymentStatus: { $in: ["paid", "refunded"] },
    })
      .populate("turfId", "turfName location")
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, count: bookings.length, bookings });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

module.exports = { createOrder, verifyPayment, getPaymentHistory };
