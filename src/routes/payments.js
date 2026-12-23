const express = require("express");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const { verifyToken, requireRole } = require("../middleware/auth");

const router = express.Router();

// Stripe is optional locally: without STRIPE_SECRET_KEY we use a clearly
// labelled MOCK checkout so the whole flow is testable. On the live server
// real Stripe test keys must be set (see README) — mock never fakes a
// real payment, it only simulates the sandbox step on your own machine.
function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return require("stripe")(process.env.STRIPE_SECRET_KEY);
}

// Mark booking+payment as paid. Called ONLY after server-side verification
// (Stripe session retrieve, or the local mock confirm). The client saying
// "I paid" is never enough.
async function markPaid(booking, provider, sessionId) {
  booking.status = "Paid";
  booking.paymentStatus = "paid";
  booking.stripeSessionId = sessionId;
  await booking.save();
  await Payment.findOneAndUpdate(
    { booking: booking._id },
    { player: booking.player, amount: booking.totalPrice, provider, sessionId, status: "paid" },
    { upsert: true, new: true }
  );
  return booking;
}

// POST /api/payments/checkout { bookingId } -> { url }
router.post("/checkout", verifyToken, async (req, res) => {
  const booking = await Booking.findById(req.body.bookingId).populate("turf", "name").catch(() => null);
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  if (String(booking.player) !== String(req.user._id)) {
    return res.status(403).json({ message: "This is not your booking" });
  }
  if (booking.status !== "Pending") return res.status(400).json({ message: "Only Pending bookings can be paid" });

  const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
  const stripe = getStripe();

  if (!stripe) {
    // Local mock checkout page on the client.
    return res.json({ url: `${clientUrl}/payment/mock?bookingId=${booking._id}`, provider: "mock" });
  }

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [{
      price_data: {
        currency: "bdt",
        product_data: { name: `${booking.turf.name} — ${booking.date} ${booking.slotStart}:00` },
        unit_amount: booking.totalPrice * 100, // Stripe counts in poisha/cents
      },
      quantity: 1,
    }],
    metadata: { bookingId: String(booking._id) },
    success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl}/payment/cancel`,
  });
  await Payment.findOneAndUpdate(
    { booking: booking._id },
    { player: booking.player, amount: booking.totalPrice, provider: "stripe", sessionId: session.id, status: "pending" },
    { upsert: true }
  );
  res.json({ url: session.url, provider: "stripe" });
});

// POST /api/payments/verify { sessionId }
// Server asks Stripe directly: "was this session really paid?"
router.post("/verify", verifyToken, async (req, res) => {
  const stripe = getStripe();
  if (!stripe) return res.status(501).json({ message: "Stripe is not configured on this server" });
  const session = await stripe.checkout.sessions.retrieve(req.body.sessionId);
  if (session.payment_status !== "paid") {
    return res.status(400).json({ message: "Payment not completed" });
  }
  const booking = await Booking.findById(session.metadata.bookingId);
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  if (String(booking.player) !== String(req.user._id)) return res.status(403).json({ message: "Not your booking" });
  if (booking.status === "Pending") await markPaid(booking, "stripe", session.id);
  res.json({ booking });
});

// POST /api/payments/mock-confirm { bookingId }
// LOCAL DEV ONLY. Refuses to run when Stripe keys exist or in production,
// so it can never be used to fake a live payment.
router.post("/mock-confirm", verifyToken, async (req, res) => {
  if (process.env.STRIPE_SECRET_KEY || process.env.NODE_ENV === "production") {
    return res.status(403).json({ message: "Mock payment is disabled here. Use Stripe checkout." });
  }
  const booking = await Booking.findById(req.body.bookingId).catch(() => null);
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  if (String(booking.player) !== String(req.user._id)) return res.status(403).json({ message: "Not your booking" });
  if (booking.status !== "Pending") return res.status(400).json({ message: "Booking is not Pending" });
  await markPaid(booking, "mock", `mock_${booking._id}`);
  res.json({ booking });
});

// GET /api/payments — admin sees all payments
router.get("/", verifyToken, requireRole("admin"), async (req, res) => {
  const payments = await Payment.find()
    .populate("player", "name email")
    .populate({ path: "booking", populate: { path: "turf", select: "name area" } })
    .sort({ createdAt: -1 });
  res.json({ payments });
});

module.exports = router;
module.exports.markPaid = markPaid;
