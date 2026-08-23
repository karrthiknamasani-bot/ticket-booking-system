import { api } from './client';
import { LoginResponse, RegisterResponse } from '../types/auth';

export const authApi = {
    login: (email: string, password: string): Promise<LoginResponse> => {
        return api.post<LoginResponse>('/auth/login', { email, password });
    },

    registerCustomer: (email: string, password: string): Promise<RegisterResponse> => {
        return api.post<RegisterResponse>('/auth/register', {
            email,
            password,
            role: 'CUSTOMER'
        });
    },

    forgotPassword: (email: string): Promise<{ message: string }> => {
        return api.post<{ message: string }>('/auth/forgot-password', { email });
    },

    resetPassword: (token: string, password: string, confirmPassword: string): Promise<{ message: string }> => {
        return api.post<{ message: string }>('/auth/reset-password', {
            token,
            password,
            confirmPassword
        });
    }
};
