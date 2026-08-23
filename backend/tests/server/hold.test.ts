import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Seat Hold API', () => {
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let seatA1_id: string, seatA2_id: string, seatA3_id: string, seatA4_id: string;
    let seatB1_id: string; // Belonging to another show
    let showB_id: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-hold-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-hold-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-hold-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-hold-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-hold-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-hold-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-hold-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-hold-%'`);
            
            await client.query(`DELETE FROM Users WHERE email IN ('custA-hold@test.com', 'custB-hold@test.com', 'org-hold@test.com')`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-hold@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-hold@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-hold@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-hold-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            const cat_id = cat.rows[0].id;
            
            await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2), ($1, 'A', '4', $2), ($1, 'B', '1', $2)", [venue_id, cat_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-hold-evt', 'CONCERT', $1) RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            // Show A
            const shA = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show_id = shA.rows[0].id;

            // Show B
            const shB = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '11 days', NOW() + INTERVAL '11 days 2 hours', NOW() + INTERVAL '10 days') RETURNING id", [event_id, venue_id]);
            showB_id = shB.rows[0].id;

            // Physicalize ShowSeats explicitly for Show A and B
            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [showB_id, venue_id]);

            const seatsA = await client.query(`SELECT ss.id, vs.row, vs.col FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show_id]);
            seatA1_id = seatsA.rows[0].id; // A1
            seatA2_id = seatsA.rows[1].id; // A2
            seatA3_id = seatsA.rows[2].id; // A3
            seatA4_id = seatsA.rows[3].id; // A4

            const seatsB = await client.query(`SELECT ss.id, vs.row, vs.col FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [showB_id]);
            seatB1_id = seatsB.rows[4].id; // B1 (Show B)

        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('A. Unauthenticated Hold creation -> 401', async () => {
        const res = await request(app).post('/customer/holds').send({ show_id, show_seat_ids: [seatA1_id] });
        assert.equal(res.status, 401);
    });

    it('B. ORGANISER Hold creation -> 403', async () => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${org_token}`)
            .send({ show_id, show_seat_ids: [seatA1_id] });
        assert.equal(res.status, 403);
    });

    it('M. Empty seat list -> controlled validation', async () => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [] });
        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('empty'));
    });

    it('L. Duplicate seat IDs -> controlled validation / normalized safely', async () => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA1_id, seatA1_id] });
        
        assert.equal(res.status, 201);
        const { rows } = await pool.query('SELECT * FROM HoldSeats WHERE hold_id = $1', [res.body.id]);
        assert.equal(rows.length, 1);
        
        // Clean up for next test
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [seatA1_id]);
        await pool.query('DELETE FROM HoldSeats WHERE hold_id = $1', [res.body.id]);
        await pool.query('DELETE FROM Holds WHERE id = $1', [res.body.id]);
    });

    it('D, E, F, G. CUSTOMER can create Hold for valid AVAILABLE seats atomically', async () => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA1_id, seatA2_id] });
        
        assert.equal(res.status, 201);
        assert.equal(res.body.status, 'ACTIVE');

        const { rows: holdSeats } = await pool.query('SELECT * FROM HoldSeats WHERE hold_id = $1', [res.body.id]);
        assert.equal(holdSeats.length, 2);

        const { rows: seats } = await pool.query('SELECT status FROM ShowSeats WHERE id IN ($1, $2)', [seatA1_id, seatA2_id]);
        assert.equal(seats[0].status, 'HELD');
        assert.equal(seats[1].status, 'HELD');
    });

    it('H. Already HELD seat -> controlled conflict', async () => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, show_seat_ids: [seatA2_id, seatA3_id] });
        
        assert.equal(res.status, 409);
        assert.ok(res.body.error.includes('already HELD'));

        // Verify A3 is still AVAILABLE (rollback worked)
        const { rows } = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [seatA3_id]);
        assert.equal(rows[0].status, 'AVAILABLE');
    });

    it('I. Already BOOKED seat -> controlled conflict', async () => {
        // Force A3 to BOOKED
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id = $1", [seatA3_id]);

        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, show_seat_ids: [seatA3_id, seatA4_id] });
        
        assert.equal(res.status, 409);
        assert.ok(res.body.error.includes('already BOOKED'));

        // Restore A3
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [seatA3_id]);
    });

    it('N, O. Cross-show ShowSeat -> rejected', async () => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, show_seat_ids: [seatB1_id] });
        
        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('belong to the specified show'));
    });

    it('T, W. Two customers concurrently holding same seat -> exactly one winner', async () => {
        // Reset A3 to AVAILABLE
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [seatA3_id]);

        // Fire both at the same time
        const results = await Promise.all([
            request(app).post('/customer/holds').set('Authorization', `Bearer ${custA_token}`).send({ show_id, show_seat_ids: [seatA3_id] }),
            request(app).post('/customer/holds').set('Authorization', `Bearer ${custB_token}`).send({ show_id, show_seat_ids: [seatA3_id] })
        ]);

        const successes = results.filter(r => r.status === 201);
        const conflicts = results.filter(r => r.status === 409);

        assert.equal(successes.length, 1);
        assert.equal(conflicts.length, 1);

        const { rows } = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [seatA3_id]);
        assert.equal(rows[0].status, 'HELD');
    });

    it('U, V, K. Multi-seat concurrency & Opposite ordering -> no deadlock, safe failure', async () => {
        // Reset A3, A4 to AVAILABLE
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id IN ($1, $2)", [seatA3_id, seatA4_id]);
        await pool.query("DELETE FROM HoldSeats WHERE show_seat_id IN ($1, $2)", [seatA3_id, seatA4_id]);

        // Customer A wants A3 then A4
        const reqA = request(app).post('/customer/holds').set('Authorization', `Bearer ${custA_token}`).send({ show_id, show_seat_ids: [seatA3_id, seatA4_id] });
        // Customer B wants A4 then A3
        const reqB = request(app).post('/customer/holds').set('Authorization', `Bearer ${custB_token}`).send({ show_id, show_seat_ids: [seatA4_id, seatA3_id] });

        const results = await Promise.all([reqA, reqB]);

        const successes = results.filter(r => r.status === 201);
        const conflicts = results.filter(r => r.status === 409);

        assert.equal(successes.length, 1);
        assert.equal(conflicts.length, 1);
    });

    it('Y, X. Expired Hold cannot be treated as active', async () => {
        // Create hold
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id: showB_id, show_seat_ids: [seatB1_id] }); // use show B's seat to avoid interference
        
        const holdId = holdRes.body.id;

        // Force expiry directly in DB while satisfying CHECK (expires_at > created_at)
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '2 minutes', expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1", [holdId]);

        // Fetch Hold
        const fetchRes = await request(app).get(`/customer/holds/${holdId}`)
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(fetchRes.status, 200);
        assert.equal(fetchRes.body.hold.status, 'EXPIRED'); // Backend logically sets this if timestamp is past
    });

    it('Z. Hold cancellation -> releases seats', async () => {
        // Reset A4 to available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [seatA4_id]);
        
        // Create hold
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: [seatA4_id] });
        
        const holdId = holdRes.body.id;

        // Verify it is held
        let seatRows = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [seatA4_id]);
        assert.equal(seatRows.rows[0].status, 'HELD');

        // Cancel it
        const cancelRes = await request(app).delete(`/customer/holds/${holdId}`)
            .set('Authorization', `Bearer ${custA_token}`);
        
        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.body.status, 'CANCELLED');

        // Verify released
        seatRows = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [seatA4_id]);
        assert.equal(seatRows.rows[0].status, 'AVAILABLE');
    });
});
