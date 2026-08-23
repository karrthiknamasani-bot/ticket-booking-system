import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Show Pricing API', () => {
    let orgA_token: string, orgB_token: string, cust_token: string;
    let orgA_id: string, orgB_id: string;
    let eventA_id: string, venueA_id: string, venueB_id: string;
    let showA_id: string;
    let catA1_id: string, catA2_id: string, catB_id: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-price-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-price-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-price-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-price-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-price-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-price-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-price-%'`);
            
            await client.query(`DELETE FROM Users WHERE email IN ('orgA-price@test.com', 'orgB-price@test.com', 'cust-price@test.com')`);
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
            const orgA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgA-price@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgA_id = orgA.rows[0].id;
            orgA_token = jwt.sign({ sub: orgA_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const orgB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgB-price@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgB_id = orgB.rows[0].id;
            orgB_token = jwt.sign({ sub: orgB_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-price@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            cust_token = jwt.sign({ sub: cust.rows[0].id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            // Venue A has 2 categories
            const venA = await client.query("INSERT INTO Venues (name) VALUES ('test-price-venue-A') RETURNING id");
            venueA_id = venA.rows[0].id;
            const cA1 = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venueA_id]);
            catA1_id = cA1.rows[0].id;
            const cA2 = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venueA_id]);
            catA2_id = cA2.rows[0].id;
            await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'A', '1', $2), ($1, 'B', '1', $3)", [venueA_id, catA1_id, catA2_id]);

            // Venue B has 1 category
            const venB = await client.query("INSERT INTO Venues (name) VALUES ('test-price-venue-B') RETURNING id");
            venueB_id = venB.rows[0].id;
            const cB = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'General') RETURNING id", [venueB_id]);
            catB_id = cB.rows[0].id;
            await client.query("INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES ($1, 'C', '1', $2)", [venueB_id, catB_id]);

            // Event A & Show A (in Venue A)
            const evtA = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-price-evt-A', 'CONCERT', $1) RETURNING id", [orgA_id]);
            eventA_id = evtA.rows[0].id;

            const shA = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [eventA_id, venueA_id]);
            showA_id = shA.rows[0].id;

        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('A. Unauthenticated pricing mutation -> 401', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .send({ pricing: [{ category_id: catA1_id, price_minor: 15000 }] });
        assert.equal(res.status, 401);
    });

    it('B. CUSTOMER pricing mutation -> 403', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${cust_token}`)
            .send({ pricing: [{ category_id: catA1_id, price_minor: 15000 }] });
        assert.equal(res.status, 403);
    });

    it('F. Organiser cannot access another organisers pricing', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgB_token}`)
            .send({ pricing: [{ category_id: catA1_id, price_minor: 15000 }] });
        assert.equal(res.status, 404);

        const resGet = await request(app).get(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resGet.status, 404);
    });

    it('G. Invalid Show ID -> controlled 400/404', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/bad-id/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ pricing: [{ category_id: catA1_id, price_minor: 15000 }] });
        assert.equal(res.status, 400); // Because format validation fails first
    });

    it('H, K. Cross-venue Show + SeatCategory -> rejected', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ pricing: [{ category_id: catB_id, price_minor: 10000 }] }); // catB_id belongs to Venue B, but showA is in Venue A
        
        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('Database constraint violation'));
    });

    it('I. Negative price -> rejected', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ pricing: [{ category_id: catA1_id, price_minor: -500 }] });
        
        assert.equal(res.status, 400);
    });

    it('O. Event publication validation correctly recognizes INCOMPLETE pricing', async () => {
        // Only price catA1, leave catA2 empty
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ pricing: [{ category_id: catA1_id, price_minor: 15000 }] });
        assert.equal(res.status, 200);

        // Try publishing event A -> Should fail because catA2 is not priced
        const pubRes = await request(app).put(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ status: 'PUBLISHED' });
        
        assert.equal(pubRes.status, 400);
        assert.ok(pubRes.body.error.includes('All seat categories for associated shows must have complete pricing'));
    });

    it('C, M, J. ORGANISER can create full pricing (including zero price)', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ pricing: [
                { category_id: catA1_id, price_minor: 15000 },
                { category_id: catA2_id, price_minor: 0 } // Zero price is valid
            ]});
        
        assert.equal(res.status, 200);
    });

    it('D, N. ORGANISER can retrieve own Show pricing accurately', async () => {
        const res = await request(app).get(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`);
        
        assert.equal(res.status, 200);
        assert.equal(res.body.length, 2);
        
        const catA2Price = res.body.find((p: any) => p.category_id === catA2_id);
        assert.equal(catA2Price.price_minor, 0);
    });

    it('E, L. Duplicate/Upsert update handles cleanly (update price where permitted)', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ pricing: [
                { category_id: catA2_id, price_minor: 5000 } // Update from 0 to 5000
            ]});
        
        assert.equal(res.status, 200);

        const checkRes = await request(app).get(`/organiser/events/${eventA_id}/shows/${showA_id}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`);
        
        assert.equal(checkRes.body.length, 2, 'Should still be 2 records due to UPSERT behavior');
        const catA2Price = checkRes.body.find((p: any) => p.category_id === catA2_id);
        assert.equal(catA2Price.price_minor, 5000);
    });

    it('O. Event publication validation correctly recognizes COMPLETE pricing', async () => {
        const pubRes = await request(app).put(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ status: 'PUBLISHED' });
        
        assert.equal(pubRes.status, 200);
        assert.equal(pubRes.body.status, 'PUBLISHED');
    });
});
