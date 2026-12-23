const mongoose = require("mongoose");

// Status flow: Pending -> Paid -> Approved -> Completed
//              any active status -> Cancelled
const ACTIVE_STATUSES = ["Pending", "Paid", "Approved"];

const bookingSchema = new mongoose.Schema(
  {
    player: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    turf: { type: mongoose.Schema.Types.ObjectId, ref: "Turf", required: true },
    // Date is stored as a simple "YYYY-MM-DD" string and slotStart as an
    // hour (6-22). That makes the double-booking check easy to explain:
    // same turf + same date + same hour = conflict.
    date: { type: String, required: true },
    slotStart: { type: Number, required: true, min: 6, max: 22 },
    slotEnd: { type: Number, required: true },
    totalPrice: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["Pending", "Paid", "Approved", "Completed", "Cancelled"],
      default: "Pending",
    },
    paymentStatus: { type: String, enum: ["unpaid", "paid"], default: "unpaid" },
    stripeSessionId: { type: String, default: null },
  },
  { timestamps: true }
);

// Database-level safety net for double booking: MongoDB itself rejects a
// second ACTIVE booking for the same turf/date/hour, even if two requests
// arrive at the same moment. Cancelled/Completed bookings are excluded by
// the partial filter, so a cancelled slot can be booked again.
bookingSchema.index(
  { turf: 1, date: 1, slotStart: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ACTIVE_STATUSES } },
    name: "no_double_booking",
  }
);

module.exports = mongoose.model("Booking", bookingSchema);
module.exports.ACTIVE_STATUSES = ACTIVE_STATUSES;
