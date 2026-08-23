import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import * as fs from 'fs';
import * as path from 'path';



describe('Database Schema Validation', () => {
    let db: PGlite;

    before(async () => {
        db = new PGlite();
        const schemaPath = path.resolve(process.cwd(), 'migrations/001_initial_schema.sql');
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');
        await db.exec(schemaSql);
    });

    after(async () => {
        await db.close();
    });

    it('1. All 16 tables exist', async () => {
        const res = await db.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
        `);
        const tables = res.rows.map((r: any) => r.table_name);
        const expected = [
            'roles', 'users', 'venues', 'seatcategories', 'venueseats', 
            'events', 'shows', 'showseats', 'showpricing', 'holds', 
            'holdseats', 'bookings', 'bookingitems', 'waitlists', 
            'waitlistoffers', 'outbox_emails'
        ];
        expected.forEach(t => assert.equal(tables.includes(t), true, `Expected table ${t} to exist`));
        assert.equal(tables.length >= 16, true);
    });

    it('2. Insert roles and event types work (CHECK constraints)', async () => {
        await db.query(`INSERT INTO Roles (id, name) VALUES ('role_1', 'CUSTOMER'), ('role_2', 'ORGANISER')`);
        
        // Invalid role rejection
        await assert.rejects(async () => {
            await db.query(`INSERT INTO Roles (id, name) VALUES ('role_3', 'INVALID')`);
        });

        // Setup user
        await db.query(`INSERT INTO Users (id, email, password_hash, role_id) VALUES ('00000000-0000-0000-0000-000000000001', 'test@test.com', 'hash', 'role_2')`);

        // Insert event (Valid)
        await db.query(`INSERT INTO Events (id, title, organiser_id, type) VALUES ('00000000-0000-0000-0000-000000000002', 'Movie', '00000000-0000-0000-0000-000000000001', 'MOVIE')`);
    });

    it('3. Negative price is rejected', async () => {
        await db.query(`INSERT INTO Venues (id, name) VALUES ('00000000-0000-0000-0000-000000000003', 'Venue A')`);
        await db.query(`INSERT INTO SeatCategories (id, venue_id, name) VALUES ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000003', 'Premium')`);
        await db.query(`INSERT INTO Shows (id, event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 2 hours', NOW())`);
        
        await assert.rejects(async () => {
            await db.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000003', -100)`);
        });
    });

    it('4. Cross-venue configuration is rejected (Composite FK)', async () => {
        await db.query(`INSERT INTO Venues (id, name) VALUES ('00000000-0000-0000-0000-000000000006', 'Venue B')`);
        await db.query(`INSERT INTO SeatCategories (id, venue_id, name) VALUES ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000006', 'Standard')`);
        
        // Try to associate a category from Venue B with a show from Venue A
        await assert.rejects(async () => {
            await db.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000003', 100)`);
        });
    });

    it('5. Idempotent Booking Creation', async () => {
        await db.query(`INSERT INTO Bookings (id, customer_id, show_id, booking_reference, idempotency_key) VALUES ('00000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'REF-1', 'IDEM-KEY-1')`);
        
        // Duplicate idempotency key for same customer is rejected
        await assert.rejects(async () => {
            await db.query(`INSERT INTO Bookings (id, customer_id, show_id, booking_reference, idempotency_key) VALUES ('00000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'REF-2', 'IDEM-KEY-1')`);
        });
    });

    it('6. Structural Venue Protection', async () => {
        // We have Venue A linked to Show 5. 
        // We should not be able to delete its categories.
        await assert.rejects(async () => {
            await db.query(`DELETE FROM SeatCategories WHERE id = '00000000-0000-0000-0000-000000000004'`);
        }, /Cannot modify structural venue data once referenced/);
    });
});
