# CineTicket - Architecture Document

This architecture document outlines the technical design for the CineTicket platform, mapped strictly to requirements REQ-001 through REQ-041.

## 1. System Overview
The system will be a decoupled client-server web application.
* **Frontend:** A Single Page Application (SPA) divided into strictly separated role workspaces.
* **Backend:** A RESTful API server enforcing all authorization and business logic.
* **Database:** A relational database to ensure ACID compliance for booking transactions.
* **Real-time Engine:** A publish-subscribe (Pub/Sub) mechanism via WebSockets for pushing seat status updates.
* **Why:** Satisfies REQ-001, REQ-033, and REQ-039 by providing a standard, deployable web architecture.

## 2. Frontend Architecture & Workspace Structure
* **ARCHITECTURAL DECISION:** Use React.js with three strictly distinct authenticated workspaces. These are not merely UI toggles, but separate routing contexts with dedicated navigation.
* **Post-Login Routing:** Upon successful authentication, the system performs a role-based redirect to the appropriate workspace.
* **Customer Workspace:** The consumer experience containing only: Events (Movies/Concerts), selection, visual seat map, hold/checkout flow, booking history, cancellation, waitlist, QR ticket, and account management. Admin and Organiser controls are completely hidden.
* **Organiser Workspace:** Operational workspace containing: Dashboard, create/manage own events, show scheduling, per-category pricing, booking summaries, and revenue calculations.
* **Admin Workspace:** Infrastructure workspace containing: Venue management, venue creation, seat layout, and seat categories. Admin registration is handled via provisioning, not public signup.
* **Why:** Satisfies REQ-004, REQ-006, REQ-007, and REQ-009 by structurally isolating the required interfaces.

## 3. Backend API Architecture
* **ARCHITECTURAL DECISION:** Use Node.js with Express (or Fastify).
* **Design:** The API will expose REST endpoints for users, events, shows, venues, seats, holds, and bookings.
* **Why:** Node.js handles asynchronous I/O efficiently, highly beneficial for handling concurrent requests (REQ-020) and real-time connections (REQ-035).

## 4. Authentication Architecture
* **ARCHITECTURAL DECISION:** Use JSON Web Tokens (JWT).
* **Design:** On login, the backend verifies credentials and issues a JWT containing the user ID and role. The frontend passes this token in the `Authorization` header.
* **Why:** Satisfies REQ-005.

## 5. Role-based Authorization & Security Boundaries
* **Design:** The frontend is not the security boundary; the backend remains completely authoritative. API middleware will decode the JWT and strictly enforce access rules:
  * Customer attempting to access `/admin` or `/organiser` routes yields `403 FORBIDDEN`.
  * Organisers attempting to access `/admin` routes yields `403 FORBIDDEN`.
  * **Ownership Checks:** Organiser A accessing Organiser B's event yields `403 FORBIDDEN`. Organisers can only operate on their own events.
* **Why:** Satisfies REQ-004, REQ-006, REQ-007, and REQ-009 with strict server-side guarantees.

## 6. Database Architecture
* **ARCHITECTURAL DECISION:** Use PostgreSQL.
* **Design:** Relational database with strict foreign keys to ensure data integrity.
* **Why:** Satisfies REQ-034. PostgreSQL provides row-level locking capabilities essential for concurrency protection (REQ-020).

## 7. Seat-map Architecture
* **Design:** A `Venues` table linked to a `VenueSeats` table. Each `VenueSeat` defines its physical position (e.g., row 'A', column 5) and maps to a `SeatCategory` (e.g., Premium).
* **Why:** Satisfies REQ-012, REQ-013, and REQ-014.

## 8. Event Structure & Per-show Seat Inventory Architecture
* **ARCHITECTURAL DECISION:** Use ONE shared `Event` entity with a controlled classification type (`MOVIE` or `CONCERT`). Both types use the exact same booking architecture. No separate tables for movies vs. concerts are created.
* **Design:** A hierarchical structure: `Event` -> `Show` -> `ShowSeat` -> `VenueSeat`.
  * `Events`: Tracks the generic movie/concert (e.g., "Avengers" or "Arijit Singh Live").
  * `Shows`: Represents a specific occurrence (date/time) of an event. Each show maintains an entirely independent seat inventory.
  * `ShowSeats`: Maps `VenueSeats` to a specific `Show`.
