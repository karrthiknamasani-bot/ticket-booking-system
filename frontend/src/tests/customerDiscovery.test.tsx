import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { CustomerHome } from '../pages/CustomerHome';
import { EventDetails } from '../pages/EventDetails';
import { CheckoutPlaceholder } from '../pages/CheckoutPlaceholder';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import React from 'react';

describe('Customer Discovery & Events Flow', () => {
    const mockEvents = [
        {
            id: '11111111-1111-1111-1111-111111111111',
            title: 'Interstellar',
            type: 'MOVIE',
            status: 'PUBLISHED',
            organiser_id: 'org-1',
            created_at: '2026-08-20T10:00:00Z',
        },
        {
            id: '22222222-2222-2222-2222-222222222222',
            title: 'Hans Zimmer Live',
            type: 'CONCERT',
            status: 'PUBLISHED',
            organiser_id: 'org-2',
            created_at: '2026-08-20T11:00:00Z',
        },
    ];

    const mockShows = [
        {
            id: 'show-1',
            event_id: '11111111-1111-1111-1111-111111111111',
            venue_id: 'venue-1',
            start_time: '2026-08-25T18:30:00.000Z',
            end_time: '2026-08-25T21:30:00.000Z',
            booking_ends_at: '2026-08-25T18:00:00.000Z',
            status: 'SCHEDULED',
            created_at: '2026-08-20T12:00:00Z',
        },
    ];

    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();

        // Default logged-in customer
        localStorage.setItem('cineticket_token', 'mock-customer-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'cust-1', email: 'alex@cineticket.com', role: 'CUSTOMER' })
        );
    });

    const renderWithContext = (ui: React.ReactElement, initialRoute = '/') => {
        return render(
            <MemoryRouter initialEntries={[initialRoute]}>
                <AuthProvider>
                    {ui}
                </AuthProvider>
            </MemoryRouter>
        );
    };

    it('1. Renders Customer Home page with Navbar and Hero', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => mockEvents,
        });

        renderWithContext(<CustomerHome />);

        expect(screen.getByText(/Find Your Next/i)).toBeInTheDocument();
        expect(screen.getByPlaceholderText(/Search events by title/i)).toBeInTheDocument();
        expect(screen.getByText('alex@cineticket.com')).toBeInTheDocument();
    });

    it('2. Loads and renders events from GET /customer/events', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => mockEvents,
        });

        renderWithContext(<CustomerHome />);

        await waitFor(() => {
            expect(screen.getByText('Interstellar')).toBeInTheDocument();
            expect(screen.getByText('Hans Zimmer Live')).toBeInTheDocument();
        });

        expect(screen.getByText('MOVIE')).toBeInTheDocument();
        expect(screen.getByText('CONCERT')).toBeInTheDocument();
        expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 2 events');
    });

    it('3. Filters events by MOVIE category', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => [mockEvents[0]],
        });
        globalThis.fetch = fetchMock;

        renderWithContext(<CustomerHome />);

        const movieFilterBtn = screen.getByRole('button', { name: /Movies/i });
        fireEvent.click(movieFilterBtn);

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledWith(
                expect.stringContaining('/customer/events?type=MOVIE'),
                expect.anything()
            );
        });
    });

    it('4. Filters events by CONCERT category', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => [mockEvents[1]],
        });
        globalThis.fetch = fetchMock;

        renderWithContext(<CustomerHome />);

        const concertFilterBtn = screen.getByRole('button', { name: /Concerts/i });
        fireEvent.click(concertFilterBtn);

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledWith(
                expect.stringContaining('/customer/events?type=CONCERT'),
                expect.anything()
            );
        });
    });

    it('5. Performs debounced search with query parameter', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => [mockEvents[0]],
        });
        globalThis.fetch = fetchMock;

        renderWithContext(<CustomerHome />);

        const searchInput = screen.getByPlaceholderText(/Search events by title/i);
        fireEvent.change(searchInput, { target: { value: 'Inter' } });

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledWith(
                expect.stringContaining('/customer/events?search=Inter'),
                expect.anything()
            );
        }, { timeout: 1000 });
    });

    it('6. Displays empty state when no events are returned', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => [],
        });

        renderWithContext(<CustomerHome />);

        await waitFor(() => {
            expect(screen.getByText(/No Events Found/i)).toBeInTheDocument();
            expect(screen.getByText(/Clear Filters/i)).toBeInTheDocument();
        });
    });

    it('7. Displays error state with retry button on API failure', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 500,
            json: async () => ({ error: 'Internal server error' }),
        });

        renderWithContext(<CustomerHome />);

        await waitFor(() => {
            expect(screen.getByText(/Unable to Load Events/i)).toBeInTheDocument();
            expect(screen.getByText(/Retry Connection/i)).toBeInTheDocument();
        });
    });

    it('8. Loads Event Details and associated shows', async () => {
        globalThis.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/theatres')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        available_dates: ['2026-08-25'],
                        theatres: [{ venue: { id: 'v1', name: 'Grand Cinema' }, shows: mockShows }]
                    }),
                });
            }
            if (url.includes('/shows')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => mockShows,
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: async () => mockEvents[0],
            });
        });

        render(
            <MemoryRouter initialEntries={['/events/11111111-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/events/:eventId" element={<EventDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Interstellar')).toBeInTheDocument();
            expect(screen.getByText(/Theatres & Showtimes/i)).toBeInTheDocument();
        });
    });

    it('9. Handles Event 404 Not Found cleanly', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 404,
            json: async () => ({ error: 'Event not found' }),
        });

        render(
            <MemoryRouter initialEntries={['/events/nonexistent-id']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/events/:eventId" element={<EventDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Event Unavailable/i)).toBeInTheDocument();
            expect(screen.getByText(/Event not found/i)).toBeInTheDocument();
        });
    });

    it('10. Renders Checkout Gateway with Show ID', async () => {
        render(
            <MemoryRouter initialEntries={['/shows/show-123/checkout']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<CheckoutPlaceholder />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText(/Checkout & Payment Gateway/i)).toBeInTheDocument();
        expect(screen.getAllByText(/show-123/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Back to Seat Map/i)).toBeInTheDocument();
    });

    it('11. Protects customer routes from unauthenticated users', async () => {
        localStorage.clear();

        render(
            <MemoryRouter initialEntries={['/']}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/"
                            element={
                                <ProtectedRoute allowedRole="CUSTOMER">
                                    <CustomerHome />
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/login" element={<div>Customer Login Portal</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Customer Login Portal')).toBeInTheDocument();
        expect(screen.queryByText(/Find Your Next/i)).not.toBeInTheDocument();
    });
});
