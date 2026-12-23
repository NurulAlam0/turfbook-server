const express = require("express");
const Turf = require("../models/Turf");
const Booking = require("../models/Booking");
const { verifyToken, requireRole } = require("../middleware/auth");

const router = express.Router();

// GET /api/dashboard/player — my counts for the player dashboard
router.get("/player", verifyToken, async (req, res) => {
  const mine = { player: req.user._id };
  const [total, paid, upcoming, spent] = await Promise.all([
    Booking.countDocuments(mine),
    Booking.countDocuments({ ...mine, paymentStatus: "paid" }),
    Booking.countDocuments({ ...mine, status: { $in: ["Paid", "Approved"] } }),
    Booking.find({ ...mine, paymentStatus: "paid" }).select("totalPrice"),
  ]);
  res.json({ stats: { total, paid, upcoming, totalSpent: spent.reduce((s, b) => s + b.totalPrice, 0) } });
});

// GET /api/dashboard/owner — my turfs, their bookings, revenue
router.get("/owner", verifyToken, requireRole("owner", "admin"), async (req, res) => {
  const myTurfs = req.user.role === "admin" ? await Turf.find().select("_id") : await Turf.find({ owner: req.user._id }).select("_id");
  const turfIds = myTurfs.map((t) => t._id);
  const [bookings, pendingApproval, paidBookings] = await Promise.all([
    Booking.countDocuments({ turf: { $in: turfIds } }),
    Booking.countDocuments({ turf: { $in: turfIds }, status: "Paid" }),
    Booking.find({ turf: { $in: turfIds }, paymentStatus: "paid" }).select("totalPrice"),
  ]);
  res.json({
    stats: {
      turfs: turfIds.length, bookings, pendingApproval,
      revenue: paidBookings.reduce((s, b) => s + b.totalPrice, 0),
    },
  });
});

module.exports = router;
