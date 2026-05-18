// src/config/cloudinary.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Configure the Cloudinary SDK and export a multer-storage-cloudinary
//           storage engine so controllers can call upload.array() / upload.single()
//           directly on their routes.
// ─────────────────────────────────────────────────────────────────────────────

const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const multer = require("multer");

// ── 1. Authenticate with Cloudinary using env vars ───────────────────────────
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// ── 2. Create a Cloudinary storage engine for Multer ─────────────────────────
//      Every image will be uploaded to the "turf-booking/turfs" folder and
//      accepted in jpeg / jpg / png / webp formats only.
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "turf-booking/turfs",          // Cloudinary folder path
    allowed_formats: ["jpg", "jpeg", "png", "webp"],
    transformation: [{ width: 1200, crop: "limit" }], // Resize on upload
  },
});

// ── 3. Multer upload instance (max 5 files, 5 MB each) ───────────────────────
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

module.exports = { cloudinary, upload };
