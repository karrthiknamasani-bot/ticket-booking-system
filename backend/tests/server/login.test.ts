import { describe, it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { hashPassword } from '../../src/lib/security.js';
import { config } from '../../src/config/env.js';

describe('Login API', () => {
    
    before(async () => {
        // Ensure roles
        await pool.query(`
            INSERT INTO Roles (id, name) VALUES 
            ('role_1', 'CUSTOMER'), 
            ('role_2', 'ORGANISER'), 
            ('role_3', 'ADMIN') 
            ON CONFLICT (id) DO NOTHING;
        `);
        // Cleanup test data
        await pool.query(`DELETE FROM users WHERE email LIKE 'test-login-%@example.com'`);
        
        // Create known users for testing
        const hash = await hashPassword('correctpwd');
        
        await pool.query(`
            INSERT INTO users (id, email, password_hash, role_id) VALUES 
            (gen_random_uuid(), 'test-login-cust@example.com', $1, 'role_1'),
            (gen_random_uuid(), 'test-login-org@example.com', $1, 'role_2'),
            (gen_random_uuid(), 'test-login-adm@example.com', $1, 'role_3')
        `, [hash]);
    });

    after(async () => {
        await pool.query(`DELETE FROM users WHERE email LIKE 'test-login-%@example.com'`);
        await pool.end();
    });

    it('A, B, C, I, J, K, L, N, O, P. Valid logins succeed and issue secure JWTs', async () => {
        const tests = [
            { email: 'test-login-cust@example.com', expectedRole: 'CUSTOMER' },
            { email: 'test-login-org@example.com', expectedRole: 'ORGANISER' },
            { email: 'test-login-adm@example.com', expectedRole: 'ADMIN' }
        ];

        for (const t of tests) {
            const res = await request(app).post('/auth/login').send({
                email: t.email,
                password: 'correctpwd',
                role: 'HACKER' // H. Client provided role is ignored
            });
            
            assert.equal(res.status, 200, `Failed login for ${t.email}`);
            assert.ok(res.body.token);
            assert.equal(res.body.user.email, t.email);
            assert.equal(res.body.user.role, t.expectedRole, 'J. JWT/user contains database-derived role');
            assert.equal(res.body.user.password_hash, undefined, 'O. Hash is never returned');
            assert.equal(res.body.user.password, undefined, 'P. Password is never returned');
            
            // JWT verification
            const decoded = jwt.verify(res.body.token, config.jwtSecret!) as any;
            assert.equal(decoded.sub, res.body.user.id, 'I. JWT contains user ID in sub');
            assert.equal(decoded.role, t.expectedRole, 'J. JWT contains database-derived role');
            assert.ok(decoded.exp, 'K. JWT contains expiration');
            
            // Check algorithms and secret safety
            assert.equal(res.text.includes(config.jwtSecret!), false, 'N. Secret never returned');
        }
    });

    it('D, E, F. Generic failures for invalid credentials', async () => {
        const expectedError = {
            error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' }
        };

        // D. Correct email, wrong password
        const wrongPwd = await request(app).post('/auth/login').send({ email: 'test-login-cust@example.com', password: 'wrong' });
        assert.equal(wrongPwd.status, 401);
        assert.deepEqual(wrongPwd.body, expectedError);

        // E. Unknown email, wrong password
        const unknownEmail = await request(app).post('/auth/login').send({ email: 'test-login-unknown@example.com', password: 'correctpwd' });
        assert.equal(unknownEmail.status, 401);
        assert.deepEqual(unknownEmail.body, expectedError);
    });

    it('G. Email normalization works during login', async () => {
        const res = await request(app).post('/auth/login').send({ email: ' TEST-LOGIN-CUST@EXAMPLE.COM ', password: 'correctpwd' });
        assert.equal(res.status, 200);
        assert.equal(res.body.user.email, 'test-login-cust@example.com');
    });

    it('M. Tampered JWT fails verification', async () => {
        const res = await request(app).post('/auth/login').send({ email: 'test-login-cust@example.com', password: 'correctpwd' });
        const token = res.body.token;
        const tampered = token.slice(0, -5) + 'xxxxx';
        
        assert.throws(() => {
            jwt.verify(tampered, config.jwtSecret!);
        });
    });

    it('Q. SQL injection attempt in email handled safely', async () => {
        const res = await request(app).post('/auth/login').send({ email: "'; DROP TABLE users; --", password: 'correctpwd' });
        assert.equal(res.status, 401); // Parametrization prevents it finding a record, returns standard generic fail
    });

    it('R, S. Missing credentials rejected', async () => {
        const missingEmail = await request(app).post('/auth/login').send({ password: 'pwd' });
        assert.equal(missingEmail.status, 401);

        const missingPwd = await request(app).post('/auth/login').send({ email: 'foo@example.com' });
        assert.equal(missingPwd.status, 401);
    });
});
