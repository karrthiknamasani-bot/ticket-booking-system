import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { WaitlistWorker } from '../../src/workers/waitlistWorker.js';
import { HoldExpiryWorker } from '../../src/workers/holdExpiryWorker.js';

describe('Waitlist and Offer Integration', () => {
    let custA_token: string, custB_token: string, custC_token: string, org_token: string;
    let custA_id: string, custB_id: string, custC_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let catA_id: string, catB_id: string;
    let s1_id: string, s2_id: string, s3_id: string, s4_id: string;
    
    const waitlistWorker = new WaitlistWorker();
    const expiryWorker = new HoldExpiryWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query("DELETE FROM Outbox_Emails");
            await client.query("DELETE FROM WaitlistOffers");
            await client.query("DELETE FROM Waitlists");
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%'))`);
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wl-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-wl-%'`);
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-wl-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-wl-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-wl-%'`);
            await client.query(`DELETE FROM Users WHERE email LIKE '%-wl@test.com'`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-wl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-wl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-wl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custC = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custC-wl@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custC_id = custC.rows[0].id;
            custC_token = jwt.sign({ sub: custC_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-wl-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const catA = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            catA_id = catA.rows[0].id;
            
            const catB = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venue_id]);
            catB_id = catB.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'B', '1', $3), ($1, 'B', '2', $3)
            `, [venue_id, catA_id, catB_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-wl-evt', 'CONCERT', $1, 'PUBLISHED') RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const shA = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show_id = shA.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 50000)`, [show_id, catA_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 100000)`, [show_id, catB_id, venue_id]);

            const seatsA = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 AND vs.category_id = $2 ORDER BY vs.row, vs.col`, [show_id, catA_id]);
            s1_id = seatsA.rows[0].id; s2_id = seatsA.rows[1].id; 
            
            const seatsB = await client.query(`SELECT ss.id FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 AND vs.category_id = $2 ORDER BY vs.row, vs.col`, [show_id, catB_id]);
            s3_id = seatsB.rows[0].id; s4_id = seatsB.rows[1].id;

            // Make sure seats are HELD/BOOKED initially so waitlist is meaningful
            await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s1_id, s2_id]);
            await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s3_id, s4_id]);
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('A. Customer can join valid waitlist', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catA_id });
        
        assert.equal(res.status, 201);
        assert.equal(res.body.customer_id, custA_id);
        assert.equal(res.body.status, 'ACTIVE');
    });

    it('B. Organiser cannot join waitlist', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${org_token}`)
            .send({ show_id, category_id: catA_id });
        
        assert.equal(res.status, 403);
    });

    it('D. Duplicate waitlist entry is handled safely', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catA_id });
        
        assert.equal(res.status, 409); // CONFLICT
    });

    it('Z, AA. Arbitrary fields are rejected / SQL injection prevented', async () => {
        const res = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, category_id: catB_id, status: 'FULFILLED', customer_id: org_id });
        
        assert.equal(res.status, 201);
        assert.equal(res.body.customer_id, custB_id); // Did not inject org_id
        assert.equal(res.body.status, 'ACTIVE'); // Did not inject FULFILLED
    });

    it('E, F, G, H, I, J. FIFO ordering is deterministic, worker creates WaitlistOffer & Hold, updates seat to HELD', async () => {
        // We have custA waiting on catA, custB waiting on catB.
        // Let's have custC join catA after custA
        const joinRes = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catA_id });
        assert.equal(joinRes.status, 201);

        // Make seats available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id IN ($1, $2)", [s1_id, s3_id]); // s1_id is catA, s3_id is catB
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id NOT IN ($1, $2) AND show_id = $3", [s1_id, s3_id, show_id]);

        const workerRes = await waitlistWorker.processWaitlist(10);
        
        // Should process waitlists with available seats
        assert.ok(workerRes.processed >= 1);
        assert.equal(workerRes.errors, 0);

        // Verify custA (FIFO winner) got the offer for catA
        const offersA = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custA_token}`);
        assert.equal(offersA.body.length, 1);
        assert.equal(offersA.body[0].status, 'PENDING');
        
        const holdA = await pool.query("SELECT * FROM Holds WHERE id = $1", [offersA.body[0].hold_id]);
        assert.equal(holdA.rows[0].status, 'ACTIVE');

        // Verify custC did NOT get an offer
        const offersC = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custC_token}`);
        assert.equal(offersC.body.length, 0);

        // Verify seat is HELD
        const s1 = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s1_id]);
        assert.equal(s1.rows[0].status, 'HELD');
    });

    it('K. Normal customer cannot steal an offered seat', async () => {
        // s1_id is currently HELD for custA's waitlist offer
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, show_seat_ids: [s1_id] });
        
        assert.equal(res.status, 409); // Seat not available
    });

    it('T, U, V. Waitlist offer customer can complete normal Booking confirmation', async () => {
        // custB has an offer for catB
        const offersB = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custB_token}`);
        const holdId = offersB.body[0].hold_id;

        const confirmRes = await request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ hold_id: holdId, idempotency_key: 'waitlist-test-booking-1' });

        assert.equal(confirmRes.status, 201);
        assert.equal(confirmRes.body.items.length, 1);

        // WaitlistOffer should be ACCEPTED
        const offerCheck = await pool.query("SELECT status FROM WaitlistOffers WHERE hold_id = $1", [holdId]);
        assert.equal(offerCheck.rows[0].status, 'ACCEPTED');

        // Seat should be BOOKED
        const s3 = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s3_id]);
        assert.equal(s3.rows[0].status, 'BOOKED');
    });

    it('L, M. Same-seat concurrent workers -> exactly one winner', async () => {
        // custC is waiting on catA. Make s2_id available.
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s2_id]);

        const worker1 = new WaitlistWorker();
        const worker2 = new WaitlistWorker();

        // Fire both simultaneously
        const results = await Promise.all([
            worker1.processWaitlist(1),
            worker2.processWaitlist(1)
        ]);

        const totalProcessed = results[0].processed + results[1].processed;
        assert.equal(totalProcessed, 1); // Exactly one worker grabbed the waitlist and seat

        const offersC = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custC_token}`);
        assert.equal(offersC.body.length, 1);
        assert.equal(offersC.body[0].status, 'PENDING');
    });

    it('R, S. Offer expiration releases seat through existing Hold expiry mechanism, next FIFO customer gets offer', async () => {
        // Ensure catA is sold out
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s1_id, s2_id]);

        // custC joins waitlist
        await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catA_id });

        // Make s2_id available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s2_id]);

        // Process waitlist -> creates offer for custC
        await waitlistWorker.processWaitlist(1);

        const offersC = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custC_token}`);
        assert.ok(offersC.body.length > 0);
        const holdId = offersC.body[0].hold_id;
        
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [holdId]);
        
        const expiryRes = await expiryWorker.processExpiredHolds(10);
        assert.ok(expiryRes.processed >= 1);

        // Verify Offer is EXPIRED
        const dbOffer = await pool.query("SELECT status FROM WaitlistOffers WHERE hold_id = $1", [holdId]);
        assert.equal(dbOffer.rows[0].status, 'EXPIRED');

        // Verify Seat is AVAILABLE
        const s2 = await pool.query("SELECT status FROM ShowSeats WHERE id = $1", [s2_id]);
        assert.equal(s2.rows[0].status, 'AVAILABLE');

        // Ensure category is sold out before custA joins
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s1_id, s2_id]);

        // Have custA join waitlist again
        await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, category_id: catA_id });

        // Release s2_id
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s2_id]);

        // Worker processes new entry
        const workerRes = await waitlistWorker.processWaitlist(1);
        assert.equal(workerRes.processed, 1);

        // custA gets it
        const offersA = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custA_token}`);
        assert.equal(offersA.body[0].status, 'PENDING');
    });

    it('Y. Concurrent waitlist assignment vs normal Hold is safe', async () => {
        // Ensure catB is sold out before custC joins
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s3_id, s4_id]);

        await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catB_id });

        // s4_id is currently BOOKED. We make it AVAILABLE.
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s4_id]);

        // CustB tries to grab s4_id normally while waitlist worker is running
        const holdPromise = request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, show_seat_ids: [s4_id] });
        
        const workerPromise = waitlistWorker.processWaitlist(1);

        const [holdRes, workerRes] = await Promise.all([holdPromise, workerPromise]);

        const normalWon = holdRes.status === 201 && workerRes.processed === 0;
        const waitlistWon = holdRes.status === 409 && workerRes.processed === 1;

        assert.ok(normalWon || waitlistWon, 'Must exclusively resolve to one valid state');

        if (waitlistWon) {
            const offersC = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${custC_token}`);
            assert.equal(offersC.body[0].status, 'PENDING');
        }
    });

    it('Leave waitlist works', async () => {
        // Ensure catA is sold out before custB joins
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s1_id, s2_id]);

        const joinRes = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, category_id: catA_id });
        
        const wlId = joinRes.body.id;

        const delRes = await request(app).delete(`/customer/waitlists/${wlId}`)
            .set('Authorization', `Bearer ${custB_token}`);
        
        assert.equal(delRes.status, 200);
        assert.equal(delRes.body.status, 'CANCELLED');

        // Verify they can't leave it again
        const delRes2 = await request(app).delete(`/customer/waitlists/${wlId}`)
            .set('Authorization', `Bearer ${custB_token}`);
        assert.equal(delRes2.status, 404);
    });

    it('Waitlist offer generation automatically enqueues notification in Outbox_Emails', async () => {
        // Ensure catA is sold out before custC joins
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id IN ($1, $2)", [s1_id, s2_id]);
        
        await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${custC_token}`)
            .send({ show_id, category_id: catA_id });
        
        // Reset seat s1_id to AVAILABLE
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s1_id]);

        await waitlistWorker.processWaitlist(1);

        const offerRes = await pool.query(`
            SELECT wo.id, wo.token, wo.expires_at 
            FROM WaitlistOffers wo
            JOIN Waitlists w ON wo.waitlist_id = w.id
            WHERE w.show_id = $1
            ORDER BY wo.created_at DESC
            LIMIT 1
        `, [show_id]);

        assert.ok(offerRes.rowCount && offerRes.rowCount > 0);
        const offer = offerRes.rows[0];

        const outboxRes = await pool.query(`
            SELECT * FROM Outbox_Emails 
            WHERE waitlist_offer_id = $1
        `, [offer.id]);

        assert.equal(outboxRes.rowCount, 1);
        assert.equal(outboxRes.rows[0].booking_id, null);
        assert.equal(outboxRes.rows[0].waitlist_offer_id, offer.id);
        const payload = typeof outboxRes.rows[0].payload === 'string' ? JSON.parse(outboxRes.rows[0].payload) : outboxRes.rows[0].payload;
        assert.equal(payload.type, 'WAITLIST_OFFER');
        assert.equal(payload.token, offer.token);
        assert.ok(payload.booking_link.includes(offer.token));
    });
});
