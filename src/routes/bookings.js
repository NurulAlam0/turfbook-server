const express = require("express");
const Booking = require("../models/Booking");
const Turf = require("../models/Turf");
const { verifyToken, requireRole } = require("../middleware/auth");
const { bookingSchema, parse } = require("../utils/validation");

const router = express.Router();
const ACTIVE = Booking.ACTIVE_STATUSES;

// GET /api/bookings/availability?turfId=&date=  -> booked hours for that day
router.get("/availability", async (req, res) => {
  const { turfId, date } = req.query;
  if (!turfId || !date) return res.status(400).json({ message: "turfId and date are required" });
  const bookings = await Booking.find({ turf: turfId, date, status: { $in: ACTIVE } }).select("slotStart");
  res.json({ bookedSlots: bookings.map((b) => b.slotStart) });
});

// POST /api/bookings — player creates a Pending booking
router.post("/", verifyToken, requireRole("player", "admin"), async (req, res) => {
  const data = parse(bookingSchema, req.body, res);
  if (!data) return;

  // Business rule 1: you cannot book a past date.
  const today = new Date().toISOString().slice(0, 10);
  if (data.date < today) return res.status(400).json({ message: "You cannot book a past date" });

  const turf = await Turf.findById(data.turfId).catch(() => null);
  if (!turf || !turf.isActive) return res.status(404).json({ message: "Turf not found" });

  // Business rule 2 (no double booking), layer 1: friendly check in code.
  const clash = await Booking.findOne({
    turf: turf._id, date: data.date, slotStart: data.slotStart, status: { $in: ACTIVE },
  });
  if (clash) return res.status(409).json({ message: "This slot is already booked. Pick another hour." });

  try {
    // Price comes from the DB turf, never from the client.
    const booking = await Booking.create({
      player: req.user._id,
      turf: turf._id,
      date: data.date,
      slotStart: data.slotStart,
      slotEnd: data.slotStart + 1,
      totalPrice: turf.pricePerHour,
    });
    res.status(201).json({ booking });
  } catch (err) {
    // Layer 2: the unique partial index in Booking.js catches the race
    // where two players click "book" at the exact same moment.
    if (err.code === 11000) return res.status(409).json({ message: "This slot was just booked by someone else." });
    throw err;
  }
});

// GET /api/bookings/mine — player's booking history with payment status
router.get("/mine", verifyToken, async (req, res) => {
  const bookings = await Booking.find({ player: req.user._id })
    .populate("turf", "name area city imageUrl").sort({ createdAt: -1 });
  res.json({ bookings });
});

// GET /api/bookings/owner — bookings for turfs this owner owns
router.get("/owner", verifyToken, requireRole("owner", "admin"), async (req, res) => {
  const myTurfs = req.user.role === "admin"
    ? await Turf.find().select("_id")
    : await Turf.find({ owner: req.user._id }).select("_id");
  const bookings = await Booking.find({ turf: { $in: myTurfs.map((t) => t._id) } })
    .populate("turf", "name area").populate("player", "name email").sort({ createdAt: -1 });
  res.json({ bookings });
});

// GET /api/bookings — admin sees everything
router.get("/", verifyToken, requireRole("admin"), async (req, res) => {
  const bookings = await Booking.find()
    .populate("turf", "name area").populate("player", "name email").sort({ createdAt: -1 });
  res.json({ bookings });
});

// PATCH /api/bookings/:id/status { status: "Approved" | "Completed" | "Cancelled" }
// Who may do what:
//  - owner/admin: Paid -> Approved -> Completed (only for own turfs)
//  - player: cancel own booking while Pending/Paid
//  - admin: cancel anything active
router.patch("/:id/status", verifyToken, async (req, res) => {
  const { status } = req.body;
  const booking = await Booking.findById(req.params.id).populate("turf", "owner").catch(() => null);
  if (!booking) return res.status(404).json({ message: "Booking not found" });

  const isAdmin = req.user.role === "admin";
  const isOwningOwner = req.user.role === "owner" && String(booking.turf.owner) === String(req.user._id);
  const isBookingPlayer = String(booking.player) === String(req.user._id);

  const allowed = {
    Approved: (isAdmin || isOwningOwner) && booking.status === "Paid",
    Completed: (isAdmin || isOwningOwner) && booking.status === "Approved",
    Cancelled:
      (isAdmin && ACTIVE.includes(booking.status)) ||
      (isBookingPlayer && ["Pending", "Paid"].includes(booking.status)),
  };
  if (!allowed[status]) {
    return res.status(403).json({
      message: `Cannot move this booking from ${booking.status} to ${status} with your role`,
    });
  }
  booking.status = status;
  await booking.save();
  res.json({ booking });
});

// DELETE /api/bookings/:id — player deletes own Cancelled/Pending booking
router.delete("/:id", verifyToken, async (req, res) => {
  const booking = await Booking.findById(req.params.id).catch(() => null);
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  const isOwnerOfBooking = String(booking.player) === String(req.user._id);
  if (!isOwnerOfBooking && req.user.role !== "admin") {
    return res.status(403).json({ message: "You can only delete your own bookings" });
  }
  if (!["Pending", "Cancelled"].includes(booking.status) && req.user.role !== "admin") {
    return res.status(400).json({ message: "Only Pending or Cancelled bookings can be deleted" });
  }
  await booking.deleteOne();
  res.json({ message: "Booking deleted" });
});

module.exports = router;
