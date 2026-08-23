import { pool } from '../db/pool.js';
import { WaitlistDTO, WaitlistOfferDTO } from '../types/waitlist.js';
import { bookingRepo } from './bookingRepository.js';

export class WaitlistRepository {
    async joinWaitlist(customerId: string, showId: string, categoryId: string, quantity: number = 1): Promise<WaitlistDTO> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            
            // 1. Validate Show and Event existence, publishing status, and booking window
            const showRes = await client.query(`
                SELECT s.id, s.venue_id, s.status as show_status, s.booking_ends_at, e.status as event_status
                FROM Shows s
                JOIN Events e ON s.event_id = e.id
                WHERE s.id = $1
            `, [showId]);

            if (showRes.rowCount === 0) {
                throw new Error('VALIDATION_FAILED: Show not found');
            }

            const show = showRes.rows[0];
            const venueId = show.venue_id;

            if (show.event_status === 'ARCHIVED' || show.event_status === 'CANCELLED' || show.event_status === 'DRAFT') {
                throw new Error('VALIDATION_FAILED: Event is not published or is archived/cancelled');
            }

            if (show.show_status === 'CANCELLED') {
                throw new Error('VALIDATION_FAILED: Show is cancelled');
            }

            if (show.booking_ends_at && new Date(show.booking_ends_at) <= new Date()) {
                throw new Error('VALIDATION_FAILED: Booking window has closed for this show');
            }

            // 2. Validate Category exists for this venue
            const catRes = await client.query('SELECT id FROM SeatCategories WHERE id = $1 AND venue_id = $2', [categoryId, venueId]);
            if (catRes.rowCount === 0) {
                throw new Error('VALIDATION_FAILED: Category not found for this show venue');
            }

            // 3. Validate Category is genuinely sold out (0 AVAILABLE seats)
            const availRes = await client.query(`
                SELECT COUNT(*)::int as available_count
                FROM ShowSeats ss
                JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                WHERE ss.show_id = $1 AND vs.category_id = $2 AND ss.status = 'AVAILABLE'
            `, [showId, categoryId]);

            if (availRes.rows[0].available_count > 0) {
                throw new Error('VALIDATION_FAILED: Category is not sold out. Seats are currently available for direct selection.');
            }

