import { pool } from '../db/pool.js';
import { User, SafeUser } from '../types/auth.js';

export interface Queryable {
    query: typeof pool.query;
}

export const normalizeEmail = (email: string): string => {
    return email.trim().toLowerCase();
};

export const toSafeUser = (user: User, roleName: string): SafeUser => {
    return {
        id: user.id,
        email: user.email,
        role: roleName
    };
};

export const findByEmail = async (email: string, client: Queryable = pool): Promise<User | null> => {
    const normalized = normalizeEmail(email);
    const result = await client.query('SELECT * FROM Users WHERE email = $1', [normalized]);
    return result.rows[0] || null;
};

export interface AuthUser extends User {
    role_name: string;
}

export const findAuthUserByEmail = async (email: string, client: Queryable = pool): Promise<AuthUser | null> => {
    const normalized = normalizeEmail(email);
    const result = await client.query(`
        SELECT u.*, r.name as role_name 
        FROM Users u 
        JOIN Roles r ON u.role_id = r.id 
        WHERE u.email = $1
    `, [normalized]);
    return result.rows[0] || null;
};

export const findById = async (id: string, client: Queryable = pool): Promise<User | null> => {
    const result = await client.query('SELECT * FROM Users WHERE id = $1', [id]);
    return result.rows[0] || null;
};

export class UserCreationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'UserCreationError';
    }
}

export const createUser = async (
    email: string, 
    passwordHash: string, 
    roleName: 'CUSTOMER' | 'ORGANISER' | 'ADMIN',
    client: Queryable = pool
): Promise<SafeUser> => {
    const normalized = normalizeEmail(email);
    
    try {
        const result = await client.query(`
            INSERT INTO Users (id, email, password_hash, role_id) 
            VALUES (gen_random_uuid(), $1, $2, (SELECT id FROM Roles WHERE name = $3)) 
            RETURNING *
        `, [normalized, passwordHash, roleName]);
        
        return toSafeUser(result.rows[0], roleName);
    } catch (err: any) {
        if (err.code === '23505') { // unique_violation
            throw new UserCreationError('Email already exists');
        }
        if (err.code === '23502' && err.column === 'role_id') { // null_value_not_allowed on role_id
            throw new UserCreationError('Invalid role specified');
        }
        console.error('Database error in createUser:', err.message);
        throw new UserCreationError('Failed to create user safely');
    }
};

export const updateUserPassword = async (
    userId: string,
    newPasswordHash: string,
    client: Queryable = pool
): Promise<boolean> => {
    const result = await client.query(`
        UPDATE Users 
        SET password_hash = $1, updated_at = NOW() 
        WHERE id = $2
    `, [newPasswordHash, userId]);
    return (result.rowCount ?? 0) > 0;
};

