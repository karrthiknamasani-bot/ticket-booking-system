import { pool } from '../db/pool.js';
import { broadcastSeatUpdate } from '../lib/socket.js';

export class HoldExpiryWorker {
    async processExpiredHolds(batchSize = 10): Promise<{ processed: number, errors: number }> {
        let processed = 0;
        let errors = 0;

        for (let i = 0; i < batchSize; i++) {
            const result = await this.processNextHold();
            if (result === 'NO_WORK') break;
            if (result === 'SUCCESS') processed++;
            if (result === 'ERROR') errors++;
        }

        return { processed, errors };
    }

    private async processNextHold(): Promise<'SUCCESS' | 'NO_WORK' | 'ERROR'> {
        const client = await pool.connect();
        let holdId: string | undefined;
        try {
            await client.query('BEGIN');

            // 1. Find and lock exactly one expired Hold securely
            const holdRes = await client.query(`
                SELECT id, show_id, status, (expires_at <= NOW()) as is_expired 
                FROM Holds 
                WHERE status = 'ACTIVE' AND expires_at <= NOW()
                ORDER BY expires_at ASC 
                LIMIT 1 
                FOR UPDATE SKIP LOCKED
            `);

            if (holdRes.rowCount === 0) {
                await client.query('ROLLBACK');
                return 'NO_WORK';
            }

            const hold = holdRes.rows[0];
            holdId = hold.id;

            if (hold.status !== 'ACTIVE' || !hold.is_expired) {
                await client.query('ROLLBACK');
                return 'SUCCESS';
            }

            // 2. Identify HoldSeats
            const holdSeatsRes = await client.query(
                `SELECT show_seat_id FROM HoldSeats WHERE hold_id = $1 ORDER BY show_seat_id ASC`,
                [holdId]
            );

            const seatIds: string[] = [];
            if (holdSeatsRes.rowCount && holdSeatsRes.rowCount > 0) {
                const fetchedIds = holdSeatsRes.rows.map(r => r.show_seat_id);
                seatIds.push(...fetchedIds);

                // 3. Lock ShowSeats in deterministic ID order
                const showSeatsRes = await client.query(
                    `SELECT id, status 
                     FROM ShowSeats 
                     WHERE id = ANY($1::uuid[]) 
                     ORDER BY id ASC 
                     FOR UPDATE`,
                    [seatIds]
                );

                if (showSeatsRes.rowCount !== seatIds.length) {
                    throw new Error('VALIDATION_FAILED: One or more ShowSeats associated with the hold are missing');
                }

                // Verify ShowSeats are still HELD
                for (const seat of showSeatsRes.rows) {
                    if (seat.status === 'BOOKED') {
                        throw new Error(`DATA_CORRUPTION: ACTIVE hold references BOOKED seat ${seat.id}`);
                    }
                    if (seat.status !== 'HELD') {
                        throw new Error(`VALIDATION_FAILED: Seat ${seat.id} is not HELD (status: ${seat.status})`);
                    }
                }

                // 4. Update ShowSeats -> AVAILABLE
                await client.query(
                    `UPDATE ShowSeats SET status = 'AVAILABLE', updated_at = NOW() WHERE id = ANY($1::uuid[])`,
                    [seatIds]
                );
            }

            // 5. Update Hold -> EXPIRED
            await client.query(
                `UPDATE Holds SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`,
                [holdId]
            );

            // 6. Update WaitlistOffers -> EXPIRED if exists
            await client.query(
                `UPDATE WaitlistOffers SET status = 'EXPIRED', updated_at = NOW() WHERE hold_id = $1 AND status = 'PENDING'`,
                [holdId]
            );

            await client.query('COMMIT');
            
            if (seatIds.length > 0) {
                for (const seatId of seatIds) {
                    broadcastSeatUpdate(hold.show_id, seatId, 'AVAILABLE');
                }
            }
            
            // Safe operational log
            if (process.env.NODE_ENV !== 'test') {
                console.log(`HoldExpiryWorker: Expired hold ${holdId}, released ${holdSeatsRes.rowCount} seats`);
            }
            
            return 'SUCCESS';
        } catch (error: any) {
            await client.query('ROLLBACK');
            
            // If it's a data corruption or validation error, we must cancel the hold to prevent an infinite loop
            if (holdId && (error.message.startsWith('DATA_CORRUPTION') || error.message.startsWith('VALIDATION_FAILED'))) {
                try {
                    await pool.query("UPDATE Holds SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1", [holdId]);
                    if (process.env.NODE_ENV !== 'test') {
                        console.warn(`HoldExpiryWorker: Cancelled corrupted hold ${holdId}`);
                    }
                } catch (cleanupErr) {
                    console.error(`HoldExpiryWorker: Failed to cancel corrupted hold ${holdId}`, cleanupErr);
                }
            }
            
            if (process.env.NODE_ENV !== 'test') {
                console.error(`HoldExpiryWorker error processing hold ${holdId || 'unknown'}: ${error.message}`);
            }
            
            return 'ERROR';
        } finally {
            client.release();
        }
    }
}
