import { Router, Response } from 'express';
import { requireAuth, requireRole, AuthRequest } from '../middleware/auth.js';

export const testRouter = Router();

// These routes are temporary internal endpoints for testing authorization boundaries

testRouter.get('/protected', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ status: 'ok', user: req.user });
});

testRouter.get('/customer', requireAuth, requireRole('CUSTOMER'), (req: AuthRequest, res: Response) => {
    res.json({ status: 'ok', user: req.user });
});

testRouter.get('/organiser', requireAuth, requireRole('ORGANISER'), (req: AuthRequest, res: Response) => {
    res.json({ status: 'ok', user: req.user });
});

testRouter.get('/admin', requireAuth, requireRole('ADMIN'), (req: AuthRequest, res: Response) => {
    res.json({ status: 'ok', user: req.user });
});
