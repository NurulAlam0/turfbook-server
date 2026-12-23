const express = require("express");
const User = require("../models/User");
const { seedDemoData } = require("../seed");

const router = express.Router();

// One-time live setup: seeds the demo admin/owner/player accounts and the
// demo turfs, but ONLY while the database has no users at all. As soon as
// seeding has happened once, this route refuses forever, so it can never
// overwrite real data. The demo logins are public (they are in the README
// for the reviewer), so no secret is exposed by running it.
router.post("/seed-demo", async (req, res, next) => {
  try {
    const existingUsers = await User.countDocuments();
    if (existingUsers > 0) {
      return res.status(409).json({ message: "Already seeded" });
    }
    const result = await seedDemoData();
    res.status(201).json({ message: "Seed done", ...result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
