export type Role = 'CUSTOMER' | 'ORGANISER' | 'ADMIN';

export interface User {
    id: string;
    email: string;
    role: Role;
}

export interface LoginResponse {
    token: string;
    user: User;
}

export interface RegisterResponse {
    user: User;
}

export interface ApiError {
    message: string;
    code?: string;
    status?: number;
}
