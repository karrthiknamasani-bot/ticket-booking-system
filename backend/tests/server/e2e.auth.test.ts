import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { hashPassword } from '../../src/lib/security.js';

describe('E2E Authentication & Authorization Flow', () => {

    before(async () => {
        // Ensure roles exist
        await pool.query(`
            INSERT INTO Roles (id, name) VALUES 
            ('role_1', 'CUSTOMER'), 
            ('role_2', 'ORGANISER'), 
            ('role_3', 'ADMIN') 
            ON CONFLICT (id) DO NOTHING;
        `);
        // Cleanup prior runs if any
        await pool.query(`DELETE FROM users WHERE email LIKE 'e2e-%@example.com'`);

        // Insert ADMIN manually (since registration is blocked)
        const hash = await hashPassword('admin123');
        await pool.query(`
            INSERT INTO users (id, email, password_hash, role_id) VALUES 
            (gen_random_uuid(), 'e2e-admin@example.com', $1, (SELECT id FROM roles WHERE name = 'ADMIN'))
        `, [hash]);
    });

    after(async () => {
        // Safe cleanup of temporary test data
        await pool.query(`DELETE FROM users WHERE email LIKE 'e2e-%@example.com'`);
        await pool.end();
    });

    it('1. Full CUSTOMER E2E Flow with tampering checks', async () => {
        // Registration
        const regRes = await request(app).post('/auth/register').send({
            email: 'e2e-customer@example.com',
            password: 'password123',
            role: 'CUSTOMER'
        });
        assert.equal(regRes.status, 201);
        
        // Login (testing E2E email normalization)
        const loginRes = await request(app).post('/auth/login').send({
            email: ' E2E-CUSTOMER@EXAMPLE.COM ',
            password: 'password123'
        });
        assert.equal(loginRes.status, 200);
        assert.ok(loginRes.body.token);
        assert.equal(loginRes.body.user.role, 'CUSTOMER');

        const token = loginRes.body.token;

        // Middleware RBAC matrix
        const t1 = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + token);
        assert.equal(t1.status, 200);
        assert.equal(t1.body.user.role, 'CUSTOMER');
        
        const t2 = await request(app).get('/test/customer').set('Authorization', 'Bearer ' + token);
        assert.equal(t2.status, 200);

        const t3 = await request(app).get('/test/organiser').set('Authorization', 'Bearer ' + token);
        assert.equal(t3.status, 403);

        const t4 = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + token);
        assert.equal(t4.status, 403);

        // JWT Tampering (payload modification invalidates signature)
        const [header, payloadBase64, signature] = token.split('.');
        const payload = JSON.parse(Buffer.from(payloadBase64, 'base64').toString());
        
        payload.role = 'ADMIN'; // Tamper role
        const tamperedRolePayload = Buffer.from(JSON.stringify(payload)).toString('base64').replace(/=/g, '');
        const tamperedRoleToken = header + '.' + tamperedRolePayload + '.' + signature;
        
        const trRes = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + tamperedRoleToken);
        assert.equal(trRes.status, 401);

        payload.role = 'CUSTOMER';
        payload.sub = 'hacker-id'; // Tamper subject
        const tamperedSubPayload = Buffer.from(JSON.stringify(payload)).toString('base64').replace(/=/g, '');
        const tamperedSubToken = header + '.' + tamperedSubPayload + '.' + signature;

        const tsRes = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + tamperedSubToken);
        assert.equal(tsRes.status, 401);
    });

    it('2. Full ORGANISER E2E Flow', async () => {
        await request(app).post('/auth/register').send({
            email: 'e2e-org@example.com', password: 'password123', role: 'ORGANISER'
        });

        const loginRes = await request(app).post('/auth/login').send({
            email: 'e2e-org@example.com', password: 'password123'
        });
        const token = loginRes.body.token;

        // RBAC Matrix
        const t1 = await request(app).get('/test/organiser').set('Authorization', 'Bearer ' + token);
        assert.equal(t1.status, 200);
        assert.equal(t1.body.user.role, 'ORGANISER');

        const t2 = await request(app).get('/test/customer').set('Authorization', 'Bearer ' + token);
        assert.equal(t2.status, 403);

        const t3 = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + token);
        assert.equal(t3.status, 403);
    });

    it('3. Full ADMIN E2E Flow', async () => {
        // Admin already seeded in DB
        const loginRes = await request(app).post('/auth/login').send({
            email: 'e2e-admin@example.com', password: 'admin123'
        });
        assert.equal(loginRes.status, 200);
        assert.equal(loginRes.body.user.role, 'ADMIN');

        const token = loginRes.body.token;

        // RBAC Matrix
        const t1 = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + token);
        assert.equal(t1.status, 200);
        assert.equal(t1.body.user.role, 'ADMIN');

        const t2 = await request(app).get('/test/customer').set('Authorization', 'Bearer ' + token);
        assert.equal(t2.status, 403);

        const t3 = await request(app).get('/test/organiser').set('Authorization', 'Bearer ' + token);
        assert.equal(t3.status, 403);
    });
});
