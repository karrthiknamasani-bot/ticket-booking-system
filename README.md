# CineTicket — High-Concurrency Ticket Booking System

CineTicket is an enterprise-grade, high-concurrency event ticketing and seat reservation platform engineered for cinema halls and live performance venues. Built with TypeScript, Node.js, Express, PostgreSQL, React 19, and Vite, CineTicket guarantees strictly serialized seat reservations, deterministic FIFO waitlist cascades, real-time seat availability updates over WebSockets, and transactional email notifications with dynamic QR tickets.

---

## 🌐 Hosted Application

**Live Application:**  
[https://ticket-booking-system-frontend-sage.vercel.app](https://ticket-booking-system-frontend-sage.vercel.app)

**Backend API Service:**  
[https://cineticket-backend.onrender.com](https://cineticket-backend.onrender.com)

**Health Check Endpoint:**  
[https://cineticket-backend.onrender.com/healthz](https://cineticket-backend.onrender.com/healthz) `{"status":"ok"}`

---

## 🔑 Demo Credentials

### Admin
- **Email:** `admin.demo@cineticket.com`
- **Password:** `CineTicket@Admin2026`

### Organiser
- **Email:** `organiser.demo@cineticket.com`
- **Password:** `CineTicket@Org2026`

### Customer
- **Login with your Gmail**
- If you do not have an account, use the Customer Registration option and register with your own Gmail address.

---

## 📋 Table of Contents

- [Hosted Application](#-hosted-application)
- [Demo Credentials](#-demo-credentials)
- [Project Overview](#-project-overview)
- [Key Features](#-key-features)
- [Technology Stack](#-technology-stack)
- [System Architecture](#-system-architecture)
- [Project Structure](#-project-structure)
- [System Design Document](#-system-design-document)
- [Local Setup & Development](#-local-setup--development)
- [Environment Variables](#-environment-variables)
- [Database Schema & Migrations](#-database-schema--migrations)
- [Seat Map Data Model](#-seat-map-data-model)
- [Seat Hold & TTL Management](#-seat-hold--ttl-management)
- [Concurrency Protection & Anti-Collision](#-concurrency-protection--anti-collision)
- [Real-Time Seat Synchronization](#-real-time-seat-synchronization)
- [Fair Waitlist & Time-Limited Offers](#-fair-waitlist--time-limited-offers)
- [QR Code Generation & Transactional Emails](#-qr-code-generation--transactional-emails)
- [API Reference Documentation](#-api-reference-documentation)
- [Authentication & Role-Based Access Control](#-authentication--role-based-access-control)
- [Payment Integration](#-payment-integration)
- [Security & Compliance](#-security--compliance)
- [Automated Testing & Verification](#-automated-testing--verification)
- [Concurrency & Seat Reservation Flow](#-concurrency--seat-reservation-flow)
- [Supporting Documentation](#-supporting-documentation)

---

## 🎯 Project Overview

In high-demand ticketing scenarios (e.g., blockbuster movie premieres or concert flash sales), systems face intense concurrent access where hundreds of users attempt to purchase the same high-tier seats simultaneously. Naive reservation architectures suffer from:
1. **Double Booking / Overbooking:** Race conditions during checkout leading to customer conflicts.
2. **Permanent Seat Blocking:** Users abandoning checkout carts while holding exclusive seat locks.
3. **Unfair Waitlist Allocation:** Inefficient re-allocation of cancelled tickets favoring opportunistic snipers over queued users.

**CineTicket solves these challenges through:**
- **Pessimistic Concurrency Control:** Strict deterministic ascending row locks (`SELECT ... FOR UPDATE ORDER BY id ASC`) in PostgreSQL, preventing deadlocks and double holds.
- **Automated Hold Expiry (TTL):** Time-to-Live worker schedules releasing expired temporary holds and broadcasting immediate WebSocket updates.
- **Fair FIFO Waitlist Engine:** Automatic background seat assignment when bookings are cancelled or holds expire, giving queue leaders exclusive 10-minute booking offers.
- **Transactional Outbox Email Delivery:** At-least-once transactional email processing using Brevo and cryptographic QR code generation for digital entry passes.

---

## 🚀 Key Features

### 👤 Customer Experience
- **Authentication & Self-Service:** Registration, login, and secure token-based password reset via email.
- **Event & Show Discovery:** Browse published movies and concerts, inspect showtimes, venues, and seat pricing.
- **Interactive Visual Seat Map:** Real-time seat statuses (`AVAILABLE`, `HELD`, `BOOKED`) colour-coded by category (VIP, Premium, Standard).
- **Time-Limited Holds:** 10-minute temporary reservation window with live countdown timers.
- **Checkout & Payment:** Integrated Razorpay checkout modal with idempotency keys for replay protection.
- **Ticket Viewer & Entry QR:** Instant digital ticket view with animated QR code and booking reference.
- **Booking Management:** View booking history, resend confirmation emails, and cancel active bookings with instant seat release.
- **Waitlist Queueing & Claiming:** Join waitlists for sold-out seat categories with specific ticket quantities; receive and accept exclusive time-limited offers directly on the `/bookings` dashboard.

### 🏢 Organiser Workspace
- **Event Lifecycle Management:** Create, update, publish, and archive movies/concerts with title, type, and description.
- **Show Scheduling:** Schedule shows across existing venues with configurable start times, end times, and booking cutoff deadlines.
- **Multi-Tier Pricing:** Define custom pricing (in INR minor units) per show and seat category.
- **Real-Time Analytics:** Access live revenue metrics, occupancy percentages, and booking breakdowns.

### 🛠️ Admin Workspace
- **Venue Management:** Create, view, update, and manage multi-screen theatres and concert halls.
- **Interactive Seat Layout Builder:** Configure rows, columns, seat categories, and physical layouts with validation protecting published shows.
- **Administrative Metrics:** Platform-wide metrics on venues, active shows, and total reservations.

### ⚙️ System & Infrastructure
- **JWT & Role-Based Access Control (RBAC):** Strict middleware enforcement for `CUSTOMER`, `ORGANISER`, and `ADMIN` roles.
- **Real-Time WebSocket Sync:** Socket.IO room-based broadcasting (`show:<showId>`) for instant seat status transitions.
- **Background Scheduler:** Autonomous worker loops processing hold expiries, FIFO waitlist matches, and transactional email queues.

---

## 💻 Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router v7 |
| **Backend** | Node.js (v20+), Express.js (v5), TypeScript (`tsc` / `tsx`) |
| **Database** | PostgreSQL 17 (Supabase / Neon / Local PG), raw connection pooling via `pg` |
| **Real-Time Communication** | Socket.IO (Server & Client) |
| **Authentication & Security** | JWT (`jsonwebtoken`), Bcrypt (`bcrypt`), SHA-256 token hashing |
| **Payments** | Razorpay Node SDK (Sandbox / Test Mode) |
| **Transactional Email** | Brevo API (formerly Sendinblue) via transactional REST dispatch |
| **QR Code Engine** | `qrcode` (SVG/Data-URI backend generator), `qrcode.react` (frontend) |
| **Testing** | Node Test Runner, Supertest, Vitest, Testing Library React |
| **Hosting & CI/CD** | Vercel (Frontend SPA), Render (Backend Node API & Workers) |

---

## 🏛️ System Architecture

```text
                               +------------------------------------------+
                               |              Customer Client             |
                               |    (React 19 SPA hosted on Vercel)       |
                               +--------------------+---------------------+
                                                    |
                                    HTTPS REST / WSS (Socket.IO)
                                                    |
                                                    v
+---------------------------------------------------------------------------------------------------+
|                                  Render Node.js / Express Backend                                 |
|                                                                                                   |
|   +-----------------------+   +------------------------+   +----------------------------------+   |
|   |   Express REST API    |   |    Socket.IO Server    |   |     Worker Scheduler (5s loop)   |   |
|   |  - Auth & RBAC (JWT)  |   |  - Room: show:<showId> |   |  - HoldExpiryWorker              |   |
|   |  - Holds & Bookings   |   |  - Broadcasts:         |   |  - WaitlistWorker                |   |
|   |  - Venues & Shows     |   |    'seat_update'       |   |  - EmailWorker                   |   |
|   +-----------+-----------+   +-----------+------------+   +----------------+-----------------+   |
+---------------|---------------------------|---------------------------------|---------------------+
                |                           |                                 |
                v                           v                                 v
+---------------------------------------------------------------------------------------------------+
|                                   PostgreSQL 17 Database Engine                                   |
|                                                                                                   |
|  - Users & Roles              - Venues & VenueSeats           - Shows & ShowSeats                 |
|  - Holds & HoldSeats          - Bookings & BookingItems       - Waitlists & WaitlistOffers        |
|  - PasswordResetTokens        - Outbox_Emails                 - Structural Immutability Triggers  |
+---------------------------------------------------------------------------------------------------+
       |                                                                          |
       v                                                                          v
+-----------------------------+                                    +-----------------------------+
|    Razorpay Payment Gateway |                                    |    Brevo Email Delivery API |
|   - Order creation & verify |                                    |   - Booking confirmations   |
|   - Test mode sandbox       |                                    |   - Waitlist seat offers    |
+-----------------------------+                                    +-----------------------------+
```

### Layer Responsibilities
1. **Frontend (Vercel):** Manages user authentication state, renders dynamic SVG seat maps, listens for live WebSocket seat updates, and triggers hold creation and payment workflows.
2. **Backend API (Render):** Validates all client requests, enforces RBAC, orchestrates atomic database transactions with row-level locks, and manages real-time socket rooms.
3. **PostgreSQL Database:** Enforces relational integrity, unique constraints, composite foreign keys, and guarantees ACID concurrency guarantees through pessimistic locking.
4. **Worker Scheduler:** Runs autonomous polling cycles every 5 seconds to expire old holds, evaluate waitlist queues, and dispatch queued transactional outbox emails.

---

## 📁 Project Structure

```text
ticket-booking-system/
├── .env.example                     # Root environment configuration template
├── package.json                     # Workspace root configuration (workspaces: backend, frontend)
├── architecture.md                  # Comprehensive platform architecture and component design
├── system-design.md                 # Dedicated system design write-up (holds, TTL, concurrency, waitlists)
├── database-design.md               # Relational database architecture & schema reference
├── demo-credentials.txt             # Evaluator demo credentials reference
├── backend/
│   ├── .env.example                 # Backend environment variables reference
│   ├── package.json                 # Backend dependencies & execution scripts
│   ├── tsconfig.json                # TypeScript configuration
│   ├── migrations/                  # Version-controlled raw SQL migrations
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_add_event_description_poster.sql
│   │   ├── 003_add_waitlist_quantity.sql
│   │   ├── 004_add_password_reset_tokens.sql
│   │   └── 005_remove_poster_url.sql
│   ├── scripts/                     # Utility scripts
│   │   ├── cleanupDemoData.ts
│   │   ├── seedDemoData.ts
│   │   └── runAllTests.ts
│   ├── src/
│   │   ├── server.ts                # Server entry point & HTTP listener
│   │   ├── app.ts                   # Express application setup, routes & middleware
│   │   ├── config/                  # Environment & app configuration
│   │   ├── controllers/             # Request handlers for auth, venues, events, bookings, waitlists
│   │   ├── db/                      # PostgreSQL Pool connection initialization
│   │   ├── lib/                     # JWT, security hashing, socket broadcaster & QR utilities
│   │   ├── middleware/              # Auth verification, RBAC guards & error handlers
│   │   ├── repositories/            # Transactional database interaction layer
│   │   ├── routes/                  # Modular Express router declarations
│   │   ├── services/                # Brevo email & Razorpay payment integration services
│   │   ├── types/                   # TypeScript interfaces and domain types
│   │   └── workers/                 # Hold expiry, waitlist matching & outbox email workers
│   └── tests/                       # Automated backend test suites
└── frontend/
    ├── package.json                 # Frontend dependencies & Vite scripts
    ├── vite.config.ts               # Vite bundler & proxy configuration
    ├── index.html                   # HTML entry point
    ├── src/
    │   ├── main.tsx                 # React DOM root mounting
    │   ├── App.tsx                  # Root component & notification providers
    │   ├── api/                     # Typed API client functions (customer, organiser, admin)
    │   ├── auth/                    # AuthContext, AuthProvider & ProtectedRoute
    │   ├── components/              # Reusable UI, Navbar, SeatMap, LayoutBuilder components
    │   ├── pages/                   # Views for Customer, Organiser, and Admin portals
    │   ├── routes/                  # AppRoutes declarative routing definitions
    │   ├── types/                   # Frontend shared interfaces
    │   └── tests/                   # Vitest component & workflow test suites
```

---

## 📑 Architecture & System Design Documentation

- **[architecture.md](architecture.md):** Comprehensive platform architecture, module breakdown, and engineering specifications.
- **[system-design.md](system-design.md):** Dedicated Deliverable #4 write-up covering seat holds, 10-minute TTL, PostgreSQL concurrency locking, real-time WebSockets, and the FIFO waitlist engine.
- **[database-design.md](database-design.md):** Relational schema diagrams, constraints, table structures, and entity-relationship models.

---

## ⚡ Local Setup & Development

### Prerequisites
- **Node.js:** v20.x or higher
- **npm:** v10.x or higher
- **PostgreSQL:** v14.x or higher (local or cloud PostgreSQL connection string)

### 1. Clone Repository
```bash
git clone https://github.com/karrthiknamasani-bot/ticket-booking-system.git
cd ticket-booking-system
```

### 2. Install Dependencies
Install dependencies for all workspaces from the project root:
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` into `backend/.env`:
```bash
cp .env.example backend/.env
```
Update `DATABASE_URL` and `JWT_SECRET` with your local database credentials and secret keys.

### 4. Apply Database Migrations
Apply the SQL migration files sequentially located in `backend/migrations/` to your PostgreSQL database using `psql` or your preferred SQL management tool:
```bash
psql $DATABASE_URL -f backend/migrations/001_initial_schema.sql
psql $DATABASE_URL -f backend/migrations/002_add_event_description_poster.sql
psql $DATABASE_URL -f backend/migrations/003_add_waitlist_quantity.sql
psql $DATABASE_URL -f backend/migrations/004_add_password_reset_tokens.sql
psql $DATABASE_URL -f backend/migrations/005_remove_poster_url.sql
```

### 5. Seed Demo Data (Optional)
Populate demo venues, seat layouts, events, and test accounts:
```bash
npm run demo:seed
```

### 6. Run Development Servers
Start both backend and frontend concurrently:
```bash
# Start backend server (port 3000):
npm run dev:backend

# In a separate terminal, start frontend dev server (port 5173):
npm run dev:frontend
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 🔐 Environment Variables

The backend configuration is managed through `backend/.env` (validated in `backend/src/config/env.ts`):

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection URI (with SSL flags if required) | `postgresql://postgres:password@localhost:5432/cineticket` |
| `PORT` | HTTP server listening port | `3000` |
| `NODE_ENV` | Runtime environment mode | `development` / `production` |
| `JWT_SECRET` | Secret key for signing and verifying JWT tokens (min 32 chars) | `your_super_secret_jwt_key_min_32_chars` |
| `HOLD_TTL_SECONDS` | Seat hold duration in seconds before automatic release | `600` (10 minutes) |
| `RAZORPAY_KEY_ID` | Razorpay API Key ID (Sandbox / Test Mode) | `rzp_test_your_key_id` |
| `RAZORPAY_KEY_SECRET` | Razorpay API Key Secret | `your_razorpay_secret_key` |
| `BREVO_API_KEY` | Brevo API key for transactional email dispatch | `xkeysib-your_brevo_api_key` |
| `BREVO_FROM_EMAIL` | Verified sender email address | `cineticket7@gmail.com` |
| `BREVO_FROM_NAME` | Sender display name | `CineTicket` |
| `APP_BASE_URL` | Deployed Frontend Base URL used for email links | `http://localhost:5173` / `https://ticket-booking-system-frontend-sage.vercel.app` |

> **Note:** `.env` files contain sensitive credentials and must **never** be committed to version control.

---

## 🗄️ Database Schema & Migrations

The database schema is strictly normalized and enforced with foreign key cascades, unique indices, and check constraints across 12 primary relational tables:

```text
  +------------------+         +------------------+         +-------------------+
  |      Roles       | <-------+      Users       +<--------+ PasswordResetTokens|
  +------------------+         +--------+---------+         +-------------------+
                                        |
       +--------------------------------+--------------------------------+
       |                                |                                |
       v                                v                                v
+------+-----------+          +---------+--------+             +---------+---------+
|     Events       |          |      Venues      |             |      Waitlists    |
+------+-----------+          +----+--------+----+             +----+---------+----+
       |                           |        |                       |         |
       v                           v        v                       |         |
+------+-----------+          +----+----+ +-+--------------+        |         |
|      Shows       +--------->|SeatCats | |  VenueSeats    |        |         |
+------+-----+-----+          +----+----+ +-+--------------+        |         |
       |     |                     |        |                       |         |
       |     +---------------------)--------)--------+              |         |
       v                           v        v        v              v         v
+------+-----------+          +----+--------+----+ +-+--------------+----+  +-+--------------+
|    ShowSeats     |<---------+   ShowPricing    | |     WaitlistOffers  |  | Outbox_Emails  |
+------+-----+-----+          +------------------+ +--------+------------+  +----------------+
       |     |                                              |
       |     +----------------------+-----------------------+
       v                            v
+------+-----------+          +-----+------------+
|    HoldSeats     |--------->|      Holds       |
+------------------+          +------------------+
       |
       v
+------+-----------+          +------------------+
|   BookingItems   +--------->|     Bookings     |
+------------------+          +------------------+
```

### Key Relational Entities
1. **`Users` & `Roles`:** Core authentication entities supporting `CUSTOMER`, `ORGANISER`, and `ADMIN` roles.
2. **`Venues`, `SeatCategories`, `VenueSeats`:** Physical venue representation. `SeatCategories` define tier names (VIP, Regular). `VenueSeats` define grid coordinates (`row`, `col`).
3. **`Events` & `Shows`:** Events (type: `MOVIE` or `CONCERT`, status: `DRAFT` or `PUBLISHED`). Shows link an Event to a Venue with strict constraints (`end_time > start_time`, `booking_ends_at <= start_time`).
4. **`ShowSeats` & `ShowPricing`:** Instantiated seats per show with status (`AVAILABLE`, `HELD`, `BOOKED`). Pricing defined per show and category in integer minor units (paise).
5. **`Holds` & `HoldSeats`:** Temporary seat reservations. Holds store `customer_id`, `show_id`, and `expires_at`. `HoldSeats` map individual seats to an active hold.
6. **`Bookings` & `BookingItems`:** Finalized customer reservations with unique `booking_reference`, `idempotency_key`, and snapshot ticket pricing.
7. **`Waitlists` & `WaitlistOffers`:** FIFO queue positions for sold-out categories. `WaitlistOffers` link an active hold to a waitlist ticket with an exclusive acceptance window.
8. **`Outbox_Emails`:** Transactional outbox table ensuring reliable, asynchronous dispatch of booking confirmations, cancellation notices, and waitlist offers.
9. **`PasswordResetTokens`:** Secure, single-use SHA-256 hashed tokens for self-service password recovery.

### Migration Management
Migrations are located in `backend/migrations/*.sql`. The repository intentionally uses raw, idempotent SQL scripts without third-party ORM migration overhead:
- `001_initial_schema.sql`: Core schema, constraints, composite foreign keys, and immutability triggers.
- `002_add_event_description_poster.sql`: Historical migration that added event description and poster URL (poster storage was subsequently removed).
- `003_add_waitlist_quantity.sql`: Multi-seat waitlist support.
- `004_add_password_reset_tokens.sql`: Password recovery schema and indices.
- `005_remove_poster_url.sql`: Drop column script that cleanly and permanently removes `poster_url` from `Events`.

---

## 🪑 Seat Map Data Model

CineTicket models seating layouts through a decoupled hierarchy:
- **Physical Geometry (`VenueSeats`):** Static layout consisting of row labels (`A`, `B`, `C`), column indices (`1`, `2`, `3`), and category assignments.
- **Show Instance (`ShowSeats`):** Instantiated at show creation time. Each physical seat receives a dedicated lifecycle status for that specific showtime:
  - `AVAILABLE`: Open for customer selection and holding.
  - `HELD`: Locked under an active customer checkout hold or waitlist offer.
  - `BOOKED`: Confirmed and paid.

The frontend retrieves seat grids via `GET /customer/shows/:showId/seats`, grouping seats by row and category, and color-coding them dynamically with live status transitions received via WebSockets.

---

## ⏱️ Seat Hold & TTL Management

To prevent seats from being locked indefinitely by abandoned carts:
1. **Hold Request:** Customer selects seats and sends `POST /customer/holds`.
2. **Deterministic Locking:** The backend sorts seat IDs ascending and executes `SELECT ... FOR UPDATE` on `ShowSeats`.
3. **Validation & Creation:** Checks that all seats are currently `AVAILABLE`. Creates a record in `Holds` with `expires_at = NOW() + INTERVAL '600 seconds'` (10 minutes) and status `ACTIVE`.
4. **Status Transition:** Updates `ShowSeats.status = 'HELD'` and broadcasts `'seat_update'` to all connected clients.
5. **Hold Expiry Worker (`HoldExpiryWorker`):**
   - Polled by `WorkerScheduler` every 5 seconds.
   - Executes `SELECT ... FROM Holds WHERE status = 'ACTIVE' AND expires_at <= NOW() FOR UPDATE SKIP LOCKED`.
   - Transitions `Holds.status = 'EXPIRED'` and resets the associated `ShowSeats.status = 'AVAILABLE'`.
   - Triggers WebSocket broadcast and invokes `WaitlistWorker` to evaluate queued customers.

---

## 🛡️ Concurrency Protection & Anti-Collision

CineTicket implements multi-layered concurrency protection:

```text
Customer A (Thread 1)                          Customer B (Thread 2)
        |                                              |
        v                                              v
POST /customer/holds [Seat A1]                POST /customer/holds [Seat A1]
        |                                              |
BEGIN TRANSACTION                              BEGIN TRANSACTION
        |                                              |
SELECT ... FROM ShowSeats                      SELECT ... FROM ShowSeats
WHERE id = 'A1'                                WHERE id = 'A1'
ORDER BY id ASC FOR UPDATE                     ORDER BY id ASC FOR UPDATE
  --> ACQUIRES ROW LOCK                                  --> BLOCKS / WAITS ON LOCK
        |                                              |
Status == AVAILABLE (OK)                               |
INSERT INTO Holds ...                                  |
UPDATE ShowSeats SET status='HELD'                     |
COMMIT TRANSACTION                                     |
  --> RELEASES ROW LOCK                                |
        |                                        --> UNBLOCKS & READS ROW
        |                                              |
201 Created (Hold Granted)                     Status == HELD (Conflict!)
                                               ROLLBACK
                                                       |
                                               409 Conflict ("Seat is already HELD")
```

### Key Concurrency Mechanisms:
1. **Deterministic Global Lock Ordering:** All seat updates sort UUIDs in ascending order (`ORDER BY id ASC`), eliminating cyclic deadlocks.
2. **Pessimistic Row-Level Locking:** `SELECT FOR UPDATE` ensures serialized access to seat rows during hold creation, booking conversion, and cancellation.
3. **Idempotency Keys:** `Bookings` enforce `UNIQUE(customer_id, idempotency_key)` to prevent duplicate charges or double bookings on network retries.
4. **SKIP LOCKED Worker Processing:** Background workers use `FOR UPDATE SKIP LOCKED` to allow horizontally scaled workers to process distinct records without lock contention.

---

## 🔄 Real-Time Seat Synchronization

CineTicket utilizes **Socket.IO** to maintain synchronized seat map states across all active clients:
- **Subscription:** When a customer views a seat map, the client joins a show-specific room: `socket.emit('subscribe', showId)`.
- **Broadcast:** Whenever seat status changes (Hold Created, Hold Expired, Booking Confirmed, Booking Cancelled), the backend emits:
  ```typescript
  io.to(`show:${showId}`).emit('seat_update', { show_seat_id: seatId, status: 'HELD' | 'AVAILABLE' | 'BOOKED' });
  ```
- **Instant Client Update:** The React seat map updates seat colours and states instantly without requiring a page reload.

---

## 🎟️ Fair Waitlist & Time-Limited Offers

When a seat category is completely sold out, CineTicket activates its FIFO waitlist engine:

1. **Joining Queue:** Customer joins the waitlist for a specific show, seat category, and requested quantity via `POST /customer/waitlists`.
2. **FIFO Preservation:** The system records `joined_at` timestamps. Customers are strictly served in chronological order. If Customer #1 requested 3 seats and only 1 is released, Customer #1 retains position #1 until all 3 seats become available.
3. **Advisory Lock Serialization:** `WaitlistWorker` obtains transaction-level advisory locks per `(show_id, category_id)` to prevent race conditions and ensure only one active offer is created per category.
4. **Offer Dispatch:** An active hold is created, `WaitlistOffers` record is generated with a secure UUID token, and an outbox email notification is queued.
5. **Claiming Offer:** The customer clicks the CTA in their email or opens the `/bookings` dashboard to claim their reserved seats with a single click before the 10-minute expiry window lapses.

---

## 📱 QR Code Generation & Transactional Emails

### Cryptographic QR Passes
- When a booking is confirmed, a digital entry pass QR code is generated containing the unique `booking_reference`.
- Rendered via SVG Data URIs on the web ticket viewer and embedded as verification barcodes in confirmation emails.

### Transactional Email Architecture
Email delivery is handled through the **Transactional Outbox Pattern**:
- **`Outbox_Emails` Table:** Emails are inserted atomically inside the business transaction (booking confirmation, cancellation, waitlist offer, password reset).
- **`EmailWorker`:** Polls pending emails and dispatches them via the Brevo REST API with automatic error handling, retry tracking, and email address masking in server logs.

---

## 📖 API Reference Documentation

### Authentication Endpoints (`/auth`)
- `POST /auth/register` — Register a new account (`CUSTOMER` or `ORGANISER`).
- `POST /auth/login` — Authenticate and receive a signed JWT token.
- `POST /auth/forgot-password` — Request a password reset email.
- `POST /auth/reset-password` — Reset password using a valid reset token.

### Customer Discovery & Booking Endpoints (`/customer`)
- `GET /customer/events` — List published events with category/date filtering.
- `GET /customer/events/:eventId` — Retrieve details for a specific event.
- `GET /customer/events/:eventId/shows` — List scheduled showtimes for an event.
- `GET /customer/shows/:showId` — Retrieve show details and venue metadata.
- `GET /customer/shows/:showId/seats` — Retrieve the full interactive seat layout and statuses.
- `GET /customer/shows/:showId/pricing` — Retrieve tier pricing for a show.
- `POST /customer/holds` — Create a 10-minute temporary seat hold (Requires `CUSTOMER`).
- `GET /customer/holds/:holdId` — Inspect active hold details.
- `DELETE /customer/holds/:holdId` — Release a temporary hold voluntarily.
- `POST /customer/payments/create-order` — Create a Razorpay checkout order for an active hold.
- `POST /customer/bookings` — Atomically confirm a booking from an active hold.
- `GET /customer/bookings` — List all bookings, active waitlists, and offers for the authenticated user.
- `GET /customer/bookings/:bookingId` — Retrieve complete booking summary and tickets.
- `POST /customer/bookings/:bookingId/cancel` — Cancel a confirmed booking and release seats.
- `POST /customer/bookings/:bookingId/resend-email` — Re-queue booking confirmation email.
- `POST /customer/waitlists` — Join the waitlist for a sold-out show category.
- `GET /customer/waitlists` — List active waitlist positions.
- `DELETE /customer/waitlists/:waitlistId` — Leave a waitlist queue.
- `GET /customer/waitlist-offers` — List pending waitlist offers.
- `POST /customer/waitlist-offers/:offerId/accept` — Accept a time-limited waitlist offer.

### Organiser Endpoints (`/organiser`)
- `GET /organiser/dashboard/metrics` — Aggregate revenue, booking, and occupancy statistics.
- `GET /organiser/events` — List organiser's created events.
- `POST /organiser/events` — Create a new event.
- `GET /organiser/events/:eventId` — Retrieve event details.
- `PATCH /organiser/events/:eventId` — Update event metadata.
- `POST /organiser/events/:eventId/publish` — Publish an event to customers.
- `POST /organiser/events/:eventId/archive` — Archive an event.
- `DELETE /organiser/events/:eventId` — Delete a draft event.
- `GET /organiser/events/:eventId/shows` — List shows for an event.
- `POST /organiser/events/:eventId/shows` — Schedule a new show.
- `PATCH /organiser/events/:eventId/shows/:showId` — Update show schedule.
- `POST /organiser/events/:eventId/shows/:showId/cancel` — Cancel a scheduled show.
- `GET /organiser/events/:eventId/shows/:showId/pricing` — Retrieve show pricing.
- `PUT /organiser/events/:eventId/shows/:showId/pricing` — Update show tier pricing.

### Admin Endpoints (`/admin`)
- `GET /admin/dashboard/metrics` — Platform-wide venue and show metrics.
- `GET /admin/venues` — List all venues.
- `POST /admin/venues` — Create a new venue.
- `GET /admin/venues/:venueId` — Retrieve venue topology.
- `PATCH /admin/venues/:venueId` — Update venue details.
- `DELETE /admin/venues/:venueId` — Archive/delete a venue.
- `PUT /admin/venues/:venueId/layout` — Save complete visual seat layout grid.
- `GET /admin/venues/:venueId/seat-categories` — List venue seat categories.
- `POST /admin/venues/:venueId/seat-categories` — Create a new seat category.

### Health Check Endpoint
- `GET /healthz` — System health check returning HTTP 200 `{"status":"ok"}`.

---

## 🔒 Authentication & Role-Based Access Control

- **Password Hashing:** Standard `bcrypt` password hashing with salt rounds.
- **Stateless JWT Tokens:** Standard JWT Bearer tokens encoding `sub` (User ID), `email`, and `role` (`CUSTOMER`, `ORGANISER`, `ADMIN`).
- **Middleware Guards:** `requireAuth` verifies token signature; `requireRole('ROLE')` restricts administrative and organiser actions at the route layer.

---

## 💳 Payment Integration

- **Razorpay Integration:** Checkout orders are generated server-side via `POST /customer/payments/create-order` verifying the hold amount before launching the payment gateway.
- **Sandbox Test Mode:** The hosted production demo runs in Razorpay Test Mode, allowing evaluators to simulate payment confirmations without real currency transactions.

---

## 🛡️ Security & Compliance

- **SQL Injection Prevention:** 100% of database queries utilize parameterized inputs (`$1, $2, ...`).
- **Secret Hygiene:** Database passwords, JWT keys, and API tokens are managed strictly via environment variables.
- **Account Enumeration Defense:** Generic responses on authentication and password reset endpoints prevent user discovery.
- **Structural Integrity Triggers:** PostgreSQL database triggers block destructive modifications to venues or seats that have active shows.

---

## 🧪 Automated Testing & Verification

CineTicket includes end-to-end and unit test suites verifying all core evaluation criteria:

```bash
# Run all backend test suites:
npm run test:backend

# Run frontend Vitest suite:
npm run test:frontend
```

### Verified Test Suites:
- **`f91_auth_poster.test.ts`:** User registration, credential authentication, JWT token generation, unauthorized rejection, and health check validation.
- **`f92_pricing_theatres.test.ts`:** Multi-tier seat pricing, venue layout builders, and capacity checks.
- **`f93_organiser_lifecycle.test.ts`:** Organiser event creation, show scheduling, and publishing workflows.
- **`f94_waitlist_e2e.test.ts`:** Multi-quantity waitlist queues, FIFO ordering, and cancellation cascade triggers.
- **`f95_password_waitlist_expiry.test.ts`:** Password recovery flows, hold TTL expiry, and waitlist offer time windows.
- **`waitlist_double_offer.test.ts`:** Concurrency checks ensuring serialized single-offer invariants under high load.
- **`email.test.ts`:** Transactional outbox processing, QR pass generation, and Brevo API payloads.


---

## 🔄 Concurrency & Seat Reservation Flow

\\mermaid
sequenceDiagram
    actor C1 as Customer A
    actor C2 as Customer B
    participant API as Express API
    participant PG as PostgreSQL
    participant WS as Socket.IO
    participant W as Background Workers

    C1->>API: POST /customer/holds (seats: [S2, S1])
    C2->>API: POST /customer/holds (seats: [S1, S2])
    API->>PG: BEGIN; SELECT ... WHERE id IN (S1, S2) ORDER BY id ASC FOR UPDATE
    Note over PG: Customer A acquires deterministic ascending row locks
    PG-->>API: Seats AVAILABLE -> transition to HELD (expires_at = NOW + TTL)
    API->>WS: Emit seat_update (HELD) to show:<showId>
    API-->>C1: 201 Created (holdId)
    Note over PG: Customer B transaction unblocks and reads status = HELD
    PG-->>API: Conflict detected -> ROLLBACK
    API-->>C2: 409 Conflict (Seat already held)

    alt Checkout Completed
        C1->>API: POST /customer/bookings (holdId, idempotencyKey)
        API->>PG: Verify hold active -> INSERT Bookings & Outbox_Emails -> Seats BOOKED
        API->>WS: Emit seat_update (BOOKED)
        W->>C1: Send QR Ticket Email via Brevo
    else Hold Abandoned (TTL Expired)
        W->>PG: HoldExpiryWorker (FOR UPDATE SKIP LOCKED) -> Release seats
        W->>PG: WaitlistWorker -> Offer seats to FIFO queue leader
        W->>WS: Broadcast seat_update
    end
\\r

---

## 📚 Supporting Documentation

| Document | Description |
| :--- | :--- |
| [System Architecture](architecture.md) | Decoupled client-server architecture and role-isolated workspace design |
| [Database Design](database-design.md) | Complete 16-table PostgreSQL schema, constraints, and triggers |
| [System Design Write-up](system-design.md) | Hold TTL, pessimistic locking, FIFO waitlist, and outbox email design |
| [Requirements Specification](requirements.md) | Traceability matrix (REQ-001 through REQ-041) |
| [End-to-End Workflows](docs/WORKFLOW.md) | Detailed seat hold, payment, cancellation, and waitlist state machines |
| [Testing Guide](docs/TESTING.md) | Backend (Jest/Supertest/PGlite) and frontend (Vitest) test instructions |
| [Contributing Guidelines](CONTRIBUTING.md) | Branching, coding standards, and PR checklist |
| [Security Policy](SECURITY.md) | Security architecture, demo credential scope, and vulnerability reporting |

> **Note on \HOLD_TTL_SECONDS\:** \ackend/.env.example\ configures \HOLD_TTL_SECONDS=600\ (10 minutes). If the environment variable is omitted, \ackend/src/config/env.ts\ falls back to \900\ seconds (15 minutes).
