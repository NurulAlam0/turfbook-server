const express = require("express");
const User = require("../models/User");
const Turf = require("../models/Turf");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const { verifyToken, verifyAdmin } = require("../middleware/auth");

const router = express.Router();
// Every route in this file needs a logged-in admin. A player token gets 403.
router.use(verifyToken, verifyAdmin);

// GET /api/admin/stats — dashboard overview numbers + bookings by status
router.get("/stats", async (req, res) => {
  const [users, turfs, bookings, payments, byStatus] = await Promise.all([
    User.countDocuments(),
    Turf.countDocuments(),
    Booking.countDocuments(),
    Payment.find({ status: "paid" }).select("amount"),
    Booking.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  res.json({
    stats: {
      users, turfs, bookings,
      totalRevenue: payments.reduce((sum, p) => sum + p.amount, 0),
      bookingsByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    },
  });
});

// GET /api/admin/users
router.get("/users", async (req, res) => {
  const users = await User.find().select("-passwordHash").sort({ createdAt: -1 });
  res.json({ users });
});

// PATCH /api/admin/users/:id/role { role }
router.patch("/users/:id/role", async (req, res) => {
  const { role } = req.body;
  if (!["player", "owner", "admin"].includes(role)) return res.status(400).json({ message: "Invalid role" });
  if (String(req.user._id) === req.params.id) return res.status(400).json({ message: "You cannot change your own role" });
  const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select("-passwordHash");
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json({ user });
});

// PATCH /api/admin/users/:id/block { isBlocked }
router.patch("/users/:id/block", async (req, res) => {
  if (String(req.user._id) === req.params.id) return res.status(400).json({ message: "You cannot block yourself" });
  const user = await User.findByIdAndUpdate(
    req.params.id, { isBlocked: Boolean(req.body.isBlocked) }, { new: true }
  ).select("-passwordHash");
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json({ user });
});

// DELETE /api/admin/users/:id
router.delete("/users/:id", async (req, res) => {
  if (String(req.user._id) === req.params.id) return res.status(400).json({ message: "You cannot delete yourself" });
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json({ message: "User deleted" });
});

module.exports = router;
