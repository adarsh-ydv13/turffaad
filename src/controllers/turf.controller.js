// src/controllers/turf.controller.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : CRUD operations for Turf listings.
//           Create / Update / Delete → owners only (protected by isOwner middleware)
//           Read (all / by id)       → public
// ─────────────────────────────────────────────────────────────────────────────

const Turf = require("../models/turf.model");

// ─────────────────────────────────────────────────────────────────────────────
// @route   POST /turf/create
// @access  Private — Owner only
// @body    { turfName, location, pricePerHour, amenities[], availableSlots[] }
// @files   images[] (handled by multer-cloudinary in routes)
// ─────────────────────────────────────────────────────────────────────────────
const createTurf = async (req, res) => {
  try {
    const { turfName, location, pricePerHour, amenities, availableSlots } = req.body;

    // ── Basic validation ──────────────────────────────────────────────────────
    if (!turfName || !location || !pricePerHour) {
      return res.status(400).json({
        success: false,
        message: "turfName, location, and pricePerHour are required.",
      });
    }

    // ── Extract Cloudinary URLs from uploaded files ───────────────────────────
    // multer-storage-cloudinary puts the URL in file.path
    const imageUrls = req.files ? req.files.map((f) => f.path) : [];

    // ── Parse amenities and slots (sent as JSON string from form-data) ─────────
    const parsedAmenities =
      typeof amenities === "string" ? JSON.parse(amenities) : amenities || [];

    const parsedSlots =
  availableSlots
    ? (typeof availableSlots === "string"
        ? JSON.parse(availableSlots)
        : availableSlots)
    : undefined;

    const turf = await Turf.create({
      ownerId: req.user._id,   // Set from JWT via auth middleware
      turfName,
      location,
      pricePerHour: Number(pricePerHour),
      amenities: parsedAmenities,
     ...(parsedSlots && { availableSlots: parsedSlots }),
      images: imageUrls,
    });

    return res.status(201).json({
      success: true,
      message: "Turf created successfully.",
      turf,
    });
  } catch (error) {
    console.error("createTurf error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /turf/all
// @access  Public
// @query   ?search=Mumbai&minPrice=500&maxPrice=2000&page=1&limit=10
// ─────────────────────────────────────────────────────────────────────────────
const getAllTurfs = async (req, res) => {
  try {
    const { search, minPrice, maxPrice, page = 1, limit = 10 } = req.query;

    // ── Build dynamic filter object ───────────────────────────────────────────
    const filter = { isActive: true };

    // Text search on turfName and location (uses the text index defined in model)
    if (search) {
      filter.$text = { $search: search };
    }

    // Price range filter
    if (minPrice || maxPrice) {
      filter.pricePerHour = {};
      if (minPrice) filter.pricePerHour.$gte = Number(minPrice);
      if (maxPrice) filter.pricePerHour.$lte = Number(maxPrice);
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [turfs, total] = await Promise.all([
      Turf.find(filter)
        .populate("ownerId", "name phone")   // Include owner's name and phone
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Turf.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
      turfs,
    });
  } catch (error) {
    console.error("getAllTurfs error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /turf/:id
// @access  Public
// ─────────────────────────────────────────────────────────────────────────────
const getTurfById = async (req, res) => {
  try {
    const turf = await Turf.findById(req.params.id).populate("ownerId", "name phone");

    if (!turf || !turf.isActive) {
      return res.status(404).json({ success: false, message: "Turf not found." });
    }

    return res.status(200).json({ success: true, turf });
  } catch (error) {
    // Mongoose CastError = invalid ObjectId format
    if (error.name === "CastError") {
      return res.status(400).json({ success: false, message: "Invalid turf ID." });
    }
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   PUT /turf/update/:id
// @access  Private — Owner only (must own this turf)
// ─────────────────────────────────────────────────────────────────────────────
const updateTurf = async (req, res) => {
  try {
    const turf = await Turf.findById(req.params.id);

    if (!turf) {
      return res.status(404).json({ success: false, message: "Turf not found." });
    }

    // Ensure the logged-in owner actually owns this turf
    if (turf.ownerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this turf.",
      });
    }

    // ── Build update object from body ─────────────────────────────────────────
    const { turfName, location, pricePerHour, amenities, availableSlots } = req.body;

    if (turfName) turf.turfName = turfName;
    if (location) turf.location = location;
    if (pricePerHour) turf.pricePerHour = Number(pricePerHour);

    if (amenities) {
      turf.amenities =
        typeof amenities === "string" ? JSON.parse(amenities) : amenities;
    }

    if (availableSlots) {
      turf.availableSlots =
        typeof availableSlots === "string"
          ? JSON.parse(availableSlots)
          : availableSlots;
    }

    // ── Append new images if uploaded ─────────────────────────────────────────
    if (req.files && req.files.length > 0) {
      const newImageUrls = req.files.map((f) => f.path);
      turf.images = [...turf.images, ...newImageUrls];
    }

    await turf.save();

    return res.status(200).json({ success: true, message: "Turf updated successfully.", turf });
  } catch (error) {
    console.error("updateTurf error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   DELETE /turf/delete/:id
// @access  Private — Owner only
// ─────────────────────────────────────────────────────────────────────────────
const deleteTurf = async (req, res) => {
  try {
    const turf = await Turf.findById(req.params.id);

    if (!turf) {
      return res.status(404).json({ success: false, message: "Turf not found." });
    }

    if (turf.ownerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this turf.",
      });
    }

    // Soft-delete: set isActive = false instead of removing from DB
    // This preserves booking history that references this turf
    turf.isActive = false;
    await turf.save();

    return res.status(200).json({ success: true, message: "Turf deleted successfully." });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @route   GET /turf/my-turfs
// @access  Private — Owner only
// ─────────────────────────────────────────────────────────────────────────────
const getMyTurfs = async (req, res) => {
  try {
    const turfs = await Turf.find({ ownerId: req.user._id }).sort({ createdAt: -1 });

    return res.status(200).json({ success: true, count: turfs.length, turfs });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

module.exports = { createTurf, getAllTurfs, getTurfById, updateTurf, deleteTurf, getMyTurfs };
