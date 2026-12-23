require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");

// Render/hosts give us PORT; locally we use 5000.
const PORT = process.env.PORT || 5000;

async function start() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in .env");
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing in .env");
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected to MongoDB");
  app.listen(PORT, () => console.log(`TurfBook server running on port ${PORT}`));
}

start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
