# CineTicket - Database Design

This document details the production-grade PostgreSQL relational database design for CineTicket, strictly implementing the requirements (`requirements.md`) and architectural guidelines (`architecture.md`). 

## 1. CORE DATA MODEL

The database preserves strict hierarchy to isolate generic definitions from specific occurrences, utilizing 15 core tables plus an `Outbox_Emails` table (16 total tables). Standard auditing fields (`created_at`, `updated_at`) are applied to mutable entities.

* **User & Roles**: 
  * `Users` (id, email, password_hash, role_id, created_at, updated_at) 
  * `Roles` (id, name)
* **Venue Hierarchy**: 
  * `Venues` (id, name, is_archived, created_at, updated_at)
  * `SeatCategories` (id, venue_id, name, created_at)
  * `VenueSeats` (id, venue_id, row, col, category_id, created_at) 
* **Event Hierarchy**: 
  * `Events` (id, title, organiser_id, type, status, created_at, updated_at) 
  * `Shows` (id, event_id, venue_id, start_time, end_time, created_at, updated_at) 
  * `ShowSeats` (id, show_id, venue_seat_id, venue_id, status, created_at, updated_at)
* **Pricing**: 
  * `ShowPricing` (id, show_id, category_id, venue_id, price_minor, created_at, updated_at)
* **Holds**: 
  * `Holds` (id, customer_id, show_id, expires_at, status, created_at, updated_at) 
  * `HoldSeats` (hold_id, show_seat_id)
* **Bookings**: 
  * `Bookings` (id, customer_id, show_id, status, booking_reference, idempotency_key, created_at, updated_at) 
  * `BookingItems` (id, booking_id, show_seat_id, price_at_booking_minor, created_at)
* **Waitlist**: 
  * `Waitlists` (id, customer_id, show_id, category_id, joined_at, status, updated_at) 
  * `WaitlistOffers` (id, waitlist_id, hold_id, token, expires_at, status, created_at, updated_at)

## 2. EVENT CLASSIFICATION
* **Design:** ONE `Events` entity.
* **Classification:** Uses a `type` column (`VARCHAR` or `ENUM`) constrained to `'MOVIE'` and `'CONCERT'`.
* **Reasoning:** Product/architecture decision satisfying the PDF without fragmented booking engines or separate tables.

## 3. THREE USER ROLES
* **Design:** `Roles` lookup table with strict records: `CUSTOMER`, `ORGANISER`, `ADMIN`. `Users` contains a `role_id` FK.
* **Ownership FKs:** 
  * `Events.organiser_id` -> `Users.id`
  * `Bookings.customer_id` -> `Users.id`
  * `Holds.customer_id` -> `Users.id`
  * `Waitlists.customer_id` -> `Users.id`
* **Reasoning:** Backend queries explicitly append `WHERE customer_id = $1` or `WHERE organiser_id = $1` to enforce hard server-side data isolation.

## 4. VENUE SAFETY / IMMUTABILITY
* **Design:** Structural venue fields (VenueSeats layout, SeatCategories) become immutable once referenced by a published show. Metadata fields (Venue name) remain editable.
* **Strategy:** Use database triggers evaluating `OLD.id` on `UPDATE`/`DELETE` against the `Shows` table. If `EXISTS (SELECT 1 FROM Shows WHERE venue_id = OLD.id)` or `venue_id = OLD.venue_id`, structural modifications to `VenueSeats` and `SeatCategories` are aborted via an exception.
* **Protection:** Admins cannot destructively edit layouts associated with active histories. They must flag `is_archived = TRUE` and provision a new Venue.

## 5. SEAT CATEGORIES
* **Design:** `SeatCategories` table (id, venue_id, name). 
* **Reasoning:** Allows dynamic categories per venue (e.g., STANDARD, PREMIUM). Not globally hard-coded.

## 6. SHOW-SPECIFIC PRICING
* **Design:** `ShowPricing` entity explicitly maps a `show_id` and a `category_id` to a `price_minor` (integer representing smallest currency unit).
* **Reasoning:** Pricing is locked to the specific show occurrence. Future show modifications do not affect historical records.

## 7. MULTI-SEAT HOLDS
* **Design:** `Holds` represents the checkout session. `HoldSeats` is a junction table linking the hold to multiple `ShowSeats`.
* **Reasoning:** Prevents orphaned single-seat holds. If the timer expires, the entire cart (Hold) expires, releasing all associated `HoldSeats` atomically.

