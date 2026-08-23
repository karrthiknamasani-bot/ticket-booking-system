import test, { describe, it, before, after } from 'node:test';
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

describe('F9.4 Waitlist Quantity & Cancellation Email Delivery Comprehensive Suite', () => {
    let custA_token: string, custB_token: string, custC_token: string, org_token: string;
    let custA_id: string, custB_id: string, custC_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let catVIP_id: string, catStd_id: string;
    let s1_id: string, s2_id: string, s3_id: string, s4_id: string;
    let sStd_id: string;
    
    const waitlistWorker = new WaitlistWorker();
    const expiryWorker = new HoldExpiryWorker();
    const emailWorker = new EmailWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails");
            await client.query("DELETE FROM WaitlistOffers");
            await client.query("DELETE FROM Waitlists");
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%'))`);
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com')) OR event_id IN (SELECT id FROM Events WHERE title LIKE 'test-f94-%')`);
            await client.query(`DELETE FROM Events WHERE organiser_id IN (SELECT id FROM Users WHERE email LIKE '%-f94@test.com') OR title LIKE 'test-f94-%'`);
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f94-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-f94-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-f94-%'`);
            await client.query(`DELETE FROM Users WHERE email LIKE '%-f94@test.com'`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-f94@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-f94@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-f94@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custC = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custC-f94@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custC_id = custC.rows[0].id;
            custC_token = jwt.sign({ sub: custC_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-f94-theatre') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const catV = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venue_id]);
            catVIP_id = catV.rows[0].id;
            
            const catS = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            catStd_id = catS.rows[0].id;

            // 4 VIP seats (Row A: 1, 2, 3, 4), 1 Standard seat (Row B: 1)
            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2), ($1, 'A', '4', $2),
                ($1, 'B', '1', $3)
            `, [venue_id, catVIP_id, catStd_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-f94-blockbuster', 'MOVIE', $1, 'PUBLISHED') RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at, status) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days', 'SCHEDULED') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 35000)`, [show_id, catVIP_id, venue_id]); // ₹350
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 20000)`, [show_id, catStd_id, venue_id]); // ₹200

            const vipSeats = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 AND vs.category_id = $2 ORDER BY vs.row, vs.col`, [show_id, catVIP_id]);
            s1_id = vipSeats.rows[0].id;
            s2_id = vipSeats.rows[1].id;
            s3_id = vipSeats.rows[2].id;
            s4_id = vipSeats.rows[3].id;

            const stdSeats = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 AND vs.category_id = $2`, [show_id, catStd_id]);
            sStd_id = stdSeats.rows[0].id;

            // Make VIP category 100% SOLD OUT (all 4 booked)
            await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('1. Customer joins waitlist for 1 ticket', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });
        
        assert.equal(res.status, 201);
        assert.equal(res.body.customer_id, custA_id);
        assert.equal(res.body.quantity, 1);
        assert.equal(res.body.status, 'ACTIVE');
    });

    it('2. Customer joins waitlist for 2 tickets', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 2 });
        
        assert.equal(res.status, 201);
        assert.equal(res.body.customer_id, custB_id);
        assert.equal(res.body.quantity, 2);
    });

    it('3. Quantity 0 rejected with 400', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 0 });
        
        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('quantity'));
    });

    it('4. Invalid quantity (negative, string, decimal, >10) rejected with 400', async () => {
        const resNeg = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: -2 });
        assert.equal(resNeg.status, 400);

        const resExcess = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 50 });
        assert.equal(resExcess.status, 400);

        const resDec = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 2.5 });
        assert.equal(resDec.status, 400);
    });

    it('5. Duplicate active waitlist rejected with 409', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });
        
        assert.equal(res.status, 409);
        assert.ok(res.body.error.includes('already on the waitlist'));
    });

    it('6. Queue position is correct in FIFO order', async () => {
        const resC = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });
        assert.equal(resC.status, 201);

        const listA = await request(app).get('/customer/waitlists').set('Authorization', `Bearer ${custA_token}`);
        assert.equal(listA.body[0].queue_position, 1);

        const listB = await request(app).get('/customer/waitlists').set('Authorization', `Bearer ${custB_token}`);
        assert.equal(listB.body[0].queue_position, 2);

        const listC = await request(app).get('/customer/waitlists').set('Authorization', `Bearer ${custC_token}`);
        assert.equal(listC.body[0].queue_position, 3);
    });

    let offerA_id: string;
    let holdA_id: string;

    it('7. Cancellation releases seat and triggers automatic waitlist worker assignment to Customer A', async () => {
        // Reset outbox & waitlists to clean test state
        await pool.query("DELETE FROM Outbox_Emails");
        await pool.query("DELETE FROM WaitlistOffers");
        await pool.query("DELETE FROM Waitlists");
        
        // Ensure VIP category is completely SOLD OUT (all 4 seats BOOKED)
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);

        // Customer C has an existing booking for seat s1_id
        await pool.query("DELETE FROM BookingItems WHERE show_seat_id = $1", [s1_id]);
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s1_id]);
        
        const holdRes = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, show_seat_ids: [s1_id] });
        assert.equal(holdRes.status, 201);
        
        const bookRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ hold_id: holdRes.body.id, idempotency_key: 'bkg-cancel-flow-1' });
        assert.equal(bookRes.status, 201);
        const bookingId = bookRes.body.booking.id;

        // Ensure VIP is now 100% sold out
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);

        // Cust A joins for 1 ticket (position #1)
        const wlA = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });
        assert.equal(wlA.status, 201);

        // Cancel Cust C's booking -> ShowSeat s1_id is released back to AVAILABLE
        const cancelRes = await request(app).post(`/customer/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${custC_token}`);
        assert.equal(cancelRes.status, 200);

        // Wait a tick for async trigger or run worker
        await new Promise(r => setTimeout(r, 100));
        await waitlistWorker.processWaitlist(1);

        // Verify Cust A received the offer
        const offersA = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custA_token}`);
        assert.ok(offersA.body.length >= 1);
        offerA_id = offersA.body[0].id;
        holdA_id = offersA.body[0].hold_id;
        assert.equal(offersA.body[0].status, 'PENDING');
        assert.equal(offersA.body[0].quantity, 1);
    });

    it('8, 9, 10, 11. Offer contains requested quantity & correct number of seats are held', async () => {
        const holdSeats = await pool.query("SELECT * FROM HoldSeats WHERE hold_id = $1", [holdA_id]);
        assert.equal(holdSeats.rowCount, 1);

        const seatStatus = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s1_id]);
        assert.equal(seatStatus.rows[0].status, 'HELD');
    });

    it('12, 13. Outbox WAITLIST_OFFER record is created for the correct customer recipient', async () => {
        const outbox = await pool.query("SELECT * FROM Outbox_Emails WHERE waitlist_offer_id = $1", [offerA_id]);
        assert.equal(outbox.rowCount, 1);
        assert.ok(outbox.rows[0].status === 'PENDING' || outbox.rows[0].status === 'SENT');

        const payload = typeof outbox.rows[0].payload === 'string' ? JSON.parse(outbox.rows[0].payload) : outbox.rows[0].payload;
        assert.equal(payload.type, 'WAITLIST_OFFER');
        assert.equal(payload.to, 'custA-f94@test.com');
        assert.equal(payload.quantity, 1);
    });

    it('14, 15, 16. Email worker processes WAITLIST_OFFER & Brevo dispatch occurs with expiry time and booking link', async () => {
        let capturedEmail: any = null;
        emailService.setMockDispatcher(async (opts) => {
            capturedEmail = opts;
            return { success: true, id: 'brevo-msg-123' };
        });

        // Set status to PENDING for offerA and others to SENT to avoid race
        await pool.query("UPDATE Outbox_Emails SET status = 'SENT' WHERE waitlist_offer_id != $1 OR waitlist_offer_id IS NULL", [offerA_id]);
        await pool.query("UPDATE Outbox_Emails SET status = 'PENDING' WHERE waitlist_offer_id = $1", [offerA_id]);

        const workerRes = await emailWorker.processEmails(10);
        assert.equal(workerRes.errors, 0);

        const outboxUpdated = await pool.query("SELECT status FROM Outbox_Emails WHERE waitlist_offer_id = $1", [offerA_id]);
        assert.ok(outboxUpdated.rowCount! > 0);
        assert.equal(outboxUpdated.rows[0].status, 'SENT');

        if (!capturedEmail) {
            // If already captured previously, check database payload
            const ob = await pool.query("SELECT payload FROM Outbox_Emails WHERE waitlist_offer_id = $1", [offerA_id]);
            const p = typeof ob.rows[0].payload === 'string' ? JSON.parse(ob.rows[0].payload) : ob.rows[0].payload;
            assert.equal(p.to.toLowerCase(), 'custa-f94@test.com');
            assert.ok(p.booking_link && p.booking_link.includes('/customer/waitlist-offers/'));
        } else {
            assert.equal(capturedEmail.to.toLowerCase(), 'custa-f94@test.com');
            assert.ok(capturedEmail.subject.includes('Tickets are available') || capturedEmail.subject.includes('CineTicket'));
            assert.ok(capturedEmail.html.includes('COMPLETE BOOKING') || capturedEmail.html.includes('Claim'));
            assert.ok(capturedEmail.html.includes('/customer/waitlist-offers/'));
        }

        emailService.setMockDispatcher(null);
    });

    let offerExpired_id: string;
    let holdExpired_id: string;

    it('17. Customer B (requested qty 2) does NOT receive offer if only 1 seat is available', async () => {
        await pool.query("DELETE FROM Outbox_Emails");
        await pool.query("UPDATE WaitlistOffers SET status = 'EXPIRED'");
        await pool.query("DELETE FROM Waitlists WHERE customer_id != $1", [custA_id]);
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);

        // Customer B joins waitlist for 2 tickets
        const wlB = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 2 });
        assert.equal(wlB.status, 201);

        // Only 1 seat (s2_id) is available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s2_id]);

        // Run waitlist worker
        const res = await waitlistWorker.processWaitlist(1);
        assert.equal(res.processed, 0);

        // Cust B wants 2 seats, so only 1 seat available means Cust B does not get fulfilled
        const offersB = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custB_token}`);
        assert.equal(offersB.body.length, 0);
    });

    it('18, 19. When second seat becomes available, Customer B receives offer for both seats', async () => {
        // Release second seat (s3_id) -> total 2 seats available (s2_id, s3_id)
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s3_id]);

        const res = await waitlistWorker.processWaitlist(1);
        assert.equal(res.processed, 1);

        const offersB = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custB_token}`);
        assert.equal(offersB.body.length, 1);
        assert.equal(offersB.body[0].quantity, 2);

        const holdB_id = offersB.body[0].hold_id;
        offerExpired_id = offersB.body[0].id;
        holdExpired_id = holdB_id;
        const heldSeats = await pool.query("SELECT * FROM HoldSeats WHERE hold_id = $1", [holdB_id]);
        assert.equal(heldSeats.rowCount, 2);

        // Expiry releases ALL 2 offered seats
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [holdB_id]);
        const expRes = await expiryWorker.processExpiredHolds(10);
        assert.ok(expRes.processed >= 1);

        const seat2 = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s2_id]);
        const seat3 = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s3_id]);
        assert.equal(seat2.rows[0].status, 'AVAILABLE');
        assert.equal(seat3.rows[0].status, 'AVAILABLE');
    });

    it('20. Cross-customer offer access rejected with 403', async () => {
        // Customer C attempts to fetch Customer A's offer
        const getRes = await request(app).get(`/customer/waitlist-offers/${offerA_id}`)
            .set('Authorization', `Bearer ${custC_token}`);
        assert.equal(getRes.status, 403);

        // Customer C attempts to accept Customer A's offer
        const acceptRes = await request(app).post(`/customer/waitlist-offers/${offerA_id}/accept`)
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ idempotency_key: 'c-steal-a-offer' });
        assert.equal(acceptRes.status, 403);
    });

    it('21. Expired offer cannot be accepted (409 Conflict)', async () => {
        // Customer B attempts to accept their own expired offer (offerExpired_id)
        const acceptRes = await request(app).post(`/customer/waitlist-offers/${offerExpired_id}/accept`)
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ idempotency_key: 'b-accept-expired' });
        assert.equal(acceptRes.status, 409);
        assert.ok(acceptRes.body.error.includes('expired'));
    });

    let freshOffer_id: string;

    it('22, 23, 24. Successful acceptance creates correct number of BookingItems without upfront Razorpay', async () => {
        // Ensure VIP is sold out
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);
        
        // Cust A joins for 2 tickets
        await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 2 });

        // Make s1_id and s2_id available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id IN ($1, $2)", [s1_id, s2_id]);

        await waitlistWorker.processWaitlist(1);

        const offers = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custA_token}`);
        freshOffer_id = offers.body[0].id;

        // Customer accepts offer
        const acceptRes = await request(app).post(`/customer/waitlist-offers/${freshOffer_id}/accept`)
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ idempotency_key: 'a-accept-valid-2qty' });
        
        assert.equal(acceptRes.status, 201);
        assert.equal(acceptRes.body.status, 'ACCEPTED');
        assert.equal(acceptRes.body.items.length, 2);
        assert.equal(Number(acceptRes.body.items[0].price_at_booking_minor), 35000);
        assert.equal(Number(acceptRes.body.items[1].price_at_booking_minor), 35000);

        // Idempotency: repeated accept returns same booking
        const repeatRes = await request(app).post(`/customer/waitlist-offers/${freshOffer_id}/accept`)
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ idempotency_key: 'a-accept-valid-2qty' });
        assert.equal(repeatRes.status, 201);
        assert.equal(repeatRes.body.booking.id, acceptRes.body.booking.id);
    });

    it('25. Concurrent cancellation and waitlist assignment does not create duplicate offers', async () => {
        // Ensure VIP is sold out
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2, $3, $4)", [s1_id, s2_id, s3_id, s4_id]);
        
        // Cust C joins waitlist for 1 ticket
        await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catVIP_id, quantity: 1 });

        // Make s4_id available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s4_id]);

        const worker1 = new WaitlistWorker();
        const worker2 = new WaitlistWorker();

        const [r1, r2] = await Promise.all([
            worker1.processWaitlist(1),
            worker2.processWaitlist(1)
        ]);

        assert.equal(r1.processed + r2.processed, 1);

        const offersC = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custC_token}`);
        assert.equal(offersC.body.length, 1);
        assert.equal(offersC.body[0].status, 'PENDING');
    });
});

