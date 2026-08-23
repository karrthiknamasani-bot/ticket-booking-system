import { Router, Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool.js';

export const healthRouter = Router();

healthRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
        await pool.query('SELECT 1');
        res.json({ status: 'ok', database: 'ok' });
    } catch (error) {
        console.error('Database health check failed:', error);
        res.status(503).json({ status: 'ok', database: 'error' });
    }
});