## 8. SEAT STATE MACHINE & CREATION
* **ShowSeat Creation:** When a `Show` is created, its `ShowSeats` must be physically instantiated via an `INSERT INTO ShowSeats ... SELECT ... FROM VenueSeats WHERE venue_id = X`. From that point forward, the show's seat inventory is completely independent of the parent Venue layout.
* **Design:** `ShowSeats.status` `VARCHAR` constrained to: `AVAILABLE`, `HELD`, `BOOKED`.
* **Transitions:** 
  * `AVAILABLE` -> `HELD` (via Hold creation)
  * `HELD` -> `BOOKED` (via Booking confirmation)
  * `HELD` -> `AVAILABLE` (via Hold expiry)
  * `BOOKED` -> `AVAILABLE` (via Cancellation)
* **Reasoning:** Prevents fragmentation and 4th-state complexities.

## 9. HOLD STATE MACHINE
* **Design:** `Holds.status` `VARCHAR` constrained to: `ACTIVE`, `EXPIRED`, `CONVERTED`, `CANCELLED`.
* **Lifecycle:**
  * `ACTIVE`: Seats are `HELD`.
  * `EXPIRED`: Worker processed expiry, `HoldSeats` released, `ShowSeats` -> `AVAILABLE`.
  * `CONVERTED`: Checkout successful, `ShowSeats` -> `BOOKED`.

## 10. CONFIGURABLE HOLD TTL
* **Design:** `Holds.expires_at` (TIMESTAMPTZ). Set strictly by the backend at insertion time (e.g., `NOW() + INTERVAL '10 minutes'`).
* **Reasoning:** Authoritative database expiration independent of frontend visual countdowns.

## 11. HOLD EXPIRY RACE CONDITION
* **Design:** Background worker runs `SELECT id FROM Holds WHERE expires_at <= NOW() AND status = 'ACTIVE' FOR UPDATE SKIP LOCKED`.
* **Race Prevention:** If a customer confirms booking exactly at expiry, the booking transaction executes `SELECT ... FROM Holds WHERE id = X FOR UPDATE`. Whoever hits the row first locks it. If booking wins, it sets state to `CONVERTED`. When the worker subsequently reads the locked row, it sees `CONVERTED` and skips it.

## 12. CONCURRENCY / DOUBLE BOOKING
* **Design:** Pessimistic row-locking on `ShowSeats`.
* **Strategy:** `SELECT * FROM ShowSeats WHERE id IN (...) AND status = 'AVAILABLE' ORDER BY id ASC FOR UPDATE`.
* **Behavior:** If Customer A and B attempt A1 simultaneously, Customer A's transaction locks the row and updates it to `HELD`. Customer B's transaction waits for the lock, reads the updated `HELD` status, and gracefully aborts. The `ORDER BY id ASC` ensures deadlocks do not occur during multi-seat locks.

## 13. BOOKING TRANSACTION
* **Boundary:**
  1. `BEGIN`
  2. Lock Hold: `SELECT * FROM Holds WHERE id = X FOR UPDATE`
  3. Verify: `customer_id` matches, status is `ACTIVE`, `expires_at > NOW()`
  4. Lock Seats: `SELECT * FROM ShowSeats WHERE id IN (...) ORDER BY id ASC FOR UPDATE`
  5. Verify: `status = 'HELD'` and belong to the Hold.
  6. Create `Bookings` (status = `CONFIRMED`)
  7. Create `BookingItems` (copying pricing from `ShowPricing`)
  8. Update `ShowSeats` -> `BOOKED`
  9. Update `Holds` -> `CONVERTED`
  10. `COMMIT`
* **Rollback:** Any verification failure triggers `ROLLBACK`, leaving the Hold `ACTIVE` (unless expired).

## 14. IDEMPOTENT BOOKING CONFIRMATION
* **Design:** `idempotency_key` (NOT NULL) on `Bookings`. 
* **Constraint:** `UNIQUE (customer_id, idempotency_key)`.
* **Retry Behavior:** A double network submission throws a Unique Violation on the second request. The API catches this violation, queries the existing `Booking` using the `idempotency_key`, and returns the successful result. This explicitly prevents duplicated billing and duplicate ticket generation.

