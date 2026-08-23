import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export interface AuthRequest extends Request {
    user?: {
        userId: string;
        role: 'CUSTOMER' | 'ORGANISER' | 'ADMIN';
    };
}

export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ 
            error: { code: 'UNAUTHORIZED', message: 'Authentication required' } 
        });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
        return res.status(401).json({ 
            error: { code: 'UNAUTHORIZED', message: 'Authentication required' } 
        });
    }

    try {
        const decoded = jwt.verify(token, config.jwtSecret!, {
            algorithms: ['HS256'] // Explicitly restrict to HS256
        }) as any;

        if (!decoded.sub || typeof decoded.sub !== 'string') {
            return res.status(401).json({ 
                error: { code: 'UNAUTHORIZED', message: 'Invalid token payload' } 
            });
        }

        const validRoles = ['CUSTOMER', 'ORGANISER', 'ADMIN'];
        if (!decoded.role || !validRoles.includes(decoded.role)) {
            return res.status(401).json({ 
                error: { code: 'UNAUTHORIZED', message: 'Invalid token payload' } 
            });
        }

        req.user = {
            userId: decoded.sub,
            role: decoded.role as 'CUSTOMER' | 'ORGANISER' | 'ADMIN'
        };

        next();
    } catch (err) {
        return res.status(401).json({ 
            error: { code: 'UNAUTHORIZED', message: 'Authentication required' } 
        });
    }
};

export const requireRole = (requiredRole: 'CUSTOMER' | 'ORGANISER' | 'ADMIN') => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        if (!req.user || req.user.role !== requiredRole) {
            return res.status(403).json({ 
                error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } 
            });
        }
        next();
    };
};
