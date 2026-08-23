import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

let io: SocketIOServer | null = null;

export function initSocketServer(server: HttpServer): SocketIOServer {
    io = new SocketIOServer(server, {
        cors: {
            origin: '*',
            methods: ['GET', 'POST']
        }
    });

    // Authentication middleware
    io.use((socket, next) => {
        const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
        if (!token) {
            return next(new Error('Authentication error: Missing token'));
        }

        const cleanToken = token.startsWith('Bearer ') ? token.slice(7) : token;

        try {
            const decoded = jwt.verify(cleanToken, config.jwtSecret!) as { sub: string, role: string };
            socket.data = { userId: decoded.sub, role: decoded.role };
            next();
        } catch (err) {
            next(new Error('Authentication error: Invalid token'));
        }
    });

    io.on('connection', (socket) => {
        if (process.env.NODE_ENV !== 'test') {
            console.log(`Socket connected: ${socket.id} (user: ${socket.data.userId})`);
        }

        socket.on('subscribe', (showId: string) => {
            if (!showId || !showId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
                socket.emit('error', 'Invalid show ID format');
                return;
            }
            socket.join(`show:${showId}`);
            if (process.env.NODE_ENV !== 'test') {
                console.log(`Socket ${socket.id} subscribed to show:${showId}`);
            }
        });

        socket.on('unsubscribe', (showId: string) => {
            socket.leave(`show:${showId}`);
        });

        socket.on('disconnect', () => {
            if (process.env.NODE_ENV !== 'test') {
                console.log(`Socket disconnected: ${socket.id}`);
            }
        });
    });

    return io;
}

export function getSocketServer(): SocketIOServer | null {
    return io;
}

export function broadcastSeatUpdate(showId: string, seatId: string, status: string): void {
    if (io) {
        io.to(`show:${showId}`).emit('seat_update', { show_seat_id: seatId, status });
    }
}