* **Why:** Satisfies REQ-011 and REQ-034 by ensuring that seat statuses are tracked independently for every specific instance, while elegantly satisfying the PDF's requirement to support both movies and concerts via a single unified implementation decision.

## 9. Seat Status Lifecycle
* **Design:** The core lifecycle is strictly:
  1. `AVAILABLE` (Default)
  2. `HELD` (When a customer selects a seat, pending booking confirmation)
  3. `BOOKED` (Upon successful booking confirmation)
  4. `AVAILABLE` (If hold TTL expires, checkout abandoned, or booking cancelled)
* **Why:** Satisfies REQ-016, REQ-019, and REQ-022. Waitlist allocations are handled separately without needing a distinct static seat status in the core lifecycle.

## 10. Real-time Seat Update Architecture
* **ARCHITECTURAL DECISION:** Use WebSockets (e.g., Socket.io).
* **Design:** When a `ShowSeat` status changes in the DB, the backend emits a WebSocket event to all clients subscribed to a strictly show-scoped room: `show:{showId}`.
* **Why:** Satisfies REQ-017 and REQ-035. Show-scoped rooms ensure users only receive updates for the specific show they are viewing, preventing data leakage across different shows of the same event.

## 11. Seat Hold Architecture
* **Design:** When a seat is selected, a row in a `Holds` table is created linking the `user_id` and `show_seat_id`, and the `ShowSeat` status updates to `HELD`.
* **Why:** Satisfies REQ-018.

## 12. Configurable TTL Architecture
* **Design:** The system will store a `HOLD_TTL_SECONDS` variable. When a hold is created, the system calculates `expires_at = current_time + HOLD_TTL_SECONDS` and saves it on the hold record.
* **Why:** Satisfies REQ-018 and REQ-019 regarding configurability.

## 13. Automatic Hold-release Architecture
* **ARCHITECTURAL DECISION:** Use PostgreSQL + a background worker/scheduled expiry processor.
* **Design:** A worker periodically queries PostgreSQL for `Holds` where `expires_at < current_time`. Expired holds trigger an auto-release function that deletes the hold, sets `ShowSeat` back to `AVAILABLE`, and broadcasts a WebSocket update.
* **Why:** Satisfies REQ-019 effectively using a single, unified database architecture.

## 14. Concurrency Protection Architecture
* **Design:** Use database-level row locking. When a customer attempts to hold or book a seat, the system uses a transaction with `SELECT ... FOR UPDATE`. If two users request the same seat simultaneously, the database locks the row for the first user. The second request will read the updated `HELD` status and return an error.
* **Why:** Satisfies REQ-020.

## 15. Booking Transaction Architecture
* **Design:** A database transaction groups the final booking confirmation, the destruction of the `Hold` record, the creation of a `Booking` record with stored historical pricing (`price_at_booking`), and updating the `ShowSeat` to `BOOKED`.
* **Why:** Satisfies REQ-003 and prevents orphaned records.

## 16. Cancellation Architecture
* **Design:** Customer initiates cancellation via API. The system updates the `Booking` status to `CANCELLED` and transitions the `ShowSeat` back to `AVAILABLE`. A post-cancellation hook then independently triggers the waitlist logic to create a separate hold/offer mechanism.
* **Why:** Satisfies REQ-010 and REQ-022.

## 17. Category-specific Waitlist Architecture
* **Design:** A `Waitlist` table storing `user_id`, `show_id`, `category_id` (e.g., Premium), and `created_at` (for queue ordering).
* **Why:** Satisfies REQ-023 and REQ-024.

## 18. Automatic Waitlist Assignment Architecture
* **Design:** Upon cancellation, the system queries the `Waitlist` table for the oldest entry matching the canceled seat's `show_id` and `category_id`. If a user is found, the system generates a separate waitlist offer mechanism for them.
* **Why:** Satisfies REQ-025.

