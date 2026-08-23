# Ticket Booking System Requirements

This document captures all requirements extracted strictly from the "Ticket Booking System" PDF without any external assumptions.

## 1. Project Objective

**REQ-001**
* **Requirement:** Build a ticket booking platform for movies and concerts where customers book seats from a visual map, held seats auto-release on checkout abandonment, sold-out events have a waitlist with automatic seat assignment on cancellation, and every confirmed booking produces an email with a QR code ticket.
* **Source section/page:** Objective, Page 1
* **Acceptance condition:** Platform supports movie/concert events, features a visual seat map, auto-releases abandoned seats, automates waitlist assignments, and emails QR tickets on booking.

## 2. Scope

**REQ-002**
* **Requirement:** The system input must include Event selection, seat selection, and customer details.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Users can select events, seats, and provide their details.

**REQ-003**
* **Requirement:** The system output must include Confirmed booking, QR code ticket via email, and waitlist management on cancellation.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** System generates confirmed bookings, sends QR emails, and manages waitlist processing on cancellations.

## 3. User Roles

**REQ-004**
* **Requirement:** The system must support role-based authentication with three roles: customer, organiser, and admin.
* **Source section/page:** Technical Expectations, Page 1
* **Acceptance condition:** The system identifies and authorizes users as either a customer, organiser, or admin.

## 4. Authentication

**REQ-005**
* **Requirement:** Organisers and Customers must be able to register and log in. Database must use role-based auth.
* **Source section/page:** Scope of Work & Technical Expectations, Page 1
* **Acceptance condition:** Registration and login flows are functional for customers and organisers, securely verified via the database using role-based auth.

## 5. Admin Requirements

**REQ-006**
* **Requirement:** Admin creates and manages venues with seat layout and seat categories (e.g. Premium, Standard).
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Admin interface allows creation and management of venues, defining physical seat layouts and assigning seat categories.

## 6. Organiser Requirements

**REQ-007**
* **Requirement:** Organiser can register, log in, and create movie or event listings with venue, date, time, and per-category pricing.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Logged-in organisers can successfully create events mapped to a venue with date, time, and specific prices for different seat categories.

**REQ-008**
* **Requirement:** Organiser can view booking summary and revenue per event.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Organiser dashboard displays a summary of bookings and total revenue calculated per event.

## 7. Customer Requirements

**REQ-009**
* **Requirement:** Customer can register, log in, browse and filter events.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Logged-in customers can view a list of events and apply filters to find specific events.

**REQ-010**
* **Requirement:** Customer can view booking history and cancel a booking.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Customers have a dedicated view to see past/current bookings and a mechanism to cancel an active booking.

## 8. Event/Movie Requirements

**REQ-011**
* **Requirement:** Movie or event listings must include a venue, date, time, and per-category pricing.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** An event record cannot be created without specifying its venue, date, time, and price mapping for seat categories.

## 9. Venue Requirements

**REQ-012**
* **Requirement:** Venues must be created and managed by the Admin, including seat layout and seat categories.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Venues act as a base entity containing structural seat layouts that can be reused or assigned to events.

## 10. Seat Layout Requirements

**REQ-013**
* **Requirement:** Venues must have a defined seat layout.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** System stores and represents a physical or logical arrangement of seats for a venue.

## 11. Seat Category Requirements

**REQ-014**
* **Requirement:** Seats must have assigned categories (e.g., Premium, Standard) with per-category pricing.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Every seat belongs to a category, and event creators can set a specific monetary value for each category.

## 12. Seat Map Requirements

**REQ-015**
* **Requirement:** System must provide a visual seat map rendered as a visual grid on the frontend.
* **Source section/page:** Scope of Work & Technical Expectations, Page 1
* **Acceptance condition:** Customers interacting with an event see a grid-like visual representation of all seats.

## 13. Seat Availability Requirements

**REQ-016**
* **Requirement:** The visual seat map must show real-time seat status (available / held / booked).
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Customers can clearly distinguish available, held, and booked seats via the visual interface.

**REQ-017**
* **Requirement:** Held seats must be shown as unavailable to other customers.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** If Customer A holds a seat, Customer B's view marks that seat as unavailable.

## 14. Seat Hold Requirements

**REQ-018**
* **Requirement:** When a customer selects seats, the system places a hold with a configurable TTL (e.g., 10 minutes).
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Selecting a seat temporarily reserves it exclusively for the user for a defined duration.

