import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { signToken } from '../../src/lib/jwt.js';

describe('CineTicket F9.3: Organiser Event & Show Lifecycle (Delete vs. Archive vs. Cancel) Suite', () => {
    let organiserToken: string;
    let otherOrganiserToken: string;
    let customerToken: string;
    let organiserId: string;
    let otherOrganiserId: string;
    let customerId: string;

    let testVenueId: string;
    let testStandardCatId: string;

    // Events
    let unusedDraftEventId: string;
    let bookedEventId: string;
    let archivedEventId: string;

    // Shows
    let unusedShowId: string;
    let bookedShowId: string;
    let bookedBookingId: string;

    before(async () => {
        const rolesRes = await pool.query('SELECT id, name FROM Roles');
        const organiserRoleId = rolesRes.rows.find(r => r.name === 'ORGANISER')!.id;
        const customerRoleId = rolesRes.rows.find(r => r.name === 'CUSTOMER')!.id;

        // 1. Create Primary Organiser User
        const orgRes = await pool.query(`
            INSERT INTO Users (email, password_hash, role_id)
            VALUES ('org-f93-main@cineticket.test', 'hashed', $1)
            ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
            RETURNING id, email
        `, [organiserRoleId]);
        organiserId = orgRes.rows[0].id;
        organiserToken = signToken({ id: organiserId, email: orgRes.rows[0].email, role: 'ORGANISER' });

        // 2. Create Other Organiser User (for RBAC 403 test)
        const otherOrgRes = await pool.query(`
            INSERT INTO Users (email, password_hash, role_id)
            VALUES ('org-f93-other@cineticket.test', 'hashed', $1)
            ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
            RETURNING id, email
        `, [organiserRoleId]);
        otherOrganiserId = otherOrgRes.rows[0].id;
        otherOrganiserToken = signToken({ id: otherOrganiserId, email: otherOrgRes.rows[0].email, role: 'ORGANISER' });

        // 3. Create Customer User
        const custRes = await pool.query(`
            INSERT INTO Users (email, password_hash, role_id)
            VALUES ('cust-f93@cineticket.test', 'hashed', $1)
            ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
            RETURNING id, email
        `, [customerRoleId]);
        customerId = custRes.rows[0].id;
        customerToken = signToken({ id: customerId, email: custRes.rows[0].email, role: 'CUSTOMER' });

        // 4. Create Venue with Seats
        const venueRes = await pool.query(`
            INSERT INTO Venues (name, is_archived)
            VALUES ('CineTicket Lifecycle Arena', false)
            RETURNING id
        `);
        testVenueId = venueRes.rows[0].id;

        const catRes = await pool.query(`
            INSERT INTO SeatCategories (venue_id, name)
            VALUES ($1, 'Standard')
            RETURNING id
        `, [testVenueId]);
        testStandardCatId = catRes.rows[0].id;

        for (let c = 1; c <= 4; c++) {
            await pool.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id)
                VALUES ($1, 'A', $2, $3)
            `, [testVenueId, c.toString(), testStandardCatId]);
        }
    });

    after(async () => {
        // Cleanup all test data
        await pool.query(`
            DELETE FROM HoldSeats WHERE hold_id IN (
                SELECT id FROM Holds WHERE show_id IN (
                    SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
                )
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM Holds WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM BookingItems WHERE booking_id IN (
                SELECT id FROM Bookings WHERE show_id IN (
                    SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
                )
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM Outbox_Emails WHERE booking_id IN (
                SELECT id FROM Bookings WHERE show_id IN (
                    SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
                )
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM Bookings WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM ShowPricing WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM ShowSeats WHERE show_id IN (
                SELECT id FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
            )
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query(`
            DELETE FROM Shows WHERE venue_id = $1 OR event_id IN (SELECT id FROM Events WHERE organiser_id IN ($2, $3))
        `, [testVenueId, organiserId, otherOrganiserId]);

        await pool.query('DELETE FROM Events WHERE organiser_id IN ($1, $2)', [organiserId, otherOrganiserId]);
        await pool.query('DELETE FROM VenueSeats WHERE venue_id = $1', [testVenueId]);
        await pool.query('DELETE FROM SeatCategories WHERE venue_id = $1', [testVenueId]);
        await pool.query('DELETE FROM Venues WHERE id = $1', [testVenueId]);
        await pool.query("DELETE FROM Users WHERE email IN ('org-f93-main@cineticket.test', 'org-f93-other@cineticket.test', 'cust-f93@cineticket.test')");
    });

    it('1. Unused draft event can be permanently deleted (200 OK)', async () => {
        // Create draft event
        const createRes = await request(app)
            .post('/organiser/events')
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                title: 'Temporary Draft Event',
                type: 'MOVIE',
                description: 'To be deleted safely'
            });

        assert.equal(createRes.status, 201);
        unusedDraftEventId = createRes.body.id;

        // Delete event
        const deleteRes = await request(app)
            .delete(`/organiser/events/${unusedDraftEventId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(deleteRes.status, 200);

        // Verify it no longer exists
        const getRes = await request(app)
            .get(`/organiser/events/${unusedDraftEventId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(getRes.status, 404);
    });

    it('2. Create event with a booked show and verify Delete Event is blocked with 409 Conflict', async () => {
        // Create event
        const eventRes = await pool.query(`
            INSERT INTO Events (title, type, organiser_id, status)
            VALUES ('Blockbuster In Action', 'MOVIE', $1, 'PUBLISHED')
            RETURNING id
        `, [organiserId]);
        bookedEventId = eventRes.rows[0].id;

        // Create show
        const tomorrow = new Date(Date.now() + 86400000);
        const startTime = new Date(tomorrow.setHours(14, 0, 0, 0)).toISOString();
        const endTime = new Date(tomorrow.setHours(17, 0, 0, 0)).toISOString();

        const showRes = await request(app)
            .post(`/organiser/events/${bookedEventId}/shows`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                venue_id: testVenueId,
                start_time: startTime,
                end_time: endTime,
                booking_ends_at: startTime
            });

        assert.equal(showRes.status, 201);
        bookedShowId = showRes.body.id;

        // Set pricing
        await request(app)
            .put(`/organiser/events/${bookedEventId}/shows/${bookedShowId}/pricing`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                pricing: [{ category_id: testStandardCatId, price_minor: 15000 }]
            });

        // Customer holds and books a seat
        const seatsRes = await pool.query('SELECT id FROM ShowSeats WHERE show_id = $1 LIMIT 1', [bookedShowId]);
        const seatId = seatsRes.rows[0].id;

        const holdRes = await request(app)
            .post('/customer/holds')
            .set('Authorization', `Bearer ${customerToken}`)
            .send({
                show_id: bookedShowId,
                show_seat_ids: [seatId]
            });
        assert.equal(holdRes.status, 201);
        const holdId = holdRes.body.id;

        const bookRes = await request(app)
            .post('/customer/bookings')
            .set('Authorization', `Bearer ${customerToken}`)
            .send({
                hold_id: holdId,
                idempotency_key: 'idemp-lifecycle-1'
            });
        assert.equal(bookRes.status, 201);
        bookedBookingId = bookRes.body.booking.id;

        // Organiser attempts to delete the event -> MUST fail with 409
        const deleteRes = await request(app)
            .delete(`/organiser/events/${bookedEventId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(deleteRes.status, 409);
        assert.ok(deleteRes.body.error.includes('Cannot delete event with existing customer bookings'));
    });

    it('3. Event with bookings can be safely archived (PATCH /organiser/events/:eventId/archive)', async () => {
        const archiveRes = await request(app)
            .patch(`/organiser/events/${bookedEventId}/archive`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(archiveRes.status, 200);
        assert.equal(archiveRes.body.event.status, 'ARCHIVED');
        archivedEventId = bookedEventId;
    });

    it('4. Archived event disappears from customer discovery', async () => {
        const res = await request(app)
            .get('/customer/events')
            .set('Authorization', `Bearer ${customerToken}`);

        assert.equal(res.status, 200);
        const found = res.body.find((e: any) => e.id === archivedEventId);
        assert.equal(found, undefined);
    });

    it('5. Archived event remains visible in organiser history under ?status=ARCHIVED', async () => {
        const res = await request(app)
            .get('/organiser/events?status=ARCHIVED')
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(res.status, 200);
        const found = res.body.find((e: any) => e.id === archivedEventId);
        assert.ok(found);
        assert.equal(found.status, 'ARCHIVED');
    });

    it('6. Backend strictly rejects creating new shows for an archived event (409 Conflict)', async () => {
        const tomorrow = new Date(Date.now() + 86400000);
        const startTime = new Date(tomorrow.setHours(19, 0, 0, 0)).toISOString();
        const endTime = new Date(tomorrow.setHours(22, 0, 0, 0)).toISOString();

        const res = await request(app)
            .post(`/organiser/events/${archivedEventId}/shows`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                venue_id: testVenueId,
                start_time: startTime,
                end_time: endTime,
                booking_ends_at: startTime
            });

        assert.equal(res.status, 409);
        assert.ok(res.body.error.includes('archived'));
    });

    it('7. Unused show can be deleted (200 OK)', async () => {
        // Create an active published event
        const evRes = await pool.query(`
            INSERT INTO Events (title, type, organiser_id, status)
            VALUES ('Live Festival Unused', 'CONCERT', $1, 'PUBLISHED')
            RETURNING id
        `, [organiserId]);
        const festivalEventId = evRes.rows[0].id;

        const tomorrow = new Date(Date.now() + 86400000);
        const startTime = new Date(tomorrow.setHours(20, 0, 0, 0)).toISOString();
        const endTime = new Date(tomorrow.setHours(23, 0, 0, 0)).toISOString();

        const showRes = await request(app)
            .post(`/organiser/events/${festivalEventId}/shows`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({
                venue_id: testVenueId,
                start_time: startTime,
                end_time: endTime,
                booking_ends_at: startTime
            });
        assert.equal(showRes.status, 201);
        unusedShowId = showRes.body.id;

        // Delete show
        const deleteRes = await request(app)
            .delete(`/organiser/events/${festivalEventId}/shows/${unusedShowId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(deleteRes.status, 200);

        // Verify show was deleted
        const getRes = await request(app)
            .get(`/organiser/events/${festivalEventId}/shows/${unusedShowId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(getRes.status, 404);
    });

    it('8. Show with bookings CANNOT be deleted (409 Conflict)', async () => {
        const res = await request(app)
            .delete(`/organiser/events/${bookedEventId}/shows/${bookedShowId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(res.status, 409);
        assert.ok(res.body.error.includes('Cannot delete show with existing customer bookings'));
    });

    it('9. Show with bookings CAN be cancelled, updating show to CANCELLED and queueing cancellation emails', async () => {
        const cancelRes = await request(app)
            .post(`/organiser/events/${bookedEventId}/shows/${bookedShowId}/cancel`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.body.show.status, 'CANCELLED');
        assert.equal(cancelRes.body.affected_bookings_count, 1);

        // Verify show in DB is CANCELLED
        const showDb = await pool.query('SELECT status FROM Shows WHERE id = $1', [bookedShowId]);
        assert.equal(showDb.rows[0].status, 'CANCELLED');

        // Verify booking is CANCELLED
        const bookingDb = await pool.query('SELECT status FROM Bookings WHERE id = $1', [bookedBookingId]);
        assert.equal(bookingDb.rows[0].status, 'CANCELLED');

        // Verify Outbox_Emails contains BOOKING_CANCELLATION
        const outboxDb = await pool.query(`
            SELECT id, payload FROM Outbox_Emails 
            WHERE booking_id = $1 AND payload->>'type' = 'BOOKING_CANCELLATION'
        `, [bookedBookingId]);
        assert.equal(outboxDb.rowCount, 1);
    });

    it('10. Repeated show cancellation is idempotent and does NOT duplicate cancellation outbox emails', async () => {
        const cancelRes = await request(app)
            .post(`/organiser/events/${bookedEventId}/shows/${bookedShowId}/cancel`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(cancelRes.status, 200);

        const outboxDb = await pool.query(`
            SELECT id FROM Outbox_Emails 
            WHERE booking_id = $1 AND payload->>'type' = 'BOOKING_CANCELLATION'
        `, [bookedBookingId]);
        assert.equal(outboxDb.rowCount, 1);
    });

    it('11. Cancelled show does NOT appear in customer bookable showtimes', async () => {
        // Create active published event
        const evRes = await pool.query(`
            INSERT INTO Events (title, type, organiser_id, status)
            VALUES ('Published Discovery Movie', 'MOVIE', $1, 'PUBLISHED')
            RETURNING id
        `, [organiserId]);
        const pubEventId = evRes.rows[0].id;

        const tomorrow = new Date(Date.now() + 86400000);
        const startTime1 = new Date(tomorrow.setHours(10, 0, 0, 0)).toISOString();
        const endTime1 = new Date(tomorrow.setHours(13, 0, 0, 0)).toISOString();
        const startTime2 = new Date(tomorrow.setHours(14, 0, 0, 0)).toISOString();
        const endTime2 = new Date(tomorrow.setHours(17, 0, 0, 0)).toISOString();

        // Active show
        const s1 = await request(app)
            .post(`/organiser/events/${pubEventId}/shows`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({ venue_id: testVenueId, start_time: startTime1, end_time: endTime1, booking_ends_at: startTime1 });
        assert.equal(s1.status, 201);

        // Cancelled show
        const s2 = await request(app)
            .post(`/organiser/events/${pubEventId}/shows`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({ venue_id: testVenueId, start_time: startTime2, end_time: endTime2, booking_ends_at: startTime2 });
        assert.equal(s2.status, 201);

        await request(app)
            .post(`/organiser/events/${pubEventId}/shows/${s2.body.id}/cancel`)
            .set('Authorization', `Bearer ${organiserToken}`);

        // Set pricing for active show so it has starting price
        await request(app)
            .put(`/organiser/events/${pubEventId}/shows/${s1.body.id}/pricing`)
            .set('Authorization', `Bearer ${organiserToken}`)
            .send({ pricing: [{ category_id: testStandardCatId, price_minor: 20000 }] });

        const res = await request(app)
            .get(`/customer/events/${pubEventId}/theatres`)
            .set('Authorization', `Bearer ${customerToken}`);

        assert.equal(res.status, 200);
        const theatre = res.body.theatres?.find((t: any) => t.venue.id === testVenueId);
        assert.ok(theatre);
        const showIds = theatre.shows.map((s: any) => s.id);
        assert.ok(showIds.includes(s1.body.id));
        assert.ok(!showIds.includes(s2.body.id));
    });

    it('12. Existing customer booking remains visible in My Bookings with CANCELLED status', async () => {
        const res = await request(app)
            .get('/customer/bookings')
            .set('Authorization', `Bearer ${customerToken}`);

        assert.equal(res.status, 200);
        const myBooking = res.body.find((b: any) => b.id === bookedBookingId);
        assert.ok(myBooking);
        assert.equal(myBooking.status, 'CANCELLED');
    });

    it('13. Security: Wrong organiser cannot modify or delete another organisers event/show (403 Forbidden)', async () => {
        const delRes = await request(app)
            .delete(`/organiser/events/${bookedEventId}`)
            .set('Authorization', `Bearer ${otherOrganiserToken}`);

        assert.equal(delRes.status, 403);

        const cancelShowRes = await request(app)
            .post(`/organiser/events/${bookedEventId}/shows/${bookedShowId}/cancel`)
            .set('Authorization', `Bearer ${otherOrganiserToken}`);

        assert.equal(cancelShowRes.status, 403);
    });

    it('14. Security: Unauthenticated requests rejected with 401 Unauthorized', async () => {
        const res = await request(app)
            .delete(`/organiser/events/${bookedEventId}`);

        assert.equal(res.status, 401);
    });

    it('15. Nonexistent event/show returns 404 Not Found', async () => {
        const fakeId = 'a0000000-0000-4000-8000-000000000099';
        const res = await request(app)
            .delete(`/organiser/events/${fakeId}`)
            .set('Authorization', `Bearer ${organiserToken}`);

        assert.equal(res.status, 404);
    });
});
