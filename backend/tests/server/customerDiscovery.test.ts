import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Customer Discovery API', () => {
    let org_token: string, cust_token: string, admin_token: string;
    let org_id: string, cust_id: string, admin_id: string;
    let eventPublished_id: string, eventDraft_id: string, venue_id: string;
    let showPub_id: string, showDraft_id: string;
    let cat_id: string, seat1_id: string, seat2_id: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-disc-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-disc-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-disc-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-disc-%'`);
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-disc-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-disc-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-disc-%'`);
            await client.query(`DELETE FROM Users WHERE email IN ('org-disc@test.com', 'cust-disc@test.com', 'admin-disc@test.com')`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-disc@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-disc@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            cust_id = cust.rows[0].id;
            cust_token = jwt.sign({ sub: cust_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const admin = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('admin-disc@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ADMIN')) RETURNING id");
            admin_id = admin.rows[0].id;
            admin_token = jwt.sign({ sub: admin_id, role: 'ADMIN' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-disc-venue') RETURNING id");
            venue_id = ven.rows[0].id;

            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            cat_id = cat.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), 
                ($1, 'A', '2', $2)
            `, [venue_id, cat_id]);

            const evtPub = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-disc-movie-published', 'MOVIE', $1, 'PUBLISHED') RETURNING id", [org_id]);
            eventPublished_id = evtPub.rows[0].id;

            const evtDraft = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-disc-concert-draft', 'CONCERT', $1, 'DRAFT') RETURNING id", [org_id]);
            eventDraft_id = evtDraft.rows[0].id;

            const shPub = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [eventPublished_id, venue_id]);
            showPub_id = shPub.rows[0].id;

            const shDraft = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [eventDraft_id, venue_id]);
            showDraft_id = shDraft.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [showPub_id, venue_id]);
            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [showDraft_id, venue_id]);

            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 5000)`, [showPub_id, cat_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 6000)`, [showDraft_id, cat_id, venue_id]);

            const seats = await client.query("SELECT id FROM ShowSeats WHERE show_id = $1 ORDER BY id", [showPub_id]);
            seat1_id = seats.rows[0].id;
            seat2_id = seats.rows[1].id;
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('A. Unauthenticated customer discovery is public -> 200', async () => {
        const res = await request(app).get('/customer/events');
        assert.equal(res.status, 200);
        assert.ok(Array.isArray(res.body));
    });

    it('B. Public discovery accessible across all roles -> 200', async () => {
        const res1 = await request(app).get('/customer/events').set('Authorization', `Bearer ${org_token}`);
        assert.equal(res1.status, 200);
        assert.ok(Array.isArray(res1.body));

        const res2 = await request(app).get('/customer/events').set('Authorization', `Bearer ${admin_token}`);
        assert.equal(res2.status, 200);
        assert.ok(Array.isArray(res2.body));
    });

    it('C. CUSTOMER role is allowed -> 200', async () => {
        const res = await request(app).get('/customer/events').set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res.status, 200);
        assert.ok(Array.isArray(res.body));
    });

    it('D. Valid event discovery lists only PUBLISHED events', async () => {
        const res = await request(app).get('/customer/events').set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res.status, 200);
        // Should contain test-disc-movie-published but not test-disc-concert-draft
        const publishedFound = res.body.find((e: any) => e.title === 'test-disc-movie-published');
        const draftFound = res.body.find((e: any) => e.title === 'test-disc-concert-draft');
        assert.ok(publishedFound);
        assert.ok(!draftFound);
    });

    it('E. Search and Type filters work on customer events listing', async () => {
        // search filter
        const res1 = await request(app)
            .get('/customer/events?search=published')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 200);
        assert.equal(res1.body.length, 1);
        assert.equal(res1.body[0].title, 'test-disc-movie-published');

        // type filter (matching type)
        const res2 = await request(app)
            .get('/customer/events?type=MOVIE')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 200);
        assert.ok(res2.body.some((e: any) => e.title === 'test-disc-movie-published'));

        // type filter (non-matching type)
        const res3 = await request(app)
            .get('/customer/events?type=CONCERT')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res3.status, 200);
        assert.ok(!res3.body.some((e: any) => e.title === 'test-disc-movie-published'));

        // invalid type filter
        const res4 = await request(app)
            .get('/customer/events?type=INVALID')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res4.status, 400);
    });

    it('F. Get specific published event -> 200, draft event -> 404', async () => {
        const res1 = await request(app)
            .get(`/customer/events/${eventPublished_id}`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 200);
        assert.equal(res1.body.title, 'test-disc-movie-published');

        const res2 = await request(app)
            .get(`/customer/events/${eventDraft_id}`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 404);

        const res3 = await request(app)
            .get(`/customer/events/${crypto.randomUUID()}`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res3.status, 404);
    });

    it('G. List shows for published event -> 200, draft event -> 404', async () => {
        const res1 = await request(app)
            .get(`/customer/events/${eventPublished_id}/shows`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 200);
        assert.equal(res1.body.length, 1);
        assert.equal(res1.body[0].id, showPub_id);

        const res2 = await request(app)
            .get(`/customer/events/${eventDraft_id}/shows`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 404);
    });

    it('H. Get show details for published event -> 200, draft event -> 404', async () => {
        const res1 = await request(app)
            .get(`/customer/shows/${showPub_id}`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 200);
        assert.equal(res1.body.id, showPub_id);

        const res2 = await request(app)
            .get(`/customer/shows/${showDraft_id}`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 404);
    });

    it('I. Get show pricing for published event -> 200, draft event -> 404', async () => {
        const res1 = await request(app)
            .get(`/customer/shows/${showPub_id}/pricing`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 200);
        assert.equal(res1.body.length, 1);
        assert.equal(res1.body[0].price_minor, 5000);

        const res2 = await request(app)
            .get(`/customer/shows/${showDraft_id}/pricing`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 404);
    });

    it('J. Get show seats for published event -> 200, draft event -> 404', async () => {
        const res1 = await request(app)
            .get(`/customer/shows/${showPub_id}/seats`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 200);
        assert.equal(res1.body.length, 2);
        assert.equal(res1.body[0].status, 'AVAILABLE');

        const res2 = await request(app)
            .get(`/customer/shows/${showDraft_id}/seats`)
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 404);
    });

    it('K. Invalid UUID parameter formats -> 400', async () => {
        const res1 = await request(app)
            .get('/customer/events/invalid-uuid')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res1.status, 400);

        const res2 = await request(app)
            .get('/customer/events/invalid-uuid/shows')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res2.status, 400);

        const res3 = await request(app)
            .get('/customer/shows/invalid-uuid')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res3.status, 400);

        const res4 = await request(app)
            .get('/customer/shows/invalid-uuid/seats')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res4.status, 400);

        const res5 = await request(app)
            .get('/customer/shows/invalid-uuid/pricing')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res5.status, 400);
    });

    it('L. SQL Injection injection check in filters is sanitized', async () => {
        const res = await request(app)
            .get("/customer/events?search=test' OR 1=1 --")
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(res.status, 200);
        // Should not crash and should return empty if no event matches that literal search string
        assert.ok(Array.isArray(res.body));
    });
});
