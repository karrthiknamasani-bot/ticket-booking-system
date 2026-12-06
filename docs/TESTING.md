# Testing Guide — CineTicket

CineTicket separates automated verification into **Backend Integration/Unit Suites** and **Frontend Component/Flow Suites**.

---

## 1. Running Tests

From the repository root:

```bash
# Run all backend test suites (via tsx scripts/runAllTests.ts)
npm run test:backend

# Run all frontend Vitest suites
npm run test:frontend
```

---

## 2. Backend Test Suite (`backend/tests/`)

- **Runner & Libraries:** `tsx scripts/runAllTests.ts`, Jest (`jest`, `ts-jest`), Supertest (`supertest`), Socket.IO Client (`socket.io-client`), and embedded PostgreSQL (`@electric-sql/pglite`) for isolated, deterministic database execution without requiring an external PostgreSQL server.
- **Total Test Files:** 31 files (`backend/tests/database.test.ts` + 30 files in `backend/tests/server/`).
- **Key Verified Areas:**
  - **Authentication & RBAC:** `auth.test.ts`, `login.test.ts`, `register.test.ts`, `middleware.test.ts`, `e2e.auth.test.ts`, `f91_auth_poster.test.ts`
  - **Admin & Venue Topology:** `venue.test.ts`, `admin_f9.test.ts`, `f92_pricing_theatres.test.ts`
  - **Organiser Lifecycle & Analytics:** `event.test.ts`, `show.test.ts`, `pricing.test.ts`, `analytics.test.ts`, `organiser_f8.test.ts`, `f93_organiser_lifecycle.test.ts`
  - **Concurrency, Holds & Bookings:** `hold.test.ts`, `booking.test.ts`, `cancellation.test.ts`, `razorpay.test.ts`, `my_bookings_f7.test.ts`
  - **Waitlist & Workers:** `waitlist.test.ts`, `waitlist_double_offer.test.ts`, `worker.test.ts`, `f94_waitlist_e2e.test.ts`, `f95_password_waitlist_expiry.test.ts`
  - **Real-Time & Email Outbox:** `websocket.test.ts`, `email.test.ts`, `multi_customer_email_f7.test.ts`
  - **Health & Discovery:** `health.test.ts`, `customerDiscovery.test.ts`, `database.test.ts`

---

## 3. Frontend Test Suite (`frontend/src/tests/`)

- **Runner & Libraries:** Vitest (`vitest run`), `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`.
- **Total Test Files:** 16 test files (`admin_f9.test.tsx`, `apiClient.test.ts`, `auth.test.tsx`, `checkout.test.tsx`, `customerDiscovery.test.tsx`, `f91_ui.test.tsx`, `f92_pricing_theatr*.test.tsx`, `f93_organiser_lifecycle.test.tsx`, `f94_waitlist_e2e.test.tsx`, `myBookings.test.tsx`, `organiser.test.tsx`, `protectedRoute.test.tsx`, `seatSelection.test.tsx`, `showDetails.test.tsx`, `ticketViewer.test.tsx`, plus `setup.ts`).
