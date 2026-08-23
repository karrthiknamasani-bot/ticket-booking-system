import bcrypt from 'bcrypt';
import { pool } from '../src/db/pool.js';
import { cleanupDemoData } from './cleanupDemoData.js';
import { HoldRepository } from '../src/repositories/holdRepository.js';
import { BookingRepository } from '../src/repositories/bookingRepository.js';

export async function seedDemoData() {
    // 1. Run cleanup first to ensure idempotent clean seed
    await cleanupDemoData();

    const client = await pool.connect();
    try {
        console.log('--- Seeding Demo Data for F1–F4 Verification ---');
        await client.query('BEGIN');

        // 1. Get role IDs
        const rolesRes = await client.query('SELECT id, name FROM Roles');
        const rolesMap = new Map<string, string>();
        rolesRes.rows.forEach((r) => rolesMap.set(r.name, r.id));

        const customerRoleId = rolesMap.get('CUSTOMER')!;
        const organiserRoleId = rolesMap.get('ORGANISER')!;
        const adminRoleId = rolesMap.get('ADMIN')!;

        // 2. Hash passwords (using standard bcrypt 10 rounds)
        const customerPasswordHash = await bcrypt.hash('DemoCustomer123!', 10);
        const organiserPasswordHash = await bcrypt.hash('DemoOrganiser123!', 10);
        const adminPasswordHash = await bcrypt.hash('DemoAdmin123!', 10);

        // 3. Create Demo Users
        const customerId = 'd0000000-0000-4000-8000-000000000001';
        const organiserId = 'd0000000-0000-4000-8000-000000000002';
        const adminId = 'd0000000-0000-4000-8000-000000000003';

        await client.query(
            `INSERT INTO Users (id, email, password_hash, role_id) VALUES 
             ($1, 'demo.customer@cineticket.test', $2, $3),
             ($4, 'demo.organiser@cineticket.test', $5, $6),
             ($7, 'demo.admin@cineticket.test', $8, $9)`,
            [
                customerId, customerPasswordHash, customerRoleId,
                organiserId, organiserPasswordHash, organiserRoleId,
                adminId, adminPasswordHash, adminRoleId
            ]
        );
        console.log('Created Users:');
        console.log('  Customer:  demo.customer@cineticket.test  (DemoCustomer123!)');
        console.log('  Organiser: demo.organiser@cineticket.test (DemoOrganiser123!)');
        console.log('  Admin:     demo.admin@cineticket.test     (DemoAdmin123!)');

        // 4. Create Venue
        const venueId = 'd0000000-0000-4000-8000-000000000010';
        await client.query(
            `INSERT INTO Venues (id, name) VALUES ($1, 'CineTicket Grand Cinema')`,
            [venueId]
        );

        // 5. Create Seat Categories
        const premiumCatId = 'd0000000-0000-4000-8000-000000000011';
        const standardCatId = 'd0000000-0000-4000-8000-000000000012';

        await client.query(
            `INSERT INTO SeatCategories (id, venue_id, name) VALUES 
             ($1, $2, 'PREMIUM'),
             ($3, $2, 'STANDARD')`,
            [premiumCatId, venueId, standardCatId]
        );

        // 6. Create Venue Seats (Rows A-B: PREMIUM, Rows C-F: STANDARD, Cols 1-10 -> 60 seats)
        const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
        const cols = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

        const seatInserts: any[] = [];
        const placeholders: string[] = [];
        let idx = 1;

        for (const row of rows) {
            const isPremium = row === 'A' || row === 'B';
            const catId = isPremium ? premiumCatId : standardCatId;
            for (const col of cols) {
                placeholders.push(`(gen_random_uuid(), $${idx++}, $${idx++}, $${idx++}, $${idx++})`);
                seatInserts.push(venueId, row, String(col), catId);
            }
        }

        await client.query(
            `INSERT INTO VenueSeats (id, venue_id, row, col, category_id) VALUES ${placeholders.join(', ')}`,
            seatInserts
        );
        console.log('Created Venue: CineTicket Grand Cinema (60 seats across 2 categories)');

        // 7. Create Demo Movie Event
        const eventId = 'd0000000-0000-4000-8000-000000000020';
        await client.query(
            `INSERT INTO Events (id, organiser_id, title, type, status) VALUES 
             ($1, $2, 'CineTicket Demo Movie', 'MOVIE', 'PUBLISHED')`,
            [eventId, organiserId]
        );
        console.log('Created Event: CineTicket Demo Movie (PUBLISHED)');

        // 8. Create Demo Show
        const showId = 'd0000000-0000-4000-8000-000000000030';
        const startTime = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(); // 5 days later
        const endTime = new Date(Date.now() + (5 * 24 * 3600 + 3 * 3600) * 1000).toISOString(); // +3 hours
        const bookingEndsAt = new Date(Date.now() + (5 * 24 * 3600 - 1800) * 1000).toISOString(); // -30 mins

        await client.query(
            `INSERT INTO Shows (id, event_id, venue_id, start_time, end_time, booking_ends_at) VALUES 
             ($1, $2, $3, $4, $5, $6)`,
            [showId, eventId, venueId, startTime, endTime, bookingEndsAt]
        );

        // Materialize ShowSeats
        await client.query(
            `INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status)
             SELECT $1, id, venue_id, 'AVAILABLE'
             FROM VenueSeats
             WHERE venue_id = $2`,
            [showId, venueId]
        );
        console.log('Created Show: with 60 materialized ShowSeats');

        // 9. Create Show Pricing (PREMIUM: ₹500 = 50000, STANDARD: ₹300 = 30000)
        await client.query(
            `INSERT INTO ShowPricing (id, show_id, category_id, venue_id, price_minor) VALUES 
             (gen_random_uuid(), $1, $2, $3, 50000),
             (gen_random_uuid(), $1, $4, $3, 30000)`,
            [showId, premiumCatId, venueId, standardCatId]
        );
        console.log('Created Show Pricing: PREMIUM ₹500, STANDARD ₹300');

        await client.query('COMMIT');

        // 10. Create 1 BOOKED seat (Seat A1) via real Hold & Booking flow
        const seatA1Res = await pool.query(
            `SELECT ss.id FROM ShowSeats ss
             JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
             WHERE ss.show_id = $1 AND vs.row = 'A' AND vs.col = '1'`,
            [showId]
        );
        const seatA1Id = seatA1Res.rows[0].id;

        const holdRepo = new HoldRepository();
        const bookingRepo = new BookingRepository();

        const hold = await holdRepo.createHold(customerId, showId, [seatA1Id]);
        await bookingRepo.confirmBooking(customerId, hold.id, 'demo-booking-a1-idempotency-key');

        console.log('Created 1 BOOKED seat (Seat A1) using transactional BookingRepository');
        console.log('--- Seeding Complete Successfully ---');
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('❌ Seeding failed:', err);
        throw err;
    } finally {
        client.release();
    }
}

if (process.argv[1]?.endsWith('seedDemoData.ts')) {
    seedDemoData()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}