            // 4. Insert waitlist record with FIFO queueing
            try {
                const res = await client.query(`
                    INSERT INTO Waitlists (customer_id, show_id, category_id, venue_id, quantity, status)
                    VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
                    RETURNING *
                `, [customerId, showId, categoryId, venueId, quantity]);

                const waitlist = res.rows[0];

                // 5. Calculate dynamic queue position with full db timestamp precision
                const posRes = await client.query(`
                    SELECT COUNT(*)::int as pos
                    FROM Waitlists
                    WHERE show_id = $1 AND category_id = $2 AND status = 'ACTIVE'
                      AND (joined_at < (SELECT joined_at FROM Waitlists WHERE id = $3)
                           OR (joined_at = (SELECT joined_at FROM Waitlists WHERE id = $3) AND id <= $3))
                `, [showId, categoryId, waitlist.id]);

                waitlist.queue_position = posRes.rows[0].pos;

                await client.query('COMMIT');
                return waitlist;
            } catch (err: any) {
                if (err.code === '23505') {
                    throw new Error('CONFLICT: You are already on the waitlist for this show and category');
                }
                throw err;
            }
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }
    }

    async leaveWaitlist(customerId: string, waitlistId: string): Promise<WaitlistDTO> {
        const res = await pool.query(`
            UPDATE Waitlists
            SET status = 'CANCELLED', updated_at = NOW()
            WHERE id = $1 AND customer_id = $2 AND status = 'ACTIVE'
            RETURNING *
        `, [waitlistId, customerId]);
        
        if (res.rowCount === 0) {
            throw new Error('NOT_FOUND: Active waitlist entry not found');
        }
        
        return res.rows[0];
    }

    async getWaitlists(customerId: string): Promise<WaitlistDTO[]> {
        const res = await pool.query(`
            SELECT 
                w.id,
                w.customer_id,
                w.show_id,
                w.category_id,
                w.venue_id,
                w.quantity,
                w.joined_at,
                w.status,
                w.updated_at,
                e.title as event_title,
                e.poster_url as event_poster_url,
                v.name as venue_name,
                sc.name as category_name,
                s.start_time,
                s.end_time,
                CASE 
                    WHEN w.status = 'ACTIVE' THEN (
                        SELECT COUNT(*)::int
                        FROM Waitlists w2 
                        WHERE w2.show_id = w.show_id 
                          AND w2.category_id = w.category_id 
                          AND w2.status = 'ACTIVE'
                          AND (w2.joined_at < w.joined_at OR (w2.joined_at = w.joined_at AND w2.id <= w.id))
                    )
                    ELSE NULL 
                END as queue_position
            FROM Waitlists w
            JOIN Shows s ON w.show_id = s.id
            JOIN Events e ON s.event_id = e.id
            JOIN Venues v ON w.venue_id = v.id
            JOIN SeatCategories sc ON w.category_id = sc.id
            WHERE w.customer_id = $1
            ORDER BY w.joined_at DESC
        `, [customerId]);
        return res.rows;
    }

    async getWaitlistOffers(customerId: string): Promise<WaitlistOfferDTO[]> {
        const res = await pool.query(`
            SELECT 
                wo.id,
                wo.waitlist_id,
                wo.hold_id,
                wo.token,
                wo.expires_at,
                wo.status,
                wo.created_at,
                wo.updated_at,
                w.customer_id,
                w.show_id,
                w.category_id,
                w.venue_id,
                COALESCE(w.quantity, 1) as quantity,
                e.title as event_title,
                e.type as event_type,
                e.poster_url as event_poster_url,
                v.name as venue_name,
                sc.name as category_name,
                s.start_time,
                s.end_time,
                h.status as hold_status,
                COALESCE(
                    sp_cat.price_minor, 
                    0
                )::int as price_minor,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'show_seat_id', ss.id,
                            'row', vs.row,
                            'col', vs.col
                        )
                        ORDER BY vs.row, vs.col
                    ) FILTER (WHERE ss.id IS NOT NULL),
                    '[]'
                ) as seats
            FROM WaitlistOffers wo
            JOIN Waitlists w ON wo.waitlist_id = w.id
            JOIN Shows s ON w.show_id = s.id
            JOIN Events e ON s.event_id = e.id
            JOIN Venues v ON w.venue_id = v.id
            JOIN SeatCategories sc ON w.category_id = sc.id
            JOIN Holds h ON wo.hold_id = h.id
            LEFT JOIN HoldSeats hs ON h.id = hs.hold_id
            LEFT JOIN ShowSeats ss ON hs.show_seat_id = ss.id
            LEFT JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
            LEFT JOIN ShowPricing sp_cat ON sp_cat.show_id = s.id AND sp_cat.category_id = vs.category_id AND sp_cat.row_label IS NULL
            WHERE w.customer_id = $1
            GROUP BY wo.id, w.id, s.id, e.id, v.id, sc.id, h.id, sp_cat.price_minor
            ORDER BY wo.created_at DESC
        `, [customerId]);

        return res.rows.map(r => {
            const seats = Array.isArray(r.seats) ? r.seats : (typeof r.seats === 'string' ? JSON.parse(r.seats) : []);
            const firstSeat = seats[0] || {};
            return {
                ...r,
                row: firstSeat.row,
                col: firstSeat.col,
                show_seat_id: firstSeat.show_seat_id,
                seats: seats
            };
        });
    }

    async getWaitlistOfferById(customerId: string, offerId: string): Promise<WaitlistOfferDTO> {
        const res = await pool.query(`
            SELECT 
                wo.id,
                wo.waitlist_id,
                wo.hold_id,
                wo.token,
                wo.expires_at,
                wo.status,
                wo.created_at,
                wo.updated_at,
                w.customer_id,
                w.show_id,
                w.category_id,
                w.venue_id,
                COALESCE(w.quantity, 1) as quantity,
                e.title as event_title,
                e.type as event_type,
                e.poster_url as event_poster_url,
                v.name as venue_name,
                sc.name as category_name,
                s.start_time,
                s.end_time,
                h.status as hold_status,
                COALESCE(
                    sp_cat.price_minor, 
                    0
                )::int as price_minor,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'show_seat_id', ss.id,
                            'row', vs.row,
                            'col', vs.col
                        )
                        ORDER BY vs.row, vs.col
                    ) FILTER (WHERE ss.id IS NOT NULL),
                    '[]'
                ) as seats
            FROM WaitlistOffers wo
            JOIN Waitlists w ON wo.waitlist_id = w.id
            JOIN Shows s ON w.show_id = s.id
            JOIN Events e ON s.event_id = e.id
            JOIN Venues v ON w.venue_id = v.id
            JOIN SeatCategories sc ON w.category_id = sc.id
            JOIN Holds h ON wo.hold_id = h.id
            LEFT JOIN HoldSeats hs ON h.id = hs.hold_id
            LEFT JOIN ShowSeats ss ON hs.show_seat_id = ss.id
            LEFT JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
            LEFT JOIN ShowPricing sp_cat ON sp_cat.show_id = s.id AND sp_cat.category_id = vs.category_id AND sp_cat.row_label IS NULL
            WHERE wo.id = $1
            GROUP BY wo.id, w.id, s.id, e.id, v.id, sc.id, h.id, sp_cat.price_minor
        `, [offerId]);

        if (res.rowCount === 0) {
            throw new Error('NOT_FOUND: Waitlist offer not found');
        }

        const r = res.rows[0];
        if (r.customer_id !== customerId) {
            throw new Error('FORBIDDEN: You do not own this waitlist offer');
        }

        const seats = Array.isArray(r.seats) ? r.seats : (typeof r.seats === 'string' ? JSON.parse(r.seats) : []);
        const firstSeat = seats[0] || {};
        return {
            ...r,
            row: firstSeat.row,
            col: firstSeat.col,
            show_seat_id: firstSeat.show_seat_id,
            seats: seats
        };
    }

    async acceptWaitlistOffer(customerId: string, offerId: string, idempotencyKey?: string): Promise<any> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Lock the offer record
            const offerRes = await client.query(`
                SELECT wo.*, w.customer_id as waitlist_customer_id, w.show_id
                FROM WaitlistOffers wo
                JOIN Waitlists w ON wo.waitlist_id = w.id
                WHERE wo.id = $1
                FOR UPDATE
            `, [offerId]);

            if (offerRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Waitlist offer not found');
            }

            const offer = offerRes.rows[0];

            if (offer.waitlist_customer_id !== customerId) {
                throw new Error('FORBIDDEN: You do not own this waitlist offer');
            }

            if (offer.status === 'EXPIRED' || new Date(offer.expires_at) <= new Date()) {
                // Ensure status in db is marked EXPIRED
                await client.query("UPDATE WaitlistOffers SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1", [offerId]);
                await client.query('COMMIT');
                throw new Error('CONFLICT: Waitlist offer has expired');
            }

            if (offer.status === 'ACCEPTED') {
                // Check if already booked with idempotency key
                await client.query('COMMIT');
                const existingBooking = await pool.query(`
                    SELECT b.* FROM Bookings b
                    WHERE b.customer_id = $1 AND b.show_id = $2
                    ORDER BY b.created_at DESC LIMIT 1
                `, [customerId, offer.show_id]);
                if (existingBooking.rowCount) {
                    return { booking: existingBooking.rows[0], status: 'ACCEPTED' };
                }
                throw new Error('CONFLICT: Waitlist offer has already been accepted');
            }

            if (offer.status !== 'PENDING') {
                throw new Error(`CONFLICT: Waitlist offer cannot be accepted in status ${offer.status}`);
            }

            // 2. Lock and check the Hold
            const holdRes = await client.query(`
                SELECT * FROM Holds WHERE id = $1 FOR UPDATE
            `, [offer.hold_id]);

            if (holdRes.rowCount === 0 || holdRes.rows[0].status !== 'ACTIVE' || new Date(holdRes.rows[0].expires_at) <= new Date()) {
                await client.query("UPDATE WaitlistOffers SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1", [offerId]);
                await client.query('COMMIT');
                throw new Error('CONFLICT: Waitlist offer hold has expired');
            }

            await client.query('COMMIT');

            // 3. Delegate to authoritative confirmBooking
            const finalIdempotencyKey = idempotencyKey || `wl-accept-${offerId}`;
            const bookingResult = await bookingRepo.confirmBooking(customerId, offer.hold_id, finalIdempotencyKey);

            // 4. Ensure WaitlistOffers status is ACCEPTED
            await pool.query(`
                UPDATE WaitlistOffers 
                SET status = 'ACCEPTED', updated_at = NOW()
                WHERE id = $1
            `, [offerId]);

            return {
                ...bookingResult,
                offer_id: offerId,
                status: 'ACCEPTED'
            };
        } catch (err) {
            await client.query('ROLLBACK').catch(() => {});
            throw err;
        } finally {
            client.release();
        }
    }
}

export const waitlistRepo = new WaitlistRepository();

