// src/config/db.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Connect to MongoDB using Mongoose.
//           Called once at startup (server.js). If the connection fails the
//           process exits so we never silently run without a database.
// ─────────────────────────────────────────────────────────────────────────────

const mongoose = require("mongoose");

/**
 * connectDB
 * Attempts to open a Mongoose connection to the URI stored in MONGO_URI.
 * Uses async/await so the caller (server.js) can await it before listening.
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // These options silence deprecation warnings in newer Mongoose versions
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(`✅  MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌  MongoDB connection error: ${error.message}`);
    // Exit the process with failure so a process-manager (PM2 / Docker) restarts
    process.exit(1);
  }
};

module.exports = connectDB;
