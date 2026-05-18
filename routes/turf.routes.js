// src/routes/turf.routes.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Define all turf-related endpoints.
//
// MIDDLEWARE CHAIN on protected routes:
//   request → protect → isOwner → controller
//             (JWT?)    (owner?)   (do work)
//
// If protect fails  → 401 response, isOwner & controller never run
// If isOwner fails  → 403 response, controller never run
// If both pass      → controller runs
// ─────────────────────────────────────────────────────────────────────────────

const express = require("express");
const router = express.Router();

const {
  createTurf,
  getAllTurfs,
  getTurfById,
  updateTurf,
  deleteTurf,
  getMyTurfs,
} = require("../controllers/turf.controller");

const { protect } = require("../middleware/auth.middleware");
const { isOwner } = require("../middleware/owner.middleware");
const { upload } = require("../config/cloudinary");

// ── Public routes ─────────────────────────────────────────────────────────────
router.get("/all", getAllTurfs);
router.get("/:id", getTurfById);

// ── Owner-only routes ─────────────────────────────────────────────────────────
// upload.array("images", 5) → accepts up to 5 images under field name "images"
router.post("/create", protect, isOwner, upload.array("images", 5), createTurf);
router.get("/owner/my-turfs", protect, isOwner, getMyTurfs);
router.put("/update/:id", protect, isOwner, upload.array("images", 5), updateTurf);
router.delete("/delete/:id", protect, isOwner, deleteTurf);

module.exports = router;
