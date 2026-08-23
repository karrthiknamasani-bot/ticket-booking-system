import { pool } from '../src/db/pool.js';

export async function cleanupDemoData(): Promise<void> {
    const client = await pool.connect();
    try {
        console.log('--- Cleaning Up Demo Data ---');
        await client.query('BEGIN');

        // 1. Delete Outbox Emails for demo bookings
        await client.query(`
            DELETE FROM Outbox_Emails 
            WHERE booking_id IN (
                SELECT id FROM Bookings 
                WHERE customer_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')
                   OR show_id IN (SELECT id FROM Shows WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')))
            )
        `);

        // 2. Delete Booking Items
        await client.query(`
            DELETE FROM BookingItems 
            WHERE booking_id IN (
                SELECT id FROM Bookings 
                WHERE customer_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')
                   OR show_id IN (SELECT id FROM Shows WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')))
            )
        `);

        // 3. Delete Bookings
        await client.query(`
            DELETE FROM Bookings 
            WHERE customer_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')
               OR show_id IN (
                    SELECT id FROM Shows 
                    WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                       OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
               )
        `);

        // 4. Delete WaitlistOffers & Waitlists
        await client.query(`
            DELETE FROM WaitlistOffers
            WHERE waitlist_id IN (
                SELECT id FROM Waitlists
                WHERE show_id IN (
                    SELECT id FROM Shows 
                    WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                       OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
                )
            )
        `);
        await client.query(`
            DELETE FROM Waitlists
            WHERE show_id IN (
                SELECT id FROM Shows 
                WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                   OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
            )
        `);

        // 5. Delete HoldSeats & Holds
        await client.query(`
            DELETE FROM HoldSeats 
            WHERE hold_id IN (
                SELECT id FROM Holds 
                WHERE customer_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')
                   OR show_id IN (
                        SELECT id FROM Shows 
                        WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                           OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
                   )
            )
        `);
        await client.query(`
            DELETE FROM Holds 
            WHERE customer_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')
               OR show_id IN (
                    SELECT id FROM Shows 
                    WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                       OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
               )
        `);

        // 6. Delete Show Pricing
        await client.query(`
            DELETE FROM ShowPricing 
            WHERE show_id IN (
                SELECT id FROM Shows 
                WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                   OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
            )
        `);

        // 7. Delete Show Seats
        await client.query(`
            DELETE FROM ShowSeats 
            WHERE show_id IN (
                SELECT id FROM Shows 
                WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
                   OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
            )
        `);

        // 8. Delete Shows
        await client.query(`
            DELETE FROM Shows 
            WHERE venue_id = 'd0000000-0000-4000-8000-000000000010' 
               OR event_id IN (SELECT id FROM Events WHERE id = 'd0000000-0000-4000-8000-000000000020' OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test'))
        `);

        // 9. Delete Events
        await client.query(`
            DELETE FROM Events 
            WHERE id = 'd0000000-0000-4000-8000-000000000020'
               OR organiser_id IN (SELECT id FROM Users WHERE email LIKE '%@cineticket.test')
        `);

        // 10. Delete Venue Seats
        await client.query(`
            DELETE FROM VenueSeats 
            WHERE venue_id = 'd0000000-0000-4000-8000-000000000010'
        `);

        // 11. Delete Seat Categories
        await client.query(`
            DELETE FROM SeatCategories 
            WHERE venue_id = 'd0000000-0000-4000-8000-000000000010'
        `);

        // 12. Delete Venue
        await client.query(`
            DELETE FROM Venues 
            WHERE id = 'd0000000-0000-4000-8000-000000000010'
        `);

        // 13. Delete Users
        await client.query(`
            DELETE FROM Users 
            WHERE email LIKE '%@cineticket.test'
        `);

        await client.query('COMMIT');
        console.log('✅ Demo data cleanup complete.');
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('❌ Demo cleanup failed:', err);
        throw err;
    } finally {
        client.release();
    }
}

if (process.argv[1]?.endsWith('cleanupDemoData.ts')) {
    cleanupDemoData()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}
