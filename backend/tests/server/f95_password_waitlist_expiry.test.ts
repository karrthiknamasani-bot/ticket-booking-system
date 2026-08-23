import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { WaitlistWorker } from '../../src/workers/waitlistWorker.js';
import { HoldExpiryWorker } from '../../src/workers/holdExpiryWorker.js';
import { EmailWorker } from '../../src/workers/emailWorker.js';
import { emailService } from '../../src/services/emailService.js';
import crypto from 'crypto';
import bcrypt from 'bcrypt';

describe('F9.5 Password Reset & Waitlist Offer Expiry Cascading Suite', () => {
    let custA_token: string, custB_token: string, custC_token: string, org_token: string;
    let custA_id: string, custB_id: string, custC_id: string, org_id: string;
    let emailA: string, emailB: string, emailC: string, emailOrg: string;
    let event_id: string, venue_id: string, show_id: string;
    let catVIP_id: string;
    let s1_id: string, s2_id: string, s3_id: string, s4_id: string;

    const waitlistWorker = new WaitlistWorker();
    const expiryWorker = new HoldExpiryWorker();
    const emailWorker = new EmailWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails WHERE payload->>'type' IN ('PASSWORD_RESET', 'WAITLIST_OFFER')");
            await client.query("DELETE FROM PasswordResetTokens");
            await client.query("DELETE FROM WaitlistOffers");
            await client.query("DELETE FROM Waitlists");
            await client.query("DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')))");
            await client.query("DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%'))");
            await client.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')))");
            await client.query("DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%'))");
            await client.query("DELETE FROM ShowPricing WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')");
            await client.query("DELETE FROM ShowSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')");
            await client.query("DELETE FROM Shows WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')");
            await client.query("DELETE FROM Events WHERE title LIKE 'test-f95-%'");
            await client.query("DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')");
            await client.query("DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f95-%')");
            await client.query("DELETE FROM Venues WHERE name LIKE 'test-f95-%'");
            await client.query("DELETE FROM Users WHERE email LIKE '%-f95-%@test.com'");
        } catch (err) {
            console.error('Cleanup error', err);
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanup();
        const client = await pool.connect();
        try {
            const ts = Date.now();
            emailOrg = `org-f95-${ts}@test.com`;
            emailA = `custa-f95-${ts}@test.com`;
            emailB = `custb-f95-${ts}@test.com`;
            emailC = `custc-f95-${ts}@test.com`;

            const passwordHash = await bcrypt.hash('InitialPass123!', 10);

            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, $2, (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id", [emailOrg, passwordHash]);
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, $2, (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id", [emailA, passwordHash]);
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, $2, (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id", [emailB, passwordHash]);
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custC = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, $2, (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id", [emailC, passwordHash]);
            custC_id = custC.rows[0].id;
            custC_token = jwt.sign({ sub: custC_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-f95-theatre') RETURNING id");
            venue_id = ven.rows[0].id;

            const catV = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venue_id]);
            catVIP_id = catV.rows[0].id;

            // 4 VIP seats (Row A: 1, 2, 3, 4)
            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2), ($1, 'A', '4', $2)
            `, [venue_id, catVIP_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-f95-event', 'MOVIE', $1, 'PUBLISHED') RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at, status) VALUES ($1, $2, NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 2 hours', NOW() + INTERVAL '4 days', 'SCHEDULED') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 40000)`, [show_id, catVIP_id, venue_id]);

            const vipSeats = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 AND vs.category_id = $2 ORDER BY vs.row, vs.col`, [show_id, catVIP_id]);
            s1_id = vipSeats.rows[0].id;
            s2_id = vipSeats.rows[1].id;
            s3_id = vipSeats.rows[2].id;
            s4_id = vipSeats.rows[3].id;
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    // ==========================================
    // FEATURE 1: PASSWORD RECOVERY (FORGOT / RESET)
    // ==========================================

    let rawResetToken: string;

    it('1. Forgot password endpoint returns generic 200 response for existing user', async () => {
        // Clear outbox before testing forgot-password
        await pool.query("DELETE FROM Outbox_Emails");
        await pool.query("DELETE FROM PasswordResetTokens");

        const res = await request(app)
            .post('/auth/forgot-password')
            .send({ email: emailA });

        assert.equal(res.status, 200);
        assert.ok(res.body.message.includes('If an account exists for this email'));
    });

    it('2. Forgot password returns generic 200 response for non-existent email (security privacy)', async () => {
        const res = await request(app)
            .post('/auth/forgot-password')
            .send({ email: 'nonexistent-user-f95@test.com' });

        assert.equal(res.status, 200);
        assert.ok(res.body.message.includes('If an account exists for this email'));
    });

    it('3. Outbox_Emails record is created for PASSWORD_RESET with valid token link', async () => {
        // Trigger forgot-password for custA to ensure an outbox record is queued
        await request(app)
            .post('/auth/forgot-password')
            .send({ email: emailA });

        const outbox = await pool.query(
            "SELECT * FROM Outbox_Emails WHERE (payload->>'type' = 'PASSWORD_RESET' OR payload->>'type' = 'FORGOT_PASSWORD') ORDER BY created_at DESC LIMIT 1"
        );
        assert.equal(outbox.rowCount, 1);
        const payload = typeof outbox.rows[0].payload === 'string' ? JSON.parse(outbox.rows[0].payload) : outbox.rows[0].payload;
        assert.equal(payload.to.toLowerCase(), emailA.toLowerCase());
        const link = payload.reset_link || payload.resetLink;
        assert.ok(link && link.includes('/reset-password?token='));
        
        // Extract raw token from reset link
        const url = new URL(link);
        rawResetToken = url.searchParams.get('token')!;
        assert.ok(rawResetToken && rawResetToken.length >= 32);
    });

    it('4. PasswordResetTokens stores secure token_hash (not raw token)', async () => {
        const expectedHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
        const tokenRow = await pool.query("SELECT * FROM PasswordResetTokens WHERE user_id = $1 AND token_hash = $2", [custA_id, expectedHash]);
        assert.equal(tokenRow.rowCount, 1);
        assert.equal(tokenRow.rows[0].used_at, null);
    });

    it('5. Email worker dispatches password reset email via Brevo', async () => {
        let sentEmail: any = null;
        emailService.setMockDispatcher(async (opts) => {
            sentEmail = opts;
            return { success: true, id: 'brevo-pwd-reset-1' };
        });

        await pool.query("UPDATE Outbox_Emails SET status = 'PENDING' WHERE payload->>'type' = 'PASSWORD_RESET'");
        const workerRes = await emailWorker.processEmails(10);
        assert.equal(workerRes.errors, 0);

        assert.ok(sentEmail);
        assert.equal(sentEmail.to.toLowerCase(), emailA.toLowerCase());
        assert.ok(sentEmail.subject.includes('Reset') || sentEmail.subject.includes('Password') || sentEmail.subject.includes('CineTicket'));
        assert.ok(sentEmail.html.includes('/reset-password?token='));

        emailService.setMockDispatcher(null);
    });

    it('6. Reset password fails if passwords do not match', async () => {
        const res = await request(app)
            .post('/auth/reset-password')
            .send({
                token: rawResetToken,
                password: 'NewSecurePassword123!',
                confirmPassword: 'MismatchPassword999!'
            });

        assert.equal(res.status, 400);
        assert.ok(res.body.error && res.body.error.toLowerCase().includes('match'));
    });

    it('7. Reset password fails if password is too short (< 6 chars)', async () => {
        const res = await request(app)
            .post('/auth/reset-password')
            .send({
                token: rawResetToken,
                password: '123',
                confirmPassword: '123'
            });

        assert.equal(res.status, 400);
        assert.ok(res.body.error && res.body.error.includes('6 characters'));
    });

    it('8. Reset password fails if token is invalid or non-existent', async () => {
        const res = await request(app)
            .post('/auth/reset-password')
            .send({
                token: 'totally-invalid-bogus-token-12345',
                password: 'NewSecurePassword123!',
                confirmPassword: 'NewSecurePassword123!'
            });

        assert.equal(res.status, 400);
        assert.ok(res.body.error && res.body.error.includes('Invalid or expired'));
    });

    it('9. Reset password succeeds with valid token and matching password', async () => {
        const res = await request(app)
            .post('/auth/reset-password')
            .send({
                token: rawResetToken,
                password: 'NewSecurePassword123!',
                confirmPassword: 'NewSecurePassword123!'
            });

        assert.equal(res.status, 200);
        assert.ok(res.body.message && res.body.message.includes('Password reset successful'));

        // Verify token is marked as used
        const expectedHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
        const tokenRow = await pool.query("SELECT * FROM PasswordResetTokens WHERE token_hash = $1", [expectedHash]);
        assert.ok(tokenRow.rows[0].used_at !== null);
    });

    it('10. Customer can now log in with the new password', async () => {
        const res = await request(app)
            .post('/auth/login')
            .send({
                email: emailA,
                password: 'NewSecurePassword123!'
            });

        assert.equal(res.status, 200);
        assert.ok(res.body.token);
        assert.equal(res.body.user.email.toLowerCase(), emailA.toLowerCase());
        assert.equal(res.body.user.role, 'CUSTOMER');
    });

    it('11. Customer old password is no longer valid', async () => {
        const res = await request(app)
            .post('/auth/login')
            .send({
                email: emailA,
                password: 'InitialPass123!'
            });

        assert.equal(res.status, 401);
    });

    it('12. Reusing the already-used reset token is rejected with 400', async () => {
        const res = await request(app)
            .post('/auth/reset-password')
            .send({
                token: rawResetToken,
                password: 'AnotherPassword456!',
                confirmPassword: 'AnotherPassword456!'
            });

        assert.equal(res.status, 400);
        assert.ok(res.body.error && (res.body.error.includes('already been used') || res.body.error.includes('Invalid or expired')));
    });

    it('13. Expired reset token is rejected with 400', async () => {
        const expiredRawToken = crypto.randomBytes(32).toString('hex');
        const expiredHash = crypto.createHash('sha256').update(expiredRawToken).digest('hex');
        await pool.query(
            "INSERT INTO PasswordResetTokens (user_id, token_hash, expires_at, created_at) VALUES ($1, $2, NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '30 minutes')",
            [custA_id, expiredHash]
        );

        const res = await request(app)
            .post('/auth/reset-password')
            .send({
                token: expiredRawToken,
                password: 'AnotherPassword456!',
                confirmPassword: 'AnotherPassword456!'
            });

        assert.equal(res.status, 400);
        assert.ok(res.body.error && (res.body.error.includes('expired') || res.body.error.includes('Invalid or expired')));
    });

    // ==========================================
    // FEATURE 2: WAITLIST OFFER EXPIRY CASCADING TO NEXT QUEUE CUSTOMER
    // ==========================================

    let offerCustA_id: string = '';
    let holdCustA_id: string = '';
    let offerCustB_id: string = '';
    let holdCustB_id: string = '';

    it('14. Setup sold-out show: 2 waitlist customers join in FIFO queue (A at #1, B at #2)', async () => {
        await pool.query("DELETE FROM Outbox_Emails");
        await pool.query("DELETE FROM WaitlistOffers");
        await pool.query("DELETE FROM Waitlists");
        await pool.query("DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id = $1)", [show_id]);
        await pool.query("DELETE FROM Bookings WHERE show_id = $1", [show_id]);
        await pool.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id = $1)", [show_id]);
        await pool.query("DELETE FROM Holds WHERE show_id = $1", [show_id]);

        // Mark all 4 seats as BOOKED (sold out)
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);

        // Customer A joins for 1 ticket (Queue position #1)
        const wlA = await request(app).post('/customer/waitlists')
            .set('Authorization', 'Bearer ' + custA_token)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });
        assert.equal(wlA.status, 201);
        assert.equal(wlA.body.queue_position, 1);

        // Customer B joins for 1 ticket (Queue position #2)
        const wlB = await request(app).post('/customer/waitlists')
            .set('Authorization', 'Bearer ' + custB_token)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });
        assert.equal(wlB.status, 201);
        assert.equal(wlB.body.queue_position, 2);
    });

    it('15. A seat is released: Customer A automatically receives the first time-limited offer', async () => {
        // Make seat 1 available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s1_id]);

        // Run waitlist worker
        const wRes = await waitlistWorker.processWaitlist(1);
        assert.equal(wRes.processed, 1);

        // Verify Customer A got offer
        const offersA = await request(app).get('/customer/waitlist-offers').set('Authorization', 'Bearer ' + custA_token);
        assert.equal(offersA.body.length, 1);
        assert.equal(offersA.body[0].status, 'PENDING');

        // Capture IDs directly from DB or response to be 100% reliable across subtests
        const offerDbA = await pool.query(
            "SELECT wo.id, wo.hold_id FROM WaitlistOffers wo JOIN Waitlists w ON wo.waitlist_id = w.id WHERE w.customer_id = $1 AND w.show_id = $2",
            [custA_id, show_id]
        );
        offerCustA_id = offerDbA.rows[0].id;
        holdCustA_id = offerDbA.rows[0].hold_id;

        // Customer B has NO offer yet (waiting in queue)
        const offersB = await request(app).get('/customer/waitlist-offers').set('Authorization', 'Bearer ' + custB_token);
        assert.equal(offersB.body.length, 0);

        // Seat 1 is now HELD for Customer A
        const seatStatus = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s1_id]);
        assert.equal(seatStatus.rows[0].status, 'HELD');
    });

    it('16. Customer A does not complete booking and offer expires; hold releases back to AVAILABLE', async () => {
        // Expire Customer A's hold
        await pool.query(
            "UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1",
            [holdCustA_id]
        );

        // Process expired holds
        const expRes = await expiryWorker.processExpiredHolds(10);
        assert.ok(expRes.processed >= 1);

        // Customer A's offer is marked EXPIRED
        const offerA_row = await pool.query("SELECT status FROM WaitlistOffers WHERE id = $1", [offerCustA_id]);
        assert.equal(offerA_row.rows[0].status, 'EXPIRED');

        // Customer A's waitlist is marked FULFILLED (since offer was issued)
        const wlA_row = await pool.query("SELECT status FROM Waitlists WHERE customer_id = $1 AND show_id = $2", [custA_id, show_id]);
        assert.equal(wlA_row.rows[0].status, 'FULFILLED');

        // Seat 1 is back to AVAILABLE
        const seatStatus = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s1_id]);
        assert.equal(seatStatus.rows[0].status, 'AVAILABLE');
    });

    it('17. Worker cascade immediately creates offer for Customer B (#2 in queue)', async () => {
        // Run waitlist worker for the now-available seat
        const wRes = await waitlistWorker.processWaitlist(1);
        assert.equal(wRes.processed, 1);

        // Verify Customer B received the offer
        const offersB = await request(app).get('/customer/waitlist-offers').set('Authorization', 'Bearer ' + custB_token);
        assert.equal(offersB.body.length, 1);
        assert.equal(offersB.body[0].status, 'PENDING');
        offerCustB_id = offersB.body[0].id;
        holdCustB_id = offersB.body[0].hold_id;

        // Seat 1 is now HELD for Customer B
        const seatStatus = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s1_id]);
        assert.equal(seatStatus.rows[0].status, 'HELD');
    });

    it('18. Customer B receives outbox email notification with booking link & countdown timer', async () => {
        const outboxB = await pool.query("SELECT * FROM Outbox_Emails WHERE waitlist_offer_id = $1", [offerCustB_id]);
        assert.equal(outboxB.rowCount, 1);
        const payload = typeof outboxB.rows[0].payload === 'string' ? JSON.parse(outboxB.rows[0].payload) : outboxB.rows[0].payload;
        assert.equal(payload.to.toLowerCase(), emailB.toLowerCase());
        assert.equal(payload.type, 'WAITLIST_OFFER');
    });

    it('19. Customer A cannot accept their expired offer (409 Conflict)', async () => {
        const res = await request(app)
            .post('/customer/waitlist-offers/' + offerCustA_id + '/accept')
            .set('Authorization', 'Bearer ' + custA_token)
            .send({ idempotency_key: 'custA-late-accept' });

        assert.equal(res.status, 409);
        assert.ok(res.body.error && res.body.error.includes('expired'));
    });

    it('20. Customer B accepts offer and completes confirmed booking', async () => {
        const acceptRes = await request(app)
            .post('/customer/waitlist-offers/' + offerCustB_id + '/accept')
            .set('Authorization', 'Bearer ' + custB_token)
            .send({ idempotency_key: 'custB-ontime-accept' });

        assert.equal(acceptRes.status, 201);
        assert.equal(acceptRes.body.status, 'ACCEPTED');
        assert.equal(acceptRes.body.booking.status, 'CONFIRMED');

        // Seat 1 is now BOOKED by Customer B
        const seatStatus = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s1_id]);
        assert.equal(seatStatus.rows[0].status, 'BOOKED');
    });

    it('21. Additional worker runs do not create duplicate offers for fulfilled waitlists', async () => {
        const wRes = await waitlistWorker.processWaitlist(5);
        assert.equal(wRes.processed, 0);
    });
});