## 15. BOOKING MODEL
* **Design:** `Bookings` (id, customer_id, show_id, reference) encapsulates the whole transaction. `BookingItems` (id, booking_id, show_seat_id, price_at_booking_minor) encapsulates line items.
* **Reasoning:** Ensures atomic invoices and decoupled historical pricing.

## 16. BOOKING STATUS
* **Design:** `Bookings.status` constrained to `CONFIRMED`, `CANCELLED`.
* **Reasoning:** Follows the precise specifications.

## 17. CANCELLATION
* **Boundary:**
  1. `BEGIN`
  2. Lock Booking: `SELECT * FROM Bookings WHERE id = X FOR UPDATE`
  3. Verify `CONFIRMED`. Update to `CANCELLED`.
  4. Lock Seats: `SELECT * FROM ShowSeats WHERE id IN (booking items) ORDER BY id ASC FOR UPDATE`
  5. Update `ShowSeats` -> `AVAILABLE`.
  6. `COMMIT`
* **Post-commit:** Waitlist processing is deferred.

## 18. WAITLIST
* **Design:** `Waitlists` (id, customer_id, show_id, category_id, joined_at, status).
* **Constraint:** `UNIQUE (customer_id, show_id, category_id)` partial index where `status = 'ACTIVE'` to prevent duplicates.

## 19. WAITLIST ORDERING
* **Design:** `ORDER BY joined_at ASC, id ASC`.
* **Reasoning:** Guarantees absolute deterministic FIFO assignment preventing tie-breaker ambiguity between identical timestamps.

## 20. WAITLIST ASSIGNMENT RACE
* **Design:** Worker executes `SELECT id FROM Waitlists WHERE show_id = X AND category_id = Y AND status = 'ACTIVE' ORDER BY joined_at ASC, id ASC LIMIT 1 FOR UPDATE SKIP LOCKED`.
* **Reasoning:** `SKIP LOCKED` guarantees that if multiple workers trigger on cancellation, only one claims the waitlisted customer, preventing duplicate offers.

## 21. WAITLIST OFFER
* **Design:** `WaitlistOffers` (id, waitlist_id, hold_id, token, expires_at, status). Includes a secure UUID `token`.

## 22. WAITLIST OFFER STATE MACHINE
* **Design:** `WaitlistOffers.status` IN (`PENDING`, `ACCEPTED`, `EXPIRED`, `DECLINED`).

## 23. WAITLIST OFFER SEAT PROTECTION
* **Strategy:** Architectural Decision to integrate Waitlist directly with existing Hold logic without inventing a 4th seat state.
* **Mechanism:** When the background worker generates a `WaitlistOffer`, it simultaneously creates a `Hold` record for that specific `customer_id` and `ShowSeat`. It updates `ShowSeat` to `HELD`. The `WaitlistOffer` references `hold_id`. 
* **Protection:** Normal customers see the seat as `HELD` and cannot lock it. The waitlist customer simply completes booking against this specialized `Hold`.

## 24. WAITLIST OFFER EXPIRY
* **Design:** Background workers strictly own waitlist offer evaluation. DB triggers are explicitly NOT used for this workflow.
* **Mechanism:** The worker polls for expired offers. When an offer expires, the worker updates the `WaitlistOffer` to `EXPIRED`, updates the backing `Hold` to `EXPIRED`, and transitions the `ShowSeat` back to `AVAILABLE`. It may then instantly trigger assignment logic for the next queued user.

## 25. QR BOOKING REFERENCE
* **Design:** `Bookings.booking_reference` uses a securely generated string (e.g., `CINE-8F39A`).
* **Reasoning:** Efficient string storage in Postgres; dynamically encoded into QR on the fly by the backend API.

## 26. EMAIL
* **Design:** Implementation decision to use an Outbox Pattern. `Outbox_Emails` (id, booking_id, payload, status: `PENDING`/`SENT`/`FAILED`, created_at).
* **Reasoning:** The booking transaction inserts into `Outbox_Emails` and commits. A separate worker reads the outbox and triggers Nodemailer, guaranteeing booking succeeds even if SMTP is temporarily down.

## 27. REVENUE
* **Strategy:** Aggregation queries run as `SELECT SUM(price_at_booking_minor) FROM BookingItems JOIN Bookings ... WHERE Bookings.show_id = X AND Bookings.status = 'CONFIRMED'`.
* **Reasoning:** Total immunity to future pricing changes.

