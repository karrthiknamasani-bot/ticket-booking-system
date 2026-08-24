# CineTicket — System Design Write-up

CineTicket is a ticket booking system built with Node.js, Express, PostgreSQL, and React. In high-demand ticketing scenarios, multiple users often race to reserve the same seats simultaneously. Our architecture ensures that seat inventory is protected against double booking, abandoned checkouts return to inventory, and released seats are offered fairly to queued customers.

---

## 1. Seat Hold and TTL Mechanism

One of the main problems we needed to solve was abandoned checkouts. If a customer selects seats and leaves without paying, those seats cannot remain blocked forever.

When a customer picks seats, the frontend sends a hold request to `POST /customer/holds`. The backend checks that every requested seat is currently `AVAILABLE`, creates a record in `Holds`, and sets an expiration timestamp:
$$\text{expires\_at} = \text{NOW}() + 600\text{ seconds (10 minutes)}$$

The associated `ShowSeats` records transition from `AVAILABLE` to `HELD`.

To handle expiry without relying on client cooperation, our server runs a background `HoldExpiryWorker` that polls every 5 seconds. The worker queries active holds past their `expires_at` using `FOR UPDATE SKIP LOCKED`. When an expired hold is found, its status changes to `EXPIRED`, and its seats are reset to `AVAILABLE`. This makes the seats available again or triggers the waitlist engine.

---

## 2. Concurrency Protection

The frontend displays seat availability, but PostgreSQL makes the final decision. A frontend check alone is never enough because two browsers can view the seat map simultaneously and click the exact same seat at the same second.

To prevent race conditions, hold creation and booking logic run inside database transactions using row-level locking via `SELECT ... FOR UPDATE`. We sort requested seat IDs in ascending order before locking to prevent deadlocks across concurrent requests.

When Customer A and Customer B attempt to hold the same seat simultaneously:
1. Customer A's transaction obtains the exclusive row lock on the seat.
2. Customer B's transaction waits until Customer A's transaction finishes.
3. Customer A's transaction updates the seat status to `HELD` and commits.
4. When Customer B's query resumes, it reads the updated status (`HELD`), detects the conflict, rolls back, and returns an `HTTP 409 Conflict` error.

This guarantees only one customer can ever hold or book a seat.

---

## 3. Real-Time Seat Status

To give customers immediate visual feedback without manual page reloads, CineTicket integrates Socket.IO. 

When a user opens a show's seating map, the client joins a show room (`show:<showId>`). Whenever a seat transitions between `AVAILABLE`, `HELD`, and `BOOKED`—whether triggered by a user action, payment, or the background worker—the backend broadcasts a `seat_update` event. All connected browsers in that room instantly update their seat colors in real time.

---

## 4. Waitlist Auto-Assignment

When a seat category is sold out, customers can join a FIFO queue via `POST /customer/waitlists` specifying their requested ticket quantity.

When an existing booking is cancelled or a hold expires in a sold-out category, the system releases the seats and invokes `WaitlistWorker`. To prevent race conditions, the worker acquires a transaction-level advisory lock on `(show_id, category_id)` using `pg_advisory_xact_lock`.

The worker selects the earliest active customer in the FIFO queue (`ORDER BY joined_at ASC, id ASC LIMIT 1 FOR UPDATE SKIP LOCKED`). If sufficient seats are available, the worker temporarily locks the seats, creates an entry in `WaitlistOffers`, and queues a notification email via our transactional outbox table.

---

## 5. Time-Limited Waitlist Offer

Receiving a waitlist notification does not mean the customer is immediately charged or given a permanent ticket. Instead, the customer receives an exclusive, time-limited opportunity to complete the reservation.

The customer receives an email and navigates to the `/bookings` dashboard on the frontend. The active offer is displayed with a live countdown timer. 

The offer is valid for exactly 10 minutes. Within this window, the customer clicks **"Accept & Book Seat"**, which transitions the offer and allows them to proceed to payment.

If the customer does not accept within 10 minutes, the offer expires. The `HoldExpiryWorker` resets the held seats back to `AVAILABLE`, allowing `WaitlistWorker` to generate an offer for the next eligible person in the FIFO queue. This prevents an inactive user from blocking everyone behind them.

---

## 6. How the Pieces Work Together

CineTicket connects these mechanisms into a reliable loop:
- **PostgreSQL transactions with `FOR UPDATE`** prevent simultaneous double-booking.
- **10-minute temporary holds** give users time to complete checkout while protecting inventory.
- **`HoldExpiryWorker`** safely reclaims abandoned seats.
- **Socket.IO broadcasts** keep all user screens synchronized.
- **FIFO waitlist with advisory locks** guarantees fair seat reallocation when tickets are released.
