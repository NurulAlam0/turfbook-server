// Vercel serverless entry point.
// Vercel runs this file as a function and vercel.json rewrites every
// request to it. An Express app is just a (req, res) handler, so we can
// export it directly. Locally we still use src/index.js, which calls
// app.listen() like a normal server.
module.exports = require("../src/app");
