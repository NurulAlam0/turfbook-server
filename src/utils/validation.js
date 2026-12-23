const { z } = require("zod");

// Server-side validation with zod. Client validation is for UX only;
// the server must never trust what the browser sends.
const registerSchema = z.object({
  name: z.string().min(2, "Name is too short"),
  email: z.string().email("Valid email required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  // Self-registration can only be player or owner. Admin is created by seed.
  role: z.enum(["player", "owner"]).default("player"),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const turfSchema = z.object({
  name: z.string().min(3),
  city: z.string().min(2),
  area: z.string().min(2),
  address: z.string().min(5),
  surface: z.enum(["artificial", "natural", "futsal"]).default("artificial"),
  pricePerHour: z.number().min(100).max(20000),
  rating: z.number().min(0).max(5).optional(),
  description: z.string().max(1000).optional().default(""),
  imageUrl: z.string().url().optional().or(z.literal("")).default(""),
});

const bookingSchema = z.object({
  turfId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  slotStart: z.number().int().min(6).max(22),
});

// Helper: parse or reply 400 with the first clear error message.
function parse(schema, body, res) {
  const result = schema.safeParse(body);
  if (!result.success) {
    res.status(400).json({ message: result.error.issues[0].message });
    return null;
  }
  return result.data;
}

module.exports = { registerSchema, loginSchema, turfSchema, bookingSchema, parse };
