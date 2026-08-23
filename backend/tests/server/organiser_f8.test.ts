import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Task F8: CineTicket Organiser Workspace, Event Creation, Poster Upload, Show Management, Pricing & Publishing', () => {
    let orgA_token: string, orgB_token: string, cust_token: string, admin_token: string;
    let orgA_id: string, orgB_id: string, cust_id: string, admin_id: string;
    let venue_id: string, category_id_std: string, category_id_prem: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%')))");
            await client.query("DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%')))");
            await client.query("DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%'))");
            await client.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%')))");
            await client.query("DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%'))");
            await client.query("DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%'))");
            await client.query("DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%'))");
            await client.query("DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f8-%')");
            await client.query("DELETE FROM Events WHERE title LIKE 'test-f8-%'");
            await client.query("DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f8-%')");
            await client.query("DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f8-%')");
            await client.query("DELETE FROM Venues WHERE name LIKE 'test-f8-%'");
            await client.query("DELETE FROM Users WHERE email LIKE '%-f8@test.com'");
        } catch (err) {
            console.error('F8 Cleanup error', err);
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanup();
        const client = await pool.connect();
        try {
            const orgA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgA-f8@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgA_id = orgA.rows[0].id;
            orgA_token = jwt.sign({ sub: orgA_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const orgB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgB-f8@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgB_id = orgB.rows[0].id;
            orgB_token = jwt.sign({ sub: orgB_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-f8@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            cust_id = cust.rows[0].id;
            cust_token = jwt.sign({ sub: cust_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const admin = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('admin-f8@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ADMIN')) RETURNING id");
            admin_id = admin.rows[0].id;
            admin_token = jwt.sign({ sub: admin_id, role: 'ADMIN' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-f8-pvr-grand') RETURNING id");
            venue_id = ven.rows[0].id;

            const catStd = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            category_id_std = catStd.rows[0].id;

            const catPrem = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Premium') RETURNING id", [venue_id]);
            category_id_prem = catPrem.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES
                ($1, 'A', '1', $2), ($1, 'A', '2', $2),
                ($1, 'B', '1', $3), ($1, 'B', '2', $3)
            `, [venue_id, category_id_std, category_id_prem]);
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('1. Organiser Workspace RBAC: Unauthenticated rejected, Customer rejected, Admin rejected, Organiser allowed', async () => {
        const noAuth = await request(app).get('/organiser/events');
        assert.equal(noAuth.status, 401);

        const custAccess = await request(app).get('/organiser/events')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(custAccess.status, 403);

        const adminAccess = await request(app).get('/organiser/events')
            .set('Authorization', `Bearer ${admin_token}`);
        assert.equal(adminAccess.status, 403);

        const orgAccess = await request(app).get('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(orgAccess.status, 200);
        assert.ok(Array.isArray(orgAccess.body));
    });

    let createdEventId: string;

    it('2. Create Event: creates DRAFT event with title, description, and type', async () => {
        // Missing title rejected
        const resNoTitle = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ type: 'MOVIE' });
        assert.equal(resNoTitle.status, 400);

        // Invalid type rejected
        const resInvalidType = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ title: 'test-f8-invalid', type: 'FESTIVAL' });
        assert.equal(resInvalidType.status, 400);

        // Valid creation
        const res = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                title: 'test-f8-interstellar',
                description: 'A cinematic masterpiece directed by Christopher Nolan',
                type: 'MOVIE'
            });

        assert.equal(res.status, 201);
        assert.equal(res.body.title, 'test-f8-interstellar');
        assert.equal(res.body.type, 'MOVIE');
        assert.equal(res.body.status, 'DRAFT');
        assert.equal(res.body.description, 'A cinematic masterpiece directed by Christopher Nolan');
        assert.equal(res.body.organiser_id, orgA_id);
        createdEventId = res.body.id;
    });

    it('3. Ownership Isolation: Organiser B cannot access or update Organiser A event -> 403', async () => {
        const resB = await request(app).get(`/organiser/events/${createdEventId}`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resB.status, 403);

        const updateB = await request(app).patch(`/organiser/events/${createdEventId}`)
            .set('Authorization', `Bearer ${orgB_token}`)
            .send({ title: 'test-f8-hacked' });
        assert.equal(updateB.status, 403);
    });

    it('4. Poster Upload: accepts valid PNG/JPG/WebP, rejects invalid formats, and stores poster_url', async () => {
        // Reject invalid format (e.g. text file)
        const resInvalid = await request(app).post(`/organiser/events/${createdEventId}/poster`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .attach('poster', Buffer.from('console.log("hello")'), 'test.js');
        assert.equal(resInvalid.status, 500); // Multer file filter error

        // Accept valid PNG
        const pngBuffer = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
        const resUpload = await request(app).post(`/organiser/events/${createdEventId}/poster`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .attach('poster', pngBuffer, 'poster.png');

        assert.equal(resUpload.status, 200);
        assert.ok(resUpload.body.poster_url);
        assert.ok(resUpload.body.poster_url.startsWith('/uploads/posters/'));

        // Verify stored on Event
        const eventRes = await request(app).get(`/organiser/events/${createdEventId}`)
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(eventRes.body.poster_url, resUpload.body.poster_url);
    });

    it('5. Venue Selection: Organiser lists available Admin-created venues and categories', async () => {
        const res = await request(app).get('/organiser/venues')
            .set('Authorization', `Bearer ${orgA_token}`);

        assert.equal(res.status, 200);
        assert.ok(Array.isArray(res.body));
        const found = res.body.find((v: any) => v.id === venue_id);
        assert.ok(found);
        assert.equal(found.name, 'test-f8-pvr-grand');
        assert.equal(found.total_capacity, 4);
        assert.equal(found.categories.length, 2);
    });

    let createdShowId: string;

    it('6. Show Creation: creates show with seat mapping from venue layout', async () => {
        const startTime = new Date(Date.now() + 86400000 * 3).toISOString();
        const endTime = new Date(Date.now() + 86400000 * 3 + 10800000).toISOString();
        const bookingEndsAt = new Date(Date.now() + 86400000 * 2).toISOString();

        // Invalid time range (end <= start)
        const resInvalidTime = await request(app).post(`/organiser/events/${createdEventId}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                venue_id,
                start_time: endTime,
                end_time: startTime,
                booking_ends_at: bookingEndsAt
            });
        assert.equal(resInvalidTime.status, 400);

        // Organiser B cannot create show for Organiser A's event
        const resOrgB = await request(app).post(`/organiser/events/${createdEventId}/shows`)
            .set('Authorization', `Bearer ${orgB_token}`)
            .send({
                venue_id,
                start_time: startTime,
                end_time: endTime,
                booking_ends_at: bookingEndsAt
            });
        assert.equal(resOrgB.status, 403);

        // Valid show creation
        const res = await request(app).post(`/organiser/events/${createdEventId}/shows`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                venue_id,
                start_time: startTime,
                end_time: endTime,
                booking_ends_at: bookingEndsAt
            });

        assert.equal(res.status, 201);
        assert.equal(res.body.event_id, createdEventId);
        assert.equal(res.body.venue_id, venue_id);
        createdShowId = res.body.id;

        // Verify ShowSeats were generated
        const seatsRes = await pool.query('SELECT COUNT(*)::int as count FROM ShowSeats WHERE show_id = $1', [createdShowId]);
        assert.equal(seatsRes.rows[0].count, 4);
    });

    it('7. Incomplete Event Cannot Publish (missing pricing)', async () => {
        const res = await request(app).post(`/organiser/events/${createdEventId}/publish`)
            .set('Authorization', `Bearer ${orgA_token}`);

        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('complete pricing'));
    });

    it('8. Seat Category Pricing: sets category prices in minor units (paise)', async () => {
        // Set pricing for Standard (₹300 -> 30000) and Premium (₹500 -> 50000)
        const pricingRes = await request(app).put(`/organiser/events/${createdEventId}/shows/${createdShowId}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({
                pricing: [
                    { category_id: category_id_std, price_minor: 30000 },
                    { category_id: category_id_prem, price_minor: 50000 }
                ]
            });

        assert.equal(pricingRes.status, 200);

        const getPricing = await request(app).get(`/organiser/events/${createdEventId}/shows/${createdShowId}/pricing`)
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(getPricing.status, 200);
        assert.equal(getPricing.body.length, 2);
    });

    it('9. Complete Event Publishes & Appears in Customer Discovery', async () => {
        // Organiser B cannot publish Organiser A event
        const resOrgB = await request(app).post(`/organiser/events/${createdEventId}/publish`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(resOrgB.status, 404);

        // Organiser A publishes
        const res = await request(app).post(`/organiser/events/${createdEventId}/publish`)
            .set('Authorization', `Bearer ${orgA_token}`);

        assert.equal(res.status, 200);
        assert.equal(res.body.event.status, 'PUBLISHED');

        // Customer discovery verifies published event
        const custEvents = await request(app).get('/customer/events')
            .set('Authorization', `Bearer ${cust_token}`);
        assert.equal(custEvents.status, 200);
        const found = custEvents.body.find((e: any) => e.id === createdEventId);
        assert.ok(found);
        assert.equal(found.title, 'test-f8-interstellar');
        assert.equal(found.type, 'MOVIE');
        assert.ok(found.poster_url);
        assert.equal(found.description, 'A cinematic masterpiece directed by Christopher Nolan');
    });

    it('10. Organiser Dashboard Metrics & Event Booking Summary', async () => {
        // Dashboard metrics
        const metricsRes = await request(app).get('/organiser/dashboard/metrics')
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(metricsRes.status, 200);
        assert.ok(metricsRes.body.total_events >= 1);
        assert.ok(metricsRes.body.published_events >= 1);
        assert.ok(metricsRes.body.upcoming_shows >= 1);

        // Event Full Summary
        const summaryRes = await request(app).get(`/organiser/events/${createdEventId}/summary`)
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(summaryRes.status, 200);
        assert.equal(summaryRes.body.event_id, createdEventId);
        assert.equal(typeof summaryRes.body.summary.total_bookings, 'number');
        assert.equal(typeof summaryRes.body.summary.total_revenue_minor, 'number');
        assert.ok(Array.isArray(summaryRes.body.shows_breakdown));
        assert.equal(summaryRes.body.shows_breakdown.length, 1);
        assert.equal(summaryRes.body.shows_breakdown[0].total_capacity, 4);
    });
});
