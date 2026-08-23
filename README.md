# CineTicket — Event Ticketing & Seat Reservation Platform

CineTicket is a high-concurrency event ticketing and seat reservation platform supporting real-time seat locks, multi-tier pricing, waitlist management, Razorpay payment processing, and role-based access control (Customer, Organiser, Admin).

---

## Key Features

### Customer Experience
* **Event & Showtime Discovery:** Browse events, filter by type (movies/concerts), dates, and venues.
* **Interactive Visual Seat Map:** Real-time seat statuses (`AVAILABLE`, `HELD`, `BOOKED`) synchronized via WebSockets (Socket.io).
* **Time-Limited Seat Holds:** 10-minute pessimistic holds backed by PostgreSQL row locking (`SELECT FOR UPDATE`) and background expiry workers.
* **Payment Integration:** Secure checkout flow integrated with Razorpay and demo sandbox simulation.
* **Booking Management & QR Tickets:** Instant confirmation with QR ticket generation, outbox email delivery, and cancellation workflows.
* **Authentication & Recovery:** Secure registration, login, Forgot Password, and Reset Password with token hashing.

### Fair Waitlist System
* **FIFO Queueing:** Automatic waitlist position tracking per show and seat category.
* **Cancellation-Triggered Cascades:** When seats are released or holds expire, offers cascade automatically to the next customer in queue.
* **Strict Single Active Offer Invariant:** Serialized offer generation preventing double-offers for the same show and seat category.
* **Multi-Seat Matching:** Supports exact quantity requests without skipping queue heads.

### Organiser Workspace
* **Event Management:** Create, update, publish, and archive events with poster uploads.
* **Show Scheduling & Pricing:** Schedule shows with category-level and row-level pricing.
* **Sales Analytics & Summaries:** Real-time revenue reports and booking statistics.

### Admin Workspace
* **Venue & Topology Management:** Multi-venue creation, seat category definitions, and interactive visual layout builder.

---

## Project Structure

```
ticket-booking-system/
├── backend/
│   ├── src/
│   │   ├── controllers/      # Express route controllers
│   │   ├── db/               # PostgreSQL connection pool
│   │   ├── middleware/       # Auth, RBAC, Multer upload middlewares
│   │   ├── repositories/     # Database transaction layers
│   │   ├── routes/           # REST API endpoints
│   │   ├── services/         # Payment & email dispatch services
│   │   └── workers/          # Hold expiry, waitlist, and email workers
│   ├── migrations/           # Database migration scripts
│   ├── tests/                # Automated backend test suites
│   ├── scripts/              # Seed and operational scripts
│   └── uploads/              # Uploaded event poster assets
├── frontend/
│   ├── src/
│   │   ├── api/              # Typed API clients
│   │   ├── auth/             # Authentication & RBAC contexts
│   │   ├── components/       # UI, seat map, checkout, and admin components
│   │   ├── pages/            # Customer, Organiser, and Admin views
│   │   └── tests/            # Vitest suite
│   └── public/               # Static web assets
├── architecture.md           # Technical architecture specifications
├── database-design.md        # Relational schema and indexing design
├── requirements.md           # Functional requirements mapping
└── package.json              # Workspace root configuration
```

---

## Getting Started

### Prerequisites
* Node.js (v20+)
* PostgreSQL (v14+)

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd ticket-booking-system
   ```

2. Install root workspace dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables:
   * Copy `.env.example` to `.env` in `backend/` and configure your database credentials and secrets.

4. Run database migrations:
   ```bash
   cd backend
   npm run build
   ```

5. Start the development servers:
   ```bash
   # From root:
   npm run dev:backend
   npm run dev:frontend
   ```

---

## Testing

* **Backend Tests:**
  ```bash
  npm run test:backend
  ```
* **Frontend Tests:**
  ```bash
  npm run test:frontend
  ```
