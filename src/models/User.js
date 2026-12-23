const mongoose = require("mongoose");

// One user = one role. The role decides which APIs and dashboard they can use.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Google users have no password, so this is optional.
    passwordHash: { type: String, default: null },
    googleId: { type: String, default: null },
    avatar: { type: String, default: "" },
    role: { type: String, enum: ["player", "owner", "admin"], default: "player" },
    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Never send the password hash to the frontend.
userSchema.methods.toPublic = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    avatar: this.avatar,
    role: this.role,
    isBlocked: this.isBlocked,
  };
};

module.exports = mongoose.model("User", userSchema);
