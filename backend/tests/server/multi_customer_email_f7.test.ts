import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { EmailWorker } from '../../src/workers/emailWorker.js';
import { emailService } from '../../src/services/emailService.js';
import { razorpayService } from '../../src/services/razorpayService.js';

describe('Multi-Customer Transactional Email Architecture & Failure Handling', () => {
    let alice_token: string, bob_token: string, charlie_token: string, org_token: string;
    let alice_id: string, bob_id: string, charlie_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let std_cat_id: string;
    let seatA_id: string, seatB_id: string, seatC_id: string;
    let alice_booking_id: string, bob_booking_id: string;

    const emailWorker = new EmailWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails");
            await client.query("DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%')))");
            await client.query("DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%'))");
            await client.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%')))");
            await client.query("DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%'))");
            await client.query("DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%'))");
            await client.query("DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%'))");
            await client.query("DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-multicust-%')");
            await client.query("DELETE FROM Events WHERE title LIKE 'test-multicust-%'");
            await client.query("DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-multicust-%')");
            await client.query("DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-multicust-%')");
            await client.query("DELETE FROM Venues WHERE name LIKE 'test-multicust-%'");
            await client.query("DELETE FROM Users WHERE email IN ('alice@example.com', 'bob@example.com', 'student@example.com', 'org-multicust@test.com')");
        } catch (err) {
            console.error('Cleanup error', err);
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanup();
        const client = await pool.connect();
        try {
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-multicust@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const uAlice = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('alice@example.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            alice_id = uAlice.rows[0].id;
            alice_token = jwt.sign({ sub: alice_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const uBob = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('bob@example.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            bob_id = uBob.rows[0].id;
            bob_token = jwt.sign({ sub: bob_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const uCharlie = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('student@example.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            charlie_id = uCharlie.rows[0].id;
            charlie_token = jwt.sign({ sub: charlie_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-multicust-venue') RETURNING id");
            venue_id = ven.rows[0].id;

            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            std_cat_id = cat.rows[0].id;

            const vsA = await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '1', $2) RETURNING id", [venue_id, std_cat_id]);
            const vsB = await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '2', $2) RETURNING id", [venue_id, std_cat_id]);
            const vsC = await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '3', $2) RETURNING id", [venue_id, std_cat_id]);

            const ev = await client.query("INSERT INTO Events (organiser_id, title, type, status) VALUES ($1, 'test-multicust-movie', 'MOVIE', 'PUBLISHED') RETURNING id", [org_id]);
            event_id = ev.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 2 hours', NOW() + INTERVAL '2 days') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query("INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 35000)", [show_id, std_cat_id, venue_id]);

            const ssA = await client.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'AVAILABLE') RETURNING id", [show_id, vsA.rows[0].id, venue_id]);
            seatA_id = ssA.rows[0].id;

            const ssB = await client.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'AVAILABLE') RETURNING id", [show_id, vsB.rows[0].id, venue_id]);
            seatB_id = ssB.rows[0].id;

            const ssC = await client.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'AVAILABLE') RETURNING id", [show_id, vsC.rows[0].id, venue_id]);
            seatC_id = ssC.rows[0].id;
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('1. Alice books seat A1 -> outbox queues email strictly to alice@example.com', async () => {
        // Hold seat
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${alice_token}`)
            .send({ show_id, show_seat_ids: [seatA_id] });
        assert.equal(holdRes.status, 201);
        const holdId = holdRes.body.id;

        // Payment order & mock signature
        const orderRes = await request(app).post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${alice_token}`)
            .send({ hold_id: holdId });
        assert.equal(orderRes.status, 201);
        const orderId = orderRes.body.order_id;
        const signature = razorpayService.generateTestSignature(orderId, 'pay_alice_1');

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${alice_token}`)
            .send({
                hold_id: holdId,
                idempotency_key: 'idem-alice-1',
                payment: {
                    razorpay_order_id: orderId,
                    razorpay_payment_id: 'pay_alice_1',
                    razorpay_signature: signature
                }
            });
        assert.equal(bookRes.status, 201);
        alice_booking_id = bookRes.body.booking.id;

        // Verify outbox record has to: alice@example.com
        const outboxRes = await pool.query('SELECT * FROM Outbox_Emails WHERE booking_id = $1', [alice_booking_id]);
        assert.equal(outboxRes.rowCount, 1);
        const payload = typeof outboxRes.rows[0].payload === 'string' ? JSON.parse(outboxRes.rows[0].payload) : outboxRes.rows[0].payload;
        assert.equal(payload.to, 'alice@example.com');
        assert.equal(outboxRes.rows[0].status, 'PENDING');
    });

    it('2. Bob books seat A2 -> outbox queues email strictly to bob@example.com', async () => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${bob_token}`)
            .send({ show_id, show_seat_ids: [seatB_id] });
        assert.equal(holdRes.status, 201);
        const holdId = holdRes.body.id;

        const orderRes = await request(app).post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${bob_token}`)
            .send({ hold_id: holdId });
        assert.equal(orderRes.status, 201);
        const orderId = orderRes.body.order_id;
        const signature = razorpayService.generateTestSignature(orderId, 'pay_bob_1');

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${bob_token}`)
            .send({
                hold_id: holdId,
                idempotency_key: 'idem-bob-1',
                payment: {
                    razorpay_order_id: orderId,
                    razorpay_payment_id: 'pay_bob_1',
                    razorpay_signature: signature
                }
            });
        assert.equal(bookRes.status, 201);
        bob_booking_id = bookRes.body.booking.id;

        const outboxRes = await pool.query('SELECT * FROM Outbox_Emails WHERE booking_id = $1', [bob_booking_id]);
        assert.equal(outboxRes.rowCount, 1);
        const payload = typeof outboxRes.rows[0].payload === 'string' ? JSON.parse(outboxRes.rows[0].payload) : outboxRes.rows[0].payload;
        assert.equal(payload.to, 'bob@example.com');
        assert.equal(outboxRes.rows[0].status, 'PENDING');
    });

    it('3. Worker / service dispatches emails with mock Brevo recording exact recipients', async () => {
        const dispatchedEmails: Array<{ to: string; subject: string }> = [];

        emailService.setMockDispatcher(async (opts) => {
            dispatchedEmails.push({ to: opts.to, subject: opts.subject });
            return { success: true, id: `brevo_msg_${Date.now()}` };
        });

        // Explicitly process or dispatch for Alice & Bob
        const aliceRes = await emailService.sendBookingConfirmation({
            to: 'alice@example.com',
            bookingId: alice_booking_id,
            bookingReference: 'BKG-ALICE-1',
            eventTitle: 'test-multicust-movie',
            eventType: 'MOVIE',
            startTime: new Date(),
            endTime: new Date(),
            venueName: 'test-multicust-venue',
            seats: [{ row: 'A', col: '1', categoryName: 'Standard', priceMinor: 35000 }],
            totalAmountMinor: 35000
        });
        assert.equal(aliceRes.success, true);

        const bobRes = await emailService.sendBookingConfirmation({
            to: 'bob@example.com',
            bookingId: bob_booking_id,
            bookingReference: 'BKG-BOB-1',
            eventTitle: 'test-multicust-movie',
            eventType: 'MOVIE',
            startTime: new Date(),
            endTime: new Date(),
            venueName: 'test-multicust-venue',
            seats: [{ row: 'A', col: '2', categoryName: 'Standard', priceMinor: 35000 }],
            totalAmountMinor: 35000
        });
        assert.equal(bobRes.success, true);

        // Verify exact recipient emails
        assert.equal(dispatchedEmails.length, 2);
        const recipientList = dispatchedEmails.map(d => d.to).sort();
        assert.deepEqual(recipientList, ['alice@example.com', 'bob@example.com']);
    });

    it('4. Alice cancels booking -> queues cancellation email only to alice@example.com', async () => {
        const cancelRes = await request(app).post(`/customer/bookings/${alice_booking_id}/cancel`)
            .set('Authorization', `Bearer ${alice_token}`);
        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.body.status, 'CANCELLED');

        const outboxRes = await pool.query(`
            SELECT * FROM Outbox_Emails 
            WHERE booking_id = $1 AND (payload->>'type' = 'BOOKING_CANCELLATION')
        `, [alice_booking_id]);
        assert.equal(outboxRes.rowCount, 1);
        const payload = typeof outboxRes.rows[0].payload === 'string' ? JSON.parse(outboxRes.rows[0].payload) : outboxRes.rows[0].payload;
        assert.equal(payload.to, 'alice@example.com');
    });

    it('5. Bob cannot access or resend Alice booking email (404 isolation)', async () => {
        const resendRes = await request(app).post(`/customer/bookings/${alice_booking_id}/resend-email`)
            .set('Authorization', `Bearer ${bob_token}`);
        assert.equal(resendRes.status, 404);

        const getRes = await request(app).get(`/customer/bookings/${alice_booking_id}`)
            .set('Authorization', `Bearer ${bob_token}`);
        assert.equal(getRes.status, 404);
    });

    it('6. When Brevo returns 400/403/500 / error -> worker marks outbox FAILED (never SENT)', async () => {
        await pool.query("DELETE FROM Outbox_Emails WHERE status = 'PENDING'");
        // Queue a resend confirmation for Bob
        const resendRes = await request(app).post(`/customer/bookings/${bob_booking_id}/resend-email`)
            .set('Authorization', `Bearer ${bob_token}`);
        assert.equal(resendRes.status, 200);

        // Configure mock Brevo dispatcher to simulate HTTP 400 / 403 / 500 error
        emailService.setMockDispatcher(async () => {
            return {
                success: false,
                error: 'Brevo error [unauthorized]: Invalid API key or unverified sender domain'
            };
        });

        const workerResult = await emailWorker.processEmails(5);
        assert.ok(workerResult.errors >= 1);

        // Verify outbox status is FAILED, not SENT!
        const latestOutbox = await pool.query(`
            SELECT status FROM Outbox_Emails 
            WHERE booking_id = $1 
            ORDER BY created_at DESC, id DESC 
            LIMIT 1
        `, [bob_booking_id]);
        assert.equal(latestOutbox.rows[0].status, 'FAILED');

        // Verify My Bookings API reports confirmation_email_status as FAILED
        const bookingsRes = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${bob_token}`);
        assert.equal(bookingsRes.status, 200);
        const bobBooking = bookingsRes.body.find((b: any) => b.id === bob_booking_id);
        assert.equal(bobBooking.confirmation_email_status, 'FAILED');
    });
});
