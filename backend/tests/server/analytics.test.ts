import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Organiser Analytics and Summary API', () => {
    let orgA_token: string, orgB_token: string, cust_token: string;
    let orgA_id: string, orgB_id: string, cust_id: string;
    let event_id: string, venue_id: string, show1_id: string, show2_id: string;
    let category_id: string;
    let s1_id: string, s2_id: string, s3_id: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%')))`);
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%'))`);
            
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%'))`);
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-anl-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-anl-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-anl-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-anl-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-anl-%'`);
            
            await client.query(`DELETE FROM Users WHERE email LIKE '%-anl@test.com'`);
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
            const orgA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgA-anl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgA_id = orgA.rows[0].id;
            orgA_token = jwt.sign({ sub: orgA_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const orgB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgB-anl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgB_id = orgB.rows[0].id;
            orgB_token = jwt.sign({ sub: orgB_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-anl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            cust_id = cust.rows[0].id;
            cust_token = jwt.sign({ sub: cust_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-anl-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            category_id = cat.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2)
            `, [venue_id, category_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-anl-evt', 'CONCERT', $1) RETURNING id", [orgA_id]);
            event_id = evt.rows[0].id;

            const sh1 = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show1_id = sh1.rows[0].id;

            const sh2 = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '11 days', NOW() + INTERVAL '11 days 2 hours', NOW() + INTERVAL '10 days') RETURNING id", [event_id, venue_id]);
            show2_id = sh2.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show1_id, venue_id]);
            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show2_id, venue_id]);
            
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 10000)`, [show1_id, category_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 20000)`, [show2_id, category_id, venue_id]);

            const seats1 = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show1_id]);
            s1_id = seats1.rows[0].id; 
            s2_id = seats1.rows[1].id;

            const seats2 = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show2_id]);
            s3_id = seats2.rows[0].id;
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    const createBooking = async (token: string, showId: string, seatId: string, idKey: string) => {
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${token}`)
            .send({ show_id: showId, show_seat_ids: [seatId] });
        
        const holdId = holdRes.body.id;

        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${token}`)
            .send({ hold_id: holdId, idempotency_key: idKey });
        
        return bookRes.body.booking.id;
    };

    it('Calculates correct booking summary and revenue (historical pricing integrity)', async () => {
        // Create 2 bookings for Show 1 (Price: 10000)
        const b1 = await createBooking(cust_token, show1_id, s1_id, 'anl-idempotency-1');
        const b2 = await createBooking(cust_token, show1_id, s2_id, 'anl-idempotency-2');

        // Create 1 booking for Show 2 (Price: 20000)
        const b3 = await createBooking(cust_token, show2_id, s3_id, 'anl-idempotency-3');

        // Cancel b2 (so it should be excluded from revenue)
        await request(app).post(`/customer/bookings/${b2}/cancel`).set('Authorization', `Bearer ${cust_token}`);

        // Modify the current ShowPricing for Show 1 (Price increases to 15000)
        // Historical revenue MUST still use 10000!
        await pool.query('UPDATE ShowPricing SET price_minor = 15000 WHERE show_id = $1', [show1_id]);

        // Get summary
        const summaryRes = await request(app).get(`/organiser/events/${event_id}/booking-summary`)
            .set('Authorization', `Bearer ${orgA_token}`);
        
        assert.equal(summaryRes.status, 200);
        assert.equal(summaryRes.body.summary.total_bookings, 3);
        assert.equal(summaryRes.body.summary.confirmed_bookings, 2);
        assert.equal(summaryRes.body.summary.cancelled_bookings, 1);

        // Get revenue
        const revenueRes = await request(app).get(`/organiser/events/${event_id}/revenue`)
            .set('Authorization', `Bearer ${orgA_token}`);
        
        assert.equal(revenueRes.status, 200);
        // Revenue should be: b1 (10000) + b3 (20000) = 30000. 
        // Cancelled b2 is excluded, and b1 uses the historical price (10000) instead of the new price (15000).
        assert.equal(revenueRes.body.total_revenue_minor, 30000);
    });

    it('Ownership and role restriction tests', async () => {
        // Customer cannot access summary
        const resCustSummary = await request(app).get(`/organiser/events/${event_id}/booking-summary`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(resCustSummary.status, 403);

        // Wrong organiser cannot access summary (receives ownership-safe 404 response)
        const resWrongOrg = await request(app).get(`/organiser/events/${event_id}/booking-summary`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resWrongOrg.status, 404);

        // Wrong organiser cannot access revenue (receives ownership-safe 404 response)
        const resWrongOrgRev = await request(app).get(`/organiser/events/${event_id}/revenue`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resWrongOrgRev.status, 404);
    });

    it('Empty event analytics works', async () => {
        // Create an event for Org A with no shows/bookings
        const client = await pool.connect();
        try {
            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-anl-empty-evt', 'CONCERT', $1) RETURNING id", [orgA_id]);
            const emptyEventId = evt.rows[0].id;

            const resRev = await request(app).get(`/organiser/events/${emptyEventId}/revenue`)
                .set('Authorization', `Bearer ${orgA_token}`);
            
            assert.equal(resRev.status, 200);
            assert.equal(resRev.body.total_revenue_minor, 0);

            const resSummary = await request(app).get(`/organiser/events/${emptyEventId}/booking-summary`)
                .set('Authorization', `Bearer ${orgA_token}`);
            
            assert.equal(resSummary.status, 200);
            assert.equal(resSummary.body.summary.total_bookings, 0);
        } finally {
            client.release();
        }
    });
});