## 15. Hold TTL / Auto-release

**REQ-019**
* **Requirement:** If customer abandons checkout, held seats are auto-released. Seat hold TTL must be enforced via scheduler or database-level expiry; seat status updated on release.
* **Source section/page:** Scope of Work & Technical Expectations, Page 1
* **Acceptance condition:** Seats automatically transition from "held" to "available" once the TTL expires or checkout is abandoned, managed by DB expiry or a scheduler.

## 16. Concurrency Protection

**REQ-020**
* **Requirement:** System must prevent two customers from holding or booking the same seat simultaneously.
* **Source section/page:** Scope of Work & Technical Expectations, Page 1
* **Acceptance condition:** Simultaneous requests for the exact same seat result in only one successful hold/booking, while the other fails with a clean error.

## 17. Booking Requirements

**REQ-021**
* **Requirement:** On successful booking, customer receives an email with a QR code ticket.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** The system successfully transitions a seat to "booked" status and triggers an email dispatch.

## 18. Cancellation Requirements

**REQ-022**
* **Requirement:** Customer can view booking history and cancel a booking, which triggers the waitlist flow if applicable.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Cancelling a booking updates the seat status and immediately checks/triggers the waitlist queue.

## 19. Waitlist Requirements

**REQ-023**
* **Requirement:** When an event is sold out, a customer can join a waitlist for a specific seat category.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Users see a waitlist option for fully booked categories instead of seat selection.

## 20. Waitlist Category Rules

**REQ-024**
* **Requirement:** Waitlist queue must be maintained per seat category.
* **Source section/page:** Technical Expectations, Page 1
* **Acceptance condition:** Customers wait for any seat in "Premium", rather than a specific exact seat (e.g., A12).

## 21. Automatic Waitlist Assignment

**REQ-025**
* **Requirement:** When a booking is cancelled, the seat is automatically offered to the next customer on the waitlist.
* **Source section/page:** Scope of Work & Technical Expectations, Page 1
* **Acceptance condition:** System automatically dequeues the first user in the waitlist for the matched category upon cancellation.

## 22. Time-limited Waitlist Offers

**REQ-026**
* **Requirement:** The waitlisted customer receives an email notification with a time-limited link to complete the booking.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Waitlist offer emails contain a unique link with a strict expiration time.

**REQ-027**
* **Requirement:** If the waitlisted customer does not complete booking within the time limit, the seat is offered to the next in line.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** The system auto-expires the offer link and automatically notifies the next user in the queue.

## 23. QR Ticket Requirements

**REQ-028**
* **Requirement:** QR code ticket must encode the booking reference.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Scanning the generated QR code reveals the unique booking reference string.

**REQ-029**
* **Requirement:** QR code generation must happen on booking.
* **Source section/page:** Technical Expectations, Page 1
* **Acceptance condition:** The system programmatically generates a QR code image/data upon successful payment/confirmation.

## 24. Email Requirements

**REQ-030**
* **Requirement:** Email delivery must include the QR code (using any free tier service).
* **Source section/page:** Technical Expectations, Page 1
* **Acceptance condition:** The customer receives a formatted email containing the generated QR code.

## 25. Organiser Booking Summary

**REQ-031**
* **Requirement:** Organiser can view a booking summary per event.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** Organisers have a dashboard showing total tickets sold, held, and available per event.

## 26. Revenue Requirements

**REQ-032**
* **Requirement:** Organiser can view revenue per event.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** The dashboard calculates and displays total revenue based on confirmed bookings and seat category prices.

## 27. Backend/API Requirements

**REQ-033**
* **Requirement:** Must include a Backend API, Frontend, and API docs.
* **Source section/page:** Technical Expectations & Deliverables, Page 1
* **Acceptance condition:** The architecture is decoupled into a frontend and a backend API. API documentation is provided.

## 28. Database Requirements

**REQ-034**
* **Requirement:** Seat map must be stored per show with per-seat status in the database. DB Schema must be documented.
* **Source section/page:** Technical Expectations & Deliverables, Page 1
* **Acceptance condition:** The database schema tracks individual seats mapped to specific shows, carrying dynamic status flags.

## 29. Real-time Requirements

