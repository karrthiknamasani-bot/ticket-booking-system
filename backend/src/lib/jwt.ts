import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { SafeUser } from '../types/auth.js';

export const signToken = (user: SafeUser): string => {
    return jwt.sign(
        {
            sub: user.id,
            role: user.role
        },
        config.jwtSecret!,
        {
            expiresIn: '2h', // Finite duration for access token safety
            algorithm: 'HS256'
        }
    );
};
