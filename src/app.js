require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const connectDB = require("./db");

const app = express();

// CORS: only our own client may call the API WITH cookies.
// credentials:true + a specific origin (never "*") is required for
// httpOnly cookie auth across domains.
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

app.get("/", (req, res) => res.json({ message: "TurfBook BD API is running" }));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// On Vercel there is no long-running server to connect at boot, so each
// API request first makes sure MongoDB is connected (cached, see db.js).
// Locally src/index.js already connected, so this returns immediately.
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error(err.message);
    res.status(503).json({ message: "Database connection failed" });
  }
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/turfs", require("./routes/turfs"));
app.use("/api/bookings", require("./routes/bookings"));
app.use("/api/payments", require("./routes/payments"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/dashboard", require("./routes/dashboard"));
app.use("/api/setup", require("./routes/setup"));

// Central error handler: async route errors land here instead of crashing.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Something went wrong on the server" });
});

module.exports = app;
