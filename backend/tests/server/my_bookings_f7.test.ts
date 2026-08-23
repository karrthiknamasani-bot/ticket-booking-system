import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { EmailWorker } from '../../src/workers/emailWorker.js';

describe('Task F7: Customer Booking History, Cancellation, and Email Outbox Integration', () => {
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let category_id: string;
    let seatIds: string[] = [];

    const emailWorker = new EmailWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%')))");
            await client.query("DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%')))");
            await client.query("DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%'))");
            await client.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%')))");
            await client.query("DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%'))");
            await client.query("DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%'))");
            await client.query("DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%'))");
            await client.query("DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f7-%')");
            await client.query("DELETE FROM Events WHERE title LIKE 'test-f7-%'");
            await client.query("DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f7-%')");
            await client.query("DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f7-%')");
            await client.query("DELETE FROM Venues WHERE name LIKE 'test-f7-%'");
            await client.query("DELETE FROM Users WHERE email LIKE '%-f7@test.com'");
        } catch (err) {
            console.error('F7 Cleanup error', err);
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanup();
        const client = await pool.connect();
        try {
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-f7@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-f7@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-f7@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-f7-cinema') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP Experience') RETURNING id", [venue_id]);
            category_id = cat.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2),
                ($1, 'B', '1', $2), ($1, 'B', '2', $2), ($1, 'B', '3', $2)
            `, [venue_id, category_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-f7-interstellar', 'MOVIE', $1) RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 3 hours', NOW() + INTERVAL '4 days') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 45000)`, [show_id, category_id, venue_id]);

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
        
        assert.equal(holdRes.status, 201);
        const holdId = holdRes.body.id;

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${token}`)
            .send({ hold_id: holdId, idempotency_key: idKey });
        
        assert.equal(bookRes.status, 201);
        return bookRes.body.booking.id;
    };

    it('1. Empty booking history returns empty list', async () => {
        const res = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${custB_token}`);
        
        assert.equal(res.status, 200);
        assert.ok(Array.isArray(res.body));
        assert.equal(res.body.length, 0);
    });

    it('2. Customer creates booking, retrieves rich history with show, event, seat, and outbox email status', async () => {
        const bookingId = await createBooking(custA_token, seatIds[0], 'f7-idemp-1');

        const historyRes = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(historyRes.status, 200);
        assert.ok(historyRes.body.length >= 1);
        const booking = historyRes.body.find((b: any) => b.id === bookingId);
        assert.ok(booking);
        assert.equal(booking.status, 'CONFIRMED');
        assert.equal(booking.event_title, 'test-f7-interstellar');
        assert.equal(booking.event_type, 'MOVIE');
        assert.equal(booking.venue_name, 'test-f7-cinema');
        assert.equal(booking.total_amount_minor, '45000');
        assert.equal(booking.confirmation_email_status, 'PENDING');
        assert.ok(Array.isArray(booking.items));
        assert.equal(booking.items.length, 1);
        assert.equal(booking.items[0].category_name, 'VIP Experience');
        assert.equal(booking.items[0].row, 'A');
        assert.equal(booking.items[0].col, '1');
    });

    it('3. Customer ownership isolation: Cust B cannot view Cust A bookings', async () => {
        const historyB = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${custB_token}`);
        
        assert.equal(historyB.status, 200);
        assert.equal(historyB.body.length, 0);
    });

    it('4. Single booking retrieval by ID: Cust A can view, Cust B cannot', async () => {
        const bookingId = await createBooking(custA_token, seatIds[1], 'f7-idemp-2');

        const resA = await request(app).get(`/customer/bookings/${bookingId}`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(resA.status, 200);
        assert.equal(resA.body.id, bookingId);

        const resB = await request(app).get(`/customer/bookings/${bookingId}`)
            .set('Authorization', `Bearer ${custB_token}`);
        assert.equal(resB.status, 404);
    });

    it('5. Resend Confirmation Email: Cust A queues confirmation email, Cust B is rejected', async () => {
        const bookingId = await createBooking(custA_token, seatIds[2], 'f7-idemp-3');

        // Cust B unauthorized
        const resB = await request(app).post(`/customer/bookings/${bookingId}/resend-email`)
            .set('Authorization', `Bearer ${custB_token}`);
        assert.equal(resB.status, 404);

        // Cust A authorized
        const resA = await request(app).post(`/customer/bookings/${bookingId}/resend-email`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(resA.status, 200);
        assert.equal(resA.body.message, 'Confirmation email queued');
        assert.equal(resA.body.status, 'PENDING');
    });

    it('6. Booking Cancellation: atomically cancels booking, releases seat to AVAILABLE, and inserts cancellation outbox', async () => {
        const bookingId = await createBooking(custA_token, seatIds[3], 'f7-idemp-4');

        // Verify seat is BOOKED
        const seatBefore = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [seatIds[3]]);
        assert.equal(seatBefore.rows[0].status, 'BOOKED');

        // Cust A cancels
        const cancelRes = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.body.status, 'CANCELLED');

        // Verify seat is AVAILABLE
        const seatAfter = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [seatIds[3]]);
        assert.equal(seatAfter.rows[0].status, 'AVAILABLE');

        // Verify cancellation outbox email inserted
        const outboxRes = await pool.query("SELECT * FROM Outbox_Emails WHERE booking_id = $1 AND payload->>'type' = 'BOOKING_CANCELLATION'", [bookingId]);
        assert.ok((outboxRes.rowCount ?? 0) >= 1);
        assert.equal(outboxRes.rows[0].status, 'PENDING');

        // Verify history reflects CANCELLED
        const history = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`);
        const bkg = history.body.find((b: any) => b.id === bookingId);
        assert.equal(bkg.status, 'CANCELLED');
        assert.equal(bkg.cancellation_email_status, 'PENDING');
    });

    it('7. Cannot cancel already cancelled booking', async () => {
        const bookingId = await createBooking(custA_token, seatIds[4], 'f7-idemp-5');

        await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);

        const retryRes = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(retryRes.status, 400);
        assert.ok(retryRes.body.error.includes('already cancelled'));
    });

    it('8. Resend Cancellation Email: works for cancelled booking, fails for confirmed booking', async () => {
        const bookingId = await createBooking(custA_token, seatIds[5], 'f7-idemp-6');

        // Cannot resend cancellation for confirmed booking
        const resConfirmed = await request(app).post(`/customer/bookings/${bookingId}/resend-cancellation-email`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(resConfirmed.status, 400);

        // Cancel the booking
        await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custA_token}`);

        // Now resend cancellation succeeds
        const resCancelled = await request(app).post(`/customer/bookings/${bookingId}/resend-cancellation-email`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(resCancelled.status, 200);
        assert.equal(resCancelled.body.message, 'Cancellation email queued');

        // Cannot resend confirmation for cancelled booking
        const resConfAfterCancel = await request(app).post(`/customer/bookings/${bookingId}/resend-email`)
            .set('Authorization', `Bearer ${custA_token}`);
        assert.equal(resConfAfterCancel.status, 400);
    });

    it('9. Unauthenticated & Cross-Role Security Restrictions', async () => {
        const resNoAuth = await request(app).get('/customer/bookings');
        assert.equal(resNoAuth.status, 401);

        const resCancelNoAuth = await request(app).post('/customer/bookings/00000000-0000-0000-0000-000000000000/cancel');
        assert.equal(resCancelNoAuth.status, 401);

        const resOrgList = await request(app).get('/customer/bookings')
            .set('Authorization', `Bearer ${org_token}`);
        assert.equal(resOrgList.status, 403);

        const resOrgCancel = await request(app).post('/customer/bookings/00000000-0000-0000-0000-000000000000/cancel')
            .set('Authorization', `Bearer ${org_token}`);
        assert.equal(resOrgCancel.status, 403);
    });
});
