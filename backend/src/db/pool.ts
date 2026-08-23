import pkg from 'pg';
const { Pool } = pkg;
import { config } from '../config/env.js';

export const pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: { rejectUnauthorized: false }
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
});
