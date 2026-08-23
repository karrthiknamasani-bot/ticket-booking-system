import crypto from 'crypto';
import { pool } from '../db/pool.js';
import { Booking, BookingItem } from '../types/booking.js';
import { broadcastSeatUpdate } from '../lib/socket.js';
import { WaitlistWorker } from '../workers/waitlistWorker.js';

const waitlistWorker = new WaitlistWorker();

export class BookingRepository {
    async confirmBooking(customerId: string, holdId: string, idempotencyKey: string): Promise<{ booking: Booking, items: BookingItem[] }> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Check idempotency FIRST
            let bookingRes = await client.query(
                `SELECT * FROM Bookings WHERE customer_id = $1 AND idempotency_key = $2`, 
                [customerId, idempotencyKey]
            );
            
            if (bookingRes.rowCount && bookingRes.rowCount > 0) {
                await client.query('ROLLBACK');
                const existingBooking = bookingRes.rows[0];
                const itemsRes = await pool.query(`SELECT * FROM BookingItems WHERE booking_id = $1`, [existingBooking.id]);
                return { booking: existingBooking, items: itemsRes.rows };
            }

            // 2. Lock Hold
            const holdRes = await client.query(
                `SELECT *, (expires_at <= NOW()) as is_expired 
                 FROM Holds 
                 WHERE id = $1 AND customer_id = $2 
                 FOR UPDATE`,
                [holdId, customerId]
            );

            if (!holdRes.rowCount) {
                throw new Error('NOT_FOUND: Hold not found or does not belong to customer');
            }

            const hold = holdRes.rows[0];
            if (hold.status !== 'ACTIVE') {
                // If it's CONVERTED, it might be a concurrent retry that just finished
                const retryBookingRes = await client.query(
                    `SELECT * FROM Bookings WHERE customer_id = $1 AND idempotency_key = $2`, 
                    [customerId, idempotencyKey]
                );
                if (retryBookingRes.rowCount && retryBookingRes.rowCount > 0) {
                    await client.query('ROLLBACK');
                    const existingBooking = retryBookingRes.rows[0];
                    const itemsRes = await pool.query(`SELECT * FROM BookingItems WHERE booking_id = $1`, [existingBooking.id]);
                    return { booking: existingBooking, items: itemsRes.rows };
                }
                throw new Error(`VALIDATION_FAILED: Cannot confirm hold in status ${hold.status}`);
            }
            if (hold.is_expired) {
                throw new Error('VALIDATION_FAILED: Hold is expired');
            }

            // 3. Lock ShowSeats in deterministic ID order
            const holdSeatsRes = await client.query(
                `SELECT show_seat_id FROM HoldSeats WHERE hold_id = $1 ORDER BY show_seat_id ASC`,
                [holdId]
            );

            if (!holdSeatsRes.rowCount) {
                throw new Error('VALIDATION_FAILED: Hold has no associated seats');
            }

            const seatIds = holdSeatsRes.rows.map(r => r.show_seat_id);

            const showSeatsRes = await client.query(
                `SELECT 
                    ss.id, 
                    ss.status, 
                    vs.category_id,
                    vs.row as row_label,
                    COALESCE(sp_row.price_minor, sp_cat.price_minor) as resolved_price_minor
                 FROM ShowSeats ss
                 JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                 LEFT JOIN ShowPricing sp_row ON sp_row.show_id = ss.show_id AND sp_row.category_id = vs.category_id AND sp_row.row_label = vs.row
                 LEFT JOIN ShowPricing sp_cat ON sp_cat.show_id = ss.show_id AND sp_cat.category_id = vs.category_id AND sp_cat.row_label IS NULL
                 WHERE ss.id = ANY($1::uuid[])
                 ORDER BY ss.id ASC
                 FOR UPDATE OF ss`,
                [seatIds]
            );

            if (showSeatsRes.rowCount !== seatIds.length) {
                throw new Error('VALIDATION_FAILED: One or more ShowSeats associated with the hold are missing');
            }

            for (const seat of showSeatsRes.rows) {
                if (seat.status !== 'HELD') {
                    throw new Error(`VALIDATION_FAILED: Seat ${seat.id} is not in HELD state`);
                }
            }

            // 4. Load ShowPricing
            const pricingRes = await client.query(
                `SELECT category_id, price_minor FROM ShowPricing WHERE show_id = $1`,
                [hold.show_id]
            );

