import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { razorpayService } from '../../src/services/razorpayService.js';

describe('Razorpay Test Payment & Order Integration API (Task F5-R)', () => {
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, show_id: string;
    let cat_vip_id: string, cat_std_id: string;
    let seat1_id: string, seat2_id: string, seat3_id: string;
    let holdA_id: string, holdExpired_id: string;

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%')))`);
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%'))`);
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-rzp-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-rzp-%'`);
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-rzp-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-rzp-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-rzp-%'`);
            await client.query(`DELETE FROM Users WHERE email IN ('custA-rzp@test.com', 'custB-rzp@test.com', 'org-rzp@test.com')`);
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
            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-rzp@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-rzp@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-rzp@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-rzp-venue') RETURNING id");
            venue_id = ven.rows[0].id;

            const cat1 = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'VIP') RETURNING id", [venue_id]);
            cat_vip_id = cat1.rows[0].id;

            const cat2 = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            cat_std_id = cat2.rows[0].id;

            const vs1 = await client.query("INSERT INTO VenueSeats (venue_id, category_id, row, col) VALUES ($1, $2, 'A', '1') RETURNING id", [venue_id, cat_vip_id]);
            const vs2 = await client.query("INSERT INTO VenueSeats (venue_id, category_id, row, col) VALUES ($1, $2, 'A', '2') RETURNING id", [venue_id, cat_vip_id]);
            const vs3 = await client.query("INSERT INTO VenueSeats (venue_id, category_id, row, col) VALUES ($1, $2, 'B', '1') RETURNING id", [venue_id, cat_std_id]);

            const ev = await client.query("INSERT INTO Events (organiser_id, title, type, status) VALUES ($1, 'test-rzp-movie', 'MOVIE', 'PUBLISHED') RETURNING id", [org_id]);
            event_id = ev.rows[0].id;

            const sh = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 2 hours', NOW() + INTERVAL '2 days') RETURNING id", [event_id, venue_id]);
            show_id = sh.rows[0].id;

            await client.query("INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 50000)", [show_id, cat_vip_id, venue_id]);
            await client.query("INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 30000)", [show_id, cat_std_id, venue_id]);

            const ss1 = await client.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'AVAILABLE') RETURNING id", [show_id, vs1.rows[0].id, venue_id]);
            seat1_id = ss1.rows[0].id;

            const ss2 = await client.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'AVAILABLE') RETURNING id", [show_id, vs2.rows[0].id, venue_id]);
            seat2_id = ss2.rows[0].id;

            const ss3 = await client.query("INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) VALUES ($1, $2, $3, 'AVAILABLE') RETURNING id", [show_id, vs3.rows[0].id, venue_id]);
            seat3_id = ss3.rows[0].id;

            // Active hold for custA: seat1 (VIP 50000) + seat3 (Standard 30000) = 80000 paise
            const hA = await client.query("INSERT INTO Holds (customer_id, show_id, expires_at, status) VALUES ($1, $2, NOW() + INTERVAL '10 minutes', 'ACTIVE') RETURNING id", [custA_id, show_id]);
            holdA_id = hA.rows[0].id;
            await client.query("INSERT INTO HoldSeats (hold_id, show_seat_id) VALUES ($1, $2), ($1, $3)", [holdA_id, seat1_id, seat3_id]);
            await client.query("UPDATE ShowSeats SET status = 'HELD' WHERE id IN ($1, $2)", [seat1_id, seat3_id]);

            // Expired hold
            const hExp = await client.query("INSERT INTO Holds (customer_id, show_id, expires_at, created_at, status) VALUES ($1, $2, NOW() - INTERVAL '5 minutes', NOW() - INTERVAL '15 minutes', 'ACTIVE') RETURNING id", [custA_id, show_id]);
            holdExpired_id = hExp.rows[0].id;
        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanup();
    });

    it('1. Creates a Razorpay order with authoritative amount', async () => {
        const res = await request(app)
            .post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdA_id });

        assert.equal(res.status, 201);
        assert.ok(res.body.order_id);
        assert.equal(res.body.amount, 80000); // ₹500 + ₹300 = ₹800 (80000 paise)
        assert.equal(res.body.currency, 'INR');
        assert.equal(res.body.key_id, config.razorpayKeyId);
        assert.equal(res.body.hold_id, holdA_id);
    });

    it('2. Rejects order creation for another customer hold with 404', async () => {
        const res = await request(app)
            .post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${custB_token}`)
            .send({ hold_id: holdA_id });

        assert.equal(res.status, 404);
    });

    it('3. Rejects order creation for expired hold with 400', async () => {
        const res = await request(app)
            .post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: holdExpired_id });

        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('expired'));
    });

    it('4. Rejects order creation for invalid hold_id format with 400', async () => {
        const res = await request(app)
            .post('/customer/payments/create-order')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({ hold_id: 'invalid-uuid' });

        assert.equal(res.status, 400);
    });

    it('5. Confirms booking with valid Razorpay payment signature', async () => {
        const orderId = 'order_test_12345';
        const paymentId = 'pay_test_67890';
        const validSignature = razorpayService.generateTestSignature(orderId, paymentId);

        const res = await request(app)
            .post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({
                hold_id: holdA_id,
                idempotency_key: 'idem-rzp-valid-1',
                payment: {
                    razorpay_order_id: orderId,
                    razorpay_payment_id: paymentId,
                    razorpay_signature: validSignature,
                },
            });

        assert.equal(res.status, 201);
        assert.equal(res.body.booking.status, 'CONFIRMED');
        assert.equal(res.body.items.length, 2);
        assert.ok(res.body.booking.booking_reference.startsWith('BKG-'));
    });

    it('6. Rejects booking confirmation with tampered/invalid signature with 400', async () => {
        // Create new hold for test
        const client = await pool.connect();
        let hold2_id: string;
        try {
            const h = await client.query("INSERT INTO Holds (customer_id, show_id, expires_at, status) VALUES ($1, $2, NOW() + INTERVAL '10 minutes', 'ACTIVE') RETURNING id", [custA_id, show_id]);
            hold2_id = h.rows[0].id;
            await client.query("INSERT INTO HoldSeats (hold_id, show_seat_id) VALUES ($1, $2)", [hold2_id, seat2_id]);
            await client.query("UPDATE ShowSeats SET status = 'HELD' WHERE id = $1", [seat2_id]);
        } finally {
            client.release();
        }

        const res = await request(app)
            .post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({
                hold_id: hold2_id,
                idempotency_key: 'idem-rzp-tampered',
                payment: {
                    razorpay_order_id: 'order_test_12345',
                    razorpay_payment_id: 'pay_test_67890',
                    razorpay_signature: 'tampered_fake_signature_abc123',
                },
            });

        assert.equal(res.status, 400);
        assert.equal(res.body.error, 'Invalid payment signature');
    });

    it('7. Rejects incomplete payment payload with 400', async () => {
        const res = await request(app)
            .post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({
                hold_id: holdA_id,
                idempotency_key: 'idem-rzp-incomplete',
                payment: {
                    razorpay_order_id: 'order_123',
                    razorpay_payment_id: '',
                    razorpay_signature: 'sig',
                },
            });

        assert.equal(res.status, 400);
        assert.equal(res.body.error, 'Invalid payment signature payload');
    });

    it('8. Idempotency guarantees repeated verification returns same booking without duplicates', async () => {
        const orderId = 'order_test_12345';
        const paymentId = 'pay_test_67890';
        const validSignature = razorpayService.generateTestSignature(orderId, paymentId);

        const res = await request(app)
            .post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({
                hold_id: holdA_id,
                idempotency_key: 'idem-rzp-valid-1',
                payment: {
                    razorpay_order_id: orderId,
                    razorpay_payment_id: paymentId,
                    razorpay_signature: validSignature,
                },
            });

        assert.equal(res.status, 201);
        assert.equal(res.body.booking.status, 'CONFIRMED');
        assert.equal(res.body.booking.idempotency_key, 'idem-rzp-valid-1');
    });

    it('9. Cannot confirm booking for already converted hold with different idempotency key', async () => {
        const orderId = 'order_test_8888';
        const paymentId = 'pay_test_8888';
        const validSignature = razorpayService.generateTestSignature(orderId, paymentId);

        const res = await request(app)
            .post('/customer/bookings')
            .set('Authorization', `Bearer ${custA_token}`)
            .send({
                hold_id: holdA_id,
                idempotency_key: 'idem-rzp-different-key',
                payment: {
                    razorpay_order_id: orderId,
                    razorpay_payment_id: paymentId,
                    razorpay_signature: validSignature,
                },
            });

        assert.equal(res.status, 400);
        assert.ok(res.body.error.includes('CONVERTED') || res.body.error.includes('Cannot confirm'));
    });

    it('10. Requires authentication to access payment routes', async () => {
        const res = await request(app)
            .post('/customer/payments/create-order')
            .send({ hold_id: holdA_id });

        assert.equal(res.status, 401);
    });
});
