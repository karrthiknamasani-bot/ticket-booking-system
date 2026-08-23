import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { ShowDetails } from '../pages/ShowDetails';
import { SeatSelection } from '../pages/SeatSelection';
import { ProtectedRoute } from '../auth/ProtectedRoute';

describe('Show Details, Pricing & Venue Topology Flow (F3)', () => {
    const mockShow = {
        id: 'show-1111-1111-1111-111111111111',
        event_id: 'event-1111-1111-1111-111111111111',
        venue_id: 'venue-1111-1111-1111-111111111111',
        start_time: '2026-08-25T18:30:00.000Z',
        end_time: '2026-08-25T21:30:00.000Z',
        booking_ends_at: '2026-08-25T18:00:00.000Z',
        status: 'SCHEDULED',
        created_at: '2026-08-20T10:00:00.000Z',
    };

    const mockEvent = {
        id: 'event-1111-1111-1111-111111111111',
        title: 'Oppenheimer',
        type: 'MOVIE',
        status: 'PUBLISHED',
        organiser_id: 'org-1',
        created_at: '2026-08-20T10:00:00.000Z',
    };

    const mockPricing = [
        {
            id: 'sp-1',
            show_id: 'show-1111-1111-1111-111111111111',
            category_id: 'cat-premium',
            price_minor: 50000,
            category_name: 'Premium',
        },
        {
            id: 'sp-2',
            show_id: 'show-1111-1111-1111-111111111111',
            category_id: 'cat-standard',
            price_minor: 30000,
            category_name: 'Standard',
        },
    ];

    const mockSeats = [
        {
            id: 'ss-1',
            show_id: 'show-1111-1111-1111-111111111111',
            venue_seat_id: 'vs-1',
            venue_id: 'venue-1',
            status: 'AVAILABLE',
            row: 'A',
            col: '1',
            category_name: 'Premium',
            price_minor: 50000,
        },
        {
            id: 'ss-2',
            show_id: 'show-1111-1111-1111-111111111111',
            venue_seat_id: 'vs-2',
            venue_id: 'venue-1',
            status: 'HELD',
            row: 'A',
            col: '2',
            category_name: 'Premium',
            price_minor: 50000,
        },
        {
            id: 'ss-3',
            show_id: 'show-1111-1111-1111-111111111111',
            venue_seat_id: 'vs-3',
            venue_id: 'venue-1',
            status: 'BOOKED',
            row: 'B',
            col: '1',
            category_name: 'Standard',
            price_minor: 30000,
        },
    ];

    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();

        localStorage.setItem('cineticket_token', 'mock-jwt-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'cust-1', email: 'customer@cineticket.com', role: 'CUSTOMER' })
        );
    });

    const setupFetchMock = () => {
        globalThis.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/pricing')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => mockPricing,
                });
            }
            if (url.endsWith('/seats')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => mockSeats,
                });
            }
            if (url.includes('/customer/events/')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => mockEvent,
                });
            }
            if (url.includes('/customer/shows/')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => mockShow,
                });
            }
            return Promise.reject(new Error('Unknown endpoint'));
        });
    };

    it('1. Renders show details header and event context', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={['/shows/show-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId" element={<ShowDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Oppenheimer')).toBeInTheDocument();
            expect(screen.getByText('MOVIE')).toBeInTheDocument();
            expect(screen.getByText('SCHEDULED')).toBeInTheDocument();
            expect(screen.getByText(/Back to Oppenheimer/i)).toBeInTheDocument();
        });
    });

    it('2. Loads and displays category pricing in INR minor unit conversion', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={['/shows/show-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId" element={<ShowDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pricing & Categories/i)).toBeInTheDocument();
            expect(screen.getByText('Premium')).toBeInTheDocument();
            expect(screen.getByText('Standard')).toBeInTheDocument();
            expect(screen.getByText(/₹500/i)).toBeInTheDocument();
            expect(screen.getByText(/₹300/i)).toBeInTheDocument();
        });
    });

    it('3. Renders venue seat topology preview with rows, cols and statuses', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={['/shows/show-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId" element={<ShowDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Venue Seating Layout Preview/i)).toBeInTheDocument();
            expect(screen.getByText(/Screen \/ Stage Direction/i)).toBeInTheDocument();
            expect(screen.getByTestId('seat-preview-A1')).toBeInTheDocument();
            expect(screen.getByTestId('seat-preview-A2')).toBeInTheDocument();
            expect(screen.getByTestId('seat-preview-B1')).toBeInTheDocument();
            expect(screen.getByText('3 Total Materialized Seats')).toBeInTheDocument();
        });
    });

    it('4. Confirms topology preview is read-only and does not invoke hold API', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={['/shows/show-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId" element={<ShowDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-preview-A1')).toBeInTheDocument();
        });

        // Click on a seat
        fireEvent.click(screen.getByTestId('seat-preview-A1'));

        // Verify fetch was never called with POST /customer/holds
        const fetchCalls = (globalThis.fetch as any).mock.calls;
        const holdPostCalls = fetchCalls.filter((call: any[]) =>
            typeof call[0] === 'string' && call[0].includes('/customer/holds') && call[1]?.method === 'POST'
        );
        expect(holdPostCalls.length).toBe(0);
    });

    it('5. Navigates to /shows/:showId/seats when Select Seats CTA is clicked', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={['/shows/show-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId" element={<ShowDetails />} />
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('select-seats-cta')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('select-seats-cta'));

        await waitFor(() => {
            expect(screen.getByText(/Reservation Summary/i)).toBeInTheDocument();
        });
    });

    it('6. Handles 404 Show Not Found with clean error message and retry CTA', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 404,
            json: async () => ({ error: 'Show not found' }),
        });

        render(
            <MemoryRouter initialEntries={['/shows/invalid-show-id']}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId" element={<ShowDetails />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Show Unavailable/i)).toBeInTheDocument();
            expect(screen.getByText(/Show not found/i)).toBeInTheDocument();
            expect(screen.getByText(/Retry Connection/i)).toBeInTheDocument();
        });
    });

    it('7. Protects show route from unauthenticated users', async () => {
        localStorage.clear();

        render(
            <MemoryRouter initialEntries={['/shows/show-1111-1111-1111-111111111111']}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/shows/:showId"
                            element={
                                <ProtectedRoute allowedRole="CUSTOMER">
                                    <ShowDetails />
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/login" element={<div>Customer Login Portal</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Customer Login Portal')).toBeInTheDocument();
        expect(screen.queryByText(/Oppenheimer/i)).not.toBeInTheDocument();
    });
});
