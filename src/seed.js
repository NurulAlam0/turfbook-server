require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");
const Turf = require("./models/Turf");

// Demo accounts for the reviewer (also written in the README).
// These are public demo logins for the hiring task, not real secrets.
const DEMO_PASSWORD = "TurfBook@123";
const img = (id) => `https://images.unsplash.com/${id}?w=1200&q=80`;

const TURFS = [
  { name: "Green Arena Pahartali", city: "Chattogram", area: "Pahartali", address: "Road 3, Pahartali, Chattogram", surface: "artificial", pricePerHour: 1200, rating: 4.8, description: "Floodlit 7-a-side artificial turf with changing rooms and free parking.", imageUrl: img("photo-1575361204480-aadea25e6e68") },
  { name: "Bay View Turf Agrabad", city: "Chattogram", area: "Agrabad", address: "Agrabad Access Road, Chattogram", surface: "artificial", pricePerHour: 1500, rating: 4.7, description: "Premium turf near Agrabad, ideal for office leagues after work.", imageUrl: img("photo-1529900748604-07564a03e7a6") },
  { name: "Halishahar Futsal Hub", city: "Chattogram", area: "Halishahar", address: "Block B, Halishahar, Chattogram", surface: "futsal", pricePerHour: 800, rating: 4.5, description: "Indoor futsal court, great during monsoon. Balls and bibs included.", imageUrl: img("photo-1551958219-acbc608c6377") },
  { name: "Khulshi Natural Ground", city: "Chattogram", area: "Khulshi", address: "Khulshi Hills Road, Chattogram", surface: "natural", pricePerHour: 2000, rating: 4.9, description: "Full-size natural grass ground for 11-a-side friendly matches.", imageUrl: img("photo-1459865264687-595d652de67e") },
  { name: "Mirpur Strikers Turf", city: "Dhaka", area: "Mirpur", address: "Mirpur 10, Dhaka", surface: "artificial", pricePerHour: 1300, rating: 4.6, description: "Popular evening turf in Mirpur with online slot booking.", imageUrl: img("photo-1489944440615-453fc2b6a9a9") },
  { name: "Uttara Sky Turf", city: "Dhaka", area: "Uttara", address: "Sector 11, Uttara, Dhaka", surface: "artificial", pricePerHour: 1600, rating: 4.8, description: "Rooftop turf in Uttara with city view and floodlights till midnight.", imageUrl: img("photo-1431324155629-1a6deb1dec8d") },
  { name: "Dhanmondi Futsal Court", city: "Dhaka", area: "Dhanmondi", address: "Road 27, Dhanmondi, Dhaka", surface: "futsal", pricePerHour: 1000, rating: 4.4, description: "Compact futsal court perfect for 5-a-side quick games.", imageUrl: img("photo-1517466787929-bc90951d0974") },
  { name: "Bashundhara Champions Turf", city: "Dhaka", area: "Bashundhara", address: "Block C, Bashundhara R/A, Dhaka", surface: "natural", pricePerHour: 2200, rating: 4.9, description: "Tournament-grade natural ground with gallery seating.", imageUrl: img("photo-1560272564-c83b66b1ad12") },
];

// Shared by the CLI (npm run seed) and the one-time setup route, so the
// live database can be seeded once after deploy without sharing secrets.
async function seedDemoData() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const demoUsers = [
    { name: "TurfBook Admin", email: "admin@turfbook.bd", role: "admin" },
    { name: "Demo Owner", email: "owner@turfbook.bd", role: "owner" },
    { name: "Demo Player", email: "player@turfbook.bd", role: "player" },
  ];
  const users = {};
  for (const u of demoUsers) {
    users[u.role] = await User.findOneAndUpdate(
      { email: u.email }, { ...u, passwordHash, isBlocked: false },
      { upsert: true, new: true }
    );
  }

  // Replace demo turfs so re-running seed does not duplicate them.
  await Turf.deleteMany({ owner: users.owner._id });
  await Turf.insertMany(TURFS.map((t) => ({ ...t, owner: users.owner._id })));

  return { users: demoUsers.map((u) => u.email), turfs: TURFS.length };
}

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  const result = await seedDemoData();
  console.log("Seed done. Demo logins (password for all: " + DEMO_PASSWORD + ")");
  result.users.forEach((email) => console.log(` - ${email}`));
  await mongoose.disconnect();
}

if (require.main === module) {
  seed().catch((err) => { console.error(err); process.exit(1); });
}

module.exports = { seedDemoData };
