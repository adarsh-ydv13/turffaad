// src/utils/otpStore.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : In-memory OTP store.
//
// WHY IN-MEMORY?
//   For simplicity and speed.  In production with multiple server instances you
//   should replace this with Redis (ioredis) so every instance shares the same
//   OTP state.  The interface is intentionally kept identical so swapping is easy.
//
// STRUCTURE:
//   otpMap = {
//     "9876543210": {
//       otp: "482910",
//       expiresAt: <Date>,   // Date.now() + OTP_EXPIRY_MINUTES * 60_000
//       attempts: 0          // brute-force guard
//     }
//   }
//
// OTP FLOW:
//   1. Client sends phone → saveOTP(phone, otp) stores it
//   2. Client sends phone + otp → verifyOTP(phone, otp) checks it
//   3. On success or 3 failed attempts → deleteOTP(phone) cleans up
// ─────────────────────────────────────────────────────────────────────────────

const otpMap = new Map();

const OTP_EXPIRY_MS =
  (parseInt(process.env.OTP_EXPIRY_MINUTES, 10) || 10) * 60 * 1000;

const MAX_ATTEMPTS = 3; // Block after 3 wrong guesses

/**
 * saveOTP
 * Stores a new OTP for the given phone number, overwriting any previous one.
 *
 * @param {string} phone - 10-digit mobile number
 * @param {string} otp   - 6-digit OTP string
 */
const saveOTP = (phone, otp) => {
  otpMap.set(phone, {
    otp,
    expiresAt: Date.now() + OTP_EXPIRY_MS,
    attempts: 0,
  });
};

/**
 * verifyOTP
 * Checks whether the provided OTP matches the stored one and hasn't expired.
 *
 * @returns {{ success: boolean, message: string }}
 */
const verifyOTP = (phone, otp) => {
  const record = otpMap.get(phone);

  // No OTP found for this phone
  if (!record) {
    return { success: false, message: "OTP not found. Please request a new one." };
  }

  // OTP has expired
  if (Date.now() > record.expiresAt) {
    otpMap.delete(phone);
    return { success: false, message: "OTP has expired. Please request a new one." };
  }

  // Too many wrong attempts
  if (record.attempts >= MAX_ATTEMPTS) {
    otpMap.delete(phone);
    return { success: false, message: "Too many attempts. Please request a new OTP." };
  }

  // Wrong OTP — increment attempt counter
  if (record.otp !== otp) {
    record.attempts += 1;
    return { success: false, message: `Invalid OTP. ${MAX_ATTEMPTS - record.attempts} attempts remaining.` };
  }

  // ✅ Correct OTP — clean up immediately
  otpMap.delete(phone);
  return { success: true, message: "OTP verified successfully." };
};

/**
 * deleteOTP
 * Manually remove an OTP entry (e.g., on cancel).
 *
 * @param {string} phone
 */
const deleteOTP = (phone) => {
  otpMap.delete(phone);
};

// ── Periodic cleanup of expired entries (runs every 5 minutes) ────────────────
setInterval(() => {
  const now = Date.now();
  for (const [phone, record] of otpMap.entries()) {
    if (now > record.expiresAt) {
      otpMap.delete(phone);
    }
  }
}, 5 * 60 * 1000);

module.exports = { saveOTP, verifyOTP, deleteOTP };
