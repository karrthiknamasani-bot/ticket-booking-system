import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, Server as HttpServer } from 'http';
import ioClient from 'socket.io-client';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';
import { initSocketServer, broadcastSeatUpdate } from '../../src/lib/socket.js';
import { HoldRepository } from '../../src/repositories/holdRepository.js';
import { BookingRepository } from '../../src/repositories/bookingRepository.js';
import { HoldExpiryWorker } from '../../src/workers/holdExpiryWorker.js';
import { WaitlistWorker } from '../../src/workers/waitlistWorker.js';

describe('Real-time WebSockets / Socket.io API', () => {
    let httpServer: HttpServer;
    let port: number;
    let custA_token: string, custB_token: string, org_token: string;
    let custA_id: string, custB_id: string, org_id: string;
    let event_id: string, venue_id: string, showA_id: string, showB_id: string;
    let cat_id: string, seatA_id: string, seatA2_id: string, seatB_id: string;

    const holdRepo = new HoldRepository();
    const bookingRepo = new BookingRepository();
    const expiryWorker = new HoldExpiryWorker();
    const waitlistWorker = new WaitlistWorker();

    const cleanup = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%')))`);
            await client.query(`DELETE FROM Waitlists WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%'))`);
            await client.query(`DELETE FROM Outbox_Emails WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%')))`);
            await client.query(`DELETE FROM BookingItems WHERE booking_id IN (SELECT id FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%')))`);
            await client.query(`DELETE FROM Bookings WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%'))`);
            await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%')))`);
            await client.query(`DELETE FROM Holds WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%'))`);
            await client.query(`DELETE FROM ShowPricing WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%'))`);
            await client.query(`DELETE FROM ShowSeats WHERE show_id IN (SELECT id FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%'))`);
            await client.query(`DELETE FROM Shows WHERE event_id IN (SELECT id FROM Events WHERE title LIKE 'test-ws-%')`);
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-ws-%'`);
            await client.query(`DELETE FROM VenueSeats WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-ws-%')`);
            await client.query(`DELETE FROM SeatCategories WHERE venue_id IN (SELECT id FROM Venues WHERE name LIKE 'test-ws-%')`);
            await client.query(`DELETE FROM Venues WHERE name LIKE 'test-ws-%'`);
            await client.query(`DELETE FROM Users WHERE email IN ('custA-ws@test.com', 'custB-ws@test.com', 'org-ws@test.com')`);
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
            // Users
            const custA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custA-ws@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custA_id = custA.rows[0].id;
            custA_token = jwt.sign({ sub: custA_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const custB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('custB-ws@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            custB_id = custB.rows[0].id;
            custB_token = jwt.sign({ sub: custB_id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            const org = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('org-ws@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            org_id = org.rows[0].id;
            org_token = jwt.sign({ sub: org_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            // Venue
            const ven = await client.query("INSERT INTO Venues (name) VALUES ('test-ws-venue') RETURNING id");
            venue_id = ven.rows[0].id;

            const cat = await client.query("INSERT INTO SeatCategories (venue_id, name) VALUES ($1, 'Standard') RETURNING id", [venue_id]);
            cat_id = cat.rows[0].id;

            await client.query(`
                INSERT INTO VenueSeats (venue_id, row, col, category_id) VALUES 
                ($1, 'A', '1', $2), 
                ($1, 'A', '2', $2)
            `, [venue_id, cat_id]);

            // Event & Shows
            const evt = await client.query("INSERT INTO Events (title, type, organiser_id, status) VALUES ('test-ws-event', 'MOVIE', $1, 'PUBLISHED') RETURNING id", [org_id]);
            event_id = evt.rows[0].id;

            const shA = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', NOW() + INTERVAL '9 days') RETURNING id", [event_id, venue_id]);
            showA_id = shA.rows[0].id;

            const shB = await client.query("INSERT INTO Shows (event_id, venue_id, start_time, end_time, booking_ends_at) VALUES ($1, $2, NOW() + INTERVAL '11 days', NOW() + INTERVAL '11 days 2 hours', NOW() + INTERVAL '10 days') RETURNING id", [event_id, venue_id]);
            showB_id = shB.rows[0].id;

            // Instantiate seats
            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [showA_id, venue_id]);
            await client.query(`INSERT INTO ShowSeats (show_id, venue_seat_id, venue_id, status) SELECT $1, id, venue_id, 'AVAILABLE' FROM VenueSeats WHERE venue_id = $2`, [showB_id, venue_id]);

            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 5000)`, [showA_id, cat_id, venue_id]);
            await client.query(`INSERT INTO ShowPricing (show_id, category_id, venue_id, price_minor) VALUES ($1, $2, $3, 5000)`, [showB_id, cat_id, venue_id]);

            const seatsA = await client.query("SELECT id FROM ShowSeats WHERE show_id = $1 ORDER BY id", [showA_id]);
            seatA_id = seatsA.rows[0].id;
            seatA2_id = seatsA.rows[1].id;

            const seatsB = await client.query("SELECT id FROM ShowSeats WHERE show_id = $1 ORDER BY id", [showB_id]);
            seatB_id = seatsB.rows[0].id;
        } finally {
            client.release();
        }

        // Start server on ephemeral port
        httpServer = createServer(app);
        initSocketServer(httpServer);
        await new Promise<void>((resolve) => {
            httpServer.listen(0, () => {
                const addr = httpServer.address();
                port = typeof addr === 'string' ? 0 : addr?.port || 0;
                resolve();
            });
        });
    });

    after(async () => {
        await cleanup();
        await new Promise<void>((resolve) => {
            httpServer.close(() => resolve());
        });
    });

    it('A. Connection requires valid token authentication', async () => {
        await new Promise<void>((resolve, reject) => {
            const socket = ioClient(`http://localhost:${port}`, {
                auth: { token: 'invalid' },
                transports: ['websocket']
            });

            socket.on('connect_error', (err: any) => {
                assert.ok(err.message.includes('Authentication error'));
                socket.close();
                resolve();
            });

            socket.on('connect', () => {
                socket.close();
                reject(new Error('Should have rejected invalid token'));
            });
        });
    });

    it('B. Connection succeeds with valid token', async () => {
        await new Promise<void>((resolve, reject) => {
            const socket = ioClient(`http://localhost:${port}`, {
                auth: { token: custA_token },
                transports: ['websocket']
            });

            socket.on('connect', () => {
                assert.ok(socket.connected);
                socket.close();
                resolve();
            });

            socket.on('connect_error', (err: any) => {
                socket.close();
                reject(err);
            });
        });
    });

    it('C. Room subscription and seat updates (HELD, AVAILABLE, BOOKED)', async () => {
        const socket = ioClient(`http://localhost:${port}`, {
            auth: { token: custA_token },
            transports: ['websocket']
        });

        await new Promise<void>((resolve) => {
            socket.on('connect', resolve);
        });

        // Subscribe to Show A room
        socket.emit('subscribe', showA_id);

        // Expect HELD event on hold creation
        const gotHeld = new Promise<void>((resolve) => {
            socket.on('seat_update', (data: any) => {
                if (data.show_seat_id === seatA_id && data.status === 'HELD') {
                    resolve();
                }
            });
        });

        // Trigger Hold
        const hold = await holdRepo.createHold(custA_id, showA_id, [seatA_id]);
        await gotHeld;

        // Expect AVAILABLE event on hold cancellation
        const gotAvailable = new Promise<void>((resolve) => {
            socket.on('seat_update', (data: any) => {
                if (data.show_seat_id === seatA_id && data.status === 'AVAILABLE') {
                    resolve();
                }
            });
        });

        await holdRepo.cancelHold(hold.id, custA_id);
        await gotAvailable;

        // Clean up socket listener
        socket.off('seat_update');

        // Create new hold to confirm booking
        const newHold = await holdRepo.createHold(custA_id, showA_id, [seatA_id]);

        const gotBooked = new Promise<void>((resolve) => {
            socket.on('seat_update', (data: any) => {
                if (data.show_seat_id === seatA_id && data.status === 'BOOKED') {
                    resolve();
                }
            });
        });

        await bookingRepo.confirmBooking(custA_id, newHold.id, 'ws-idem-confirm-1');
        await gotBooked;

        socket.close();
    });

    it('D. Cross-show isolation: updates on Show A are not received by Show B room', async () => {
        const socketA = ioClient(`http://localhost:${port}`, {
            auth: { token: custA_token },
            transports: ['websocket']
        });
        const socketB = ioClient(`http://localhost:${port}`, {
            auth: { token: custB_token },
            transports: ['websocket']
        });

        await Promise.all([
            new Promise<void>((resolve) => socketA.on('connect', resolve)),
            new Promise<void>((resolve) => socketB.on('connect', resolve))
        ]);

        socketA.emit('subscribe', showA_id);
        socketB.emit('subscribe', showB_id);

        let receivedOnB = false;
        socketB.on('seat_update', () => {
            receivedOnB = true;
        });

        const gotHeldA = new Promise<void>((resolve) => {
            socketA.on('seat_update', (data: any) => {
                if (data.show_seat_id === seatA2_id && data.status === 'HELD') {
                    resolve();
                }
            });
        });

        // Trigger seat change on Show A
        const hold = await holdRepo.createHold(custA_id, showA_id, [seatA2_id]);
        await gotHeldA;

        // Socket B should NOT receive any events since it's subscribed to Show B
        assert.equal(receivedOnB, false);

        socketA.close();
        socketB.close();
    });
});
