import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { WaitlistWorker } from '../../src/workers/waitlistWorker.js';
import { HoldExpiryWorker } from '../../src/workers/holdExpiryWorker.js';

describe('Waitlist Single Active Offer Invariant & Concurrency Suite', () => {
    const waitlistWorker = new WaitlistWorker();
    const expiryWorker = new HoldExpiryWorker();

    let cust1_token: string;
    let cust2_token: string;
    let cust3_token: string;
    let cust1_id: string;
    let cust2_id: string;
    let cust3_id: string;

    let venue_id: string;
    let event_id: string;
    let show_id: string;
    let category_id: string;
    let seat1_id: string;
    let seat2_id: string;

    before(async () => {
        const email1 = `cust1-double-offer-${Date.now()}@test.com`;
        const email2 = `cust2-double-offer-${Date.now()}@test.com`;
        const email3 = `cust3-double-offer-${Date.now()}@test.com`;

        const r1 = await pool.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id", [email1]);
        cust1_id = r1.rows[0].id;
        cust1_token = jwt.sign({ sub: cust1_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

        const r2 = await pool.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id", [email2]);
        cust2_id = r2.rows[0].id;
        cust2_token = jwt.sign({ sub: cust2_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

        const r3 = await pool.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id", [email3]);
        cust3_id = r3.rows[0].id;
        cust3_token = jwt.sign({ sub: cust3_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

        const vRes = await pool.query("INSERT INTO Venues (name) VALUES ('Double Offer Venue') RETURNING id");
        venue_id = vRes.rows[0].id;

        const catRes = await pool.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'DoubleOfferVIP') RETURNING id", [venue_id]);
        category_id = catRes.rows[0].id;

        const vs1 = await pool.query("INSERT INTO VenueSeats (venue_id, category_id, row, col) VALUES ($1, $2, 'A', '1') RETURNING id", [venue_id, category_id]);
        const vs2 = await pool.query("INSERT INTO VenueSeats (venue_id, category_id, row, col) VALUES ($1, $2, 'A', '2') RETURNING id", [venue_id, category_id]);

        const rOrg = await pool.query("INSERT INTO Users (email, password_hash, role_id) VALUES ($1, 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id", [`org-double-offer-${Date.now()}@test.com`]);
        const org_id = rOrg.rows[0].id;

        const eRes = await pool.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('Double Offer Test Event', 'MOVIE', $1, 'PUBLISHED') RETURNING id", [org_id]);
        event_id = eRes.rows[0].id;

        const sRes = await pool.query(`
            INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at, status)
            VALUES ($1, $2, NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 2 hours', NOW() + INTERVAL '1 day', 'SCHEDULED')
            RETURNING id
        `, [event_id, venue_id]);
        show_id = sRes.rows[0].id;

        await pool.query("INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 20000)", [show_id, category_id, venue_id]);

        const ss1 = await pool.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'BOOKED') RETURNING id", [show_id, vs1.rows[0].id, venue_id]);
        const ss2 = await pool.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'BOOKED') RETURNING id", [show_id, vs2.rows[0].id, venue_id]);
        seat1_id = ss1.rows[0].id;
        seat2_id = ss2.rows[0].id;
    });

    after(async () => {
        await pool.query("DELETE FROM Outbox_Emails WHERE waitlist_offer_id IN (SELECT id FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id = $1))", [show_id]);
        await pool.query("DELETE FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id = $1)", [show_id]);
        await pool.query("DELETE FROM Waitlists WHERE show_id = $1", [show_id]);
        await pool.query("DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id = $1)", [show_id]);
        await pool.query("DELETE FROM Holds WHERE show_id = $1", [show_id]);
        await pool.query("DELETE FROM ShowPricing WHERE show_id = $1", [show_id]);
        await pool.query("DELETE FROM ShowSeats WHERE show_id = $1", [show_id]);
        await pool.query("DELETE FROM Shows WHERE id = $1", [show_id]);
        await pool.query("DELETE FROM Events WHERE id = $1", [event_id]);
        await pool.query("DELETE FROM VenueSeats WHERE venue_id = $1", [venue_id]);
        await pool.query("DELETE FROM SeatCategories WHERE venue_id = $1", [venue_id]);
        await pool.query("DELETE FROM Venues WHERE id = $1", [venue_id]);
        await pool.query("DELETE FROM Users WHERE id IN ($1, $2, $3)", [cust1_id, cust2_id, cust3_id]);
    });

    it('Strict FIFO single offer: when 2 seats are available, Customer 1 gets offer, Customer 2 remains waiting', async () => {
        const wl1 = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${cust1_token}`)
            .send({ show_id, category_id, quantity: 1 });
        assert.equal(wl1.status, 201);
        assert.equal(wl1.body.queue_position, 1);

        const wl2 = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${cust2_token}`)
            .send({ show_id, category_id, quantity: 1 });
        assert.equal(wl2.status, 201);
        assert.equal(wl2.body.queue_position, 2);

        const wl3 = await request(app).post('/customer/waitlists')
            .set('Authorization', `Bearer ${cust3_token}`)
            .send({ show_id, category_id, quantity: 1 });
        assert.equal(wl3.status, 201);
        assert.equal(wl3.body.queue_position, 3);

        // Both seats (seat1 and seat2) become available
        await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id IN ($1, $2)", [seat1_id, seat2_id]);

        // Run waitlist worker with batchSize = 10
        const runRes = await waitlistWorker.processWaitlist(10);
        // Exactly 1 waitlist entry is fulfilled because of single active offer rule
        assert.equal(runRes.processed, 1);

        // Customer 1 has 1 active offer
        const offers1 = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${cust1_token}`);
        assert.equal(offers1.body.length, 1);
        assert.equal(offers1.body[0].status, 'PENDING');
        const hold1_id = offers1.body[0].hold_id;

        // Customer 2 has 0 offers (DOUBLE OFFER BUG PREVENTED)
        const offers2 = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${cust2_token}`);
        assert.equal(offers2.body.length, 0);

        // Customer 3 has 0 offers
        const offers3 = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${cust3_token}`);
        assert.equal(offers3.body.length, 0);

        // Concurrent worker runs also respect single active offer invariant
        const workerA = new WaitlistWorker();
        const workerB = new WaitlistWorker();
        const [cA, cB] = await Promise.all([
            workerA.processWaitlist(5),
            workerB.processWaitlist(5)
        ]);
        assert.equal(cA.processed + cB.processed, 0);

        // Customer 1's offer expires
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [hold1_id]);
        const expRes = await expiryWorker.processExpiredHolds(10);
        assert.ok(expRes.processed >= 1);

        // Process waitlist worker again
        const runRes2 = await waitlistWorker.processWaitlist(10);
        assert.equal(runRes2.processed, 1);

        // Now Customer 2 receives the offer
        const offers2After = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${cust2_token}`);
        assert.equal(offers2After.body.length, 1);
        assert.equal(offers2After.body[0].status, 'PENDING');

        // Customer 3 is still waiting (0 offers)
        const offers3After = await request(app).get('/customer/waitlist-offers').set('Authorization', `Bearer ${cust3_token}`);
        assert.equal(offers3After.body.length, 0);
    });
});
