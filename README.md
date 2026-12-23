# TurfBook BD — Server

Backend API for **TurfBook BD**, an hourly football turf booking platform for Chattogram & Dhaka. Players browse turfs, book an hourly slot, pay online (Stripe sandbox), and the turf owner approves the booking. An admin manages users, bookings and payments.

- **Live API:** https://turfbook-server-theta.vercel.app (serverless Express on Vercel, `api/index.js`)
- **Live client:** https://turfbook-client-self.vercel.app
- **Client repo:** https://github.com/NurulAlam0/turfbook-client

## Roles

| Role | Can do |
|---|---|
| `player` | Browse/search turfs, book slots, pay, cancel own bookings, see booking history |
| `owner` | CRUD own turfs, see bookings for own turfs, approve/complete paid bookings |
| `admin` | Everything + view all users, change roles, block/unblock/delete users, see all bookings & payments, stats |

## Features

- Email/password auth (bcrypt) + Google login (server verifies Google ID token, then issues our own JWT)
- JWT in an **httpOnly cookie** + role middleware (`verifyAdmin`, `requireRole`) on every private API
- Turf CRUD with server-side ownership checks; listing with server-side search, filter (area/surface/max price), sort and pagination
- Booking flow `Pending → Paid → Approved → Completed` (+ `Cancelled`), no-double-booking rule enforced in code **and** by a unique partial MongoDB index
- Stripe Checkout (sandbox): server creates the session and **verifies it with Stripe** before marking a booking Paid — the client is never trusted
- Zod validation on the server for every input
- Seed script with demo users + 8 turfs; API tests (`npm test`, in-memory MongoDB)

## Tech stack

Node.js, Express, MongoDB + Mongoose, JWT, bcryptjs, zod, Stripe, google-auth-library.

## Design decision: where the JWT is stored, and why

The JWT is stored in an **httpOnly cookie**, not in `localStorage`. JavaScript on the page cannot read an httpOnly cookie, so even if an XSS bug existed, an attacker could not steal the token. The trade-off is CORS/cookie configuration: the API allows only the exact `CLIENT_URL` origin with `credentials: true`, and in production the cookie uses `SameSite=None; Secure` because client and server are different Vercel domains. Locally it uses `SameSite=Lax`. The frontend restores the session on reload by calling `GET /api/auth/me`.

## Local run

```bash
npm install
cp .env.example .env   # fill in your values
npm run seed           # demo users + 8 turfs
npm run dev            # http://localhost:5000
npm test               # API tests (no real DB needed)
```

## Environment variables

See `.env.example`: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `STRIPE_SECRET_KEY`, `GOOGLE_CLIENT_ID`, `NODE_ENV`.

> **Payment note:** if `STRIPE_SECRET_KEY` is empty, checkout falls back to a clearly labelled **local mock page** so the flow is testable on your machine. The mock endpoint refuses to run in production or when Stripe keys exist. On the live server you **must** set real Stripe **test** keys (`sk_test_...`) so reviewers pay through Stripe sandbox (test card `4242 4242 4242 4242`).

> **Google note:** Google login works when `GOOGLE_CLIENT_ID` is set here and the same value is set as `NEXT_PUBLIC_GOOGLE_CLIENT_ID` on the client, with the client origin added to the OAuth client's authorized JavaScript origins.

## Demo logins (from seed)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@turfbook.bd` | `TurfBook@123` |
| Owner | `owner@turfbook.bd` | `TurfBook@123` |
| Player | `player@turfbook.bd` | `TurfBook@123` |

## Deploy (Vercel)

The Express app runs as a Vercel serverless function (`api/index.js` exports the app, `vercel.json` rewrites all routes to it, and the MongoDB connection is cached across invocations in `src/db.js`). Import the repo in Vercel, set all env vars above (`NODE_ENV=production`, `CLIENT_URL` = your client URL), and deploy. Seed the live DB once with `MONGODB_URI=<atlas-uri> npm run seed` from your machine, or call the one-time `POST /api/setup/seed-demo` route while the demo admin does not exist yet.

## Main API routes

`POST /api/auth/register|login|google|logout`, `GET /api/auth/me` · `GET/POST /api/turfs`, `GET/PUT/DELETE /api/turfs/:id`, `GET /api/turfs/mine` · `POST /api/bookings`, `GET /api/bookings/mine|owner|availability`, `PATCH /api/bookings/:id/status`, `DELETE /api/bookings/:id` · `POST /api/payments/checkout|verify`, `GET /api/payments` (admin) · `GET /api/admin/stats|users`, `PATCH /api/admin/users/:id/role|block`, `DELETE /api/admin/users/:id` · `GET /api/dashboard/player|owner` · `GET /api/health`
