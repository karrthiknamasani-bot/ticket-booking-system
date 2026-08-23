import { pool } from '../db/pool.js';
import { Show, UpdateShowRequestDTO } from '../types/show.js';
import { broadcastSeatUpdate } from '../lib/socket.js';

export class ShowRepository {
    async createShowWithSeats(eventId: string, venueId: string, startTime: string, endTime: string, bookingEndsAt: string, organiserId: string): Promise<{ show: Show, seatCount: number | null }> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            
            // 1. Verify Event ownership and status
            const eventCheck = await client.query('SELECT id, status, organiser_id FROM Events WHERE id = $1', [eventId]);
            if (eventCheck.rowCount === 0) {
                throw new Error('NOT_FOUND: Event not found');
            }

            if (eventCheck.rows[0].organiser_id !== organiserId) {
                throw new Error('FORBIDDEN: You do not own this event');
            }

            if (eventCheck.rows[0].status === 'ARCHIVED') {
                throw new Error('CONFLICT: Cannot create shows for an archived event');
            }
            
            // 2. Verify Venue exists
            const venueCheck = await client.query('SELECT id, is_archived FROM Venues WHERE id = $1', [venueId]);
            if (venueCheck.rowCount === 0 || venueCheck.rows[0].is_archived) {
                throw new Error('VALIDATION_FAILED: Venue is invalid or archived');
            }
            
            // 3. Create Show
            const showRes = await client.query(`
                INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at, status)
                VALUES ($1, $2, $3, $4, $5, 'SCHEDULED')
                RETURNING *
            `, [eventId, venueId, startTime, endTime, bookingEndsAt]);
            
            const show = showRes.rows[0];
            
            // 4. Create ShowSeats directly from VenueSeats
            const seatsRes = await client.query(`
                INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status)
                SELECT $1, id, venue_id, 'AVAILABLE'
                FROM VenueSeats
                WHERE venue_id = $2
            `, [show.id, venueId]);
            
            await client.query('COMMIT');
            return { show, seatCount: seatsRes.rowCount };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async getShow(eventId: string, showId: string, organiserId: string): Promise<Show | null> {
        const res = await pool.query(`
            SELECT s.* FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND s.event_id = $2 AND e.organiser_id = $3
        `, [showId, eventId, organiserId]);
        return res.rows[0] || null;
    }
    
    async listShows(eventId: string, organiserId: string): Promise<Show[]> {
        const res = await pool.query(`
            SELECT s.* FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.event_id = $1 AND e.organiser_id = $2
            ORDER BY s.start_time ASC
        `, [eventId, organiserId]);
        return res.rows;
    }

    async updateShow(eventId: string, showId: string, organiserId: string, updates: UpdateShowRequestDTO): Promise<Show | null> {
        const ownershipCheck = await pool.query(`
            SELECT s.id, s.status FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND s.event_id = $2 AND e.organiser_id = $3
        `, [showId, eventId, organiserId]);

        if (ownershipCheck.rowCount === 0) {
            return null;
        }

        if (ownershipCheck.rows[0].status === 'CANCELLED') {
            throw new Error('CONFLICT: Cannot edit a cancelled show');
        }

        const setClauses: string[] = [];
        const values: any[] = [showId];
        let idx = 2;
        
        if (updates.start_time !== undefined) {
            setClauses.push(`start_time = $${idx++}`);
            values.push(updates.start_time);
        }
        if (updates.end_time !== undefined) {
            setClauses.push(`end_time = $${idx++}`);
            values.push(updates.end_time);
        }
        if (updates.booking_ends_at !== undefined) {
            setClauses.push(`booking_ends_at = $${idx++}`);
            values.push(updates.booking_ends_at);
        }
        if (updates.status !== undefined) {
            setClauses.push(`status = $${idx++}`);
            values.push(updates.status);
        }
        
        if (setClauses.length === 0) {
            return this.getShow(eventId, showId, organiserId);
        }
        
        setClauses.push(`updated_at = NOW()`);
        
        const query = `
            UPDATE Shows 
            SET ${setClauses.join(', ')} 
            WHERE id = $1 
            RETURNING *
        `;
        
        const res = await pool.query(query, values);
        return res.rows[0];
    }

    async deleteShow(eventId: string, showId: string, organiserId: string): Promise<boolean> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Verify existence and ownership
            const checkRes = await client.query(`
                SELECT s.id, e.organiser_id 
                FROM Shows s
                JOIN Events e ON s.event_id = e.id
                WHERE s.id = $1 AND s.event_id = $2
                FOR UPDATE
            `, [showId, eventId]);

            if (checkRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Show not found');
            }

            if (checkRes.rows[0].organiser_id !== organiserId) {
                throw new Error('FORBIDDEN: You do not own this event/show');
            }

            // 2. Check for ANY bookings on this show
            const bookingsCheck = await client.query(`
                SELECT id FROM Bookings WHERE show_id = $1 LIMIT 1
            `, [showId]);

            if (bookingsCheck.rowCount && bookingsCheck.rowCount > 0) {
                throw new Error('CONFLICT: Cannot delete show with existing customer bookings. Cancel the show instead to preserve transaction history.');
            }

            // 3. Check for active holds
            const holdsCheck = await client.query(`
                SELECT id FROM Holds WHERE show_id = $1 AND status = 'ACTIVE' AND expires_at > NOW() LIMIT 1
            `, [showId]);

            if (holdsCheck.rowCount && holdsCheck.rowCount > 0) {
                throw new Error('CONFLICT: Cannot delete show with active holds in progress.');
            }

