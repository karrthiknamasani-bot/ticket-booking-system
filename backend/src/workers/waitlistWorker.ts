import { pool } from '../db/pool.js';
import { config } from '../config/env.js';
import { broadcastSeatUpdate } from '../lib/socket.js';

export class WaitlistWorker {
    async processWaitlist(batchSize = 10): Promise<{ processed: number, errors: number }> {
        let processed = 0;
        let errors = 0;

        for (let i = 0; i < batchSize; i++) {
            const result = await this.processNextEntry();
            if (result === 'NO_WORK') break;
            if (result === 'SUCCESS') processed++;
            if (result === 'ERROR') errors++;
        }

        return { processed, errors };
    }

    private async processNextEntry(): Promise<'SUCCESS' | 'NO_WORK' | 'ERROR'> {
        const client = await pool.connect();
        let waitlistId: string | undefined;
        try {
            await client.query('BEGIN');

            // 1. Find the oldest active waitlist candidate whose show+category currently has NO active offer
            const candidateRes = await client.query(`
                SELECT w.id, w.customer_id, w.show_id, w.category_id, w.venue_id, COALESCE(w.quantity, 1) as quantity
                FROM Waitlists w
                WHERE w.status = 'ACTIVE'
                  -- No active (pending non-expired) offer exists for this show + category
                  AND NOT EXISTS (
                      SELECT 1 
                      FROM WaitlistOffers wo2
                      JOIN Waitlists w2 ON wo2.waitlist_id = w2.id
                      WHERE w2.show_id = w.show_id 
                        AND w2.category_id = w.category_id 
                        AND wo2.status = 'PENDING'
                        AND wo2.expires_at > NOW()
                  )
                ORDER BY w.joined_at ASC, w.id ASC
                LIMIT 1
            `);

            if (candidateRes.rowCount === 0) {
                await client.query('ROLLBACK');
                return 'NO_WORK';
            }

            const candidate = candidateRes.rows[0];

            // 2. Acquire transaction-level advisory lock on (show_id, category_id) to serialize offer creation per show+category
            await client.query(`
                SELECT pg_advisory_xact_lock(
                    ('x' || substr(md5($1::text || ':' || $2::text), 1, 8))::bit(32)::int
                )
            `, [candidate.show_id, candidate.category_id]);

            // 3. Double-check under the advisory lock that NO active offer exists for this show + category
            const activeOfferCheck = await client.query(`
                SELECT 1
                FROM WaitlistOffers wo
                JOIN Waitlists w ON wo.waitlist_id = w.id
                WHERE w.show_id = $1 
                  AND w.category_id = $2 
                  AND wo.status = 'PENDING'
                  AND wo.expires_at > NOW()
                LIMIT 1
            `, [candidate.show_id, candidate.category_id]);

            if (activeOfferCheck.rowCount && activeOfferCheck.rowCount > 0) {
                await client.query('ROLLBACK');
                return 'NO_WORK';
            }

            // 4. Lock the true FIFO head (#1 in queue) for this show + category
            const headWaitlistRes = await client.query(`
                SELECT w.id, w.customer_id, w.show_id, w.category_id, w.venue_id, COALESCE(w.quantity, 1) as quantity
                FROM Waitlists w
                WHERE w.show_id = $1 AND w.category_id = $2 AND w.status = 'ACTIVE'
                ORDER BY w.joined_at ASC, w.id ASC
                LIMIT 1
                FOR UPDATE SKIP LOCKED
            `, [candidate.show_id, candidate.category_id]);

            if (headWaitlistRes.rowCount === 0) {
                await client.query('ROLLBACK');
                return 'NO_WORK';
            }

            const waitlist = headWaitlistRes.rows[0];
            waitlistId = waitlist.id;
            const requestedQuantity = Number(waitlist.quantity) || 1;

            // 5. Check if enough seats are available for this customer's requested quantity
            // Preserve quantity rule: if Customer #1 requested 5 seats and only 3 are available,
            // do NOT skip Customer #1. Customer #1 remains first in queue until enough seats are available.
            const seatRes = await client.query(`
                SELECT ss.id, vs.row, vs.col
                FROM ShowSeats ss
                JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
                WHERE ss.show_id = $1 AND vs.category_id = $2 AND ss.status = 'AVAILABLE'
                ORDER BY vs.row ASC, vs.col ASC, ss.id ASC
                LIMIT $3
                FOR UPDATE SKIP LOCKED
            `, [waitlist.show_id, waitlist.category_id, requestedQuantity]);

            if ((seatRes.rowCount ?? 0) < requestedQuantity) {
                // Not enough seats available yet for Customer #1. Customer #1 remains head of queue.
                await client.query('ROLLBACK');
                return 'NO_WORK';
            }

            const seatIds = seatRes.rows.map(r => r.id);

            // 3. Create Hold
            const holdRes = await client.query(`
                INSERT INTO Holds (customer_id, show_id, expires_at)
                VALUES ($1, $2, NOW() + INTERVAL '1 second' * $3)
                RETURNING id, expires_at
            `, [waitlist.customer_id, waitlist.show_id, config.holdTtlSeconds]);

            const holdId = holdRes.rows[0].id;
            const expiresAt = holdRes.rows[0].expires_at;

            // 4. Create HoldSeats for all locked seats
            for (const seatId of seatIds) {
                await client.query(`
                    INSERT INTO HoldSeats (hold_id, show_seat_id)
                    VALUES ($1, $2)
                `, [holdId, seatId]);
            }

            // 5. Update ShowSeats status to HELD
            await client.query(`
                UPDATE ShowSeats
                SET status = 'HELD', updated_at = NOW()
                WHERE id = ANY($1::uuid[])
            `, [seatIds]);

            // 6. Create WaitlistOffer
            const offerRes = await client.query(`
                INSERT INTO WaitlistOffers (waitlist_id, hold_id, expires_at, status)
                VALUES ($1, $2, $3, 'PENDING')
                RETURNING id, token
            `, [waitlist.id, holdId, expiresAt]);

            const offer = offerRes.rows[0];

            // 7. Fetch customer email and show/event/pricing metadata
            const userRes = await client.query('SELECT email FROM Users WHERE id = $1', [waitlist.customer_id]);
            const customerEmail = userRes.rowCount ? userRes.rows[0].email : 'customer@test.com';

            const showMetaRes = await client.query(`
                SELECT 
                    e.title as event_title, 
                    e.type as event_type,
                    e.poster_url as event_poster_url,
                    s.start_time,
                    s.end_time,
                    v.name as venue_name,
                    sc.name as category_name,
                    COALESCE(sp_cat.price_minor, 0)::bigint as price_minor
                FROM Shows s
                JOIN Events e ON s.event_id = e.id
                JOIN Venues v ON s.venue_id = v.id
                JOIN SeatCategories sc ON sc.id = $2
                LEFT JOIN ShowPricing sp_cat ON sp_cat.show_id = s.id AND sp_cat.category_id = $2 AND sp_cat.row_label IS NULL
                WHERE s.id = $1
            `, [waitlist.show_id, waitlist.category_id]);

            const meta = showMetaRes.rows[0];
            const eventTitle = meta?.event_title || 'Event';
            const priceMinor = Number(meta?.price_minor || 0);
            const totalAmountMinor = priceMinor * requestedQuantity;

            const seatsData = seatRes.rows.map(r => ({
                row: r.row,
                col: r.col,
                categoryName: meta?.category_name || 'Category',
                priceMinor: priceMinor
            }));

            const emailPayload = {
                to: customerEmail,
                subject: `🎟️ Tickets are available — CineTicket`,
                type: 'WAITLIST_OFFER',
                waitlist_offer_id: offer.id,
                token: offer.token,
                expires_at: expiresAt,
                event_title: eventTitle,
                event_type: meta?.event_type || 'MOVIE',
                event_poster_url: meta?.event_poster_url || null,
                start_time: meta?.start_time || null,
                end_time: meta?.end_time || null,
                venue_name: meta?.venue_name || 'Venue',
                category_name: meta?.category_name || 'Category',
                quantity: requestedQuantity,
                seat: seatsData[0],
                seats: seatsData,
                price_minor: priceMinor,
                total_amount_minor: totalAmountMinor,
                booking_link: `/customer/waitlist-offers/${offer.id}/accept?token=${offer.token}`
            };

            await client.query(`
                INSERT INTO Outbox_Emails (booking_id, waitlist_offer_id, payload, status)
                VALUES (NULL, $1, $2, 'PENDING')
            `, [offer.id, JSON.stringify(emailPayload)]);

            // 8. Update Waitlist to FULFILLED
            await client.query(`
                UPDATE Waitlists
                SET status = 'FULFILLED', updated_at = NOW()
                WHERE id = $1
            `, [waitlist.id]);

            await client.query('COMMIT');

            for (const seatId of seatIds) {
                broadcastSeatUpdate(waitlist.show_id, seatId, 'HELD');
            }
            
            if (process.env.NODE_ENV !== 'test') {
                console.log(`WaitlistWorker: Fulfilled waitlist ${waitlistId} (${requestedQuantity} seats) with hold ${holdId}`);
            }
            
            return 'SUCCESS';
        } catch (error: any) {
            await client.query('ROLLBACK');
            console.error(`WaitlistWorker error processing waitlist ${waitlistId || 'unknown'}: ${error.message}`);
            return 'ERROR';
        } finally {
            client.release();
        }
    }
}
