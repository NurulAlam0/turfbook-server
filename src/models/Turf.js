const mongoose = require("mongoose");

const turfSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true }, // e.g. Chattogram
    area: { type: String, required: true, trim: true }, // e.g. Pahartali
    address: { type: String, required: true, trim: true },
    surface: { type: String, enum: ["artificial", "natural", "futsal"], default: "artificial" },
    pricePerHour: { type: Number, required: true, min: 100 },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    description: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    // Ownership: only this owner (or admin) may edit/delete this turf.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Turf", turfSchema);