            // 4. Safely clean up show-specific dependencies
            await client.query(`DELETE FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id = $1)`, [showId]);
            await client.query(`DELETE FROM Waitlists WHERE show_id = $1`, [showId]);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id = $1)`, [showId]);
            await client.query(`DELETE FROM Holds WHERE show_id = $1`, [showId]);
            await client.query(`DELETE FROM ShowPricing WHERE show_id = $1`, [showId]);
            await client.query(`DELETE FROM ShowSeats WHERE show_id = $1`, [showId]);
            await client.query(`DELETE FROM Shows WHERE id = $1`, [showId]);

            await client.query('COMMIT');
            return true;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async cancelShow(eventId: string, showId: string, organiserId: string): Promise<{ show: Show, affected_bookings_count: number }> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Verify existence and ownership
            const checkRes = await client.query(`
                SELECT s.*, e.organiser_id, e.title as event_title, e.type as event_type, e.poster_url as event_poster_url, v.name as venue_name
                FROM Shows s
                JOIN Events e ON s.event_id = e.id
                JOIN Venues v ON s.venue_id = v.id
                WHERE s.id = $1 AND s.event_id = $2
                FOR UPDATE
            `, [showId, eventId]);

            if (checkRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Show not found');
            }

            const showData = checkRes.rows[0];

            if (showData.organiser_id !== organiserId) {
                throw new Error('FORBIDDEN: You do not own this event/show');
            }

            // Idempotent check: If already cancelled, return existing state
            if (showData.status === 'CANCELLED') {
                const countRes = await client.query(`SELECT COUNT(*)::int as count FROM Bookings WHERE show_id = $1 AND status = 'CANCELLED'`, [showId]);
                await client.query('COMMIT');
                return { show: showData, affected_bookings_count: countRes.rows[0]?.count || 0 };
            }

            // 2. Mark Show as CANCELLED
            const updateShowRes = await client.query(`
                UPDATE Shows 
                SET status = 'CANCELLED', updated_at = NOW()
                WHERE id = $1
                RETURNING *
            `, [showId]);

            // 3. Cancel any ACTIVE holds and release hold seats
            await client.query(`
                UPDATE Holds 
                SET status = 'CANCELLED', updated_at = NOW() 
                WHERE show_id = $1 AND status = 'ACTIVE'
            `, [showId]);

            // 4. Find all CONFIRMED bookings for this show
            const bookingsRes = await client.query(`
                SELECT b.id, b.booking_reference, b.customer_id, u.email as customer_email
                FROM Bookings b
                JOIN Users u ON b.customer_id = u.id
                WHERE b.show_id = $1 AND b.status = 'CONFIRMED'
                FOR UPDATE OF b
            `, [showId]);

            let affectedCount = 0;

            for (const b of bookingsRes.rows) {
                affectedCount++;

                // Mark booking CANCELLED
                await client.query(`
                    UPDATE Bookings 
                    SET status = 'CANCELLED', updated_at = NOW() 
                    WHERE id = $1
                `, [b.id]);

                // Retrieve seat details for email
                const itemsRes = await client.query(`
                    SELECT bi.price_at_booking_minor as price_minor, vs.row, vs.col, sc.name as category_name
                    FROM BookingItems bi
                    JOIN ShowSeats ss ON bi.show_seat_id = ss.id
                    JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                    LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
                    WHERE bi.booking_id = $1
                    ORDER BY vs.row, vs.col
                `, [b.id]);

                const totalAmountMinor = itemsRes.rows.reduce((acc: number, r: any) => acc + Number(r.price_minor || 0), 0);

                // Check if cancellation email already queued (idempotency guard)
                const existingEmail = await client.query(`
                    SELECT id FROM Outbox_Emails 
                    WHERE booking_id = $1 AND payload->>'type' = 'BOOKING_CANCELLATION'
                `, [b.id]);

                if (existingEmail.rowCount === 0 && b.customer_email) {
                    const cancelPayload = {
                        type: 'BOOKING_CANCELLATION',
                        to: b.customer_email,
                        booking_id: b.id,
                        booking_reference: b.booking_reference,
                        event_title: showData.event_title || 'Event',
                        event_type: showData.event_type || 'MOVIE',
                        event_poster_url: showData.event_poster_url || null,
                        start_time: showData.start_time,
                        end_time: showData.end_time,
                        venue_name: showData.venue_name || 'Venue',
                        seats: itemsRes.rows.map((r: any) => ({
                            row: r.row,
                            col: r.col,
                            categoryName: r.category_name,
                            priceMinor: Number(r.price_minor)
                        })),
                        total_amount_minor: totalAmountMinor,
                        reason: 'Show cancelled by organiser'
                    };

                    await client.query(`
                        INSERT INTO Outbox_Emails (booking_id, payload, status)
                        VALUES ($1, $2, 'PENDING')
                    `, [b.id, JSON.stringify(cancelPayload)]);
                }
            }

            // 5. Update all ShowSeats to AVAILABLE
            await client.query(`
                UPDATE ShowSeats 
                SET status = 'AVAILABLE', updated_at = NOW() 
                WHERE show_id = $1
            `, [showId]);

            await client.query('COMMIT');

            // Broadcast websocket updates to active clients
            try {
                broadcastSeatUpdate(showId, 'ALL', 'AVAILABLE');
            } catch {
                // non-fatal
            }

            return { show: updateShowRes.rows[0], affected_bookings_count: affectedCount };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

export const showRepo = new ShowRepository();
