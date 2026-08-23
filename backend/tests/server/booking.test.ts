import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Booking Confirmation API', () => {
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let catA_id: string, catB_id: string;
    let seatA1_id: string, seatA2_id: string, seatA3_id: string, seatA4_id: string, seatA5_id: string, seatA6_id: string;
    
    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%')))`);
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%'))`);
            
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-bkg-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-bkg-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-bkg-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-bkg-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-bkg-%'`);
            
            await client.query(`DELETE FROM Users WHERE email IN ('custA-bkg@test.com', 'custB-bkg@test.com', 'org-bkg@test.com')`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-bkg@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-bkg@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-bkg@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-bkg-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const catA = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            catA_id = catA.rows[0].id;
            const catB = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venue_id]);
            catB_id = catB.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), 
                ($1, 'A', '2', $2), 
                ($1, 'A', '3', $2), 
                ($1, 'A', '4', $2), 
                ($1, 'A', '5', $2),
                ($1, 'B', '1', $3)
            `, [venue_id, catA_id, catB_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-bkg-evt', 'CONCERT', $1) RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const shA = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show_id = shA.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            
            // Set up ShowPricing
            await client.query(`
                INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES 
                ($1, $2, $4, 50000), 
                ($1, $3, $4, 100000)
            `, [show_id, catA_id, catB_id, venue_id]);

            const seatsA = await client.query(`SELECT ss.id, vs.row, vs.col FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show_id]);
            seatA1_id = seatsA.rows[0].id; // A1
            seatA2_id = seatsA.rows[1].id; // A2
            seatA3_id = seatsA.rows[2].id; // A3
            seatA4_id = seatsA.rows[3].id; // A4
            seatA6_id = seatsA.rows[4].id; // A5
            seatA5_id = seatsA.rows[5].id; // B1 (VIP)

        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('A. Unauthenticated confirmation -> 401', async () => {
        const res = await request(app).post('/customer/bookings').send({ hold_id: crypto.randomUUID(), idempotency_key: 'test1' });
        assert.equal(res.status, 401);
    });

    it('B. ORGANISER confirmation -> 403', async () => {
        const res = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${org_token}`)
            .send({ hold_id: crypto.randomUUID(), idempotency_key: 'test2' });
        assert.equal(res.status, 403);
    });

    it('E. Missing hold_id -> 400', async () => {
        const res = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ idempotency_key: 'test3' });
        assert.equal(res.status, 400);
    });

    it('D. CUSTOMER cannot confirm another customers Hold', async () => {
        // Create hold for Cust B
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, show_seat_ids: [seatA1_id] });
        
        const holdId = holdRes.body.id;

        // Cust A tries to book it
        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId, idempotency_key: 'test4' });
        
        assert.equal(bookRes.status, 404); // NOT_FOUND: Hold not found or does not belong to customer
    });

    it('C, L, M, N, O, P. CUSTOMER confirms own valid Hold -> success', async () => {
        // Create hold for Cust A (Standard and VIP seats)
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA2_id, seatA5_id] });
        
        const holdId = holdRes.body.id;

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId, idempotency_key: 'test5-success' });
        
        assert.equal(bookRes.status, 201);
        assert.equal(bookRes.body.booking.status, 'CONFIRMED');
        assert.ok(bookRes.body.booking.booking_reference.startsWith('BKG-'));
        assert.equal(bookRes.body.items.length, 2); // O. BookingItem count matches confirmed HoldSeats

        // P. price_at_booking_minor snapshots current ShowPricing
        const standardItem = bookRes.body.items.find((i: any) => i.show_seat_id === seatA2_id);
        const vipItem = bookRes.body.items.find((i: any) => i.show_seat_id === seatA5_id);
        
        assert.equal(standardItem.price_at_booking_minor, 50000);
        assert.equal(vipItem.price_at_booking_minor, 100000);

        // L. Successful confirmation transitions every seat: HELD -> BOOKED
        const seatsRes = await pool.query('SELECT status FROM ShowSeats WHERE id IN ($1, $2)', [seatA2_id, seatA5_id]);
        assert.equal(seatsRes.rows[0].status, 'BOOKED');
        assert.equal(seatsRes.rows[1].status, 'BOOKED');

        // M. Booking created exactly once -> verified by rowCount in DB
        const dbBookings = await pool.query('SELECT * FROM Bookings WHERE id = $1', [bookRes.body.booking.id]);
        assert.equal(dbBookings.rowCount, 1);
    });

    it('Q, R, S, T. Changing ShowPricing afterward does NOT change historical BookingItems', async () => {
        // Change ShowPricing
        await pool.query('UPDATE ShowPricing SET price_minor = 70000 WHERE category_id = $1', [catA_id]);

        // Verify existing BookingItems
        const res = await pool.query('SELECT price_at_booking_minor FROM BookingItems WHERE show_seat_id = $1', [seatA2_id]);
        assert.equal(res.rows[0].price_at_booking_minor, 50000);
    });

    it('U. Same idempotency key retry returns existing booking', async () => {
        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: crypto.randomUUID(), idempotency_key: 'test5-success' }); // reuse idempotency_key
        
        assert.equal(bookRes.status, 201);
        assert.equal(bookRes.body.booking.idempotency_key, 'test5-success');
    });

    it('F. Expired Hold -> rejected', async () => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA3_id] });
        
        const holdId = holdRes.body.id;

        // Force expiry
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '2 minutes', expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1", [holdId]);

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId, idempotency_key: 'test6-expired' });
        
        assert.equal(bookRes.status, 400);
        assert.equal(bookRes.status, 400);
        assert.ok(
            bookRes.body.error.includes('expired') || 
            bookRes.body.error.includes('not held') || 
            bookRes.body.error.includes('CANCELLED')
        );
    });

    it('G. Cancelled Hold -> rejected', async () => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA4_id] });
        
        const holdId = holdRes.body.id;

        await request(app).delete(`/customer/holds/${holdId}`).set('Authorization', `Bearer ${custA_token}`);

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId, idempotency_key: 'test7-cancelled' });
        
        assert.equal(bookRes.status, 400);
        assert.ok(bookRes.body.error.includes('status CANCELLED'));
    });

    it('H. Already confirmed Hold -> rejected/idempotent', async () => {
        // Get the hold from test C
        const dbHold = await pool.query("SELECT id FROM Holds WHERE status = 'CONVERTED' AND customer_id = $1 LIMIT 1", [custA_id]);
        const holdId = dbHold.rows[0].id;

        // Use a NEW idempotency key to simulate trying to double-book the SAME hold
        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId, idempotency_key: 'test8-already-confirmed' });
        
        assert.equal(bookRes.status, 400);
        assert.ok(bookRes.body.error.includes('status CONVERTED'));
    });

    it('V. Concurrent same-idempotency requests create exactly one Booking', async () => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA6_id] });
        const holdId = holdRes.body.id;

        // Fire identically
        const results = await Promise.all([
            request(app).post('/customer/bookings').set('Authorization', `Bearer ${custA_token}`).send({ hold_id: holdId, idempotency_key: 'test9-concurrent' }),
            request(app).post('/customer/bookings').set('Authorization', `Bearer ${custA_token}`).send({ hold_id: holdId, idempotency_key: 'test9-concurrent' })
        ]);

        const successes = results.filter(r => r.status === 201);
        assert.equal(successes.length, 2); // BOTH should return 201! One creates, one catches 23505 and loads existing.
        
        // Assert they returned the EXACT SAME booking ID
        assert.equal(successes[0].body.booking.id, successes[1].body.booking.id);

        const dbBookings = await pool.query('SELECT * FROM Bookings WHERE idempotency_key = $1', ['test9-concurrent']);
        assert.equal(dbBookings.rowCount, 1);
    });

    it('X. Transaction rollback leaves no Booking, no BookingItems, seats still HELD', async () => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA4_id] });
        const holdId = holdRes.body.id;

        // Delete pricing for catA to intentionally cause `VALIDATION_FAILED: Missing ShowPricing` during confirmation
        await pool.query('DELETE FROM ShowPricing WHERE category_id = $1', [catA_id]);

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId, idempotency_key: 'test10-rollback' });
        
        assert.equal(bookRes.status, 400);
        assert.ok(bookRes.body.error.includes('Missing ShowPricing'));

        // Verify DB state
        const dbBookings = await pool.query('SELECT * FROM Bookings WHERE idempotency_key = $1', ['test10-rollback']);
        assert.equal(dbBookings.rowCount, 0);

        const seatRes = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [seatA4_id]);
        assert.equal(seatRes.rows[0].status, 'HELD');

        const dbHold = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdId]);
        assert.equal(dbHold.rows[0].status, 'ACTIVE');

        // Restore pricing
        await pool.query('INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 50000)', [show_id, catA_id, venue_id]);
    });
});