## 19. Time-limited Waitlist Offer Architecture
* **Design:** A `WaitlistOffers` table is created for the assigned user, with an `expires_at` column. An email is dispatched with a unique tokenized link. The same PostgreSQL background scheduler used for seat holds monitors for expired offers. If it expires, the system attempts to offer it to the next user in the waitlist queue.
* **Why:** Satisfies REQ-026 and REQ-027.

## 20. QR Generation Architecture
* **ARCHITECTURAL DECISION:** Use a backend QR library.
* **Design:** Upon successful booking confirmation, the backend generates a QR code image buffer containing a unique booking reference string/UUID.
* **Why:** Satisfies REQ-028 and REQ-029.

## 21. Email Delivery Architecture
* **ARCHITECTURAL DECISION:** Use Nodemailer with a free-tier SMTP provider.
* **Design:** The backend constructs an HTML email template, attaches the generated QR code buffer inline, and sends it asynchronously to avoid blocking the booking confirmation response.
* **Why:** Satisfies REQ-021 and REQ-030.

## 22. Organiser Booking/Revenue Architecture
* **Design:** Analytical queries grouping by event/show. Total revenue is strictly calculated using historical pricing stored at the time of booking (e.g., `SUM(price_at_booking)`) on the `BookingItem` or `Booking` level. It does *not* calculate based on the current live category price.
* **Why:** Satisfies REQ-008, REQ-031, REQ-032 while correctly handling scenarios where organisers change category prices after early bookings were made.

## 23. API Documentation Approach
* **ARCHITECTURAL DECISION:** Use Swagger/OpenAPI.
* **Design:** API routes will be documented using OpenAPI specifications, providing a visual playground for endpoints, payloads, and auth requirements.
* **Why:** Satisfies REQ-033 and REQ-037.

## 24. Deployment Architecture
* **Design:** The frontend will be deployed on Vercel. The Node.js backend and PostgreSQL database will be deployed on Render or Railway.
* **Why:** Satisfies REQ-039.

## 25. Security Boundaries
* **Design:** Data validation via schema libraries (e.g., Zod). CORS configured to only allow requests from the deployed Vercel frontend. No sensitive admin routes exposed without strict JWT role verification.

## 26. Error-handling Strategy
* **Design:** Centralized error-handling middleware. Expected conflicts (like seat already held) return HTTP 409 Conflict. Validation failures return HTTP 400.

## 27. Data-flow Diagrams

### Seat Hold & Concurrency Flow
```mermaid
sequenceDiagram
    participant UserA as Customer A
    participant UserB as Customer B
    participant API
    participant DB as Database (Postgres)
    
    UserA->>API: Select Seat X
    UserB->>API: Select Seat X (simultaneous)
    API->>DB: BEGIN TX
    API->>DB: SELECT * FROM ShowSeats WHERE id = X FOR UPDATE
    DB-->>API: Row Locked for UserA
    API->>DB: UPDATE status = HELD
    API->>DB: COMMIT
    API-->>UserA: Success
    API->>DB: BEGIN TX for UserB
    API->>DB: SELECT ... FOR UPDATE (Reads HELD)
    API->>DB: ROLLBACK
    API-->>UserB: Error: Seat Unavailable
```

### Waitlist Flow
```mermaid
sequenceDiagram
    participant Customer
    participant API
    participant DB
    participant WaitlistWorker
    participant NextUser
    
    Customer->>API: Cancel Booking
    API->>DB: Update Booking -> Cancelled
    API->>DB: Update ShowSeat -> AVAILABLE
    WaitlistWorker->>DB: Hook: Find oldest Waitlist entry for Show+Category
    WaitlistWorker->>DB: Create WaitlistOffer (with TTL)
    WaitlistWorker->>NextUser: Send Email with Time-Limited Link
```

---

## Requirement Traceability Table

