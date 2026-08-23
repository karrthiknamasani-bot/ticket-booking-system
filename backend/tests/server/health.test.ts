import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';

describe('Server Foundation', () => {
    after(async () => {
        await pool.end();
    });

    it('A & B. GET /health returns success when database is reachable and contains status', async () => {
        const response = await request(app).get('/health');
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, {
            status: 'ok',
            database: 'ok'
        });
    });

    it('D. Database connection failure is handled safely', async () => {
        const originalQuery = pool.query.bind(pool);
        pool.query = (async () => { throw new Error('Connection failed'); }) as any;
        
        const response = await request(app).get('/health');
        assert.equal(response.status, 503);
        assert.deepEqual(response.body, {
            status: 'ok',
            database: 'error'
        });
        
        pool.query = originalQuery as any;
    });

    it('E. Unknown route returns a controlled error response', async () => {
        const response = await request(app).get('/unknown-route');
        assert.equal(response.status, 404);
        assert.equal(response.body.error, 'Not Found');
    });

    it('F. Error responses do not expose secrets', async () => {
        const response = await request(app).get('/unknown-route');
        assert.equal(response.body.stack, undefined);
        assert.equal(response.text.includes('postgresql://'), false);
        assert.equal(response.text.includes('password'), false);
    });
});
