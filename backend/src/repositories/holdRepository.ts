import { pool } from '../db/pool.js';
import { Hold } from '../types/hold.js';
import { config } from '../config/env.js';
import { broadcastSeatUpdate } from '../lib/socket.js';

export class HoldRepository {
    async createHold(customerId: string, showId: string, showSeatIds: string[]): Promise<Hold> {
        // Remove duplicates deterministically
        const uniqueSeatIds = Array.from(new Set(showSeatIds));
        
        if (uniqueSeatIds.length === 0) {
            throw new Error('VALIDATION_FAILED: No seats provided');
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Lock ShowSeats deterministically by sorting IDs ascending
            uniqueSeatIds.sort();

            // Note: We use `ORDER BY id ASC FOR UPDATE` to strictly satisfy Global Lock Ordering Rule
            const seatsRes = await client.query(`
                SELECT id, show_id, status 
                FROM ShowSeats 
                WHERE id = ANY($1::uuid[])
                ORDER BY id ASC
                FOR UPDATE
            `, [uniqueSeatIds]);

            // 2. Validate everything exists and belongs to the specified show
            if (seatsRes.rowCount !== uniqueSeatIds.length) {
                throw new Error('VALIDATION_FAILED: One or more requested seats are invalid or not found');
            }

            for (const seat of seatsRes.rows) {
                if (seat.show_id !== showId) {
                    throw new Error('VALIDATION_FAILED: Seats must belong to the specified show');
                }
                if (seat.status === 'HELD') {
                    throw new Error('CONFLICT: One or more seats are already HELD');
                }
                if (seat.status === 'BOOKED') {
                    throw new Error('CONFLICT: One or more seats are already BOOKED');
                }
                if (seat.status !== 'AVAILABLE') {
                    throw new Error(`CONFLICT: Seat ${seat.id} is not AVAILABLE`);
                }
            }

            // 3. Create Hold
            const holdRes = await client.query(`
                INSERT INTO Holds (customer_id, show_id, expires_at, status)
                VALUES ($1, $2, NOW() + INTERVAL '${config.holdTtlSeconds} seconds', 'ACTIVE')
                RETURNING *
            `, [customerId, showId]);
            
            const hold: Hold = holdRes.rows[0];

            // 4. Create HoldSeats
            // Construct batch insert
            const holdSeatValues = uniqueSeatIds.map((seatId) => `('${hold.id}', '${seatId}')`).join(', ');
            await client.query(`
                INSERT INTO HoldSeats (hold_id, show_seat_id)
                VALUES ${holdSeatValues}
            `);

            // 5. Update ShowSeats
            await client.query(`
                UPDATE ShowSeats
                SET status = 'HELD', updated_at = NOW()
                WHERE id = ANY($1::uuid[])
            `, [uniqueSeatIds]);

            await client.query('COMMIT');

            for (const seatId of uniqueSeatIds) {
                broadcastSeatUpdate(showId, seatId, 'HELD');
            }

            return hold;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async getHold(holdId: string, customerId: string): Promise<{ hold: Hold, seats: string[] } | null> {
        const holdRes = await pool.query(`
            SELECT *, (expires_at < NOW()) as is_expired
            FROM Holds
            WHERE id = $1 AND customer_id = $2
        `, [holdId, customerId]);

        if (holdRes.rowCount === 0) return null;

        let hold = holdRes.rows[0];
        const isActuallyExpired = hold.is_expired;
        
        // Logical evaluation according to architectural timestamp authority
        if (isActuallyExpired && hold.status === 'ACTIVE') {
            hold.status = 'EXPIRED'; // Reflect logically active-but-expired state
        }

        delete hold.is_expired;

        const seatsRes = await pool.query(`
            SELECT show_seat_id FROM HoldSeats WHERE hold_id = $1
        `, [holdId]);

        return {
            hold,
            seats: seatsRes.rows.map(r => r.show_seat_id)
        };
    }

    async cancelHold(holdId: string, customerId: string): Promise<Hold> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Lock Hold to ensure safe state transitions
            const holdRes = await client.query(`
                SELECT id, show_id, status, expires_at, (expires_at < NOW()) as is_expired
                FROM Holds 
                WHERE id = $1 AND customer_id = $2
                FOR UPDATE
            `, [holdId, customerId]);

            if (holdRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Hold not found');
            }

            const hold = holdRes.rows[0];

            if (hold.status === 'EXPIRED' || hold.is_expired) {
                throw new Error('VALIDATION_FAILED: Hold is already expired');
            }
            if (hold.status !== 'ACTIVE') {
                throw new Error(`VALIDATION_FAILED: Cannot cancel hold with status ${hold.status}`);
            }

            // 2. Discover linked seats
            const holdSeatsRes = await client.query(`
                SELECT show_seat_id 
                FROM HoldSeats 
                WHERE hold_id = $1
                ORDER BY show_seat_id ASC
            `, [holdId]);

            const seatIds = holdSeatsRes.rows.map(r => r.show_seat_id);

            if (seatIds.length > 0) {
                // 3. Lock ShowSeats in deterministic order
                await client.query(`
                    SELECT id FROM ShowSeats 
                    WHERE id = ANY($1::uuid[])
                    ORDER BY id ASC 
                    FOR UPDATE
                `, [seatIds]);

                // 4. Update ShowSeats
                await client.query(`
                    UPDATE ShowSeats
                    SET status = 'AVAILABLE', updated_at = NOW()
                    WHERE id = ANY($1::uuid[])
                `, [seatIds]);
                
                // Release HoldSeats logically or physically. Requirements: "remove/release HoldSeats as appropriate". 
                // We will leave them for historical auditing, since bookings use BookingItems and holds are never deleted per docs section 30.
            }

            // 5. Update Hold
            const updatedHoldRes = await client.query(`
                UPDATE Holds
                SET status = 'CANCELLED', updated_at = NOW()
                WHERE id = $1
                RETURNING *
            `, [holdId]);

            await client.query('COMMIT');

            for (const seatId of seatIds) {
                broadcastSeatUpdate(hold.show_id, seatId, 'AVAILABLE');
            }

            return updatedHoldRes.rows[0];
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}
