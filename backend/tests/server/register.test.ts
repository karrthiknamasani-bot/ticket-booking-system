import { describe, it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';

describe('Registration API', () => {
    
    before(async () => {
        await pool.query(`
            INSERT INTO Roles (id, name) VALUES 
            ('role_1', 'CUSTOMER'), 
            ('role_2', 'ORGANISER'), 
            ('role_3', 'ADMIN') 
            ON CONFLICT (id) DO NOTHING;
        `);
        await pool.query(`DELETE FROM users WHERE email LIKE 'test-api-%@example.com'`);
        await pool.query(`DELETE FROM users WHERE email LIKE '''; drop table users; --test-api-%'`);
    });

    after(async () => {
        await pool.query(`DELETE FROM users WHERE email LIKE 'test-api-%@example.com'`);
        await pool.query(`DELETE FROM users WHERE email LIKE '''; drop table users; --test-api-%'`);
        await pool.end();
    });

    it('1. CUSTOMER registration succeeds', async () => {
        const response = await request(app)
            .post('/auth/register')
            .send({
                email: 'test-api-customer@example.com',
                password: 'password123',
                role: 'CUSTOMER'
            });
        
        assert.equal(response.status, 201);
        assert.ok(response.body.user);
        assert.equal(response.body.user.email, 'test-api-customer@example.com');
        assert.equal(response.body.user.role, 'CUSTOMER');
        assert.equal(response.body.user.password_hash, undefined, '12. password_hash never appears in response');
        assert.equal(response.body.user.password, undefined, '13. Password never appears in response');
    });

    it('2. ORGANISER registration succeeds & 8. Email normalization works', async () => {
        const response = await request(app)
            .post('/auth/register')
            .send({
                email: ' TEST-API-ORGANISER@EXAMPLE.COM ',
                password: 'password123',
                role: 'ORGANISER'
            });
        
        assert.equal(response.status, 201);
        assert.ok(response.body.user);
        assert.equal(response.body.user.email, 'test-api-organiser@example.com');
        assert.equal(response.body.user.role, 'ORGANISER');
    });

    it('3. ADMIN registration rejected', async () => {
        const response = await request(app)
            .post('/auth/register')
            .send({
                email: 'test-api-admin@example.com',
                password: 'password123',
                role: 'ADMIN'
            });
        
        assert.equal(response.status, 403);
        assert.equal(response.body.error, 'Registration of ADMIN role is forbidden');
    });

    it('4. Missing email rejected', async () => {
        const response = await request(app).post('/auth/register').send({ password: 'pwd', role: 'CUSTOMER' });
        assert.equal(response.status, 400);
    });

    it('5. Missing password rejected', async () => {
        const response = await request(app).post('/auth/register').send({ email: 'test-api-nopwd@example.com', role: 'CUSTOMER' });
        assert.equal(response.status, 400);
    });

    it('6. Missing role rejected', async () => {
        const response = await request(app).post('/auth/register').send({ email: 'test-api-norole@example.com', password: 'pwd' });
        assert.equal(response.status, 400);
    });

    it('7. Invalid role rejected', async () => {
        const response = await request(app).post('/auth/register').send({ email: 'test-api-badrole@example.com', password: 'pwd', role: 'SUPERUSER' });
        assert.equal(response.status, 400);
    });

    it('9. Duplicate normalized email rejected', async () => {
        const response = await request(app)
            .post('/auth/register')
            .send({
                email: 'test-api-customer@example.com', // Already registered in test 1
                password: 'password123',
                role: 'CUSTOMER'
            });
        
        assert.equal(response.status, 409);
        assert.equal(response.body.error, 'Email already registered');
    });

    it('10, 11, 14, 15, 16. Security constraints handled appropriately', async () => {
        // 14. SQL injection safely handled
        const responseInj = await request(app)
            .post('/auth/register')
            .send({
                email: "'; DROP TABLE users; --test-api-inj@example.com",
                password: 'password123',
                role: 'CUSTOMER',
                id: 'should-be-ignored', // 15. Arbitrary fields
                password_hash: 'should-be-ignored' // 15
            });
        assert.equal(responseInj.status, 201); // Works safely by inserting literal string
        
        // Let's verify DB state to prove 10, 11, 15
        const dbRes = await pool.query("SELECT * FROM users WHERE email = $1", ["'; drop table users; --test-api-inj@example.com"]);
        const dbUser = dbRes.rows[0];
        assert.ok(dbUser, 'User should be found with the literal string');
        assert.notEqual(dbUser.id, 'should-be-ignored', 'Arbitrary ID must not be stored');
        assert.notEqual(dbUser.password_hash, 'should-be-ignored', 'Arbitrary hash must not be stored');
        assert.notEqual(dbUser.password_hash, 'password123', '11. Plaintext password is never stored');
        assert.ok(dbUser.password_hash.startsWith('$2b$'), '10. Password is hashed');
        
        // 16. DB Errors handled safely without leaking internals
        // The injection was just stored safely. Now let's try dropping the table as a role id, which causes 400
        const badRoleRes = await request(app).post('/auth/register').send({
            email: 'test-api-err@example.com',
            password: 'pwd',
            role: "'; DROP TABLE users; --"
        });
        assert.equal(badRoleRes.status, 400);
        assert.equal(badRoleRes.body.error, 'Invalid role specified'); // Controlled message
    });
});
