// src/routes/payment.routes.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Define Razorpay payment endpoints.
//           All routes are protected (require valid JWT).
// ─────────────────────────────────────────────────────────────────────────────

const express = require("express");
const router = express.Router();

const {
  createOrder,
  verifyPayment,
  getPaymentHistory,
} = require("../controllers/payment.controller");

const { protect } = require("../middleware/auth.middleware");

router.post("/create-order", protect, createOrder);
router.post("/verify", protect, verifyPayment);
router.get("/history", protect, getPaymentHistory);

module.exports = router;
