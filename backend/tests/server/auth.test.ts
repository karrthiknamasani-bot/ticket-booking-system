import { describe, it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../../src/db/pool.js';
import { hashPassword, verifyPassword } from '../../src/lib/security.js';
import { createUser, findByEmail, findById, normalizeEmail, toSafeUser, UserCreationError } from '../../src/repositories/userRepository.js';
import pg from 'pg';

describe('Authentication & Security Foundation', () => {
    let client: pg.PoolClient;

    before(async () => {
        client = await pool.connect();
    });

    after(async () => {
        client.release();
        await pool.end();
    });

    it('E, F, G, H. Password hashing is secure and verification works', async () => {
        const password = 'mySuperSecretPassword123!';
        const hash1 = await hashPassword(password);
        const hash2 = await hashPassword(password);

        assert.ok(hash1.startsWith('$2b$'));
        assert.notEqual(hash1, password, 'Password should not be plaintext');
        assert.notEqual(hash1, hash2, 'Different hashes should be generated for the same password (salting works)');

        const isMatch = await verifyPassword(password, hash1);
        assert.equal(isMatch, true, 'Correct password should verify');

        const isWrongMatch = await verifyPassword('wrongpassword', hash1);
        assert.equal(isWrongMatch, false, 'Wrong password should fail verification');
    });

    it('I. Safe user representation hides password_hash', () => {
        const user = {
            id: '123',
            email: 'test@test.com',
            password_hash: 'secret',
            role_id: '456',
            created_at: new Date(),
            updated_at: new Date()
        };
        const safeUser = toSafeUser(user as any, 'CUSTOMER');
        assert.equal((safeUser as any).password_hash, undefined, 'password_hash must be excluded');
        assert.equal(safeUser.email, 'test@test.com');
    });

    it('A, B, C, D, J, K, L, M. Repository operations behave correctly inside a transaction', async () => {
        await client.query('BEGIN');
        
        try {
            await client.query(`
                INSERT INTO Roles (id, name) VALUES 
                ('role_1', 'CUSTOMER'), 
                ('role_2', 'ORGANISER'), 
                ('role_3', 'ADMIN') 
                ON CONFLICT (id) DO NOTHING;
            `);
            // A & M. Create user successfully with mapped CUSTOMER role
            const email = ' Test.User@EXAMPLE.com ';
            const hash = await hashPassword('password123');
            
            const newUser = await createUser(email, hash, 'CUSTOMER', client);
            assert.equal(newUser.email, 'test.user@example.com', 'Email should be normalized');
            assert.equal((newUser as any).password_hash, undefined, 'Create user should return safe user');
            
            // B. User email uniqueness is respected
            await client.query('SAVEPOINT unique_email');
            try {
                await createUser(email, hash, 'CUSTOMER', client);
                assert.fail('Should have rejected duplicate email');
            } catch (err: any) {
                await client.query('ROLLBACK TO SAVEPOINT unique_email');
                assert.ok(err instanceof UserCreationError && err.message === 'Email already exists');
            }

            // C & J. Find user by normalized email
            const foundByEmail = await findByEmail(' TEST.USER@example.com', client);
            assert.ok(foundByEmail);
            assert.equal(foundByEmail.email, 'test.user@example.com');
            assert.equal(foundByEmail.password_hash, hash, 'Raw find should return password_hash');

            // D. Find user by ID
            const foundById = await findById(newUser.id, client);
            assert.ok(foundById);
            assert.equal(foundById.id, newUser.id);

            // K. Missing user returns controlled result (null)
            const missing = await findByEmail('doesnotexist@test.com', client);
            assert.equal(missing, null);
            
            // Database errors are translated safely
            await client.query('SAVEPOINT invalid_role');
            try {
                await createUser('valid@test.com', hash, 'INVALID_ROLE' as any, client);
                assert.fail('Should have rejected invalid role');
            } catch (err: any) {
                await client.query('ROLLBACK TO SAVEPOINT invalid_role');
                assert.ok(err instanceof UserCreationError && err.message === 'Invalid role specified');
            }

        } finally {
            await client.query('ROLLBACK');
        }
    });

    it('Security: SQL injection attempt in email is safely sanitized/parameterized', async () => {
        await client.query('BEGIN');
        try {
            await client.query(`
                INSERT INTO Roles (id, name) VALUES 
                ('role_1', 'CUSTOMER'), 
                ('role_2', 'ORGANISER'), 
                ('role_3', 'ADMIN') 
                ON CONFLICT (id) DO NOTHING;
            `);
            const malformedEmail = "'; DROP TABLE users; --";
            // createUser uses parameterized queries so it should literally insert this as an email (or fail constraint), not drop tables
            const newUser = await createUser(malformedEmail, 'hash', 'CUSTOMER', client);
            assert.equal(newUser.email, "'; drop table users; --"); // lowercased
            
            const found = await findByEmail(malformedEmail, client);
            assert.ok(found);
            
            const countRes = await client.query('SELECT COUNT(*) FROM users');
            assert.ok(parseInt(countRes.rows[0].count) > 0, 'Users table should not be dropped');
        } finally {
            await client.query('ROLLBACK');
        }
    });
});
