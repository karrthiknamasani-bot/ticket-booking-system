import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { EmailWorker } from '../../src/workers/emailWorker.js';
import { generateQRDataURI } from '../../src/lib/qr.js';

describe('Booking Email & Outbox Worker Integration', () => {
    let cust_token: string, org_token: string;
    let cust_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let category_id: string;
    let s1_id: string, s2_id: string;

    const emailWorker = new EmailWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails WHERE status = 'PENDING'");
            await client.query(`DELETE FROM Outbox_Emails WHERE waitlist_offer_id IN (SELECT id FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))))`);
            await client.query(`DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%')))`);
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))`);
            
            await client.query(`DELETE FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))) OR hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%')))`);
            await client.query(`DELETE FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))`);
            
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-eml-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-eml-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-eml-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-eml-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-eml-%'`);
            
            await client.query(`DELETE FROM Users WHERE email LIKE '%-eml@test.com'`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-eml@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-eml@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            cust_id = cust.rows[0].id;
            cust_token = jwt.sign({ sub: cust_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-eml-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            category_id = cat.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2)
            `, [venue_id, category_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-eml-evt', 'CONCERT', $1) RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 50000)`, [show_id, category_id, venue_id]);

            const seats = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show_id]);
            s1_id = seats.rows[0].id; 
            s2_id = seats.rows[1].id;
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('Atomic booking confirmation inserts pending outbox record, worker processes it and generates QR ticket payload', async () => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${cust_token}`)
            .send({ show_id, show_seat_ids: [s1_id] });
        const holdId = holdRes.body.id;

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${cust_token}`)
            .send({ hold_id: holdId, idempotency_key: 'eml-idempotency-1' });
        
        assert.equal(bookRes.status, 201);
        const booking = bookRes.body.booking;

        // Verify outbox has pending email
        const outboxRes = await pool.query('SELECT * FROM Outbox_Emails WHERE booking_id = $1', [booking.id]);
        assert.equal(outboxRes.rowCount, 1);
        assert.equal(outboxRes.rows[0].status, 'PENDING');
        const payload = outboxRes.rows[0].payload;
        assert.equal(payload.booking_reference, booking.booking_reference);
        assert.equal(payload.to, 'cust-eml@test.com');

        // Test lightweight QR generator utility contains booking reference
        const qrString = generateQRDataURI(booking.booking_reference);
        assert.ok(qrString.startsWith('data:image/svg+xml;base64,'));
        const decodedSvg = Buffer.from(qrString.split(',')[1], 'base64').toString('utf8');
        assert.ok(decodedSvg.includes(booking.booking_reference));

        // Process email queue
        const workerRes = await emailWorker.processEmails(1);
        assert.equal(workerRes.processed, 1);
        assert.equal(workerRes.errors, 0);

        // Verify outbox status transitioned to SENT
        const outboxCheck = await pool.query('SELECT status FROM Outbox_Emails WHERE booking_id = $1', [booking.id]);
        assert.equal(outboxCheck.rows[0].status, 'SENT');
    });

    it('Failed worker marks outbox status as FAILED', async () => {
        // Manually insert an invalid outbox record (e.g. missing payload fields that cause email processing exception)
        const dummyBookingId = '00000000-0000-0000-0000-000000000000'; // Or create a dummy booking
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${cust_token}`)
            .send({ show_id, show_seat_ids: [s2_id] });
        const holdId = holdRes.body.id;

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${cust_token}`)
            .send({ hold_id: holdId, idempotency_key: 'eml-idempotency-2' });
        
        const bookingId = bookRes.body.booking.id;

        // Clear other pending emails and update the target outbox record to invalid payload
        await pool.query("DELETE FROM Outbox_Emails WHERE status = 'PENDING' AND booking_id != $1", [bookingId]);
        await pool.query("UPDATE Outbox_Emails SET payload = '{}', status = 'PENDING' WHERE booking_id = $1", [bookingId]);

        const workerRes = await emailWorker.processEmails(1);
        assert.equal(workerRes.processed, 0);
        assert.equal(workerRes.errors, 1);

        const outboxCheck = await pool.query('SELECT status FROM Outbox_Emails WHERE booking_id = $1', [bookingId]);
        assert.equal(outboxCheck.rows[0].status, 'FAILED');
    });

    it('Concurrent email workers -> exactly one worker processes the record (SKIP LOCKED)', async () => {
        await pool.query("DELETE FROM Outbox_Emails WHERE status = 'PENDING'");
        // Insert a new valid outbox email
        const client = await pool.connect();
        try {
            const hRes = await client.query("INSERT INTO Holds (customer_id, show_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '10 minutes') RETURNING id", [cust_id, show_id]);
            const holdId = hRes.rows[0].id;
            
            const bRes = await client.query("INSERT INTO Bookings (customer_id, show_id, booking_reference, idempotency_key) VALUES ($1, $2, 'BKG-EMLCONC', 'eml-idempotency-conc') RETURNING id", [cust_id, show_id]);
            const bookingId = bRes.rows[0].id;

            const emailPayload = { to: 'cust-eml@test.com', booking_reference: 'BKG-EMLCONC' };
            await client.query("INSERT INTO Outbox_Emails (booking_id, payload, status) VALUES ($1, $2, 'PENDING')", [bookingId, JSON.stringify(emailPayload)]);

            const workerA = new EmailWorker();
            const workerB = new EmailWorker();

            const results = await Promise.all([
                workerA.processEmails(1),
                workerB.processEmails(1)
            ]);

            const totalProcessed = results[0].processed + results[1].processed;
            assert.equal(totalProcessed, 1); // Only one worker succeeded, the other found SKIP LOCKED / NO_WORK
        } finally {
            client.release();
        }
    });

    it('EmailWorker processes waitlist offer emails and transitions status to SENT', async () => {
        await pool.query("DELETE FROM Outbox_Emails WHERE status = 'PENDING'");
        const client = await pool.connect();
        try {
            const hRes = await client.query("INSERT INTO Holds (customer_id, show_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '10 minutes') RETURNING id", [cust_id, show_id]);
            const holdId = hRes.rows[0].id;

            const wlRes = await client.query("INSERT INTO Waitlists (customer_id, show_id, category_id, venue_id, status) VALUES ($1, $2, $3, $4, 'FULFILLED') RETURNING id", [cust_id, show_id, category_id, venue_id]);
            const wlId = wlRes.rows[0].id;

            const woRes = await client.query("INSERT INTO WaitlistOffers (waitlist_id, hold_id, expires_at, status) VALUES ($1, $2, NOW() + INTERVAL '10 minutes', 'PENDING') RETURNING id, token", [wlId, holdId]);
            const offerId = woRes.rows[0].id;
            const offerToken = woRes.rows[0].token;

            const emailPayload = {
                to: 'cust-eml@test.com',
                subject: 'Seat Offer for Event',
                type: 'WAITLIST_OFFER',
                waitlist_offer_id: offerId,
                token: offerToken,
                expires_at: new Date(Date.now() + 600000).toISOString(),
                event_title: 'test-eml-evt',
                booking_link: `/customer/waitlist-offers/${offerId}/accept?token=${offerToken}`
            };

            await client.query("INSERT INTO Outbox_Emails (waitlist_offer_id, payload, status) VALUES ($1, $2, 'PENDING')", [offerId, JSON.stringify(emailPayload)]);

            const workerRes = await emailWorker.processEmails(1);
            assert.equal(workerRes.processed, 1);
            assert.equal(workerRes.errors, 0);

            const check = await client.query("SELECT status, booking_id, waitlist_offer_id FROM Outbox_Emails WHERE waitlist_offer_id = $1", [offerId]);
            assert.equal(check.rows[0].status, 'SENT');
            assert.equal(check.rows[0].booking_id, null);
            assert.equal(check.rows[0].waitlist_offer_id, offerId);
        } finally {
            client.release();
        }
    });

    it('Malformed waitlist offer email payload marks status as FAILED', async () => {
        await pool.query("DELETE FROM Outbox_Emails WHERE status = 'PENDING'");
        const client = await pool.connect();
        try {
            const hRes = await client.query("INSERT INTO Holds (customer_id, show_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '10 minutes') RETURNING id", [cust_id, show_id]);
            const holdId = hRes.rows[0].id;

            const wlRes = await client.query("INSERT INTO Waitlists (customer_id, show_id, category_id, venue_id, status) VALUES ($1, $2, $3, $4, 'FULFILLED') RETURNING id", [cust_id, show_id, category_id, venue_id]);
            const wlId = wlRes.rows[0].id;

            const woRes = await client.query("INSERT INTO WaitlistOffers (waitlist_id, hold_id, expires_at, status) VALUES ($1, $2, NOW() + INTERVAL '10 minutes', 'PENDING') RETURNING id", [wlId, holdId]);
            const offerId = woRes.rows[0].id;

            // Missing token and expires_at in payload
            const emailPayload = {
                to: 'cust-eml@test.com',
                type: 'WAITLIST_OFFER',
                waitlist_offer_id: offerId
            };

            await client.query("INSERT INTO Outbox_Emails (waitlist_offer_id, payload, status) VALUES ($1, $2, 'PENDING')", [offerId, JSON.stringify(emailPayload)]);

            const workerRes = await emailWorker.processEmails(1);
            assert.equal(workerRes.processed, 0);
            assert.equal(workerRes.errors, 1);

            const check = await client.query("SELECT status FROM Outbox_Emails WHERE waitlist_offer_id = $1", [offerId]);
            assert.equal(check.rows[0].status, 'FAILED');
        } finally {
            client.release();
        }
    });
});