            const pricingMap = new Map<string, number>();
            for (const p of pricingRes.rows) {
                pricingMap.set(p.category_id, p.price_minor);
            }

            // 5. Create Booking
            const bookingRef = 'BKG-' + crypto.randomUUID().slice(0, 8).toUpperCase();
            
            try {
                bookingRes = await client.query(`
                    INSERT INTO Bookings (customer_id, show_id, booking_reference, idempotency_key)
                    VALUES ($1, $2, $3, $4)
                    RETURNING *
                `, [customerId, hold.show_id, bookingRef, idempotencyKey]);
            } catch (err: any) {
                // If concurrent transaction created it just now
                if (err.code === '23505') {
                    await client.query('ROLLBACK');
                    const existingRes = await pool.query(
                        `SELECT * FROM Bookings WHERE customer_id = $1 AND idempotency_key = $2`, 
                        [customerId, idempotencyKey]
                    );
                    const itemsRes = await pool.query(`SELECT * FROM BookingItems WHERE booking_id = $1`, [existingRes.rows[0].id]);
                    return { booking: existingRes.rows[0], items: itemsRes.rows };
                }
                throw err;
            }

            const booking = bookingRes.rows[0];

            // 6. Create BookingItems & update ShowSeats
            const items: BookingItem[] = [];
            let totalAmountMinor = 0;
            for (const seat of showSeatsRes.rows) {
                const priceMinor = seat.resolved_price_minor !== null ? Number(seat.resolved_price_minor) : pricingMap.get(seat.category_id);
                if (priceMinor === undefined || priceMinor === null) {
                    throw new Error(`VALIDATION_FAILED: Missing ShowPricing for category ${seat.category_id}`);
                }
                totalAmountMinor += priceMinor;
                
                const itemRes = await client.query(`
                    INSERT INTO BookingItems (booking_id, show_seat_id, price_at_booking_minor)
                    VALUES ($1, $2, $3)
                    RETURNING *
                `, [booking.id, seat.id, priceMinor]);
                items.push(itemRes.rows[0]);
            }

            await client.query(`
                UPDATE ShowSeats
                SET status = 'BOOKED', updated_at = NOW()
                WHERE id = ANY($1::uuid[])
            `, [seatIds]);

            // 7. Update Hold
            await client.query(`
                UPDATE Holds
                SET status = 'CONVERTED', updated_at = NOW()
                WHERE id = $1
            `, [holdId]);

            // 8. Update WaitlistOffer if this hold originated from one
            await client.query(`
                UPDATE WaitlistOffers
                SET status = 'ACCEPTED', updated_at = NOW()
                WHERE hold_id = $1 AND status = 'PENDING'
            `, [holdId]);

            // 9. Load context for email
            const contextRes = await client.query(`
                SELECT 
                    s.start_time,
                    s.end_time,
                    e.title as event_title,
                    e.type as event_type,
                    e.poster_url as event_poster_url,
                    v.name as venue_name,
                    u.email as customer_email
                FROM Shows s
                JOIN Events e ON s.event_id = e.id
                JOIN Venues v ON s.venue_id = v.id
                JOIN Users u ON u.id = $2
                WHERE s.id = $1
            `, [hold.show_id, customerId]);

            const ctx = contextRes.rows[0];

            const seatsDetailRes = await client.query(`
                SELECT vs.row, vs.col, sc.name as category_name, bi.price_at_booking_minor as price_minor
                FROM BookingItems bi
                JOIN ShowSeats ss ON bi.show_seat_id = ss.id
                JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
                WHERE bi.booking_id = $1
                ORDER BY vs.row, vs.col
            `, [booking.id]);

            const customerEmail = ctx?.customer_email;
            if (!customerEmail) {
                throw new Error('VALIDATION_FAILED: Customer not found or missing registered email');
            }

            const emailPayload = {
                type: 'BOOKING_CONFIRMATION',
                to: customerEmail,
                booking_id: booking.id,
                booking_reference: bookingRef,
                event_title: ctx?.event_title || 'Event',
                event_type: ctx?.event_type || 'MOVIE',
                event_poster_url: ctx?.event_poster_url || null,
                start_time: ctx?.start_time,
                end_time: ctx?.end_time,
                venue_name: ctx?.venue_name || 'Venue',
                seats: seatsDetailRes.rows.map(r => ({
                    row: r.row,
                    col: r.col,
                    categoryName: r.category_name,
                    priceMinor: Number(r.price_minor)
                })),
                total_amount_minor: totalAmountMinor
            };

