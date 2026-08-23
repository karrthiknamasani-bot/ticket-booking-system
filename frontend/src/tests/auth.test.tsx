import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../auth/AuthContext';
import { Login } from '../pages/Login';
import { OrganiserLogin } from '../pages/OrganiserLogin';
import { AdminLogin } from '../pages/AdminLogin';
import React from 'react';

describe('AuthContext & Provider', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
        <AuthProvider>{children}</AuthProvider>
    );

    it('initializes with unauthenticated state', () => {
        const { result } = renderHook(() => useAuth(), { wrapper });

        expect(result.current.isAuthenticated).toBe(false);
        expect(result.current.user).toBeNull();
        expect(result.current.role).toBeNull();
        expect(result.current.token).toBeNull();
    });

    it('restores session from localStorage on initialization', () => {
        localStorage.setItem('cineticket_token', 'persisted-jwt-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'user-1', email: 'cust@test.com', role: 'CUSTOMER' })
        );

        const { result } = renderHook(() => useAuth(), { wrapper });

        expect(result.current.isAuthenticated).toBe(true);
        expect(result.current.user).toEqual({
            id: 'user-1',
            email: 'cust@test.com',
            role: 'CUSTOMER',
        });
        expect(result.current.role).toBe('CUSTOMER');
        expect(result.current.token).toBe('persisted-jwt-token');
    });

    it('logs in user, saves token, and updates state', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                token: 'new-jwt-token',
                user: { id: 'user-2', email: 'org@test.com', role: 'ORGANISER' },
            }),
        });

        const { result } = renderHook(() => useAuth(), { wrapper });

        await act(async () => {
            const user = await result.current.login('org@test.com', 'password123');
            expect(user.role).toBe('ORGANISER');
        });

        expect(result.current.isAuthenticated).toBe(true);
        expect(result.current.role).toBe('ORGANISER');
        expect(localStorage.getItem('cineticket_token')).toBe('new-jwt-token');
    });

    it('logout clears session and storage', () => {
        localStorage.setItem('cineticket_token', 'sample-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'admin-1', email: 'admin@cineticket.internal', role: 'ADMIN' })
        );

        const { result } = renderHook(() => useAuth(), { wrapper });

        expect(result.current.isAuthenticated).toBe(true);

        act(() => {
            result.current.logout();
        });

        expect(result.current.isAuthenticated).toBe(false);
        expect(result.current.user).toBeNull();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
        expect(localStorage.getItem('cineticket_user')).toBeNull();
    });
});

describe('Customer Login Page Business Access', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('renders secondary business-access section with Partner Portal and Admin Console links', () => {
        render(
            <MemoryRouter initialEntries={['/login']}>
                <AuthProvider>
                    <Login />
                </AuthProvider>
            </MemoryRouter>
        );

        // Check primary customer elements
        expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();

        // Check secondary business access section
        expect(screen.getByText(/looking for business access\?/i)).toBeInTheDocument();

        const partnerLink = screen.getByRole('link', { name: /partner portal/i });
        expect(partnerLink).toBeInTheDocument();
        expect(partnerLink).toHaveAttribute('href', '/organiser/login');

        const adminLink = screen.getByRole('link', { name: /admin console/i });
        expect(adminLink).toBeInTheDocument();
        expect(adminLink).toHaveAttribute('href', '/admin/login');
    });
});

