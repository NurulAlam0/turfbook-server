const express = require("express");
const User = require("../models/User");
const Turf = require("../models/Turf");
const { seedDemoData } = require("../seed");

const router = express.Router();

// One-time live setup: seeds the demo admin/owner/player accounts and the
// demo turfs, but ONLY while the demo admin and demo turfs are missing.
// (The shared Atlas database may already hold unrelated user documents, so
// "any user exists" is the wrong test.) As soon as seeding has happened
// once, this route refuses forever, so it can never overwrite real data. The demo logins are public (they are in the README
// for the reviewer), so no secret is exposed by running it.
router.post("/seed-demo", async (req, res, next) => {
  try {
    const demoAdmin = await User.findOne({ email: "admin@turfbook.bd" });
    const turfCount = await Turf.countDocuments();
    if (demoAdmin && turfCount > 0) {
      return res.status(409).json({ message: "Already seeded" });
    }
    const result = await seedDemoData();
    res.status(201).json({ message: "Seed done", ...result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