| REQ ID | Architecture Component | Reason |
|--------|------------------------|--------|
| REQ-001 | System Overview | High-level mapping of all goals. |
| REQ-002 | Frontend/Backend Routing | Forms for input capture. |
| REQ-003 | Waitlist/Email/Booking | Managing complete flow output. |
| REQ-004 | Frontend/Backend Workspaces | Three distinct workspaces with role-based routing and isolation. |
| REQ-005 | Authentication/DB | Reg/Login routes with secure DB hashing. |
| REQ-006 | Admin Workspace | Admin workspace for modifying Venue tables. |
| REQ-007 | Organiser Workspace | Organiser workspace for modifying Event tables (with strict ownership checks). |
| REQ-008 | Organiser Workspace | Dashboard aggregation logic. |
| REQ-009 | Customer Workspace | Browse/Filter events exclusive to the customer workspace. |
| REQ-010 | Booking/Cancellation | API endpoints to manage user-owned records. |
| REQ-011 | Event Structure | Event schema field constraints unified for both movies and concerts. |
| REQ-012 | DB Architecture | Venue schema base structures. |
| REQ-013 | Seat-map Architecture | Mapping physical layouts in DB. |
| REQ-014 | DB Architecture | Seat categories tied to pricing. |
| REQ-015 | Frontend Architecture | React grid component rendering visual map. |
| REQ-016 | Real-time Architecture | DB statuses propagated to UI. |
| REQ-017 | Real-time Architecture | WebSockets broadcasting 'HELD' via strictly `show:{showId}` scoped rooms. |
| REQ-018 | Seat Hold Architecture | API creating temporary holds. |
| REQ-019 | Hold-release Architecture | Scheduler polling DB expirations. |
| REQ-020 | Concurrency Protection | `SELECT ... FOR UPDATE` row locking. |
| REQ-021 | Email/Booking | Triggering SMTP upon booking confirmation. |
| REQ-022 | Cancellation Architecture | Cancellation hook invoking waitlist. |
| REQ-023 | Waitlist Architecture | UI/API fallback when show sold out. |
| REQ-024 | Waitlist Architecture | Waitlist DB constrained per-category. |
| REQ-025 | Waitlist Assignment | Automated queue dequeuing. |
| REQ-026 | Time-limited Offer | Expiring offer links and email dispatch. |
| REQ-027 | Waitlist Worker | Scheduler rolling over expired offers. |
| REQ-028 | QR Architecture | Encoding UUID into QR buffer. |
| REQ-029 | QR Architecture | Synchronous generation on booking success. |
| REQ-030 | Email Architecture | Free-tier SMTP integration. |
| REQ-031 | Organiser Architecture | Summary counting endpoints. |
| REQ-032 | Organiser Architecture | Revenue calculation using historical `price_at_booking`. |
| REQ-033 | API Architecture | REST structure and decoupled client. |
| REQ-034 | DB Architecture | Schema hierarchy (`Event` -> `Show` -> `ShowSeat`). |
| REQ-035 | Real-time Architecture | WebSockets for fast UI updates. |
| REQ-036 | N/A | (Testing not specified) |
| REQ-037 | API Docs / Deliverables | Swagger implementation & Markdown. |
| REQ-038 | Deliverables | 800-word design document. |
| REQ-039 | Deployment | Vercel / Render configuration. |
| REQ-040 | Deliverables | Final packing of artifacts. |
| REQ-041 | System Overview | System aligned with evaluation focus. |

---

## Final Review

### Architecture Decisions (Beyond PDF Requirements)
1. **Tech Stack:** Node.js/Express, React.js, PostgreSQL. Chosen for optimal web development, concurrency (Postgres), and dynamic UIs (React).
2. **Single Event Table:** `MOVIE` and `CONCERT` classifications are managed dynamically via a `type` column on a unified `Events` table instead of disparate engines.
3. **Real-time Engine:** WebSockets (Socket.io) with strictly show-scoped rooms.
4. **Scheduler:** A PostgreSQL background worker (e.g., cron or Node interval) for TTL evaluation, utilizing a unified database.
5. **Auth & Routing:** JWT with strict role-based post-login routing and server-side RBAC validation.

### Assumptions
* A free tier SMTP service will not heavily rate-limit development/testing emails.
* Event instances (Shows) are separated from generic Events to support independent seat inventories correctly.

### Risks
* **WebSocket drops:** Mobile clients might drop WebSocket connections requiring robust reconnection logic.
* **Email Delivery delays:** Generating QR codes and sending emails synchronously might block the booking API response; mitigation is async processing.

### Requirements that remain implementation decisions
* Exact database schema definitions.
* Specific visual layout choices for the React frontend.
* The exact library used for QR code generation.
* The precise TTL duration for waitlist offers.
