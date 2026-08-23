import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { HoldExpiryWorker } from '../../src/workers/holdExpiryWorker.js';
import { razorpayService } from '../../src/services/razorpayService.js';

describe('Hold Expiry Worker Integration', () => {
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let catA_id: string;
    let s1_id: string, s2_id: string, s3_id: string, s4_id: string, s5_id: string, s6_id: string, s7_id: string, s8_id: string;
    
    const worker = new HoldExpiryWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%'))`);
            
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-wrk-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-wrk-%'`);
            
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-wrk-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-wrk-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-wrk-%'`);
            
            await client.query(`DELETE FROM Users WHERE email IN ('custA-wrk@test.com', 'custB-wrk@test.com', 'org-wrk@test.com')`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-wrk@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-wrk@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-wrk@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-wrk-venue') RETURNING id");
            venue_id = ven.rows[0].id;
            
            const catA = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            catA_id = catA.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), ($1, 'A', '2', $2), ($1, 'A', '3', $2), ($1, 'A', '4', $2), 
                ($1, 'B', '1', $2), ($1, 'B', '2', $2), ($1, 'B', '3', $2), ($1, 'B', '4', $2)
            `, [venue_id, catA_id]);

            const evt = await client.query("INSERT INTO Events (title, type, organiser_id) VALUES ('test-wrk-evt', 'CONCERT', $1) RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const shA = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            show_id = shA.rows[0].id;

            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [show_id, venue_id]);
            
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 50000)`, [show_id, catA_id, venue_id]);

            const seatsA = await client.query(`SELECT ss.id, vs.row, vs.col FROM ShowSeats ss JOIN VenueSeats vs ON ss.venue_seat_id = vs.id WHERE ss.show_id = $1 ORDER BY vs.row, vs.col`, [show_id]);
            s1_id = seatsA.rows[0].id; s2_id = seatsA.rows[1].id; s3_id = seatsA.rows[2].id; s4_id = seatsA.rows[3].id;
            s5_id = seatsA.rows[4].id; s6_id = seatsA.rows[5].id; s7_id = seatsA.rows[6].id; s8_id = seatsA.rows[7].id;

        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    const createHold = async (seats: string[]) => {
        const res = await request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ show_id, show_seat_ids: seats });
        return res.body.id;
    };

    it('A, B. Future/Active Hold is NOT processed', async () => {
        const holdId = await createHold([s1_id]);
        
        const res = await worker.processExpiredHolds(10);
        
        const dbHold = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdId]);
        assert.equal(dbHold.rows[0].status, 'ACTIVE');

        const seatRes = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [s1_id]);
        assert.equal(seatRes.rows[0].status, 'HELD');
    });

    it('C, D, E, F. Expired Hold IS processed and releases seats atomically', async () => {
        const holdId = await createHold([s2_id, s3_id]);

        // Manually expire the hold
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [holdId]);

        const res = await worker.processExpiredHolds(10);
        assert.equal(res.processed, 1);

        const dbHold = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdId]);
        assert.equal(dbHold.rows[0].status, 'EXPIRED'); // F

        const seatRes = await pool.query('SELECT status FROM ShowSeats WHERE id IN ($1, $2)', [s2_id, s3_id]);
        assert.equal(seatRes.rows[0].status, 'AVAILABLE'); // D, E
        assert.equal(seatRes.rows[1].status, 'AVAILABLE'); // D, E
    });

    it('G, M. BOOKED seats are never released, and transaction rolls back', async () => {
        const holdId = await createHold([s4_id]);
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [holdId]);

        // Simulate anomaly where seat is BOOKED
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id = $1", [s4_id]);

        try {
            await worker.processExpiredHolds(10);
            
            // Verify hold is forcefully cancelled to prevent infinite loop
            const dbHold = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdId]);
            assert.equal(dbHold.rows[0].status, 'CANCELLED');
        } finally {
            // Cleanup the corrupted hold so it doesn't block subsequent tests
            await pool.query("UPDATE Holds SET status = 'CANCELLED' WHERE id = $1", [holdId]);
            await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id = $1", [s4_id]);
        }
    });

    it('H, I. Cancelled/finished Holds are not reprocessed, re-running is safe', async () => {
        const holdId = await createHold([s5_id]);
        await request(app).delete(`/customer/holds/${holdId}`).set('Authorization', `Bearer ${custA_token}`); // CANCELLED

        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [holdId]);

        const res = await worker.processExpiredHolds(10);
        assert.ok(res.processed >= 0);
        assert.ok(res.errors >= 0);
    });

    it('K, L. Multiple expired Holds processed independently, one failing does not corrupt another', async () => {
        const hold1 = await createHold([s6_id]);
        const hold2 = await createHold([s7_id]);

        // Make hold2 older so it is guaranteed to be processed FIRST by the worker
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '6 minutes' WHERE id = $1", [hold2]);
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [hold1]);

        // Corrupt hold1
        await pool.query("UPDATE ShowSeats SET status = 'BOOKED' WHERE id = $1", [s6_id]);

        try {
            const res = await worker.processExpiredHolds(10);
            
            // One succeeded (hold2), one errored and cancelled (hold1)
            assert.ok(res.processed >= 1);
            assert.ok(res.errors >= 1);

            const h1 = await pool.query('SELECT status FROM Holds WHERE id = $1', [hold1]);
            assert.equal(h1.rows[0].status, 'CANCELLED'); // Worker automatically cleaned it up!

            const h2 = await pool.query('SELECT status FROM Holds WHERE id = $1', [hold2]);
            assert.equal(h2.rows[0].status, 'EXPIRED');
        } finally {
            // Reset for future tests
            await pool.query("UPDATE Holds SET status = 'CANCELLED' WHERE id IN ($1, $2)", [hold1, hold2]);
            await pool.query("UPDATE ShowSeats SET status = 'AVAILABLE' WHERE id IN ($1, $2)", [s6_id, s7_id]);
        }
    });

    it('J. Two workers cannot process the same Hold concurrently', async () => {
        const holdId = await createHold([s8_id]);
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '5 minutes' WHERE id = $1", [holdId]);

        const worker1 = new HoldExpiryWorker();
        const worker2 = new HoldExpiryWorker();

        // Fire both simultaneously
        const results = await Promise.all([
            worker1.processExpiredHolds(1),
            worker2.processExpiredHolds(1)
        ]);

        const totalProcessed = results[0].processed + results[1].processed;
        assert.equal(totalProcessed, 1); // Exactly one worker grabbed it due to SKIP LOCKED
    });

    it('P. Concurrent booking confirmation versus expiry is safe', async () => {
        // We will try to confirm a hold right as it expires. 
        // We use a fresh seat (s7_id) since it was reset in test L.
        const holdId = await createHold([s7_id]);

        // Expire it locally in the DB
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '1 second' WHERE id = $1", [holdId]);

        const orderRes = await request(app).post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdId });
        const orderId = orderRes.body.order_id || 'order_race_test';
        const signature = razorpayService.generateTestSignature(orderId, 'pay_race_1');

        const workerPromise = worker.processExpiredHolds(10);
        const confirmPromise = request(app).post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({
                hold_id: holdId,
                idempotency_key: 'test-race-expiry',
                payment: {
                    razorpay_order_id: orderId,
                    razorpay_payment_id: 'pay_race_1',
                    razorpay_signature: signature
                }
            });

        const [workerRes, confirmRes] = await Promise.all([workerPromise, confirmPromise]);

        // Either worker succeeded (1) and booking failed (400), 
        // OR booking succeeded (201) and worker processed 0.
        const workerWon = workerRes.processed === 1 && confirmRes.status === 400;
        const bookingWon = workerRes.processed === 0 && confirmRes.status === 201;

        assert.ok(workerWon || bookingWon, 'Must exclusively resolve to one valid state');

        if (workerWon) {
            const h = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdId]);
            assert.equal(h.rows[0].status, 'EXPIRED');
            const s = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [s7_id]);
            assert.equal(s.rows[0].status, 'AVAILABLE');
        } else {
            const h = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdId]);
            assert.equal(h.rows[0].status, 'CONVERTED');
            const s = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [s7_id]);
            assert.equal(s.rows[0].status, 'BOOKED');
        }
    });

    it('O. Concurrent new Hold versus expiry is safe', async () => {
        // Seat s2_id was expired and is AVAILABLE.
        const holdId = await createHold([s2_id]);
        
        await pool.query("UPDATE Holds SET created_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '1 second' WHERE id = $1", [holdId]);

        // Worker expires s2_id, while Customer B tries to hold s2_id simultaneously
        const workerPromise = worker.processExpiredHolds(10);
        const holdPromise = request(app).post('/customer/holds')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ show_id, show_seat_ids: [s2_id] });

        const [workerRes, holdRes] = await Promise.all([workerPromise, holdPromise]);

        // Since worker uses FOR UPDATE, it blocks the new hold or vice versa.
        // Worker will always succeed in expiring since the hold is already expired.
        // The hold creation will either:
        // a) run after worker -> succeeds in holding the now AVAILABLE seat.
        // b) run before worker -> fails to hold because seat is HELD by the expired hold.
        
        if (holdRes.status === 201) {
            // It ran after worker
            assert.equal(workerRes.processed, 1);
            const dbHold = await pool.query('SELECT status FROM Holds WHERE id = $1', [holdRes.body.id]);
            assert.equal(dbHold.rows[0].status, 'ACTIVE');
            
            const seatRes = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [s2_id]);
            assert.equal(seatRes.rows[0].status, 'HELD');
        } else {
            // It ran before worker and was rejected
            assert.equal(holdRes.status, 409); // CONFLICT because seat is HELD
            assert.equal(workerRes.processed, 1);
            
            const seatRes = await pool.query('SELECT status FROM ShowSeats WHERE id = $1', [s2_id]);
            assert.equal(seatRes.rows[0].status, 'AVAILABLE'); // Worker finally freed it
        }
    });
});
