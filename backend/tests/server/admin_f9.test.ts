import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { signToken } from '../../src/lib/jwt.js';

describe('Task F9: Admin Workspace, Venue Management & Layout Builder Suite', () => {
    let adminToken: string;
    let organiserToken: string;
    let customerToken: string;
    let adminUserId: string;
    let organiserUserId: string;
    let customerUserId: string;
    let createdVenueId: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')))");
            await client.query("DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')))");
            await client.query("DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%'))");
            await client.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')))");
            await client.query("DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%'))");
            await client.query("DELETE FROM ShowPricing WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')");
            await client.query("DELETE FROM ShowSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')");
            await client.query("DELETE FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')");
            await client.query("DELETE FROM Events WHERE title LIKE 'test-f9-%'");
            await client.query("DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')");
            await client.query("DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f9-%')");
            await client.query("DELETE FROM Venues WHERE name LIKE 'test-f9-%'");
            await client.query("DELETE FROM Users WHERE email LIKE '%-f9@cineticket.test'");
        } catch (err) {
            console.error('F9 Cleanup error', err);
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanup();
        const rolesRes = await pool.query('SELECT id, name FROM Roles');
        const roleMap = new Map<string, string>();
        for (const r of rolesRes.rows) {
            roleMap.set(r.name, r.id);
        }

        const adminRoleId = roleMap.get('ADMIN')!;
        const organiserRoleId = roleMap.get('ORGANISER')!;
        const customerRoleId = roleMap.get('CUSTOMER')!;

        const uRes = await pool.query(`
            INSERT INTO Users (id, email, password_hash, role_id, created_at, updated_at)
            VALUES 
                (gen_random_uuid(), 'admin-f9@cineticket.test', 'hash123', $1, NOW(), NOW()),
                (gen_random_uuid(), 'organiser-f9@cineticket.test', 'hash123', $2, NOW(), NOW()),
                (gen_random_uuid(), 'customer-f9@cineticket.test', 'hash123', $3, NOW(), NOW())
            RETURNING id, email, role_id
        `, [adminRoleId, organiserRoleId, customerRoleId]);

        adminUserId = uRes.rows.find(r => r.email.startsWith('admin-f9'))!.id;
        organiserUserId = uRes.rows.find(r => r.email.startsWith('organiser-f9'))!.id;
        customerUserId = uRes.rows.find(r => r.email.startsWith('customer-f9'))!.id;

        adminToken = signToken({ id: adminUserId, email: 'admin-f9@cineticket.test', role: 'ADMIN' });
        organiserToken = signToken({ id: organiserUserId, email: 'organiser-f9@cineticket.test', role: 'ORGANISER' });
        customerToken = signToken({ id: customerUserId, email: 'customer-f9@cineticket.test', role: 'CUSTOMER' });
    });

    after(async () => {
        await cleanup();
    });

    it('1. Admin RBAC: Unauthenticated -> 401, Customer/Organiser -> 403, Admin -> Allowed', async () => {
        const unauthRes = await request(app).get('/admin/venues');
        assert.equal(unauthRes.status, 401);

        const custRes = await request(app)
            .get('/admin/venues')
            .set('Authorization', `Bearer ${customerToken}`);
        assert.equal(custRes.status, 403);

        const orgRes = await request(app)
            .get('/admin/venues')
            .set('Authorization', `Bearer ${organiserToken}`);
        assert.equal(orgRes.status, 403);

        const admRes = await request(app)
            .get('/admin/venues')
            .set('Authorization', `Bearer ${adminToken}`);
        assert.equal(admRes.status, 200);
        assert.ok(Array.isArray(admRes.body.venues));
    });

    it('2. Admin creates venue with multi-category seat layout and dynamic capacity', async () => {
        const payload = {
            name: 'test-f9-grand-cinema',
            categories: [
                { name: 'STANDARD' },
                { name: 'PREMIUM' },
                { name: 'VIP' }
            ],
            seats: [
                { row: 'A', col: '1', categoryName: 'VIP' },
                { row: 'A', col: '2', categoryName: 'VIP' },
                { row: 'B', col: '1', categoryName: 'PREMIUM' },
                { row: 'B', col: '2', categoryName: 'PREMIUM' },
                { row: 'B', col: '3', categoryName: 'PREMIUM' },
                { row: 'C', col: '1', categoryName: 'STANDARD' },
                { row: 'C', col: '2', categoryName: 'STANDARD' },
                { row: 'C', col: '3', categoryName: 'STANDARD' },
                { row: 'C', col: '4', categoryName: 'STANDARD' }
            ]
        };

        const res = await request(app)
            .post('/admin/venues')
            .set('Authorization', `Bearer ${adminToken}`)
            .send(payload);

        assert.equal(res.status, 201);
        assert.ok(res.body.venue);
        assert.equal(res.body.venue.name, 'test-f9-grand-cinema');
        assert.equal(res.body.venue.total_capacity, 9);
        assert.equal(res.body.venue.categories.length, 3);
        assert.equal(res.body.venue.seats.length, 9);
        assert.equal(res.body.venue.is_archived, false);

        createdVenueId = res.body.venue.id;
    });

    it('3. Layout Validation: Duplicate coordinates and invalid categories rejected', async () => {
        const dupRes = await request(app)
            .post('/admin/venues')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'test-f9-duplicate-venue',
                categories: [{ name: 'STANDARD' }],
                seats: [
                    { row: 'A', col: '1', categoryName: 'STANDARD' },
                    { row: 'A', col: '1', categoryName: 'STANDARD' }
                ]
            });
        assert.equal(dupRes.status, 400);
        assert.match(dupRes.body.error.message, /Duplicate seat coordinate/i);

        const invCatRes = await request(app)
            .post('/admin/venues')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'test-f9-invalid-cat-venue',
                categories: [{ name: 'STANDARD' }],
                seats: [
                    { row: 'A', col: '1', categoryName: 'NON_EXISTENT_CAT' }
                ]
            });
        assert.equal(invCatRes.status, 400);
        assert.match(invCatRes.body.error.message, /Category .* not found/i);
    });

    it('4. Admin Venue Details: Returns venue, categories, seats, capacity, and upcoming shows', async () => {
        const res = await request(app)
            .get(`/admin/venues/${createdVenueId}`)
            .set('Authorization', `Bearer ${adminToken}`);

        assert.equal(res.status, 200);
        assert.equal(res.body.venue.id, createdVenueId);
        assert.equal(res.body.venue.name, 'test-f9-grand-cinema');
        assert.equal(res.body.venue.total_capacity, 9);
        assert.ok(Array.isArray(res.body.venue.seats));
        assert.ok(Array.isArray(res.body.venue.categories));
    });

    it('5. Admin updates venue metadata (name, is_archived)', async () => {
        const res = await request(app)
            .patch(`/admin/venues/${createdVenueId}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'test-f9-grand-cinema-updated' });

        assert.equal(res.status, 200);
        assert.equal(res.body.venue.name, 'test-f9-grand-cinema-updated');
    });

    it('6. Venue-Scoped Seat Categories: List, Create, and Update', async () => {
        const listRes = await request(app)
            .get(`/admin/venues/${createdVenueId}/seat-categories`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert.equal(listRes.status, 200);
        assert.equal(listRes.body.categories.length, 3);

        const createRes = await request(app)
            .post(`/admin/venues/${createdVenueId}/seat-categories`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'RECLINER' });
        assert.equal(createRes.status, 201);
        assert.equal(createRes.body.category.name, 'RECLINER');
        const newCatId = createRes.body.category.id;

        const updateRes = await request(app)
            .patch(`/admin/venues/${createdVenueId}/seat-categories/${newCatId}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'LUXURY_RECLINER' });
        assert.equal(updateRes.status, 200);
        assert.equal(updateRes.body.category.name, 'LUXURY_RECLINER');
    });

    it('7. Admin updates visual layout atomically (PUT /admin/venues/:venueId/layout)', async () => {
        const layoutPayload = {
            categories: [
                { name: 'STANDARD' },
                { name: 'PREMIUM' },
                { name: 'VIP' }
            ],
            seats: [
                { row: 'A', col: '1', categoryName: 'VIP' },
                { row: 'A', col: '2', categoryName: 'VIP' },
                { row: 'A', col: '3', categoryName: 'VIP' },
                { row: 'A', col: '4', categoryName: 'VIP' },
                { row: 'B', col: '1', categoryName: 'PREMIUM' },
                { row: 'B', col: '2', categoryName: 'PREMIUM' },
                { row: 'B', col: '3', categoryName: 'PREMIUM' },
                { row: 'B', col: '4', categoryName: 'PREMIUM' },
                { row: 'C', col: '1', categoryName: 'STANDARD' },
                { row: 'C', col: '2', categoryName: 'STANDARD' },
                { row: 'C', col: '3', categoryName: 'STANDARD' },
                { row: 'C', col: '4', categoryName: 'STANDARD' }
            ]
        };

        const res = await request(app)
            .put(`/admin/venues/${createdVenueId}/layout`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send(layoutPayload);

        assert.equal(res.status, 200);
        assert.equal(res.body.venue.total_capacity, 12);
        assert.equal(res.body.venue.seats.length, 12);
    });

    it('8. Organiser Compatibility: Active venue visible in /organiser/venues', async () => {
        const orgRes = await request(app)
            .get('/organiser/venues')
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(orgRes.status, 200);
        const venue = orgRes.body.find((v: any) => v.id === createdVenueId);
        assert.ok(venue);
        assert.equal(venue.name, 'test-f9-grand-cinema-updated');
        assert.equal(venue.total_capacity, 12);
    });

    it('9. Admin safe archival (DELETE /admin/venues/:venueId)', async () => {
        const delRes = await request(app)
            .delete(`/admin/venues/${createdVenueId}`)
            .set('Authorization', `Bearer ${adminToken}`);

        assert.equal(delRes.status, 200);
        assert.equal(delRes.body.venue.is_archived, true);

        const orgRes = await request(app)
            .get('/organiser/venues')
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(orgRes.status, 200);
        const venue = orgRes.body.find((v: any) => v.id === createdVenueId);
        assert.equal(venue, undefined);

        const admRes = await request(app)
            .get('/admin/venues?status=archived')
            .set('Authorization', `Bearer ${adminToken}`);

        assert.equal(admRes.status, 200);
        const admVenue = admRes.body.venues.find((v: any) => v.id === createdVenueId);
        assert.ok(admVenue);
        assert.equal(admVenue.is_archived, true);

        // Re-activate venue
        const patchRes = await request(app)
            .patch(`/admin/venues/${createdVenueId}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ is_archived: false });
        assert.equal(patchRes.status, 200);
        assert.equal(patchRes.body.venue.is_archived, false);
    });

    it('10. Admin Dashboard Metrics: Real metrics aggregated from database', async () => {
        const res = await request(app)
            .get('/admin/dashboard/metrics')
            .set('Authorization', `Bearer ${adminToken}`);

        assert.equal(res.status, 200);
        assert.ok(res.body.metrics);
        assert.ok(typeof res.body.metrics.total_venues === 'number');
        assert.ok(typeof res.body.metrics.active_venues === 'number');
        assert.ok(typeof res.body.metrics.total_capacity === 'number');
        assert.ok(typeof res.body.metrics.upcoming_shows === 'number');
        assert.ok(Array.isArray(res.body.metrics.recent_activity));
    });
});
