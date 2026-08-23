import { createServer } from 'http';
import { app } from './app.js';
import { config } from './config/env.js';
import { pool } from './db/pool.js';
import { defaultScheduler } from './workers/scheduler.js';
import { initSocketServer } from './lib/socket.js';

const httpServer = createServer(app);
initSocketServer(httpServer);

const server = httpServer.listen(config.port, () => {
    console.log(`🚀 Server running on port ${config.port}`);
    defaultScheduler.start();
});

const shutdown = async (signal: string) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    
    defaultScheduler.stop();
    
    server.close(async () => {
        console.log('HTTP server closed.');
        try {
            await pool.end();
            console.log('PostgreSQL pool closed.');
            process.exit(0);
        } catch (err) {
            console.error('Error during shutdown:', err);
            process.exit(1);
        }
    });

    setTimeout(() => {
        console.error('Forcing shutdown after 10s');
        process.exit(1);
    }, 10000);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
