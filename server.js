// server.js
// ─────────────────────────────────────────────────────────────────────────────
// PURPOSE : Application entry point.
//           1. Load environment variables (.env)
//           2. Connect to MongoDB
//           3. Start the HTTP server
//
// WHY SEPARATE FROM app.js?
//   app.js only sets up Express middleware and routes.
//   server.js handles the "infrastructure" concerns: env loading, DB connection,
//   and actually binding to a port.  This separation means you can import app.js
//   in unit/integration tests without accidentally starting a real server.
// ─────────────────────────────────────────────────────────────────────────────

// ── Step 1: Load .env variables FIRST before any other imports ────────────────
require("dotenv").config();

const app       = require("./src/app");
const connectDB = require("./src/config/db");

const PORT = process.env.PORT || 5000;

// ── Step 2: Connect to MongoDB, then start listening ─────────────────────────
//    Using async IIFE (Immediately Invoked Function Expression) so we can
//    await the DB connection before accepting HTTP traffic.
(async () => {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(`
╔══════════════════════════════════════════════════════╗
║         🏟️  Turf Booking API  — Server Running       ║
╠══════════════════════════════════════════════════════╣
║  Port        : ${PORT}                                  ║
║  Environment : ${(process.env.NODE_ENV || "development").padEnd(35)}║
║  Health      : http://localhost:${PORT}/health           ║
╚══════════════════════════════════════════════════════╝
      `);
    });

    // ── Graceful shutdown on SIGTERM (Docker / PM2 stop) ─────────────────────
    process.on("SIGTERM", () => {
      console.log("SIGTERM received. Closing HTTP server gracefully...");
      server.close(() => {
        console.log("HTTP server closed.");
        process.exit(0);
      });
    });

    // ── Graceful shutdown on SIGINT (Ctrl+C in terminal) ─────────────────────
    process.on("SIGINT", () => {
      console.log("\nSIGINT received. Shutting down...");
      server.close(() => {
        console.log("HTTP server closed.");
        process.exit(0);
      });
    });

  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
})();
