import { Request, Response } from 'express';
import { hashPassword } from '../lib/security.js';
import { createUser, UserCreationError } from '../repositories/userRepository.js';

export const register = async (req: Request, res: Response) => {
    try {
        const body = req.body;
        
        if (!body || typeof body !== 'object') {
            return res.status(400).json({ error: 'Invalid request body' });
        }

        const { email, password, role } = body;

        // Extracting only required fields prevents arbitrary db field submission
        if (!email || typeof email !== 'string') {
            return res.status(400).json({ error: 'Missing or invalid email' });
        }
        if (!password || typeof password !== 'string' || password.trim() === '') {
            return res.status(400).json({ error: 'Missing or invalid password' });
        }
        if (!role || typeof role !== 'string') {
            return res.status(400).json({ error: 'Missing role' });
        }

        if (role === 'ADMIN') {
            return res.status(403).json({ error: 'Registration of ADMIN role is forbidden' });
        }

        if (role !== 'CUSTOMER' && role !== 'ORGANISER') {
            return res.status(400).json({ error: 'Invalid role specified' });
        }

        const passwordHash = await hashPassword(password);
        
        const safeUser = await createUser(email, passwordHash, role as 'CUSTOMER' | 'ORGANISER');

        return res.status(201).json({
            user: {
                id: safeUser.id,
                email: safeUser.email,
                role: role
            }
        });

    } catch (err: any) {
        if (err instanceof UserCreationError) {
            if (err.message === 'Email already exists') {
                return res.status(409).json({ error: 'Email already registered' });
            }
            return res.status(400).json({ error: err.message });
        }
        
        console.error('Unhandled registration error:', err.message);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
};

import { verifyPassword } from '../lib/security.js';
import { findAuthUserByEmail, toSafeUser } from '../repositories/userRepository.js';
import { signToken } from '../lib/jwt.js';

export const login = async (req: Request, res: Response) => {
    try {
        const body = req.body;
        
        if (!body || typeof body !== 'object') {
            return res.status(400).json({ error: 'Invalid request body' });
        }

        const { email, password } = body;

        // Generic failure for missing credentials to not leak logic
        if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
            return res.status(401).json({ 
                error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } 
            });
        }

        const user = await findAuthUserByEmail(email);
        if (!user) {
            return res.status(401).json({ 
                error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } 
            });
        }

        const isValid = await verifyPassword(password, user.password_hash);
        if (!isValid) {
            return res.status(401).json({ 
                error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } 
            });
        }

        const safeUser = toSafeUser(user, user.role_name);
        const token = signToken(safeUser);

        return res.status(200).json({
            token,
            user: safeUser
        });
        
    } catch (err: any) {
        console.error('Unhandled login error:', err.message);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
};

import crypto from 'crypto';
import { normalizeEmail } from '../repositories/userRepository.js';
import { pool } from '../db/pool.js';
import { config } from '../config/env.js';
import { updateUserPassword } from '../repositories/userRepository.js';

export const forgotPassword = async (req: Request, res: Response) => {
    try {
        const body = req.body;
        const email = body?.email;

        // Security requirement: Always return a generic response regardless of whether account exists
        const genericResponse = {
            message: 'If an account exists for this email, a password reset link has been sent.'
        };

        if (!email || typeof email !== 'string' || !email.includes('@')) {
            return res.status(200).json(genericResponse);
        }

        const normalized = normalizeEmail(email);
        const user = await findAuthUserByEmail(normalized);

        if (!user) {
            return res.status(200).json(genericResponse);
        }

        // Generate cryptographically secure token
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiryMinutes = 15;
        const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Invalidate any existing unused reset tokens for this user
            await client.query(`
                UPDATE PasswordResetTokens 
                SET used_at = NOW() 
                WHERE user_id = $1 AND used_at IS NULL
            `, [user.id]);

            // Insert new reset token
            await client.query(`
                INSERT INTO PasswordResetTokens (user_id, token_hash, expires_at)
                VALUES ($1, $2, $3)
            `, [user.id, tokenHash, expiresAt]);

            // Build transactional outbox email record
            const resetLink = `${config.appBaseUrl}/reset-password?token=${rawToken}`;
            const emailPayload = {
                to: user.email,
                type: 'PASSWORD_RESET',
                token: rawToken,
                reset_link: resetLink,
                expires_in_minutes: expiryMinutes
            };

            await client.query(`
                INSERT INTO Outbox_Emails (payload, status)
                VALUES ($1, 'PENDING')
            `, [JSON.stringify(emailPayload)]);

            await client.query('COMMIT');
        } catch (dbErr) {
            await client.query('ROLLBACK');
            throw dbErr;
        } finally {
            client.release();
        }

        return res.status(200).json(genericResponse);
    } catch (err: any) {
        console.error('Unhandled forgotPassword error:', err);
        return res.status(200).json({
            message: 'If an account exists for this email, a password reset link has been sent.'
        });
    }
};

export const resetPassword = async (req: Request, res: Response) => {
    try {
        const body = req.body;
        if (!body || typeof body !== 'object') {
            return res.status(400).json({ error: 'Invalid request body' });
        }

        const { token, password, confirmPassword } = body;

        if (!token || typeof token !== 'string') {
            return res.status(400).json({ error: 'Missing or invalid reset token' });
        }

        if (!password || typeof password !== 'string' || password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({ error: 'Passwords do not match' });
        }

        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Lock and validate the token
            const tokenRes = await client.query(`
                SELECT id, user_id, expires_at, used_at
                FROM PasswordResetTokens
                WHERE token_hash = $1
                FOR UPDATE
            `, [tokenHash]);

            if (tokenRes.rowCount === 0) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Invalid or expired password reset token' });
            }

            const resetRecord = tokenRes.rows[0];

            if (resetRecord.used_at) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'This password reset link has already been used' });
            }

            if (new Date(resetRecord.expires_at) <= new Date()) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'This password reset link has expired' });
            }

            // Hash new password using bcrypt
            const newPasswordHash = await hashPassword(password);

            // Update user password
            await client.query(`
                UPDATE users 
                SET password_hash = $1, updated_at = NOW() 
                WHERE id = $2
            `, [newPasswordHash, resetRecord.user_id]);

            // Mark token as used
            await client.query(`
                UPDATE PasswordResetTokens 
                SET used_at = NOW() 
                WHERE id = $1
            `, [resetRecord.id]);

            await client.query('COMMIT');

            return res.status(200).json({
                message: 'Password reset successful. You can now log in.'
            });
        } catch (dbErr) {
            await client.query('ROLLBACK');
            throw dbErr;
        } finally {
            client.release();
        }
    } catch (err: any) {
        console.error('Unhandled resetPassword error:', err.message);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
};