            await client.query(`
                INSERT INTO Outbox_Emails (booking_id, payload, status)
                VALUES ($1, $2, 'PENDING')
            `, [booking.id, JSON.stringify(emailPayload)]);

            await client.query('COMMIT');

            for (const seatId of seatIds) {
                broadcastSeatUpdate(hold.show_id, seatId, 'BOOKED');
            }

            return { booking, items };

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async getCustomerBookings(customerId: string): Promise<any[]> {
        const res = await pool.query(`
            SELECT 
                b.id,
                b.customer_id,
                b.show_id,
                b.booking_reference,
                b.idempotency_key,
                b.status,
                b.created_at,
                b.updated_at,
                s.start_time as show_start_time,
                s.end_time as show_end_time,
                s.booking_ends_at as show_booking_ends_at,
                e.id as event_id,
                e.title as event_title,
                e.type as event_type,
                v.id as venue_id,
                v.name as venue_name,
                (
                    SELECT oe.status 
                    FROM Outbox_Emails oe 
                    WHERE oe.booking_id = b.id 
                      AND (oe.payload->>'type' = 'BOOKING_CONFIRMATION' OR oe.payload->>'type' IS NULL OR oe.payload->>'type' != 'BOOKING_CANCELLATION')
                    ORDER BY oe.created_at DESC, oe.id DESC 
                    LIMIT 1
                ) as confirmation_email_status,
                (
                    SELECT oe.status 
                    FROM Outbox_Emails oe 
                    WHERE oe.booking_id = b.id 
                      AND oe.payload->>'type' = 'BOOKING_CANCELLATION'
                    ORDER BY oe.created_at DESC, oe.id DESC 
                    LIMIT 1
                ) as cancellation_email_status,
                (
                    SELECT oe.status 
                    FROM Outbox_Emails oe 
                    WHERE oe.booking_id = b.id 
                    ORDER BY oe.created_at DESC, oe.id DESC 
                    LIMIT 1
                ) as email_status,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'id', bi.id,
                            'show_seat_id', bi.show_seat_id,
                            'price_at_booking_minor', bi.price_at_booking_minor,
                            'row', vs.row,
                            'col', vs.col,
                            'category_name', sc.name
                        )
                        ORDER BY vs.row, vs.col
                    ) FILTER (WHERE bi.id IS NOT NULL),
                    '[]'
                ) as items,
                COALESCE(SUM(bi.price_at_booking_minor), 0)::bigint as total_amount_minor
            FROM Bookings b
            JOIN Shows s ON b.show_id = s.id
            JOIN Events e ON s.event_id = e.id
            JOIN Venues v ON s.venue_id = v.id
            LEFT JOIN BookingItems bi ON b.id = bi.booking_id
            LEFT JOIN ShowSeats ss ON bi.show_seat_id = ss.id
            LEFT JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
            LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
            WHERE b.customer_id = $1
            GROUP BY b.id, s.id, e.id, v.id
            ORDER BY b.created_at DESC
        `, [customerId]);
        return res.rows;
    }

    async getCustomerBookingById(customerId: string, bookingId: string): Promise<any> {
        const bookings = await this.getCustomerBookings(customerId);
        const booking = bookings.find(b => b.id === bookingId);
        if (!booking) {
            throw new Error('NOT_FOUND: Booking not found or does not belong to customer');
        }
        return booking;
    }

    async cancelBooking(customerId: string, bookingId: string): Promise<any> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Lock the Booking with Show details
            const bookingRes = await client.query(`
                SELECT b.*, s.start_time, s.end_time, e.title as event_title, e.type as event_type, v.name as venue_name, u.email as customer_email
                FROM Bookings b
                JOIN Shows s ON b.show_id = s.id
                JOIN Events e ON s.event_id = e.id
                JOIN Venues v ON s.venue_id = v.id
                JOIN Users u ON b.customer_id = u.id
                WHERE b.id = $1 AND b.customer_id = $2
                FOR UPDATE
            `, [bookingId, customerId]);

            if (bookingRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Booking not found or does not belong to customer');
            }

            const booking = bookingRes.rows[0];

            // 2. Verify status is not already CANCELLED
            if (booking.status === 'CANCELLED') {
                throw new Error('VALIDATION_FAILED: Booking is already cancelled');
            }

