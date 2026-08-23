import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { WaitlistWorker } from '../../src/workers/waitlistWorker.js';

describe('Booking Cancellation API', () => {
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let category_id: string;
    let seatIds: string[] = [];

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM Outbox_Emails WHERE waitlist_offer_id IN (SELECT id FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))))`);
            await client.query(`DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%')))`);
            await client.query(`DELETE FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))) OR hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%')))`);
            await client.query(`DELETE FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))`);
            
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))`);
            
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))`);
            
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-cnl-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-cnl-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-cnl-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-cnl-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-cnl-%'`);
            
            await client.query(`DELETE FROM Users WHERE email LIKE '%-cnl@test.com'`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-cnl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-cnl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-cnl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-cnl-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            category_id = cat.rows[0].id;

            // Create 6 seats so each test has its own fresh seat(s)
            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2),
                ($1, 'B', '1', $2), ($1, 'B', '2', $2), ($1, 'B', '3', $2)
            `, [venue_id, category_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-cnl-evt', 'CONCERT', $1, 'PUBLISHED') RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 50000)`, [show_id, category_id, venue_id]);

            const seats = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show_id]);
            seatIds = seats.rows.map((r: any) => r.id);
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    const createBooking = async (token: string, seatId: string, idKey: string) => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${token}`)
            .send({ show_id, show_seat_ids: [seatId] });
        
        assert.equal(holdRes.status, 201, `Hold creation failed: ${JSON.stringify(holdRes.body)}`);
        const holdId = holdRes.body.id;

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${token}`)
            .send({ hold_id: holdId, idempotency_key: idKey });
        
        assert.equal(bookRes.status, 201, `Booking creation failed: ${JSON.stringify(bookRes.body)}`);
        return bookRes.body.booking.id;
    };

    it('A. Successful booking cancellation and history retrieval', async () => {
        const bookingId = await createBooking(custA_token, seatIds[0], 'cnl-idempotency-1');

        // Verify history shows CONFIRMED booking
        const historyBefore = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(historyBefore.status, 200);
        const bookingInHistory = historyBefore.body.find((b: any) => b.id === bookingId);
        assert.ok(bookingInHistory);
        assert.equal(bookingInHistory.status, 'CONFIRMED');

        // Cancel booking
        const cancelRes = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.body.status, 'CANCELLED');

        // Verify seat returned to AVAILABLE
        const seatRes = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [seatIds[0]]);
        assert.equal(seatRes.rows[0].status, 'AVAILABLE');

        // Verify history shows CANCELLED booking
        const historyAfter = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`);
        
        const cancelledBooking = historyAfter.body.find((b: any) => b.id === bookingId);
        assert.equal(cancelledBooking.status, 'CANCELLED');
    });

    it('B. Wrong customer cannot cancel booking', async () => {
        const bookingId = await createBooking(custA_token, seatIds[1], 'cnl-idempotency-2');

        // Cust B attempts to cancel Cust A booking
        const res = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custB_token}`);
        
        assert.equal(res.status, 404); // NOT_FOUND / Ownership protection
    });

    it('C. Cannot cancel already cancelled booking', async () => {
        const bookingId = await createBooking(custA_token, seatIds[2], 'cnl-idempotency-3');

        // Cancel first time
        const res1 = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(res1.status, 200);

        // Cancel second time
        const res2 = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(res2.status, 400); // Bad Request (already cancelled)
        assert.ok(res2.body.error.includes('already cancelled'));
    });

    it('D. Role restrictions apply correctly', async () => {
        const bookingId = await createBooking(custA_token, seatIds[3], 'cnl-idempotency-4');

        // Organiser cannot cancel
        const resOrg = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${org_token}`);
        assert.equal(resOrg.status, 403);

        // Organiser cannot list customer bookings
        const resHistoryOrg = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${org_token}`);
        assert.equal(resHistoryOrg.status, 403);

        // Unauthenticated cannot cancel
        const resUnauth = await request(app).post(`/customer/bookings/${bookingId}/cancel`);
        assert.equal(resUnauth.status, 401);
    });

    it('E. Cancellation releases seat for WaitlistWorker deferred processing', async () => {
        // Mark all seats as BOOKED so standard category is truly sold out
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE show_id = $1", [show_id]);
        
        // Cust A holds and books seat 5
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [seatIds[4]]);
        const bookingId = await createBooking(custA_token, seatIds[4], 'cnl-idempotency-5');

        // Cust B joins waitlist since standard category is sold out
        const waitlistRes = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, category_id });
        assert.equal(waitlistRes.status, 201);

        // Cancel Cust A's booking on seat 5
        const cancelRes = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(cancelRes.status, 200);

        // Trigger waitlist worker manually to process the newly AVAILABLE seat
        const waitlistWorker = new WaitlistWorker();
        await waitlistWorker.processWaitlist(1);

        // Verify a WaitlistOffer was created for Cust B's waitlist
        const waitlistId = waitlistRes.body.id;
        const offerRes = await pool.query('SELECT status FROM WaitlistOffers WHERE waitlist_id = $1', [waitlistId]);
        assert.equal(offerRes.rowCount, 1);
        assert.equal(offerRes.rows[0].status, 'PENDING');
    });
});
