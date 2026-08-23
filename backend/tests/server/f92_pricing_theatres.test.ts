import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { signToken } from '../../src/lib/jwt.js';

describe('CineTicket F9.2: Organiser Row Pricing + Customer Theatres & Showtimes Suite', () => {
    let organiserToken: string;
    let customerToken: string;
    let organiserId: string;
    let customerId: string;

    let testVenueId: string;
    let testStandardCatId: string;
    let testPremiumCatId: string;
    let testEventId: string;
    let testShowId: string;

    let seatA1Id: string;
    let seatD1Id: string;
    let seatH1Id: string;

    before(async () => {
        const rolesRes = await pool.query('SELECT id, name FROM Roles');
        const organiserRoleId = rolesRes.rows.find(r => r.name === 'ORGANISER')!.id;
        const customerRoleId = rolesRes.rows.find(r => r.name === 'CUSTOMER')!.id;

        // 1. Create Organiser User
        const orgUserRes = await pool.query(`
            INSERT INTO Users (email, password_hash, role_id)
            VALUES ('org-f92@cineticket.test', 'hashed', $1)
            ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
            RETURNING id, email
        `, [organiserRoleId]);
        organiserId = orgUserRes.rows[0].id;
        organiserToken = signToken({ id: organiserId, email: orgUserRes.rows[0].email, role: 'ORGANISER' });

        // 2. Create Customer User
        const custUserRes = await pool.query(`
            INSERT INTO Users (email, password_hash, role_id)
            VALUES ('cust-f92@cineticket.test', 'hashed', $1)
            ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
            RETURNING id, email
        `, [customerRoleId]);
        customerId = custUserRes.rows[0].id;
        customerToken = signToken({ id: customerId, email: custUserRes.rows[0].email, role: 'CUSTOMER' });

        // 3. Create Admin-created Venue with Seat Layout
        const venueRes = await pool.query(`
            INSERT INTO Venues (name, is_archived)
            VALUES ('CineTicket IMAX Grand', false)
            RETURNING id
        `);
        testVenueId = venueRes.rows[0].id;

        // Create Categories
        const catRes = await pool.query(`
            INSERT INTO SeatCategories (venue_id, name)
            VALUES 
                ($1, 'Standard'),
                ($1, 'Premium')
            RETURNING id, name
        `, [testVenueId]);
        testStandardCatId = catRes.rows.find(r => r.name === 'Standard')!.id;
        testPremiumCatId = catRes.rows.find(r => r.name === 'Premium')!.id;

        // Create Seats (Rows A, B, C, D, E, F, G, H)
        const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
        for (const r of rows) {
            const catId = (r >= 'G') ? testPremiumCatId : testStandardCatId;
            for (let c = 1; c <= 4; c++) {
                await pool.query(`
                    INSERT INTO VenueSeats (venue_id, row, col, category_id)
                    VALUES ($1, $2, $3, $4)
                `, [testVenueId, r, c.toString(), catId]);
            }
        }

        // 4. Create Published Event
        const eventRes = await pool.query(`
            INSERT INTO Events (title, type, organiser_id, description, status, poster_url)
            VALUES ('Avengers Endgame', 'MOVIE', $1, 'Marvel Studios Epic', 'PUBLISHED', '/uploads/posters/b31826e5-dd0d-44ac-b918-a3436024f1d9.webp')
            RETURNING id
        `, [organiserId]);
        testEventId = eventRes.rows[0].id;
    });

    after(async () => {
        // Cleanup test data in child-first foreign key order
        await pool.query(`
            DELETE FROM HoldSeats WHERE hold_id IN (
                SELECT id FROM Holds WHERE show_id IN (
                    SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id = $2)
                )
            )
        `, [testVenueId, organiserId]);

        await pool.query(`
            DELETE FROM Holds WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id = $2)
            )
        `, [testVenueId, organiserId]);

        await pool.query(`
            DELETE FROM ShowPricing WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id = $2)
            )
        `, [testVenueId, organiserId]);

        await pool.query(`
            DELETE FROM ShowSeats WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id = $2)
            )
        `, [testVenueId, organiserId]);

        await pool.query(`
            DELETE FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id = $2)
        `, [testVenueId, organiserId]);

        await pool.query('DELETE FROM Events WHERE organiser_id = $1', [organiserId]);
        await pool.query('DELETE FROM VenueSeats WHERE venue_id = $1', [testVenueId]);
        await pool.query('DELETE FROM SeatCategories WHERE venue_id = $1', [testVenueId]);
        await pool.query('DELETE FROM Venues WHERE id = $1', [testVenueId]);
        await pool.query("DELETE FROM Users WHERE email IN ('org-f92@cineticket.test', 'cust-f92@cineticket.test')");
    });

    it('1. Organiser creates a show on an existing venue', async () => {
        const tomorrow = new Date(Date.now() + 86400000);
        const startTime = new Date(tomorrow.setHours(18, 30, 0, 0)).toISOString();
        const endTime = new Date(tomorrow.setHours(21, 30, 0, 0)).toISOString();

        const res = await request(app)
            .post(`/organiser/events/${testEventId}/shows`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                venue_id: testVenueId,
                start_time: startTime,
                end_time: endTime,
                booking_ends_at: startTime
            });

        assert.equal(res.status, 201);
        assert.ok(res.body.id);
        testShowId = res.body.id;
    });

    it('2. Organiser configures category base pricing & row-level pricing matrix', async () => {
        // Category Pricing: Standard ₹150 (15000), Premium ₹250 (25000)
        // Row-Level Pricing: Row A ₹150 (15000), Row D ₹200 (20000), Row H ₹250 (25000)
        const res = await request(app)
            .put(`/organiser/events/${testEventId}/shows/${testShowId}/pricing`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                pricing: [
                    { category_id: testStandardCatId, price_minor: 15000 },
                    { category_id: testPremiumCatId, price_minor: 25000 }
                ],
                row_pricing: [
                    { row_label: 'A', category_id: testStandardCatId, price_minor: 15000 },
                    { row_label: 'D', category_id: testStandardCatId, price_minor: 20000 },
                    { row_label: 'H', category_id: testPremiumCatId, price_minor: 25000 }
                ]
            });

        assert.equal(res.status, 200);
    });

    it('3. Organiser queries detailed pricing breakdown for the show', async () => {
        const res = await request(app)
            .get(`/organiser/events/${testEventId}/shows/${testShowId}/pricing?detailed=true`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(res.status, 200);
        assert.equal(res.body.pricing.length, 2);
        assert.equal(res.body.row_pricing.length, 3);
        assert.equal(res.body.venue_rows.length, 8); // 8 rows A-H
    });

    it('4. Customer queries Theatres & Showtimes grouped by venue with starting price', async () => {
        const res = await request(app)
            .get(`/customer/events/${testEventId}/theatres`)
            .set('Authorization', `Bearer ${customerToken}`);

        assert.equal(res.status, 200);
        assert.ok(res.body.available_dates.length > 0);
        assert.ok(res.body.theatres.length > 0);

        const theatre = res.body.theatres.find((t: any) => t.venue.id === testVenueId);
        assert.ok(theatre);
        assert.equal(theatre.venue.name, 'CineTicket IMAX Grand');

        const show = theatre.shows.find((s: any) => s.id === testShowId);
        assert.ok(show);
        assert.equal(show.starting_price_minor, 15000); // Minimum starting price is ₹150 (15000 paise)
        assert.equal(show.is_sold_out, false);
    });

    it('5. Customer queries Show Seats and verifies deterministic row-level price resolution', async () => {
        const res = await request(app)
            .get(`/customer/shows/${testShowId}/seats`)
            .set('Authorization', `Bearer ${customerToken}`);

        assert.equal(res.status, 200);
        assert.ok(res.body.length > 0);

        // Find A1, D1, H1
        const seatA1 = res.body.find((s: any) => s.row === 'A' && s.col === '1');
        const seatD1 = res.body.find((s: any) => s.row === 'D' && s.col === '1');
        const seatH1 = res.body.find((s: any) => s.row === 'H' && s.col === '1');

        assert.ok(seatA1);
        assert.ok(seatD1);
        assert.ok(seatH1);

        seatA1Id = seatA1.id;
        seatD1Id = seatD1.id;
        seatH1Id = seatH1.id;

        // Verify deterministic prices: A1 = ₹150, D1 = ₹200, H1 = ₹250
        assert.equal(seatA1.price_minor, 15000);
        assert.equal(seatD1.price_minor, 20000);
        assert.equal(seatH1.price_minor, 25000);
    });

    it('6. Backend independently calculates booking order total: A1 (₹150) + D1 (₹200) + H1 (₹250) = ₹600 (60000 paise)', async () => {
        // 1. Create Hold for A1, D1, H1
        const holdRes = await request(app)
            .post('/customer/holds')
            .set('Authorization', `Bearer ${customerToken}`)
            .send({
                show_id: testShowId,
                show_seat_ids: [seatA1Id, seatD1Id, seatH1Id]
            });

        assert.equal(holdRes.status, 201);
        const holdId = holdRes.body.id;

        // 2. Create Payment Order
        const orderRes = await request(app)
            .post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${customerToken}`)
            .send({ hold_id: holdId });

        assert.equal(orderRes.status, 201);
        // Total MUST be exactly 60000 paise (₹600)
        assert.equal(orderRes.body.amount, 60000);
    });

    it('7. Security: Customer cannot update show pricing (403 Forbidden)', async () => {
        const res = await request(app)
            .put(`/organiser/events/${testEventId}/shows/${testShowId}/pricing`)
            .set('Authorization', `Bearer ${customerToken}`)
            .send({
                pricing: [{ category_id: testStandardCatId, price_minor: 1000 }]
            });

        assert.equal(res.status, 403);
    });
});
