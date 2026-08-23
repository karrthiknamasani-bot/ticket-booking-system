import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { ProtectedRoute } from '../auth/ProtectedRoute';

describe('ProtectedRoute & Role Guards', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('redirects unauthenticated customer to /login', async () => {
        render(
            <MemoryRouter initialEntries={['/']}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/"
                            element={
                                <ProtectedRoute allowedRole="CUSTOMER">
                                    <div>Protected Customer Page</div>
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/login" element={<div>Login Page</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Login Page')).toBeInTheDocument();
        expect(screen.queryByText('Protected Customer Page')).not.toBeInTheDocument();
    });

    it('redirects unauthenticated organiser to /organiser/login', async () => {
        render(
            <MemoryRouter initialEntries={['/organiser']}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/organiser"
                            element={
                                <ProtectedRoute allowedRole="ORGANISER">
                                    <div>Protected Organiser Workspace</div>
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/organiser/login" element={<div>Organiser Login Portal</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Organiser Login Portal')).toBeInTheDocument();
        expect(screen.queryByText('Protected Organiser Workspace')).not.toBeInTheDocument();
    });

    it('allows access to authenticated user with correct role', async () => {
        localStorage.setItem('cineticket_token', 'cust-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'c-1', email: 'cust@test.com', role: 'CUSTOMER' })
        );

        render(
            <MemoryRouter initialEntries={['/']}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/"
                            element={
                                <ProtectedRoute allowedRole="CUSTOMER">
                                    <div>Protected Customer Page</div>
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/login" element={<div>Login Page</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Protected Customer Page')).toBeInTheDocument();
    });

    it('redirects customer attempting to access /admin to customer home (/)', async () => {
        localStorage.setItem('cineticket_token', 'cust-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'c-1', email: 'cust@test.com', role: 'CUSTOMER' })
        );

        render(
            <MemoryRouter initialEntries={['/admin']}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/admin"
                            element={
                                <ProtectedRoute allowedRole="ADMIN">
                                    <div>Admin Console</div>
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/" element={<div>Customer Home Page</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Customer Home Page')).toBeInTheDocument();
        expect(screen.queryByText('Admin Console')).not.toBeInTheDocument();
    });
});