            // 3. Change Bookings.status = CANCELLED
            const updatedBookingRes = await client.query(`
                UPDATE Bookings
                SET status = 'CANCELLED', updated_at = NOW()
                WHERE id = $1
                RETURNING *
            `, [bookingId]);

            // 4. Retrieve all BookingItems
            const itemsRes = await client.query(`
                SELECT bi.show_seat_id, bi.price_at_booking_minor as price_minor, vs.row, vs.col, sc.name as category_name
                FROM BookingItems bi
                JOIN ShowSeats ss ON bi.show_seat_id = ss.id
                JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
                WHERE bi.booking_id = $1
                ORDER BY vs.row, vs.col
            `, [bookingId]);

            let totalAmountMinor = 0;
            const seatIds: string[] = [];
            if (itemsRes.rowCount && itemsRes.rowCount > 0) {
                for (const r of itemsRes.rows) {
                    seatIds.push(r.show_seat_id);
                    totalAmountMinor += Number(r.price_minor || 0);
                }

                // 5. Lock all associated ShowSeats in ORDER BY id ASC FOR UPDATE
                const seatsRes = await client.query(`
                    SELECT id, status FROM ShowSeats
                    WHERE id = ANY($1::uuid[])
                    ORDER BY id ASC
                    FOR UPDATE
                `, [seatIds]);

                // 6. Verify the seats are currently BOOKED as expected
                for (const seat of seatsRes.rows) {
                    if (seat.status !== 'BOOKED') {
                        throw new Error('VALIDATION_FAILED: Seat is not in BOOKED state');
                    }
                }

                // 7. Change ShowSeats.status = AVAILABLE
                await client.query(`
                    UPDATE ShowSeats
                    SET status = 'AVAILABLE', updated_at = NOW()
                    WHERE id = ANY($1::uuid[])
                `, [seatIds]);
            }

            if (!booking.customer_email) {
                throw new Error('VALIDATION_FAILED: Customer registered email not found');
            }

            // 8. Create cancellation outbox email
            const cancelPayload = {
                type: 'BOOKING_CANCELLATION',
                to: booking.customer_email,
                booking_id: bookingId,
                booking_reference: booking.booking_reference,
                event_title: booking.event_title || 'Event',
                event_type: booking.event_type || 'MOVIE',
                start_time: booking.start_time,
                end_time: booking.end_time,
                venue_name: booking.venue_name || 'Venue',
                seats: itemsRes.rows.map(r => ({
                    row: r.row,
                    col: r.col,
                    categoryName: r.category_name,
                    priceMinor: Number(r.price_minor)
                })),
                total_amount_minor: totalAmountMinor
            };

            await client.query(`
                INSERT INTO Outbox_Emails (booking_id, payload, status)
                VALUES ($1, $2, 'PENDING')
            `, [bookingId, JSON.stringify(cancelPayload)]);

            await client.query('COMMIT');

            if (seatIds.length > 0) {
                for (const seatId of seatIds) {
                    broadcastSeatUpdate(booking.show_id, seatId, 'AVAILABLE');
                }
            }

            // Asynchronously process waitlist for immediate offer assignment
            waitlistWorker.processWaitlist().catch((err) => {
                if (process.env.NODE_ENV !== 'test') {
                    console.error('Waitlist trigger on cancellation failed:', err);
                }
            });

            return updatedBookingRes.rows[0];
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async resendConfirmationEmail(customerId: string, bookingId: string): Promise<any> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const bookingRes = await client.query(`
                SELECT b.*, s.start_time, s.end_time, e.title as event_title, e.type as event_type, e.poster_url as event_poster_url, v.name as venue_name, u.email as customer_email
                FROM Bookings b
                JOIN Shows s ON b.show_id = s.id
                JOIN Events e ON s.event_id = e.id
                JOIN Venues v ON s.venue_id = v.id
                JOIN Users u ON b.customer_id = u.id
                WHERE b.id = $1 AND b.customer_id = $2
                FOR UPDATE
            `, [bookingId, customerId]);

            if (bookingRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Booking not found or does not belong to customer');
            }

            const booking = bookingRes.rows[0];

            if (booking.status !== 'CONFIRMED') {
                throw new Error('VALIDATION_FAILED: Cannot resend confirmation for cancelled booking');
            }

