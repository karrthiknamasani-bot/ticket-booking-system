import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, Role } from '../types/auth';
import { authApi } from '../api/auth';

interface AuthContextType {
    user: User | null;
    role: Role | null;
    token: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (email: string, password: string) => Promise<User>;
    registerCustomer: (email: string, password: string) => Promise<void>;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);

    useEffect(() => {
        const storedToken = localStorage.getItem('cineticket_token');
        const storedUser = localStorage.getItem('cineticket_user');

        if (storedToken && storedUser) {
            try {
                const parsedUser: User = JSON.parse(storedUser);
                setToken(storedToken);
                setUser(parsedUser);
            } catch (err) {
                console.error('Failed to restore session:', err);
                localStorage.removeItem('cineticket_token');
                localStorage.removeItem('cineticket_user');
            }
        }
        setIsLoading(false);
    }, []);

    const login = async (email: string, password: string): Promise<User> => {
        const response = await authApi.login(email, password);
        setToken(response.token);
        setUser(response.user);
        localStorage.setItem('cineticket_token', response.token);
        localStorage.setItem('cineticket_user', JSON.stringify(response.user));
        return response.user;
    };

    const registerCustomer = async (email: string, password: string): Promise<void> => {
        await authApi.registerCustomer(email, password);
        await login(email, password);
    };

    const logout = () => {
        setUser(null);
        setToken(null);
        localStorage.removeItem('cineticket_token');
        localStorage.removeItem('cineticket_user');
    };

    const role = user?.role || null;
    const isAuthenticated = !!token && !!user;

    return (
        <AuthContext.Provider
            value={{
                user,
                role,
                token,
                isAuthenticated,
                isLoading,
                login,
                registerCustomer,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
