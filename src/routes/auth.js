const express = require("express");
const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { verifyToken } = require("../middleware/auth");
const { issueToken, cookieOptions } = require("../utils/token");
const { registerSchema, loginSchema, parse } = require("../utils/validation");

const router = express.Router();

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const data = parse(registerSchema, req.body, res);
  if (!data) return;
  const exists = await User.findOne({ email: data.email.toLowerCase() });
  if (exists) return res.status(409).json({ message: "Email already registered" });

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await User.create({ ...data, email: data.email.toLowerCase(), passwordHash });
  issueToken(res, user);
  res.status(201).json({ user: user.toPublic() });
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const data = parse(loginSchema, req.body, res);
  if (!data) return;
  const user = await User.findOne({ email: data.email.toLowerCase() });
  // Same message for "no user" and "wrong password" so attackers cannot
  // guess which emails are registered.
  if (!user || !user.passwordHash) return res.status(401).json({ message: "Invalid email or password" });
  const ok = await bcrypt.compare(data.password, user.passwordHash);
  if (!ok) return res.status(401).json({ message: "Invalid email or password" });
  if (user.isBlocked) return res.status(403).json({ message: "Your account is blocked" });

  issueToken(res, user);
  res.json({ user: user.toPublic() });
});

// POST /api/auth/google  { credential }
// The frontend gets a Google ID token; WE verify it with Google here,
// then issue our own JWT cookie, so the rest of the app has one auth system.
router.post("/google", async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(501).json({ message: "Google login is not configured on the server yet" });
  }
  try {
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: req.body.credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    let user = await User.findOne({ email: payload.email.toLowerCase() });
    if (!user) {
      user = await User.create({
        name: payload.name || "TurfBook User",
        email: payload.email.toLowerCase(),
        googleId: payload.sub,
        avatar: payload.picture || "",
        role: "player",
      });
    }
    if (user.isBlocked) return res.status(403).json({ message: "Your account is blocked" });
    issueToken(res, user);
    res.json({ user: user.toPublic() });
  } catch {
    res.status(401).json({ message: "Google login failed" });
  }
});

// GET /api/auth/me — frontend calls this on page load/reload to restore
// the session from the httpOnly cookie. This is why reloading a private
// route on the live site keeps you logged in.
router.get("/me", verifyToken, (req, res) => res.json({ user: req.user.toPublic() }));

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  res.clearCookie("token", { ...cookieOptions(), maxAge: undefined });
  res.json({ message: "Logged out" });
});

module.exports = router;