**REQ-035**
* **Requirement:** Seat map updates in real time on the frontend.
* **Source section/page:** Scope of Work, Page 1
* **Acceptance condition:** If a seat changes from 'available' to 'held', active viewing clients see the update without a manual page refresh.

## 30. Testing Requirements

**REQ-036**
* **Requirement:** Not specified by the PDF.
* **Source section/page:** N/A
* **Acceptance condition:** N/A

## 31. Documentation Requirements

**REQ-037**
* **Requirement:** Must provide a README with setup guide, `.env.example`, API docs, DB schema, and seat hold/waitlist logic explanation.
* **Source section/page:** Deliverables, Page 1
* **Acceptance condition:** All mentioned documentation artifacts are present in the final submission.

**REQ-038**
* **Requirement:** System design write-up (800 words max) covering seat hold and TTL mechanism, concurrency prevention, waitlist auto-assignment flow, and time-limited offer handling.
* **Source section/page:** Deliverables, Page 2
* **Acceptance condition:** A design document meeting the exact criteria and word limit is provided.

## 32. Deployment Requirements

**REQ-039**
* **Requirement:** Application must be hosted and URL provided (Vercel, Render, Railway, or similar).
* **Source section/page:** Deliverables, Page 1
* **Acceptance condition:** A live, accessible link to the working application is included in the submission.

## 33. Deliverables

**REQ-040**
* **Requirement:** 1. Zip file with complete source code. 2. README. 3. Hosted application URL. 4. System design write-up.
* **Source section/page:** Deliverables, Page 1 & 2
* **Acceptance condition:** The final submission package includes all four strictly requested items.

## 34. Evaluation Criteria / Evaluation Focus

**REQ-041**
* **Requirement:** Implementation must successfully demonstrate: Seat hold TTL & auto-release, Concurrency protection, Waitlist auto-assignment & time-limited flow, Seat map real-time updates, QR code email delivery, API design and code structure.
* **Source section/page:** Evaluation Focus, Page 2
* **Acceptance condition:** All focus areas heavily influence architectural and implementation priorities.


---

## Requirement Coverage Checklist

- [ ] REQ-001: Project Objective (Platform features)
- [ ] REQ-002: Scope Input 
- [ ] REQ-003: Scope Output 
- [ ] REQ-004: User Roles 
- [ ] REQ-005: Authentication 
- [ ] REQ-006: Admin Venue Creation
- [ ] REQ-007: Organiser Event Creation
- [ ] REQ-008: Organiser Analytics
- [ ] REQ-009: Customer Event Browsing
- [ ] REQ-010: Customer Booking Management
- [ ] REQ-011: Event Details Requirements
- [ ] REQ-012: Venue Management
- [ ] REQ-013: Seat Layout
- [ ] REQ-014: Seat Categories & Pricing
- [ ] REQ-015: Visual Seat Map Rendering
- [ ] REQ-016: Real-time Seat Status Visibility
- [ ] REQ-017: Held Seats Unavailability
- [ ] REQ-018: Seat Hold Action & TTL
- [ ] REQ-019: Auto-Release via Scheduler/DB
- [ ] REQ-020: Concurrency Protection
- [ ] REQ-021: Booking Confirmation & QR Code
- [ ] REQ-022: Cancellation Triggers Waitlist
- [ ] REQ-023: Waitlist Entry on Sold Out
- [ ] REQ-024: Waitlist Queued per Category
- [ ] REQ-025: Automatic Seat Offer on Cancellation
- [ ] REQ-026: Time-limited Offer Link via Email
- [ ] REQ-027: Waitlist Offer Expiry & Next-in-line
- [ ] REQ-028: QR Encodes Booking Reference
- [ ] REQ-029: QR Generation on Booking
- [ ] REQ-030: Email Delivery via Free Tier
- [ ] REQ-031: Organiser Booking Summary
- [ ] REQ-032: Organiser Revenue View
- [ ] REQ-033: API / Frontend Decoupling
- [ ] REQ-034: Database Storage of Seat Map & Status
- [ ] REQ-035: Real-time Frontend Updates
- [ ] REQ-036: Testing (Not specified)
- [ ] REQ-037: Technical Documentation (README, etc.)
- [ ] REQ-038: System Design Write-up (800 words max)
- [ ] REQ-039: Hosted URL Requirement
- [ ] REQ-040: Final Deliverable Package Content
- [ ] REQ-041: Evaluation Focus Alignment
