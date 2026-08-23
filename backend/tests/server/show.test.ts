import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Show Management API', () => {
    let orgA_token: string;
    let orgB_token: string;
    let cust_token: string;
    
    let orgA_id: string;
    let orgB_id: string;
    
    let eventA_id: string;
    let eventB_id: string;
    
    let venueA_id: string;
    let venueB_id: string;
    
    let show1_id: string;
    let show2_id: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-show-event%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-show-event%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-show-event%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-show-venue%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-show-venue%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-show-venue%'`);
            
            await client.query(`DELETE FROM Users WHERE email IN ('orgA-shows@test.com', 'orgB-shows@test.com', 'cust-shows@test.com')`);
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
            // Users
            const orgA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgA-shows@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgA_id = orgA.rows[0].id;
            orgA_token = jwt.sign({ sub: orgA_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const orgB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgB-shows@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgB_id = orgB.rows[0].id;
            orgB_token = jwt.sign({ sub: orgB_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-shows@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            cust_token = jwt.sign({ sub: cust.rows[0].id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            // Events
            const evtA = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-show-event-A', 'CONCERT', $1) RETURNING id", [orgA_id]);
            eventA_id = evtA.rows[0].id;
            const evtB = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-show-event-B', 'MOVIE', $1) RETURNING id", [orgB_id]);
            eventB_id = evtB.rows[0].id;

            // Venues
            const venA = await client.query("INSERT INTO Venues (name) VALUES ('test-show-venue-A') RETURNING id");
            venueA_id = venA.rows[0].id;
            const catA = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venueA_id]);
            await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2)", [venueA_id, catA.rows[0].id]);
            
            const venB = await client.query("INSERT INTO Venues (name) VALUES ('test-show-venue-B') RETURNING id");
            venueB_id = venB.rows[0].id;
            const catB = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venueB_id]);
            await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'B', '1', $2)", [venueB_id, catB.rows[0].id]);

        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('A. Unauthenticated Show creation -> 401', async () => {
        const res = await request(app).post(`/organiser/events/${eventA_id}/shows`).send({
            venue_id: venueA_id,
            start_time: new Date(Date.now() + 86400000).toISOString(),
            end_time: new Date(Date.now() + 90000000).toISOString(),
            booking_ends_at: new Date(Date.now() + 80000000).toISOString()
        });
        assert.equal(res.status, 401);
    });

    it('B. CUSTOMER Show creation -> 403', async () => {
        const res = await request(app).post(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${cust_token}`)
            .send({
                venue_id: venueA_id,
                start_time: new Date(Date.now() + 86400000).toISOString(),
                end_time: new Date(Date.now() + 90000000).toISOString(),
                booking_ends_at: new Date(Date.now() + 80000000).toISOString()
            });
        assert.equal(res.status, 403);
    });

    it('D. ORGANISER cannot create Show for another Organisers Event -> 403', async () => {
        const res = await request(app).post(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgB_token}`)
            .send({
                venue_id: venueA_id,
                start_time: new Date(Date.now() + 86400000).toISOString(),
                end_time: new Date(Date.now() + 90000000).toISOString(),
                booking_ends_at: new Date(Date.now() + 80000000).toISOString()
            });
        assert.equal(res.status, 403);
    });

    it('C, G, H, I, J, K. ORGANISER creates Show for own Event -> success with physicalized seats', async () => {
        const res = await request(app).post(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                venue_id: venueA_id,
                start_time: new Date(Date.now() + 86400000).toISOString(),
                end_time: new Date(Date.now() + 90000000).toISOString(),
                booking_ends_at: new Date(Date.now() + 80000000).toISOString()
            });
        
        assert.equal(res.status, 201);
        assert.equal(res.body.event_id, eventA_id);
        assert.equal(res.body.venue_id, venueA_id);
        show1_id = res.body.id;

        // Verify seats directly in DB
        const seatsRes = await pool.query('SELECT * FROM ShowSeats WHERE show_id = $1', [show1_id]);
        assert.equal(seatsRes.rowCount, 3, 'Should create exactly 3 ShowSeats matching VenueA layout');
        
        for (const seat of seatsRes.rows) {
            assert.equal(seat.status, 'AVAILABLE', 'Must start as AVAILABLE');
            assert.equal(seat.venue_id, venueA_id, 'Must reference correct venue');
            assert.ok(seat.venue_seat_id, 'Must be mapped to venue_seat_id');
        }
    });

    it('E. ORGANISER can retrieve own Events Shows', async () => {
        const res = await request(app).get(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.length, 1);
        assert.equal(res.body[0].id, show1_id);
        
        const resSingle = await request(app).get(`/organiser/events/${eventA_id}/shows/${show1_id}`)
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(resSingle.status, 200);
        assert.equal(resSingle.body.id, show1_id);
    });

    it('F. ORGANISER cannot retrieve another Organisers Shows -> 403', async () => {
        const resList = await request(app).get(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resList.status, 403);
        
        const resSingle = await request(app).get(`/organiser/events/${eventA_id}/shows/${show1_id}`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resSingle.status, 404);
    });

    it('L. ShowSeat inventory is independent between two Shows', async () => {
        const res2 = await request(app).post(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                venue_id: venueA_id,
                start_time: new Date(Date.now() + 100000000).toISOString(),
                end_time: new Date(Date.now() + 110000000).toISOString(),
                booking_ends_at: new Date(Date.now() + 90000000).toISOString()
            });
        assert.equal(res2.status, 201);
        show2_id = res2.body.id;

        const seats2 = await pool.query('SELECT * FROM ShowSeats WHERE show_id = $1', [show2_id]);
        assert.equal(seats2.rowCount, 3);
        
        // Mutate show1 seat to BOOKED (simulating booking)
        await pool.query('UPDATE ShowSeats SET status = $1 WHERE show_id = $2 AND venue_seat_id = $3', ['BOOKED', show1_id, seats2.rows[0].venue_seat_id]);
        
        // Verify show2 seat is still AVAILABLE
        const seat2Check = await pool.query('SELECT status FROM ShowSeats WHERE show_id = $1 AND venue_seat_id = $2', [show2_id, seats2.rows[0].venue_seat_id]);
        assert.equal(seat2Check.rows[0].status, 'AVAILABLE');
    });

    it('M, N. Venue modification after Show creation does not mutate existing ShowSeats', async () => {
        // Add a 4th seat to Venue A
        const catA = await pool.query("SELECT id FROM SeatCategories WHERE venue_id = $1 LIMIT 1", [venueA_id]);
        await pool.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '4', $2)", [venueA_id, catA.rows[0].id]);
        
        // Check show1 still has 3 seats
        const seats1 = await pool.query('SELECT * FROM ShowSeats WHERE show_id = $1', [show1_id]);
        assert.equal(seats1.rowCount, 3);

        // Create show3 -> should get 4 seats
        const res3 = await request(app).post(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                venue_id: venueA_id,
                start_time: new Date(Date.now() + 200000000).toISOString(),
                end_time: new Date(Date.now() + 210000000).toISOString(),
                booking_ends_at: new Date(Date.now() + 190000000).toISOString()
            });
        
        assert.equal(res3.status, 201);
        const show3_id = res3.body.id;
        const seats3 = await pool.query('SELECT * FROM ShowSeats WHERE show_id = $1', [show3_id]);
        assert.equal(seats3.rowCount, 4);
    });

    it('P, Q, R, S. Transaction rollback prevents partial shows on constraint violation', async () => {
        const countBeforeShow = await pool.query('SELECT COUNT(*) FROM Shows WHERE event_id = $1', [eventA_id]);
        const countBeforeSeats = await pool.query('SELECT COUNT(*) FROM ShowSeats');

        const res = await request(app).post(`/organiser/events/${eventA_id}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                venue_id: venueA_id,
                start_time: new Date(Date.now() + 300000).toISOString(),
                end_time: new Date(Date.now() + 100000).toISOString(), // FAIL: end_time before start_time
                booking_ends_at: new Date(Date.now() + 80000000).toISOString()
            });
        
        assert.equal(res.status, 400);

        const countAfterSeats = await pool.query('SELECT COUNT(*) FROM ShowSeats');
        const countAfterShow = await pool.query('SELECT COUNT(*) FROM Shows WHERE event_id = $1', [eventA_id]);
        assert.equal(countAfterShow.rows[0].count, countBeforeShow.rows[0].count, 'Shows should rollback');
        assert.equal(countAfterSeats.rows[0].count, countBeforeSeats.rows[0].count, 'ShowSeats should rollback');
    });
});
