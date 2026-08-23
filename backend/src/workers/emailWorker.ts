import { pool } from '../db/pool.js';
import { emailService } from '../services/emailService.js';
import { config } from '../config/env.js';

export class EmailWorker {
    async processEmails(batchSize = 10): Promise<{ processed: number, errors: number }> {
        let processed = 0;
        let errors = 0;

        for (let i = 0; i < batchSize; i++) {
            const result = await this.processNextEmail();
            if (result === 'NO_WORK') break;
            if (result === 'SUCCESS') processed++;
            if (result === 'ERROR') errors++;
        }

        return { processed, errors };
    }

    private async processNextEmail(): Promise<'SUCCESS' | 'NO_WORK' | 'ERROR'> {
        const client = await pool.connect();
        let emailId: string | undefined;
        try {
            await client.query('BEGIN');

            // 1. Lock pending outbox record
            const res = await client.query(`
                SELECT * FROM Outbox_Emails
                WHERE status = 'PENDING'
                LIMIT 1
                FOR UPDATE SKIP LOCKED
            `);

            if (res.rowCount === 0) {
                await client.query('ROLLBACK');
                return 'NO_WORK';
            }

            const email = res.rows[0];
            emailId = email.id;

            // 2. Parse payload
            const payload = typeof email.payload === 'string' ? JSON.parse(email.payload) : email.payload;

            let sendResult: { success: boolean; id?: string; error?: string } = { success: false };

            if (payload.type === 'BOOKING_CANCELLATION' || payload.type === 'CANCELLATION') {
                // CASE A — Cancellation Confirmation Email
                sendResult = await emailService.sendCancellationConfirmation({
                    to: payload.to,
                    bookingId: payload.booking_id || email.booking_id,
                    bookingReference: payload.booking_reference,
                    eventTitle: payload.event_title || 'Event',
                    eventType: payload.event_type || 'MOVIE',
                    startTime: payload.start_time || new Date(),
                    endTime: payload.end_time || new Date(),
                    venueName: payload.venue_name || 'Venue',
                    seats: payload.seats || [],
                    totalAmountMinor: payload.total_amount_minor || 0
                });
            } else if (email.booking_id || payload.booking_reference || payload.type === 'BOOKING_CONFIRMATION') {
                // CASE B — Booking Confirmation Email
                const bookingRef = payload.booking_reference;
                if (!bookingRef) {
                    throw new Error('Malformed payload: Missing booking_reference');
                }

                sendResult = await emailService.sendBookingConfirmation({
                    to: payload.to,
                    bookingId: payload.booking_id || email.booking_id,
                    bookingReference: bookingRef,
                    eventTitle: payload.event_title || 'Event',
                    eventType: payload.event_type || 'MOVIE',
                    eventPosterUrl: payload.event_poster_url,
                    startTime: payload.start_time || new Date(),
                    endTime: payload.end_time || new Date(),
                    venueName: payload.venue_name || 'Venue',
                    seats: payload.seats || [],
                    totalAmountMinor: payload.total_amount_minor || 0
                });
            } else if (email.waitlist_offer_id || payload.type === 'WAITLIST_OFFER' || payload.waitlist_offer_id) {
                // CASE C — Waitlist offer
                const token = payload.token;
                const expiresAt = payload.expires_at;

                if (!token || !expiresAt) {
                    throw new Error('Malformed payload: Missing token or expires_at for waitlist offer');
                }

                const bookingLink = payload.booking_link || `${config.appBaseUrl}/customer/waitlist-offers/${payload.waitlist_offer_id || email.waitlist_offer_id}/accept?token=${token}`;

                sendResult = await emailService.sendWaitlistOffer({
                    to: payload.to,
                    offerId: payload.waitlist_offer_id || email.waitlist_offer_id,
                    token,
                    eventTitle: payload.event_title || payload.eventTitle || 'Event',
                    eventType: payload.event_type || payload.eventType || 'MOVIE',
                    eventPosterUrl: payload.event_poster_url || payload.eventPosterUrl || null,
                    venueName: payload.venue_name || payload.venueName || 'Venue',
                    categoryName: payload.category_name || payload.categoryName || 'Category',
                    quantity: payload.quantity || 1,
                    seats: payload.seats || (payload.seat ? [payload.seat] : []),
                    priceMinor: payload.price_minor || payload.priceMinor || 0,
                    totalAmountMinor: payload.total_amount_minor || payload.totalAmountMinor || undefined,
                    startTime: payload.start_time || payload.startTime || new Date(),
                    endTime: payload.end_time || payload.endTime || new Date(),
                    expiresAt,
                    bookingLink
                });
            } else if (payload.type === 'PASSWORD_RESET' || payload.type === 'FORGOT_PASSWORD') {
                // CASE D — Password Reset Email
                const resetLink = payload.reset_link || `${config.appBaseUrl}/reset-password?token=${payload.token}`;
                sendResult = await emailService.sendPasswordResetEmail({
                    to: payload.to,
                    resetLink: resetLink,
                    expiresInMinutes: payload.expires_in_minutes || 15
                });
            } else {
                throw new Error('Malformed payload: Unrecognized email notification type');
            }

            if (!sendResult.success) {
                throw new Error(sendResult.error || 'Email dispatch was not successful');
            }

            // Update status to SENT
            await client.query(`
                UPDATE Outbox_Emails
                SET status = 'SENT'
                WHERE id = $1
            `, [emailId]);

            await client.query('COMMIT');
            return 'SUCCESS';
        } catch (error: any) {
            await client.query('ROLLBACK');
            
            if (emailId) {
                try {
                    await pool.query(`
                        UPDATE Outbox_Emails
                        SET status = 'FAILED'
                        WHERE id = $1
                    `, [emailId]);
                } catch (failErr) {
                    console.error('Failed to mark outbox email as FAILED:', failErr);
                }
            }

            if (process.env.NODE_ENV !== 'test') {
                console.error(`EmailWorker error processing outbox ${emailId || 'unknown'}: ${error.message}`);
            }
            
            return 'ERROR';
        } finally {
            client.release();
        }
    }
}
export const defaultEmailWorker = new EmailWorker();

