const jwt = require("jsonwebtoken");

// The JWT lives in an httpOnly cookie: JavaScript on the page cannot read
// it, which protects it from XSS token theft. In production the client and
// server are on different domains, so the cookie needs SameSite=None +
// Secure; locally (same site, http) SameSite=Lax works.
function cookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: "/",
  };
}

function issueToken(res, user) {
  const token = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
  res.cookie("token", token, cookieOptions());
  return token;
}

module.exports = { issueToken, cookieOptions };