## 28. TIMEZONE
* **Design:** All temporal columns use `TIMESTAMP WITH TIME ZONE` (`timestamptz`).
* **Reasoning:** Guarantees absolute UTC storage. Frontend converts to the user's local timezone for display.

## 29. SHOW START / BOOKING CUTOFF
* **Design:** `Shows` table includes `booking_ends_at` (TIMESTAMPTZ).
* **Implementation Decision:** Defaults to `start_time`, but schema supports Organisers specifying an early cutoff if required in the future.

## 30. OLD / HISTORICAL DATA
* **Strategy:** Append-only booking design.
* **Behavior:** `Bookings`, `Holds`, and `WaitlistOffers` are never deleted, ensuring analytical consistency. `Venues` and `Events` use `is_archived = true` and `status` toggles.

## 31. REALTIME SUPPORT
* **Design:** WebSocket `show:{showId}` rooms rely on DB as source of truth.
* **Behavior:** Reconnecting clients query `/api/shows/:id/seats` to fetch the authoritative database state, reconciling missed WebSocket events.

## 32. SEARCH / FILTER / PAGINATION
* **Design:** `Events` table uses `status` (`DRAFT`, `PUBLISHED`). Queries index `Events.type`, `Shows.start_time` for fast fetching.
* **Reasoning:** Prevents full-table scans when customers search for "Upcoming Movies".

## 33. PUBLISH READINESS
* **Design:** `Events.status` enum (`DRAFT`, `PUBLISHED`).
* **Protection:** API validation blocks `status = 'PUBLISHED'` unless associated Shows have valid Venues and complete `ShowPricing`.

## 34. AUTHORIZATION / OWNERSHIP
* **Design:** Hard Foreign Keys bridging entities to `customer_id` and `organiser_id`. Database strictly bounds data.

## 35. VENUE / LAYOUT PROTECTION
* **Design:** Architectural immutability.
* **Protection:** Discussed in Section 4. Enforced via database structural protections using `OLD` evaluation during `UPDATE`/`DELETE` triggers. 

## 36. INDEX DESIGN
* `idx_showseats_status_show` on `ShowSeats (show_id, status)` -> Fast querying of available seats.
* `idx_holds_active_expiry` on `Holds (status, expires_at)` -> Extremely fast background worker polling.
* `idx_waitlist_queue` on `Waitlists (show_id, category_id, joined_at, id) WHERE status = 'ACTIVE'` -> Deterministic FIFO lookup.
* `idx_events_search` on `Events (type, status)` -> Fast customer browsing.
* `idx_bookings_customer` on `Bookings (customer_id)` -> Fast customer history view.
* `idx_outbox_pending` on `Outbox_Emails (status)` -> Fast email retry polling.

## 37. CONSTRAINT DESIGN
* **Composite Venue Integrity:** 
  * `Shows` requires `UNIQUE (id, venue_id)`.
  * `VenueSeats` requires `UNIQUE (id, venue_id)`.
  * `SeatCategories` requires `UNIQUE (id, venue_id)`.
  * `ShowSeats` requires `FOREIGN KEY (show_id, venue_id) REFERENCES Shows(id, venue_id)` and `FOREIGN KEY (venue_seat_id, venue_id) REFERENCES VenueSeats(id, venue_id)`.
  * `ShowPricing` requires `FOREIGN KEY (show_id, venue_id) REFERENCES Shows(id, venue_id)` and `FOREIGN KEY (category_id, venue_id) REFERENCES SeatCategories(id, venue_id)`.
* `UNIQUE (customer_id, idempotency_key)` on `Bookings`.
* `UNIQUE (show_id, venue_seat_id)` on `ShowSeats`.
* `UNIQUE (show_id, category_id)` on `ShowPricing`.

## 38. TRANSACTION BOUNDARIES

### Global Lock Ordering Rule
To prevent database deadlocks under high concurrency, all transactions must acquire locks in a strictly defined hierarchical and sequential order:
1. Parent Entities (e.g., `Bookings`, `Waitlists`)
2. Session Entities (e.g., `Holds`)
3. Resource Entities (`ShowSeats`, which MUST ALWAYS be acquired using `ORDER BY id ASC FOR UPDATE` when multiple seats are involved).