            const itemsRes = await client.query(`
                SELECT bi.show_seat_id, bi.price_at_booking_minor as price_minor, vs.row, vs.col, sc.name as category_name
                FROM BookingItems bi
                JOIN ShowSeats ss ON bi.show_seat_id = ss.id
                JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
                WHERE bi.booking_id = $1
                ORDER BY vs.row, vs.col
            `, [bookingId]);

            let totalAmountMinor = 0;
            for (const r of itemsRes.rows) {
                totalAmountMinor += Number(r.price_minor || 0);
            }

            if (!booking.customer_email) {
                throw new Error('VALIDATION_FAILED: Customer registered email not found');
            }

            const emailPayload = {
                type: 'BOOKING_CONFIRMATION',
                to: booking.customer_email,
                booking_id: bookingId,
                booking_reference: booking.booking_reference,
                event_title: booking.event_title || 'Event',
                event_type: booking.event_type || 'MOVIE',
                event_poster_url: booking.event_poster_url || null,
                start_time: booking.start_time,
                end_time: booking.end_time,
                venue_name: booking.venue_name || 'Venue',
                seats: itemsRes.rows.map(r => ({
                    row: r.row,
                    col: r.col,
                    categoryName: r.category_name,
                    priceMinor: Number(r.price_minor)
                })),
                total_amount_minor: totalAmountMinor
            };

            const outboxRes = await client.query(`
                INSERT INTO Outbox_Emails (booking_id, payload, status)
                VALUES ($1, $2, 'PENDING')
                RETURNING id, status, created_at
            `, [bookingId, JSON.stringify(emailPayload)]);

            await client.query('COMMIT');

            return {
                message: 'Confirmation email queued',
                status: 'PENDING',
                outbox_id: outboxRes.rows[0].id
            };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async resendCancellationEmail(customerId: string, bookingId: string): Promise<any> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const bookingRes = await client.query(`
                SELECT b.*, s.start_time, s.end_time, e.title as event_title, e.type as event_type, v.name as venue_name, u.email as customer_email
                FROM Bookings b
                JOIN Shows s ON b.show_id = s.id
                JOIN Events e ON s.event_id = e.id
                JOIN Venues v ON s.venue_id = v.id
                JOIN Users u ON b.customer_id = u.id
                WHERE b.id = $1 AND b.customer_id = $2
                FOR UPDATE
            `, [bookingId, customerId]);

            if (bookingRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Booking not found or does not belong to customer');
            }

            const booking = bookingRes.rows[0];

            if (booking.status !== 'CANCELLED') {
                throw new Error('VALIDATION_FAILED: Cannot resend cancellation email for active confirmed booking');
            }

            const itemsRes = await client.query(`
                SELECT bi.show_seat_id, bi.price_at_booking_minor as price_minor, vs.row, vs.col, sc.name as category_name
                FROM BookingItems bi
                JOIN ShowSeats ss ON bi.show_seat_id = ss.id
                JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
                WHERE bi.booking_id = $1
                ORDER BY vs.row, vs.col
            `, [bookingId]);

            let totalAmountMinor = 0;
            for (const r of itemsRes.rows) {
                totalAmountMinor += Number(r.price_minor || 0);
            }

            if (!booking.customer_email) {
                throw new Error('VALIDATION_FAILED: Customer registered email not found');
            }

            const cancelPayload = {
                type: 'BOOKING_CANCELLATION',
                to: booking.customer_email,
                booking_id: bookingId,
                booking_reference: booking.booking_reference,
                event_title: booking.event_title || 'Event',
                event_type: booking.event_type || 'MOVIE',
                start_time: booking.start_time,
                end_time: booking.end_time,
                venue_name: booking.venue_name || 'Venue',
                seats: itemsRes.rows.map(r => ({
                    row: r.row,
                    col: r.col,
                    categoryName: r.category_name,
                    priceMinor: Number(r.price_minor)
                })),
                total_amount_minor: totalAmountMinor
            };

            const outboxRes = await client.query(`
                INSERT INTO Outbox_Emails (booking_id, payload, status)
                VALUES ($1, $2, 'PENDING')
                RETURNING id, status, created_at
            `, [bookingId, JSON.stringify(cancelPayload)]);

            await client.query('COMMIT');

            return {
                message: 'Cancellation email queued',
                status: 'PENDING',
                outbox_id: outboxRes.rows[0].id
            };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

export const bookingRepo = new BookingRepository();
