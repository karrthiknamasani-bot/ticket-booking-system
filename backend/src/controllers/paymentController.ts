import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { razorpayService } from '../services/razorpayService.js';
import { config } from '../config/env.js';

export const createPaymentOrder = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const { hold_id } = req.body;

        if (!hold_id || !hold_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid or missing hold_id' });
            return;
        }

        // 1. Verify Hold exists, belongs to customer, is ACTIVE and not expired
        const holdRes = await pool.query(
            `SELECT *, (expires_at <= NOW()) as is_expired 
             FROM Holds 
             WHERE id = $1 AND customer_id = $2`,
            [hold_id, customerId]
        );

        if (holdRes.rowCount === 0) {
            res.status(404).json({ error: 'Hold not found or does not belong to customer' });
            return;
        }

        const hold = holdRes.rows[0];
        if (hold.status !== 'ACTIVE') {
            res.status(400).json({ error: `Cannot create payment order for hold in status ${hold.status}` });
            return;
        }

        if (hold.is_expired) {
            res.status(400).json({ error: 'Hold is expired' });
            return;
        }

        // 2. Verify Show is bookable
        const showRes = await pool.query(
            `SELECT *, (booking_ends_at <= NOW()) as is_booking_ended FROM Shows WHERE id = $1`,
            [hold.show_id]
        );
        if (showRes.rowCount === 0 || showRes.rows[0].is_booking_ended) {
            res.status(400).json({ error: 'Show is not available for booking' });
            return;
        }

        // 3. Query Held Seats and check ShowPricing
        const holdSeatsRes = await pool.query(
            `SELECT show_seat_id FROM HoldSeats WHERE hold_id = $1 ORDER BY show_seat_id ASC`,
            [hold_id]
        );

        if (holdSeatsRes.rowCount === 0) {
            res.status(400).json({ error: 'Hold has no associated seats' });
            return;
        }

        const seatIds = holdSeatsRes.rows.map((r: any) => r.show_seat_id);

        const showSeatsRes = await pool.query(
            `SELECT ss.id, ss.status, vs.category_id 
             FROM ShowSeats ss
             JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
             WHERE ss.id = ANY($1::uuid[])`,
            [seatIds]
        );

        if (showSeatsRes.rowCount !== seatIds.length) {
            res.status(400).json({ error: 'One or more seats associated with the hold are missing' });
            return;
        }

        for (const seat of showSeatsRes.rows) {
            if (seat.status !== 'HELD') {
                res.status(400).json({ error: `Seat ${seat.id} is no longer in HELD state` });
                return;
            }
        }

        // 4. Calculate total amount deterministically using row + category pricing precedence
        const seatPricingRes = await pool.query(`
            SELECT 
                ss.id,
                COALESCE(sp_row.price_minor, sp_cat.price_minor) as price_minor
            FROM ShowSeats ss
            JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
            LEFT JOIN ShowPricing sp_row ON sp_row.show_id = ss.show_id AND sp_row.category_id = vs.category_id AND sp_row.row_label = vs.row
            LEFT JOIN ShowPricing sp_cat ON sp_cat.show_id = ss.show_id AND sp_cat.category_id = vs.category_id AND sp_cat.row_label IS NULL
            WHERE ss.id = ANY($1::uuid[])
        `, [seatIds]);

        let totalAmountMinor = 0;
        for (const seat of seatPricingRes.rows) {
            if (seat.price_minor === null || seat.price_minor === undefined) {
                res.status(400).json({ error: `Missing pricing for seat ${seat.id}` });
                return;
            }
            totalAmountMinor += Number(seat.price_minor);
        }

        // 5. Create Razorpay order
        const order = await razorpayService.createOrder({
            amount: totalAmountMinor,
            currency: 'INR',
            receipt: `rcpt_${hold.id.slice(0, 10)}`,
            notes: {
                hold_id: hold.id,
                show_id: hold.show_id,
                customer_id: customerId,
            },
        });

        res.status(201).json({
            order_id: order.id,
            amount: order.amount,
            currency: order.currency,
            key_id: config.razorpayKeyId,
            hold_id: hold.id,
        });
    } catch (error: any) {
        console.error('Create Payment Order Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
