import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { config } from '../../src/config/env.js';

describe('Venue Management API', () => {

    const custToken = jwt.sign({ sub: 'cust-id', role: 'CUSTOMER' }, config.jwtSecret!, { algorithm: 'HS256', expiresIn: '1h' });
    const orgToken = jwt.sign({ sub: 'org-id', role: 'ORGANISER' }, config.jwtSecret!, { algorithm: 'HS256', expiresIn: '1h' });
    const adminToken = jwt.sign({ sub: 'admin-id', role: 'ADMIN' }, config.jwtSecret!, { algorithm: 'HS256', expiresIn: '1h' });

    let testVenueId = '';

    const cleanupVenues = async () => {
        const client = await pool.connect();
        try {
            const res = await client.query(`SELECT id FROM Venues WHERE name LIKE 'test-venue-%'`);
            const ids = res.rows.map(r => r.id);
            if (ids.length > 0) {
                const params = ids.map((_, i) => `$${i + 1}`).join(', ');
                await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (${params})`, ids);
                await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (${params})`, ids);
                await client.query(`DELETE FROM Venues WHERE id IN (${params})`, ids);
            }
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanupVenues();
    });

    after(async () => {
        await cleanupVenues();
    });

    it('A, B, C. Authorization enforces ADMIN role strictly', async () => {
        const payload = { name: 'test-venue-auth', categories: [{name: 'Cat'}], seats: [] };
        
        // A. Unauthenticated
        const req1 = await request(app).post('/admin/venues').send(payload);
        assert.equal(req1.status, 401);

        // B. Customer
        const req2 = await request(app).post('/admin/venues').set('Authorization', 'Bearer ' + custToken).send(payload);
        assert.equal(req2.status, 403);

        // C. Organiser
        const req3 = await request(app).post('/admin/venues').set('Authorization', 'Bearer ' + orgToken).send(payload);
        assert.equal(req3.status, 403);
    });

    it('D, E, H, I, J, K. Admin can create venue with full physical layout', async () => {
        const payload = {
            name: 'test-venue-main',
            categories: [
                { name: 'VIP' },
                { name: 'Balcony' }
            ],
            seats: [
                { row: 'A', col: '1', categoryName: 'VIP' },
                { row: 'A', col: '2', categoryName: 'VIP' },
                { row: 'B', col: '1', categoryName: 'Balcony' }
            ]
        };

        const res = await request(app)
            .post('/admin/venues')
            .set('Authorization', 'Bearer ' + adminToken)
            .send(payload);

        assert.equal(res.status, 201);
        assert.ok(res.body.venue);
        assert.equal(res.body.venue.name, 'test-venue-main');
        
        testVenueId = res.body.venue.id;
        
        // Assert returned details
        const cats = res.body.venue.categories;
        const seats = res.body.venue.seats;
        
        assert.equal(cats.length, 2, 'H. Categories created');
        assert.equal(seats.length, 3, 'I. Seats created');

        // J, K: ensure foreign keys returned belong to same venue
        for (const s of seats) {
            assert.equal(s.venue_id, testVenueId, 'J. Seat belongs to correct venue');
        }
        for (const c of cats) {
            assert.equal(c.venue_id, testVenueId, 'K. Category belongs to correct venue');
        }
    });

    it('F. Admin can retrieve a specific venue', async () => {
        const res = await request(app)
            .get('/admin/venues/' + testVenueId)
            .set('Authorization', 'Bearer ' + adminToken);

        assert.equal(res.status, 200);
        assert.equal(res.body.venue.id, testVenueId);
        assert.equal(res.body.venue.categories.length, 2);
        assert.equal(res.body.venue.seats.length, 3);
    });

    it('G. Admin can list venues', async () => {
        const res = await request(app)
            .get('/admin/venues')
            .set('Authorization', 'Bearer ' + adminToken);
            
        assert.equal(res.status, 200);
        assert.ok(res.body.venues.length >= 1);
        const venueNames = res.body.venues.map((v: any) => v.name);
        assert.ok(venueNames.includes('test-venue-main'));
    });

    it('L. Cross-venue category referencing is rejected in application logic', async () => {
        const payload = {
            name: 'test-venue-isolated',
            categories: [{ name: 'Standard' }],
            seats: [
                { row: '1', col: '1', categoryName: 'VIP' } // Category not part of THIS venue creation payload
            ]
        };
        const res = await request(app)
            .post('/admin/venues')
            .set('Authorization', 'Bearer ' + adminToken)
            .send(payload);
        assert.equal(res.status, 400);
        assert.match(res.body.error.message, /not found in categories list/);
    });

    it('M. Duplicate physical seat identity is rejected', async () => {
        const payload = {
            name: 'test-venue-dup',
            categories: [{ name: 'Standard' }],
            seats: [
                { row: 'A', col: '1', categoryName: 'Standard' },
                { row: 'A', col: '1', categoryName: 'Standard' } // duplicate row/col payload
            ]
        };
        const res = await request(app)
            .post('/admin/venues')
            .set('Authorization', 'Bearer ' + adminToken)
            .send(payload);
        assert.equal(res.status, 400);
        assert.match(res.body.error.message, /Duplicate seat coordinate/);
    });

    it('N. Invalid input is rejected cleanly', async () => {
        const payloadMissingName = { categories: [], seats: [] };
        const res = await request(app).post('/admin/venues').set('Authorization', 'Bearer ' + adminToken).send(payloadMissingName);
        assert.equal(res.status, 400);
    });

    it('O. Transaction rollback works on failure', async () => {
        const payload = {
            name: 'test-venue-fail',
            categories: [{ name: 'Cat' }],
            seats: [
                { row: 'VERY_LONG_STRING_THAT_VIOLATES_VARCHAR_10_LENGTH_LIMIT', col: '1', categoryName: 'Cat' } // Will cause DB error
            ]
        };
        const res = await request(app).post('/admin/venues').set('Authorization', 'Bearer ' + adminToken).send(payload);
        assert.equal(res.status, 500); // Because DB error inside the transaction, it returns 500
        
        // Assert rollback: the venue shouldn't exist
        const client = await pool.connect();
        const check = await client.query("SELECT * FROM Venues WHERE name = 'test-venue-fail'");
        client.release();
        assert.equal(check.rows.length, 0, 'Transaction did not roll back venue creation');
    });

    it('P, D, E, F. Structural protection test directly against DB trigger', async () => {
        const client = await pool.connect();
        try {
            // 1. Create a dummy organiser
            const orgRes = await client.query("INSERT INTO Users (id, email, password_hash, role_id) VALUES (gen_random_uuid(), 'test-venue-org@example.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            const orgId = orgRes.rows[0].id;

            // 2. Create Event
            const eventRes = await client.query("INSERT INTO Events (id, title, organiser_id, type) VALUES (gen_random_uuid(), 'test-event', $1, 'CONCERT') RETURNING id", [orgId]);
            const eventId = eventRes.rows[0].id;
            
            // 3. Create Show
            await client.query("INSERT INTO Shows (id, event_id, venue_id, start_time, end_time, booking_ends_at) VALUES (gen_random_uuid(), $1, $2, NOW() + INTERVAL '2 days', NOW() + INTERVAL '3 days', NOW() + INTERVAL '1 day')", [eventId, testVenueId]);
            
            // D, E. Protected DELETE rejected
            let delErrorCaught = false;
            try {
                await client.query("DELETE FROM SeatCategories WHERE venue_id = $1", [testVenueId]);
            } catch (err: any) {
                delErrorCaught = true;
                assert.match(err.message, /Cannot modify structural venue data once referenced by a published show/);
            }
            assert.equal(delErrorCaught, true, 'Trigger did not block protected structural deletion');

            // F. Protected UPDATE rejected
            let updErrorCaught = false;
            try {
                await client.query("UPDATE SeatCategories SET name = 'Protected' WHERE venue_id = $1", [testVenueId]);
            } catch (err: any) {
                updErrorCaught = true;
                assert.match(err.message, /Cannot modify structural venue data once referenced by a published show/);
            }
            assert.equal(updErrorCaught, true, 'Trigger did not block protected structural update');

        } finally {
            // Clean up the dummy data generated for this specific test
            await client.query("DELETE FROM Shows WHERE venue_id = $1", [testVenueId]);
            await client.query("DELETE FROM Events WHERE title = 'test-event'");
            await client.query("DELETE FROM Users WHERE email = 'test-venue-org@example.com'");
            
            client.release();
        }
    });

    it('A, B, C, G. Unprotected structural mutations succeed and are not skipped', async () => {
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            
            // 1. Create a temporary venue for testing unprotected mutations
            const vRes = await client.query("INSERT INTO Venues (id, name) VALUES (gen_random_uuid(), 'test-venue-mutability') RETURNING id");
            const mutVenueId = vRes.rows[0].id;

            const cRes = await client.query("INSERT INTO SeatCategories (id, venue_id, name) VALUES (gen_random_uuid(), $1, 'MutableCat') RETURNING id", [mutVenueId]);
            const mutCatId = cRes.rows[0].id;

            const sRes = await client.query("INSERT INTO VenueSeats (id, venue_id, row, col, category_id) VALUES (gen_random_uuid(), $1, 'A', '1', $2) RETURNING id", [mutVenueId, mutCatId]);
            const mutSeatId = sRes.rows[0].id;

            // C. UPDATE unprotected SeatCategory
            const updRes = await client.query("UPDATE SeatCategories SET name = 'UpdatedCat' WHERE id = $1 RETURNING name", [mutCatId]);
            assert.equal(updRes.rowCount, 1, 'Unprotected UPDATE should succeed');
            assert.equal(updRes.rows[0].name, 'UpdatedCat');

            // A. DELETE unprotected VenueSeat
            // G. Ensure the DELETE is not silently skipped (which happened when trigger returned NEW)
            const delSeatRes = await client.query("DELETE FROM VenueSeats WHERE id = $1 RETURNING id", [mutSeatId]);
            assert.equal(delSeatRes.rowCount, 1, 'Unprotected DELETE of VenueSeat should succeed and return 1 row');
            
            const checkSeatRes = await client.query("SELECT * FROM VenueSeats WHERE id = $1", [mutSeatId]);
            assert.equal(checkSeatRes.rowCount, 0, 'VenueSeat should be permanently deleted');

            // B. DELETE unprotected SeatCategory
            const delCatRes = await client.query("DELETE FROM SeatCategories WHERE id = $1 RETURNING id", [mutCatId]);
            assert.equal(delCatRes.rowCount, 1, 'Unprotected DELETE of SeatCategory should succeed and return 1 row');

            const checkCatRes = await client.query("SELECT * FROM SeatCategories WHERE id = $1", [mutCatId]);
            assert.equal(checkCatRes.rowCount, 0, 'SeatCategory should be permanently deleted');

        } finally {
            await client.query("ROLLBACK");
            client.release();
        }
    });

    it('Q. No raw database credentials appear', async () => {
        const payload = { name: '' };
        const res = await request(app).post('/admin/venues').set('Authorization', 'Bearer ' + adminToken).send(payload);
        assert.equal(res.status, 400);
        const str = JSON.stringify(res.body);
        assert.equal(str.includes('password'), false);
        assert.equal(str.includes('database'), false);
    });

});
