import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';

describe('CineTicket F9.1: Auth & Poster Serving Test Suite', () => {
    const testCustomerEmail = 'f91-customer@cineticket.test';
    const testAdminEmail = 'f91-admin-user@cineticket.test';

    before(async () => {
        // Clean up test data
        await pool.query("DELETE FROM Users WHERE email IN ($1, $2)", [testCustomerEmail, testAdminEmail]);

        const rolesRes = await pool.query('SELECT id, name FROM Roles');
        const adminRoleId = rolesRes.rows.find(r => r.name === 'ADMIN')!.id;
        const customerRoleId = rolesRes.rows.find(r => r.name === 'CUSTOMER')!.id;

        // Seed an admin user
        await pool.query(`
            INSERT INTO Users (id, email, password_hash, role_id, created_at, updated_at)
            VALUES (gen_random_uuid(), $1, 'hashed', $2, NOW(), NOW())
        `, [testAdminEmail, adminRoleId]);

        // Register customer via API
        await request(app)
            .post('/auth/register')
            .send({
                email: testCustomerEmail,
                password: 'Password123!',
                role: 'CUSTOMER'
            });
    });

    after(async () => {
        await pool.query("DELETE FROM Users WHERE email IN ($1, $2)", [testCustomerEmail, testAdminEmail]);
    });

    it('1. Customer can log in with email and password', async () => {
        const res = await request(app)
            .post('/auth/login')
            .send({
                email: testCustomerEmail,
                password: 'Password123!'
            });
        assert.equal(res.status, 200);
        assert.ok(res.body.token);
        assert.equal(res.body.user.email, testCustomerEmail);
        assert.equal(res.body.user.role, 'CUSTOMER');
    });

    it('2. Invalid login credentials return 401 Unauthorized', async () => {
        const res = await request(app)
            .post('/auth/login')
            .send({
                email: testCustomerEmail,
                password: 'WrongPassword'
            });
        assert.equal(res.status, 401);
    });

    it('3. Poster Serving: Static asset endpoint serves images from uploads directory', async () => {
        const res = await request(app)
            .get('/uploads/posters/b31826e5-dd0d-44ac-b918-a3436024f1d9.webp');
        assert.equal(res.status, 200);
        assert.match(res.headers['content-type'], /image/i);
    });
});

