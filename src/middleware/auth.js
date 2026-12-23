const jwt = require("jsonwebtoken");
const User = require("../models/User");

// verifyToken: is this request logged in at all?
// It reads the JWT from the httpOnly cookie, verifies the signature, then
// loads the fresh user from DB (so a blocked/role-changed user is caught
// immediately, not only after the token expires).
async function verifyToken(req, res, next) {
  try {
    const token = req.cookies?.token;
    if (!token) return res.status(401).json({ message: "Please log in first" });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ message: "User no longer exists" });
    if (user.isBlocked) return res.status(403).json({ message: "Your account is blocked" });

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

// requireRole: is this logged-in user allowed here?
// A player with a perfectly valid token still gets 403 on admin APIs.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: `Only ${roles.join(" / ")} can do this` });
    }
    next();
  };
}

const verifyAdmin = requireRole("admin");
const verifyOwner = requireRole("owner", "admin");

module.exports = { verifyToken, requireRole, verifyAdmin, verifyOwner };