Consistent lock ordering minimizes deadlocks and ensures concurrent booking, expiry, cancellation, and waitlist operations safely interleave.

### Workflows
1. **New Seat Hold**: 
   * `BEGIN` 
   * -> Create `Hold` 
   * -> Lock required `ShowSeats` in deterministic ID order (`ORDER BY id ASC FOR UPDATE`) 
   * -> Verify `AVAILABLE` 
   * -> Update `ShowSeats` to `HELD` 
   * -> Create `HoldSeats` 
   * -> `COMMIT`.
2. **Booking Confirmation**: 
   * `BEGIN` 
   * -> Lock `Hold` (`FOR UPDATE`) 
   * -> Lock `ShowSeats` in deterministic ID order (`ORDER BY id ASC FOR UPDATE`) 
   * -> Create `Bookings` 
   * -> Update `Holds` to `CONVERTED` 
   * -> `COMMIT`.
3. **Hold Expiry**: 
   * `BEGIN` 
   * -> Lock `Hold` (`FOR UPDATE`) 
   * -> Verify `ACTIVE` 
   * -> Lock `ShowSeats` in deterministic ID order (`ORDER BY id ASC FOR UPDATE`) 
   * -> Release seats (Update `AVAILABLE`) 
   * -> Update `Hold` to `EXPIRED` 
   * -> `COMMIT`.
4. **Waitlist Offer**: 
   * `BEGIN` 
   * -> Coordinate waitlist row/offer safely (`FOR UPDATE SKIP LOCKED`) 
   * -> Create specialized `Hold` 
   * -> Lock `ShowSeat` (`FOR UPDATE`) 
   * -> Mark `HELD` 
   * -> Create `WaitlistOffer` 
   * -> `COMMIT`.
5. **Cancellation**: 
   * `BEGIN` 
   * -> Lock `Bookings` (`FOR UPDATE`) 
   * -> Lock `ShowSeats` in deterministic ID order (`ORDER BY id ASC FOR UPDATE`) 
   * -> Update `ShowSeats` to `AVAILABLE` 
   * -> `COMMIT`.
6. **Waitlist Offer Acceptance**: Same as Booking Confirmation (validates specialized `Hold`).
7. **Waitlist Offer Expiry**: Same as Hold Expiry + updates `WaitlistOffer` to `EXPIRED`.
8. **Event Publication**: `BEGIN` -> Lock `Event` -> Verify consistency -> Update `PUBLISHED` -> `COMMIT`.

## 39. FAILURE SCENARIOS
* **A. Two users select same seat**: Handled by Section 12 (Pessimistic locking prevents double `HELD`).
* **B. Hold expires while booking**: Handled by Section 11 (Locking `Holds` row protects transition).
* **C. Customer clicks Confirm twice**: Handled by Section 14 (Unique `idempotency_key` constraint).
* **D. Cancellation during waitlist assignment**: While a cancellation and a waitlist worker run concurrently, they are safely serialized. The background worker relies on row locks (`FOR UPDATE SKIP LOCKED`) and reads the committed `AVAILABLE` state of the `ShowSeat`. If both overlap, Postgres strictly orders the transactions guaranteeing exactly one valid assignment per seat without corruption.
* **E. Two waitlist workers same seat**: Handled by Section 20 (`FOR UPDATE SKIP LOCKED`).
* **F. Waitlist offer expires when accepted**: Handled exactly like Scenario B.
* **G. WebSocket disconnects**: Handled by Section 31 (Database remains authoritative, client refetches).
* **H. Email server fails**: Handled by Section 26 (Outbox pattern).
* **I. Organiser changes pricing**: Handled by Section 27 (Prices locked in `BookingItems`).
* **J. Admin modifies published venue**: Handled by Section 4 & 35 (Strict triggers enforce archival over structural mutation).

## 40. REQUIREMENT TRACEABILITY

