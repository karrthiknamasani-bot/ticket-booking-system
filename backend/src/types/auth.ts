export interface User {
    id: string;
    email: string;
    password_hash: string;
    role_id: string;
    created_at: Date;
    updated_at: Date;
}

export interface SafeUser {
    id: string;
    email: string;
    role: string; // The human-readable role name mapping
}

export interface Role {
    id: string;
    name: 'CUSTOMER' | 'ORGANISER' | 'ADMIN';
}
