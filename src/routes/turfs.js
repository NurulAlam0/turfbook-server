const express = require("express");
const Turf = require("../models/Turf");
const { verifyToken, verifyOwner } = require("../middleware/auth");
const { turfSchema, parse } = require("../utils/validation");

const router = express.Router();

// GET /api/turfs?search=&area=&surface=&maxPrice=&sort=price-asc&page=1&limit=6
// Search/filter/sort/pagination all happen on the SERVER (in MongoDB),
// so the browser only downloads one page of results.
router.get("/", async (req, res) => {
  const { search = "", area = "", surface = "", maxPrice = "", sort = "newest" } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(24, Math.max(1, parseInt(req.query.limit) || 6));

  const filter = { isActive: true };
  if (search) filter.name = { $regex: search, $options: "i" };
  if (area) filter.area = { $regex: `^${area}$`, $options: "i" };
  if (surface) filter.surface = surface;
  if (maxPrice) filter.pricePerHour = { $lte: Number(maxPrice) };

  const sortMap = {
    "price-asc": { pricePerHour: 1 },
    "price-desc": { pricePerHour: -1 },
    name: { name: 1 },
    rating: { rating: -1 },
    newest: { createdAt: -1 },
  };

  const [turfs, total] = await Promise.all([
    Turf.find(filter).sort(sortMap[sort] || sortMap.newest)
      .skip((page - 1) * limit).limit(limit).populate("owner", "name"),
    Turf.countDocuments(filter),
  ]);
  res.json({ turfs, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) });
});

// GET /api/turfs/mine — owner's own turfs (must come before /:id)
router.get("/mine", verifyToken, verifyOwner, async (req, res) => {
  const filter = req.user.role === "admin" ? {} : { owner: req.user._id };
  res.json({ turfs: await Turf.find(filter).sort({ createdAt: -1 }) });
});

// GET /api/turfs/:id (public details page)
router.get("/:id", async (req, res) => {
  const turf = await Turf.findById(req.params.id).populate("owner", "name").catch(() => null);
  if (!turf) return res.status(404).json({ message: "Turf not found" });
  res.json({ turf });
});

// POST /api/turfs — owner/admin only
router.post("/", verifyToken, verifyOwner, async (req, res) => {
  const data = parse(turfSchema, req.body, res);
  if (!data) return;
  const turf = await Turf.create({ ...data, owner: req.user._id });
  res.status(201).json({ turf });
});

// Ownership check shared by update/delete: admin can touch any turf,
// an owner only their own. This is enforced on the server, so hiding
// buttons in the UI is not the security.
function canManage(req, turf) {
  return req.user.role === "admin" || String(turf.owner) === String(req.user._id);
}

// PUT /api/turfs/:id
router.put("/:id", verifyToken, verifyOwner, async (req, res) => {
  const turf = await Turf.findById(req.params.id).catch(() => null);
  if (!turf) return res.status(404).json({ message: "Turf not found" });
  if (!canManage(req, turf)) return res.status(403).json({ message: "You can only edit your own turfs" });
  const data = parse(turfSchema.partial(), req.body, res);
  if (!data) return;
  Object.assign(turf, data);
  await turf.save();
  res.json({ turf });
});

// DELETE /api/turfs/:id
router.delete("/:id", verifyToken, verifyOwner, async (req, res) => {
  const turf = await Turf.findById(req.params.id).catch(() => null);
  if (!turf) return res.status(404).json({ message: "Turf not found" });
  if (!canManage(req, turf)) return res.status(403).json({ message: "You can only delete your own turfs" });
  await turf.deleteOne();
  res.json({ message: "Turf deleted" });
});

module.exports = router;