| REQ ID | Database Object(s) | Constraints / Indexes / Tx | Explanation |
|---|---|---|---|
| REQ-001 | Events, Shows, Bookings, Waitlists | - | Core tables map to objective. |
| REQ-002 | Shows, Holds, Bookings, Users | FK customer_id | Input capture points. |
| REQ-003 | Bookings, Outbox_Emails | Tx: Booking Confirmation | Handles confirmed state and email async. |
| REQ-004 | Users, Roles | FK role_id | Role-based modeling. |
| REQ-005 | Users | UNIQUE (email) | Secure DB auth foundations. |
| REQ-006 | Venues, VenueSeats, Categories | Protect/Archival Triggers | Admin manages venue layouts safely. |
| REQ-007 | Events, Shows, ShowPricing | FK organiser_id | Organiser creates shows/pricing. |
| REQ-008 | Bookings, BookingItems | `price_at_booking_minor` | Historical summary/revenue aggregates. |
| REQ-009 | Events, Shows | Index on type/status | Fast event browsing. |
| REQ-010 | Bookings | Tx: Cancellation | Booking status -> CANCELLED safely. |
| REQ-011 | Events, Shows, ShowPricing | - | Event schema fields required. |
| REQ-012 | Venues, VenueSeats | FK venue_id | Base venues for events. |
| REQ-013 | VenueSeats | row, col | Structural physical mapping. |
| REQ-014 | SeatCategories | FK category_id | Category definition. |
| REQ-015 | ShowSeats | - | Data structure rendered by grid. |
| REQ-016 | ShowSeats | CHECK status IN (...) | Authoritative AVAILABLE/HELD/BOOKED. |
| REQ-017 | ShowSeats | Status = HELD | Prevents frontend visual selection. |
| REQ-018 | Holds, HoldSeats | expires_at | Temporary holds architecture. |
| REQ-019 | Holds | Worker polling / DB Expiry | DB authoritative expiration via polling. |
| REQ-020 | ShowSeats | `FOR UPDATE` | Row locking prevents concurrency. |
| REQ-021 | Bookings, Outbox_Emails | Outbox insert on commit | Email dispatch triggered securely. |
| REQ-022 | Bookings, Waitlists | Tx: Cancellation | Seat reverts -> waitlist worker polls. |
| REQ-023 | Waitlists | FK show_id, category_id | Entry generated when SOLD OUT. |
| REQ-024 | Waitlists | FK category_id | Queue scoped per-category. |
| REQ-025 | Waitlists, WaitlistOffers | `SKIP LOCKED` | Dequeue first user automatically. |
| REQ-026 | WaitlistOffers, Holds | `token`, `expires_at` | Secure link and TTL assignment. |
| REQ-027 | Holds, WaitlistOffers | Worker Polling | Seat offered to next in queue strictly by worker. |
| REQ-028 | Bookings | `booking_reference` | Unique string to encode in QR. |
| REQ-029 | Bookings | Database insert logic | Generated instantly inside Tx. |
| REQ-030 | Outbox_Emails | Payload storage | Asynchronous delivery architecture. |
| REQ-031 | Bookings, Shows | Aggregate Queries | Summaries run cleanly on DB. |
| REQ-032 | BookingItems | `price_at_booking_minor` | Revenue ignores current category price. |
| REQ-033 | Database APIs | - | API decoupled from raw Postgres logic. |
| REQ-034 | ShowSeats | Composite FK show_id+venue_id | Isolated per-show seat status stored. |
| REQ-035 | ShowSeats | App logic | DB changes trigger WS broadcasts. |
| REQ-036 | N/A | - | Database impact: NONE (Testing). |
| REQ-037 | DB Schema Definitions | - | Documentation mapped to reality. |
| REQ-038 | DB Architecture | Transaction Logic | System design writeup baseline. |
| REQ-039 | Postgres Instance | - | Hosted architecture compatible. |
| REQ-040 | Database Schema Scripts | - | Zip artifact preparation context. |
| REQ-041 | DB Optimizations | Global Lock Order | Aligning strictly with Evaluation Focus. |

## 41. DATABASE DESIGN REVIEW
* **Consistency Check**: Composite Foreign Keys absolutely block cross-venue seat configurations. 
* **Worker Isolation**: Postgres triggers are avoided for business flows. Background workers handle waitlist logic completely.
* **Booking Integrity Check**: `Bookings -> BookingItems` locks historical price data correctly, enforcing idempotency.
* **Waitlist Flow Check**: Re-using `Hold` mechanism guarantees Waitlist Offers seamlessly lock the seat without inventing 4th states.
* **Deadlock Prevention Check**: Enforcing the Global Lock Ordering Rule guarantees safe interleaved transaction scaling across hold, booking, expiry, and cancellation boundaries.
* No contradictions with `requirements.md` or `architecture.md`. All rules heavily enforced at the database layer.