describe('Role-Specific Login Portals Enforcement', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        vi.restoreAllMocks();
    });

    // Helper to mock login response with specific role
    const mockLoginWithRole = (role: 'CUSTOMER' | 'ORGANISER' | 'ADMIN') => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                token: `jwt-${role.toLowerCase()}-token`,
                user: { id: `id-${role.toLowerCase()}`, email: `${role.toLowerCase()}@cineticket.test`, role },
            }),
        });
    };

    it('1. /login allows CUSTOMER credentials and navigates to customer workspace', async () => {
        mockLoginWithRole('CUSTOMER');

        render(
            <MemoryRouter initialEntries={['/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/login" element={<Login />} />
                        <Route path="/" element={<div>Customer Workspace Root</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'cust@test.com' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

        await waitFor(() => {
            expect(screen.getByText('Customer Workspace Root')).toBeInTheDocument();
        });
        expect(localStorage.getItem('cineticket_token')).toBe('jwt-customer-token');
    });

    it('2. /login rejects ORGANISER credentials, clears session, and shows business portal links', async () => {
        mockLoginWithRole('ORGANISER');

        render(
            <MemoryRouter initialEntries={['/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/login" element={<Login />} />
                        <Route path="/organiser" element={<div>Organiser Workspace</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'org@test.com' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

        await waitFor(() => {
            expect(
                screen.getByText(/This account doesn't have customer access. Please use the appropriate business login portal./i)
            ).toBeInTheDocument();
        });

        expect(screen.queryByText('Organiser Workspace')).not.toBeInTheDocument();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
        expect(screen.getByRole('link', { name: /partner portal →/i })).toHaveAttribute('href', '/organiser/login');
        expect(screen.getByRole('link', { name: /admin console →/i })).toHaveAttribute('href', '/admin/login');
    });

    it('3. /login rejects ADMIN credentials, clears session, and does not redirect to /admin', async () => {
        mockLoginWithRole('ADMIN');

        render(
            <MemoryRouter initialEntries={['/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/login" element={<Login />} />
                        <Route path="/admin" element={<div>Admin Console Workspace Destination</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'admin@cineticket.internal' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

        await waitFor(() => {
            expect(
                screen.getByText(/This account doesn't have customer access. Please use the appropriate business login portal./i)
            ).toBeInTheDocument();
        });

        expect(screen.queryByText('Admin Console Workspace Destination')).not.toBeInTheDocument();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
    });

    it('4. /organiser/login allows ORGANISER credentials and navigates to /organiser', async () => {
        mockLoginWithRole('ORGANISER');

        render(
            <MemoryRouter initialEntries={['/organiser/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/organiser/login" element={<OrganiserLogin />} />
                        <Route path="/organiser" element={<div>Organiser Workspace Dashboard</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/partner email/i), { target: { value: 'org@test.com' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /access partner workspace/i }));

        await waitFor(() => {
            expect(screen.getByText('Organiser Workspace Dashboard')).toBeInTheDocument();
        });
        expect(localStorage.getItem('cineticket_token')).toBe('jwt-organiser-token');
    });

    it('5. /organiser/login rejects CUSTOMER credentials and clears session', async () => {
        mockLoginWithRole('CUSTOMER');

        render(
            <MemoryRouter initialEntries={['/organiser/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/organiser/login" element={<OrganiserLogin />} />
                        <Route path="/organiser" element={<div>Organiser Workspace Dashboard</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/partner email/i), { target: { value: 'cust@test.com' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /access partner workspace/i }));

        await waitFor(() => {
            expect(screen.getByText("This account doesn't have organiser access.")).toBeInTheDocument();
        });

        expect(screen.queryByText('Organiser Workspace Dashboard')).not.toBeInTheDocument();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
    });

    it('6. /organiser/login rejects ADMIN credentials and clears session', async () => {
        mockLoginWithRole('ADMIN');

        render(
            <MemoryRouter initialEntries={['/organiser/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/organiser/login" element={<OrganiserLogin />} />
                        <Route path="/organiser" element={<div>Organiser Workspace Dashboard</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/partner email/i), { target: { value: 'admin@cineticket.internal' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /access partner workspace/i }));

        await waitFor(() => {
            expect(screen.getByText("This account doesn't have organiser access.")).toBeInTheDocument();
        });

        expect(screen.queryByText('Organiser Workspace Dashboard')).not.toBeInTheDocument();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
    });

    it('7. /admin/login allows ADMIN credentials and navigates to /admin', async () => {
        mockLoginWithRole('ADMIN');

        render(
            <MemoryRouter initialEntries={['/admin/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/admin/login" element={<AdminLogin />} />
                        <Route path="/admin" element={<div>Admin Console Dashboard</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/admin account/i), { target: { value: 'admin@cineticket.internal' } });
        fireEvent.change(screen.getByLabelText(/security key \/ password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /authenticate to console/i }));

        await waitFor(() => {
            expect(screen.getByText('Admin Console Dashboard')).toBeInTheDocument();
        });
        expect(localStorage.getItem('cineticket_token')).toBe('jwt-admin-token');
    });

    it('8. /admin/login rejects CUSTOMER credentials and clears session', async () => {
        mockLoginWithRole('CUSTOMER');

        render(
            <MemoryRouter initialEntries={['/admin/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/admin/login" element={<AdminLogin />} />
                        <Route path="/admin" element={<div>Admin Console Dashboard</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/admin account/i), { target: { value: 'cust@test.com' } });
        fireEvent.change(screen.getByLabelText(/security key \/ password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /authenticate to console/i }));

        await waitFor(() => {
            expect(screen.getByText("This account doesn't have administrator access.")).toBeInTheDocument();
        });

        expect(screen.queryByText('Admin Console Dashboard')).not.toBeInTheDocument();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
    });

    it('9. /admin/login rejects ORGANISER credentials and clears session', async () => {
        mockLoginWithRole('ORGANISER');

        render(
            <MemoryRouter initialEntries={['/admin/login']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/admin/login" element={<AdminLogin />} />
                        <Route path="/admin" element={<div>Admin Console Dashboard</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        fireEvent.change(screen.getByLabelText(/admin account/i), { target: { value: 'org@test.com' } });
        fireEvent.change(screen.getByLabelText(/security key \/ password/i), { target: { value: 'Pass123!' } });
        fireEvent.click(screen.getByRole('button', { name: /authenticate to console/i }));

        await waitFor(() => {
            expect(screen.getByText("This account doesn't have administrator access.")).toBeInTheDocument();
        });

        expect(screen.queryByText('Admin Console Dashboard')).not.toBeInTheDocument();
        expect(localStorage.getItem('cineticket_token')).toBeNull();
    });
});
