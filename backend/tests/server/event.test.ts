import test, { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env.js';

describe('Event Management API', () => {
    let orgA_token: string;
    let orgB_token: string;
    let customer_token: string;
    let orgA_id: string;
    let orgB_id: string;
    
    let eventA_id: string;

    const cleanupEvents = async () => {
        const client = await pool.connect();
        try {
            await client.query(`DELETE FROM Events WHERE title LIKE 'test-event-%'`);
            await client.query(`DELETE FROM Users WHERE email IN ('orgA-events@test.com', 'orgB-events@test.com', 'cust-events@test.com')`);
        } catch (err) {
            console.error('Cleanup error', err);
        } finally {
            client.release();
        }
    };

    before(async () => {
        await cleanupEvents();
        const client = await pool.connect();
        try {
            // Create org A
            const orgA = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgA-events@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgA_id = orgA.rows[0].id;
            orgA_token = jwt.sign({ sub: orgA_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            // Create org B
            const orgB = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('orgB-events@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'ORGANISER')) RETURNING id");
            orgB_id = orgB.rows[0].id;
            orgB_token = jwt.sign({ sub: orgB_id, role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

            // Create customer
            const cust = await client.query("INSERT INTO Users (email, password_hash, role_id) VALUES ('cust-events@test.com', 'hash', (SELECT id FROM Roles WHERE name = 'CUSTOMER')) RETURNING id");
            customer_token = jwt.sign({ sub: cust.rows[0].id, role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '1h', algorithm: 'HS256' });

        } finally {
            client.release();
        }
    });

    after(async () => {
        await cleanupEvents();
    });

    it('A. Unauthenticated create -> 401', async () => {
        const res = await request(app).post('/organiser/events').send({ title: 'test-event-1', type: 'MOVIE' });
        assert.equal(res.status, 401);
    });

    it('B. CUSTOMER create -> 403', async () => {
        const res = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${customer_token}`)
            .send({ title: 'test-event-1', type: 'MOVIE' });
        assert.equal(res.status, 403);
    });

    it('F. Missing required field -> rejected', async () => {
        const res = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ title: 'test-event-1' }); // missing type
        assert.equal(res.status, 400);
    });

    it('E. Invalid event type -> rejected', async () => {
        const res = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ title: 'test-event-1', type: 'SPORT' });
        assert.equal(res.status, 400);
    });

    it('C, G. ORGANISER create MOVIE -> success, ownership assigned server-side', async () => {
        const res = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ title: 'test-event-movie', type: 'MOVIE', organiser_id: orgB_id }); // Try to inject org B
            
        assert.equal(res.status, 201);
        assert.equal(res.body.title, 'test-event-movie');
        assert.equal(res.body.type, 'MOVIE');
        assert.equal(res.body.organiser_id, orgA_id, 'Organiser identity must come from JWT, not body');
        eventA_id = res.body.id;
    });

    it('D. ORGANISER create CONCERT -> success', async () => {
        const res = await request(app).post('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ title: 'test-event-concert', type: 'CONCERT' });
        assert.equal(res.status, 201);
        assert.equal(res.body.type, 'CONCERT');
    });

    it('H. Organiser can retrieve own Event', async () => {
        const res = await request(app).get(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.id, eventA_id);
    });

    it('I. Organiser cannot retrieve another organisers Event -> 403', async () => {
        const res = await request(app).get(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(res.status, 403, 'Must reject unauthorized organiser with 403');
    });
    
    it('Organiser can list their own events', async () => {
        const res = await request(app).get('/organiser/events')
            .set('Authorization', `Bearer ${orgB_token}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.length, 0); // Org B has no events
        
        const resA = await request(app).get('/organiser/events')
            .set('Authorization', `Bearer ${orgA_token}`);
        assert.equal(resA.status, 200);
        assert.equal(resA.body.length, 2); // Org A has 2 events
    });

    it('J, L. Organiser can update own Event and type remains valid', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ type: 'CONCERT', title: 'test-event-movie-renamed' });
        assert.equal(res.status, 200);
        assert.equal(res.body.type, 'CONCERT');
        assert.equal(res.body.title, 'test-event-movie-renamed');
    });

    it('K. Organiser cannot update another organisers Event -> 403', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgB_token}`)
            .send({ type: 'MOVIE' });
        assert.equal(res.status, 403);
    });

    it('M, N. Arbitrary fields and SQL injection are safely ignored', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ title: "test-event-valid", malicious_column: "DROP TABLE Events" });
        assert.equal(res.status, 200);
        assert.equal(res.body.title, "test-event-valid");
    });

    it('O. Publishing without shows is correctly rejected by database consistency rules', async () => {
        const res = await request(app).put(`/organiser/events/${eventA_id}`)
            .set('Authorization', `Bearer ${orgA_token}`)
            .send({ status: 'PUBLISHED' });
        assert.equal(res.status, 400);
        assert.match(res.body.error, /Cannot publish event without associated shows/i);
    });
});
