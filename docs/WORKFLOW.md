# End-to-End Workflows — CineTicket

This document details the core operational state machines and background worker workflows in CineTicket.

---

## 1. Seat State Machine (`ShowSeats`)

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE: Show scheduled (seats materialized from VenueSeats)
    AVAILABLE --> HELD: POST /customer/holds (FOR UPDATE lock)
    HELD --> BOOKED: POST /customer/bookings (Payment verified)
    HELD --> AVAILABLE: Hold cancelled OR HoldExpiryWorker TTL expired
    BOOKED --> AVAILABLE: POST /customer/bookings/:id/cancel
    AVAILABLE --> HELD: WaitlistWorker assigns seats to FIFO queue leader
```

---

## 2. Background Worker Scheduler (`backend/src/workers/scheduler.ts`)

CineTicket runs three autonomous background loops:

1. **Hold Expiry Worker (`holdExpiryWorker.ts`)**
   - Polls expired `Holds` (`status = 'ACTIVE'` and `expires_at <= NOW()`) using `FOR UPDATE SKIP LOCKED`.
   - Marks expired holds as `EXPIRED`, resets `ShowSeats` to `AVAILABLE`, and broadcasts updates over Socket.IO (`show:<showId>`).
   - Triggers waitlist evaluation for newly freed seats.

2. **Waitlist Worker (`waitlistWorker.ts`)**
   - Matches freed `AVAILABLE` seats in a show/category against active `Waitlists` entries ordered by `joined_at ASC` (FIFO).
   - Creates a time-limited `WaitlistOffers` record + an exclusive `Holds` record for the queued customer, and enqueues an offer notification in `Outbox_Emails`.
   - Expires unaccepted `WaitlistOffers` past their window and cascades to the next eligible customer in queue.

3. **Transactional Email Worker (`emailWorker.ts`)**
   - Polls pending rows from `Outbox_Emails` (booking confirmations with QR ticket SVG/PNG data, password reset links, waitlist offer alerts).
   - Dispatches via the Brevo REST API and marks rows as `SENT` or retries on transient failure.
