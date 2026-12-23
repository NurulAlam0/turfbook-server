// API tests with an in-memory MongoDB, so no real database is touched.
// Run: npm test
process.env.JWT_SECRET = "test-secret";
process.env.CLIENT_URL = "http://localhost:3000";
delete process.env.STRIPE_SECRET_KEY; // mock payment path

const { test, before, after } = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongo, app, User, Turf;
let player, owner, otherOwner, admin, turf, bookingId;
const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = require("../src/app");
  User = require("../src/models/User");
  Turf = require("../src/models/Turf");
  const bcrypt = require("bcryptjs");
  await User.create({
    name: "Admin", email: "admin@test.bd", role: "admin",
    passwordHash: await bcrypt.hash("secret123", 10),
  });
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function register(email, role) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register")
    .send({ name: "Test User", email, password: "secret123", role });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return agent;
}

test("register, login and /auth/me restore the session", async () => {
  player = await register("player@test.bd", "player");
  const me = await player.get("/api/auth/me");
  assert.equal(me.status, 200);
  assert.equal(me.body.user.role, "player");

  const bad = await request(app).post("/api/auth/login")
    .send({ email: "player@test.bd", password: "wrong-password" });
  assert.equal(bad.status, 401);

  const guest = await request(app).get("/api/auth/me");
  assert.equal(guest.status, 401);
});

test("role middleware: player token gets 403 on admin API", async () => {
  const res = await player.get("/api/admin/users");
  assert.equal(res.status, 403);
  const res2 = await player.post("/api/turfs").send({});
  assert.equal(res2.status, 403);
});

test("owner creates turf; other owner cannot edit or delete it", async () => {
  owner = await register("owner@test.bd", "owner");
  otherOwner = await register("owner2@test.bd", "owner");
  const created = await owner.post("/api/turfs").send({
    name: "Test Turf Mirpur", city: "Dhaka", area: "Mirpur",
    address: "Mirpur 10, Dhaka", surface: "artificial", pricePerHour: 1000,
  });
  assert.equal(created.status, 201);
  turf = created.body.turf;

  const edit = await otherOwner.put(`/api/turfs/${turf._id}`).send({ pricePerHour: 1 });
  assert.equal(edit.status, 403);
  const del = await otherOwner.delete(`/api/turfs/${turf._id}`);
  assert.equal(del.status, 403);

  const invalid = await owner.post("/api/turfs").send({ name: "x" });
  assert.equal(invalid.status, 400); // zod server validation
});

test("listing: server-side search, filter, sort, pagination", async () => {
  await owner.post("/api/turfs").send({
    name: "Cheap Futsal Court", city: "Dhaka", area: "Uttara",
    address: "Sector 11, Uttara", surface: "futsal", pricePerHour: 500,
  });
  const search = await request(app).get("/api/turfs?search=futsal");
  assert.equal(search.body.total, 1);
  assert.equal(search.body.turfs[0].name, "Cheap Futsal Court");

  const filter = await request(app).get("/api/turfs?area=Mirpur&maxPrice=1200");
  assert.equal(filter.body.total, 1);

  const sorted = await request(app).get("/api/turfs?sort=price-asc&limit=1&page=1");
  assert.equal(sorted.body.turfs[0].pricePerHour, 500);
  assert.equal(sorted.body.totalPages, 2);
  const page2 = await request(app).get("/api/turfs?sort=price-asc&limit=1&page=2");
  assert.equal(page2.body.turfs[0].pricePerHour, 1000);
});

test("booking + double booking is rejected", async () => {
  const res = await player.post("/api/bookings")
    .send({ turfId: turf._id, date: tomorrow, slotStart: 18 });
  assert.equal(res.status, 201);
  assert.equal(res.body.booking.status, "Pending");
  assert.equal(res.body.booking.totalPrice, 1000);
  bookingId = res.body.booking._id;

  const again = await player.post("/api/bookings")
    .send({ turfId: turf._id, date: tomorrow, slotStart: 18 });
  assert.equal(again.status, 409);

  const past = await player.post("/api/bookings")
    .send({ turfId: turf._id, date: "2020-01-01", slotStart: 10 });
  assert.equal(past.status, 400);
});

test("mock payment marks Paid; wrong-role transitions blocked", async () => {
  const checkout = await player.post("/api/payments/checkout").send({ bookingId });
  assert.equal(checkout.body.provider, "mock");

  // Owner cannot approve before payment.
  const early = await owner.patch(`/api/bookings/${bookingId}/status`).send({ status: "Approved" });
  assert.equal(early.status, 403);

  const paid = await player.post("/api/payments/mock-confirm").send({ bookingId });
  assert.equal(paid.body.booking.status, "Paid");
  assert.equal(paid.body.booking.paymentStatus, "paid");

  // Player cannot approve own booking; owner can, then complete.
  const playerApprove = await player.patch(`/api/bookings/${bookingId}/status`).send({ status: "Approved" });
  assert.equal(playerApprove.status, 403);
  const approved = await owner.patch(`/api/bookings/${bookingId}/status`).send({ status: "Approved" });
  assert.equal(approved.body.booking.status, "Approved");
  const completed = await owner.patch(`/api/bookings/${bookingId}/status`).send({ status: "Completed" });
  assert.equal(completed.body.booking.status, "Completed");
});

test("cancel frees the slot; player deletes own booking only", async () => {
  const res = await player.post("/api/bookings")
    .send({ turfId: turf._id, date: tomorrow, slotStart: 20 });
  const id = res.body.booking._id;
  const cancel = await player.patch(`/api/bookings/${id}/status`).send({ status: "Cancelled" });
  assert.equal(cancel.body.booking.status, "Cancelled");

  const rebook = await player.post("/api/bookings")
    .send({ turfId: turf._id, date: tomorrow, slotStart: 20 });
  assert.equal(rebook.status, 201);

  const other = await register("player2@test.bd", "player");
  const del = await other.delete(`/api/bookings/${rebook.body.booking._id}`);
  assert.equal(del.status, 403);
});

test("admin: stats, change role, block user, all payments", async () => {
  admin = request.agent(app);
  const login = await admin.post("/api/auth/login")
    .send({ email: "admin@test.bd", password: "secret123" });
  assert.equal(login.status, 200);

  const stats = await admin.get("/api/admin/stats");
  assert.equal(stats.status, 200);
  assert.ok(stats.body.stats.users >= 4);
  assert.equal(stats.body.stats.totalRevenue, 1000);

  const users = await admin.get("/api/admin/users");
  const target = users.body.users.find((u) => u.email === "player2@test.bd");
  const role = await admin.patch(`/api/admin/users/${target._id}/role`).send({ role: "owner" });
  assert.equal(role.body.user.role, "owner");

  const blocked = await admin.patch(`/api/admin/users/${target._id}/block`).send({ isBlocked: true });
  assert.equal(blocked.body.user.isBlocked, true);
  const blockedLogin = await request(app).post("/api/auth/login")
    .send({ email: "player2@test.bd", password: "secret123" });
  assert.equal(blockedLogin.status, 403);

  const payments = await admin.get("/api/payments");
  assert.equal(payments.body.payments.length, 1);
  assert.equal(payments.body.payments[0].status, "paid");
});
