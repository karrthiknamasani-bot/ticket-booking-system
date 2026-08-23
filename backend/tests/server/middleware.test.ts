import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../src/app.js';
import { config } from '../../src/config/env.js';

describe('JWT Verification & RBAC Middleware', () => {

    const validCust = jwt.sign({ sub: 'user-1', role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS256' });
    const validOrg = jwt.sign({ sub: 'user-2', role: 'ORGANISER' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS256' });
    const validAdm = jwt.sign({ sub: 'user-3', role: 'ADMIN' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS256' });

    it('A, B, C, D, E, F, G, H, I, J, K. JWT Validation Rejections (401)', async () => {
        const exp401 = { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } };
        const exp401Payload = { error: { code: 'UNAUTHORIZED', message: 'Invalid token payload' } };

        // A. Missing Authorization header
        const reqA = await request(app).get('/test/protected');
        assert.equal(reqA.status, 401);
        assert.deepEqual(reqA.body, exp401);

        // B. Malformed Authorization header
        const reqB = await request(app).get('/test/protected').set('Authorization', 'Basic 123');
        assert.equal(reqB.status, 401);
        
        // C. Empty Bearer token
        const reqC = await request(app).get('/test/protected').set('Authorization', 'Bearer ');
        assert.equal(reqC.status, 401);

        // D. Invalid JWT
        const reqD = await request(app).get('/test/protected').set('Authorization', 'Bearer not-a-jwt');
        assert.equal(reqD.status, 401);

        // E. Tampered JWT
        const tampered = validCust.slice(0, -5) + 'xxxxx';
        const reqE = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + tampered);
        assert.equal(reqE.status, 401);

        // F. Expired JWT
        const expired = jwt.sign({ sub: 'user-1', role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '-1h', algorithm: 'HS256' });
        const reqF = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + expired);
        assert.equal(reqF.status, 401);

        // G. JWT signed using wrong secret
        const wrongSecret = jwt.sign({ sub: 'user-1', role: 'CUSTOMER' }, 'wrong-secret-key-1234', { expiresIn: '2h', algorithm: 'HS256' });
        const reqG = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + wrongSecret);
        assert.equal(reqG.status, 401);

        // H. JWT using unsupported algorithm
        // We test this by using HS512 (middleware explicitly restricts to HS256)
        const wrongAlgo = jwt.sign({ sub: 'user-1', role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS512' });
        const reqH = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + wrongAlgo);
        assert.equal(reqH.status, 401);

        // I. JWT missing sub
        const missingSub = jwt.sign({ role: 'CUSTOMER' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS256' });
        const reqI = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + missingSub);
        assert.equal(reqI.status, 401);
        assert.deepEqual(reqI.body, exp401Payload);

        // J. JWT missing role
        const missingRole = jwt.sign({ sub: 'user-1' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS256' });
        const reqJ = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + missingRole);
        assert.equal(reqJ.status, 401);
        assert.deepEqual(reqJ.body, exp401Payload);

        // K. JWT invalid role
        const invalidRole = jwt.sign({ sub: 'user-1', role: 'SUPERUSER' }, config.jwtSecret!, { expiresIn: '2h', algorithm: 'HS256' });
        const reqK = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + invalidRole);
        assert.equal(reqK.status, 401);
        assert.deepEqual(reqK.body, exp401Payload);
    });

    it('L, M, N, X, Y, Z, AA. Valid tokens reach protected route & establish context safely', async () => {
        // L, X, Y
        const reqL = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + validCust);
        assert.equal(reqL.status, 200);
        assert.equal(reqL.body.user.userId, 'user-1');
        assert.equal(reqL.body.user.role, 'CUSTOMER');
        
        // Z. Secret never appears
        assert.equal(reqL.text.includes(config.jwtSecret!), false);
        
        // AA. Password never appears
        assert.equal(reqL.body.user.password_hash, undefined);
        assert.equal(reqL.body.user.password, undefined);

        // M
        const reqM = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + validOrg);
        assert.equal(reqM.status, 200);
        assert.equal(reqM.body.user.role, 'ORGANISER');

        // N
        const reqN = await request(app).get('/test/protected').set('Authorization', 'Bearer ' + validAdm);
        assert.equal(reqN.status, 200);
        assert.equal(reqN.body.user.role, 'ADMIN');
    });

    it('O, P, Q, R, S, T, U, V, W. RBAC Enforcement Matrix', async () => {
        const exp403 = { error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } };

        // O. Customer accessing CUSTOMER
        const reqO = await request(app).get('/test/customer').set('Authorization', 'Bearer ' + validCust);
        assert.equal(reqO.status, 200);

        // P. Organiser accessing CUSTOMER
        const reqP = await request(app).get('/test/customer').set('Authorization', 'Bearer ' + validOrg);
        assert.equal(reqP.status, 403);
        assert.deepEqual(reqP.body, exp403);

        // Q. Admin accessing CUSTOMER
        const reqQ = await request(app).get('/test/customer').set('Authorization', 'Bearer ' + validAdm);
        assert.equal(reqQ.status, 403);

        // R. Organiser accessing ORGANISER
        const reqR = await request(app).get('/test/organiser').set('Authorization', 'Bearer ' + validOrg);
        assert.equal(reqR.status, 200);

        // S. Customer accessing ORGANISER
        const reqS = await request(app).get('/test/organiser').set('Authorization', 'Bearer ' + validCust);
        assert.equal(reqS.status, 403);

        // T. Admin accessing ORGANISER
        const reqT = await request(app).get('/test/organiser').set('Authorization', 'Bearer ' + validAdm);
        assert.equal(reqT.status, 403);

        // U. Admin accessing ADMIN
        const reqU = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + validAdm);
        assert.equal(reqU.status, 200);

        // V. Customer accessing ADMIN
        const reqV = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + validCust);
        assert.equal(reqV.status, 403);

        // W. Organiser accessing ADMIN
        const reqW = await request(app).get('/test/admin').set('Authorization', 'Bearer ' + validOrg);
        assert.equal(reqW.status, 403);
    });
});
