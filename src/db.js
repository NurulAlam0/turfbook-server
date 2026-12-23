const mongoose = require("mongoose");

// Serverless hosts (Vercel) reuse a warm function instance between
// requests, so we cache the connection promise instead of connecting
// again on every request. Locally, src/index.js connects once at boot.
let connectionPromise = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing in environment variables");
    }
    connectionPromise = mongoose
      .connect(process.env.MONGODB_URI)
      .catch((err) => {
        connectionPromise = null; // allow the next request to retry
        throw err;
      });
  }
  await connectionPromise;
  return mongoose.connection;
}

module.exports = connectDB;
