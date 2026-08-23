import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { SeatSelection } from '../pages/SeatSelection';
import { CheckoutPlaceholder } from '../pages/CheckoutPlaceholder';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import * as socketModule from '../lib/socket';

describe('Interactive Real-Time Seat Map & Holding Flow (F4)', () => {
    const showId = 'show-1111-1111-1111-111111111111';

    const mockShow = {
        id: showId,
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
        title: 'Interstellar Live',
        type: 'CONCERT',
        status: 'PUBLISHED',
        organiser_id: 'org-1',
        created_at: '2026-08-20T10:00:00.000Z',
    };

    const mockSeats = [
        {
            id: 'seat-a1',
            show_id: showId,
            venue_seat_id: 'vs-a1',
            venue_id: 'venue-1',
            status: 'AVAILABLE',
            row: 'A',
            col: '1',
            category_name: 'VIP',
            price_minor: 50000,
        },
        {
            id: 'seat-a2',
            show_id: showId,
            venue_seat_id: 'vs-a2',
            venue_id: 'venue-1',
            status: 'AVAILABLE',
            row: 'A',
            col: '2',
            category_name: 'VIP',
            price_minor: 50000,
        },
        {
            id: 'seat-b1',
            show_id: showId,
            venue_seat_id: 'vs-b1',
            venue_id: 'venue-1',
            status: 'HELD',
            row: 'B',
            col: '1',
            category_name: 'Standard',
            price_minor: 30000,
        },
        {
            id: 'seat-b2',
            show_id: showId,
            venue_seat_id: 'vs-b2',
            venue_id: 'venue-1',
            status: 'BOOKED',
            row: 'B',
            col: '2',
            category_name: 'Standard',
            price_minor: 30000,
        },
    ];

    let mockSocket: any;
    let socketCallbacks: Record<string, Function[]> = {};

    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
        socketCallbacks = {};

        localStorage.setItem('cineticket_token', 'mock-jwt-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'cust-1', email: 'customer@cineticket.com', role: 'CUSTOMER' })
        );

        mockSocket = {
            connected: true,
            connect: vi.fn(),
            disconnect: vi.fn(),
            emit: vi.fn(),
            on: vi.fn((event: string, cb: Function) => {
                if (!socketCallbacks[event]) socketCallbacks[event] = [];
                socketCallbacks[event].push(cb);
            }),
            off: vi.fn((event: string, cb?: Function) => {
                if (socketCallbacks[event]) {
                    if (cb) {
                        socketCallbacks[event] = socketCallbacks[event].filter((c) => c !== cb);
                    } else {
                        delete socketCallbacks[event];
                    }
                }
            }),
            io: {
                on: vi.fn(),
                off: vi.fn(),
            },
        };

        vi.spyOn(socketModule, 'getSocket').mockReturnValue(mockSocket);
    });

    const setupFetchMock = (customHoldHandler?: (body: any) => Promise<any>) => {
        globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            if (url.includes('/customer/holds') && init?.method === 'POST') {
                const body = JSON.parse(init.body as string);
                if (customHoldHandler) {
                    return customHoldHandler(body);
                }
                return Promise.resolve({
                    ok: true,
                    status: 201,
                    json: async () => ({
                        id: 'hold-123',
                        customer_id: 'cust-1',
                        show_id: showId,
                        expires_at: new Date(Date.now() + 600000).toISOString(), // 10 mins from now
                        status: 'ACTIVE',
                        created_at: new Date().toISOString(),
                    }),
                });
            }

            if (url.includes('/customer/holds/hold-123') && init?.method === 'DELETE') {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        id: 'hold-123',
                        status: 'CANCELLED',
                    }),
                });
            }

            if (url.includes('/seats')) {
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

            return Promise.reject(new Error('Unknown endpoint: ' + url));
        });
    };

    it('1. Renders interactive seat map with initial backend seat data', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByRole('heading', { name: /Interstellar Live/i })).toBeInTheDocument();
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
            expect(screen.getByTestId('seat-A2')).toBeInTheDocument();
            expect(screen.getByTestId('seat-B1')).toBeInTheDocument();
            expect(screen.getByTestId('seat-B2')).toBeInTheDocument();
        });
    });

    it('2. Selecting and deselecting an available seat updates local selection and running total', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        // Initially total is 0
        expect(screen.getByTestId('selected-total')).toHaveTextContent('₹0');

        // Click Seat A1 (₹500)
        fireEvent.click(screen.getByTestId('seat-A1'));
        await waitFor(() => {
            expect(screen.getByTestId('selected-total')).toHaveTextContent('₹500');
            expect(screen.getByText('1 Seat')).toBeInTheDocument();
        });

        // Click Seat A2 (₹500) -> Total ₹1,000
        fireEvent.click(screen.getByTestId('seat-A2'));
        await waitFor(() => {
            expect(screen.getByTestId('selected-total')).toHaveTextContent('₹1,000');
            expect(screen.getByText('2 Seats')).toBeInTheDocument();
        });

        // Deselect Seat A1 -> Total ₹500
        fireEvent.click(screen.getByTestId('seat-A1'));
        await waitFor(() => {
            expect(screen.getByTestId('selected-total')).toHaveTextContent('₹500');
            expect(screen.getByText('1 Seat')).toBeInTheDocument();
        });
    });

    it('3. Held and Booked seats are disabled and cannot be selected', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-B1')).toBeInTheDocument();
            expect(screen.getByTestId('seat-B2')).toBeInTheDocument();
        });

        const heldSeat = screen.getByTestId('seat-B1');
        const bookedSeat = screen.getByTestId('seat-B2');

        expect(heldSeat).toBeDisabled();
        expect(bookedSeat).toBeDisabled();

        fireEvent.click(heldSeat);
        fireEvent.click(bookedSeat);

        expect(screen.getByTestId('selected-total')).toHaveTextContent('₹0');
    });

    it('4. Creates hold via POST /customer/holds and starts countdown timer', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                        <Route path="/shows/:showId/checkout" element={<CheckoutPlaceholder />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('seat-A1'));

        const holdButton = screen.getByTestId('hold-seats-button');
        expect(holdButton).toBeEnabled();

        fireEvent.click(holdButton);

        await waitFor(() => {
            expect(screen.getByTestId('hold-timer')).toBeInTheDocument();
            expect(screen.getByTestId('checkout-button')).toBeInTheDocument();
            expect(screen.getByTestId('release-hold-button')).toBeInTheDocument();
        });

        // Check POST /customer/holds call arguments
        const fetchCalls = (globalThis.fetch as any).mock.calls;
        const holdPostCall = fetchCalls.find((call: any[]) =>
            typeof call[0] === 'string' && call[0].includes('/customer/holds') && call[1]?.method === 'POST'
        );
        expect(holdPostCall).toBeDefined();
        const payload = JSON.parse(holdPostCall[1].body);
        expect(payload.show_id).toBe(showId);
        expect(payload.show_seat_ids).toEqual(['seat-a1']);
    });

    it('5. Handles 409 Conflict gracefully when seat was taken concurrently', async () => {
        setupFetchMock(async () => {
            return Promise.resolve({
                ok: false,
                status: 409,
                json: async () => ({ error: 'CONFLICT: One or more seats are already HELD' }),
            });
        });

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('seat-A1'));
        fireEvent.click(screen.getByTestId('hold-seats-button'));

        await waitFor(() => {
            expect(screen.getByText(/One or more selected seats were just taken/i)).toBeInTheDocument();
        });
    });

    it('6. Release Hold triggers DELETE /customer/holds/:holdId and resets hold state', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('seat-A1'));
        fireEvent.click(screen.getByTestId('hold-seats-button'));

        await waitFor(() => {
            expect(screen.getByTestId('release-hold-button')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('release-hold-button'));

        await waitFor(() => {
            expect(screen.queryByTestId('hold-timer')).not.toBeInTheDocument();
            expect(screen.getByTestId('hold-seats-button')).toBeInTheDocument();
        });

        // Verify DELETE /customer/holds/hold-123 was sent
        const fetchCalls = (globalThis.fetch as any).mock.calls;
        const deleteCall = fetchCalls.find((call: any[]) =>
            typeof call[0] === 'string' && call[0].includes('/customer/holds/hold-123') && call[1]?.method === 'DELETE'
        );
        expect(deleteCall).toBeDefined();
    });

    it('7. WebSocket seat_update event updates seat status live and deselects conflicting seats', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        // Select A1
        fireEvent.click(screen.getByTestId('seat-A1'));
        expect(screen.getByTestId('selected-total')).toHaveTextContent('₹500');

        // Simulate incoming WebSocket broadcast that A1 was held by someone else
        const seatUpdateHandlers = socketCallbacks['seat_update'];
        expect(seatUpdateHandlers).toBeDefined();
        seatUpdateHandlers.forEach((handler) => handler({ show_seat_id: 'seat-a1', status: 'HELD' }));

        await waitFor(() => {
            expect(screen.getByText(/reserved by another customer/i)).toBeInTheDocument();
            expect(screen.getByTestId('selected-total')).toHaveTextContent('₹0');
        });
    });

    it('8. Navigates to checkout when Continue to Checkout is clicked during active hold', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                        <Route path="/shows/:showId/checkout" element={<CheckoutPlaceholder />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('seat-A1'));
        fireEvent.click(screen.getByTestId('hold-seats-button'));

        await waitFor(() => {
            expect(screen.getByTestId('checkout-button')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('checkout-button'));

        await waitFor(() => {
            expect(screen.getByText(/Checkout & Payment Gateway/i)).toBeInTheDocument();
        });
    });

    it('10. Hold expiry clears local hold state and displays expiration notification', async () => {
        // Setup hold that expires almost immediately
        globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            if (url.includes('/customer/holds') && init?.method === 'POST') {
                return Promise.resolve({
                    ok: true,
                    status: 201,
                    json: async () => ({
                        id: 'hold-123',
                        customer_id: 'cust-1',
                        show_id: showId,
                        expires_at: new Date(Date.now() + 500).toISOString(),
                        status: 'ACTIVE',
                        created_at: new Date().toISOString(),
                    }),
                });
            }

            if (url.includes('/seats')) {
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

            return Promise.reject(new Error('Unknown endpoint: ' + url));
        });

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('seat-A1'));
        fireEvent.click(screen.getByTestId('hold-seats-button'));

        await waitFor(() => {
            expect(screen.getByTestId('hold-timer')).toBeInTheDocument();
        });

        // Wait for timer expiry
        await waitFor(
            () => {
                expect(screen.getByText(/Your seat hold has expired/i)).toBeInTheDocument();
            },
            { timeout: 3000 }
        );
    });

    it('11. Restores active hold on initial page load if saved in localStorage', async () => {
        localStorage.setItem(`cineticket_active_hold_${showId}`, 'hold-saved-123');

        globalThis.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/customer/holds/hold-saved-123')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        hold: {
                            id: 'hold-saved-123',
                            customer_id: 'cust-1',
                            show_id: showId,
                            expires_at: new Date(Date.now() + 300000).toISOString(),
                            status: 'ACTIVE',
                            created_at: new Date().toISOString(),
                        },
                        seats: ['seat-a1'],
                    }),
                });
            }

            if (url.includes('/seats')) {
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

            return Promise.reject(new Error('Unknown endpoint: ' + url));
        });

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('hold-timer')).toBeInTheDocument();
            expect(screen.getByTestId('checkout-button')).toBeInTheDocument();
        });
    });

    it('12. Emits unsubscribe on unmount to clean up WebSocket show room', async () => {
        setupFetchMock();

        const { unmount } = render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        unmount();

        expect(mockSocket.emit).toHaveBeenCalledWith('unsubscribe', showId);
    });

    it('13. Protects seat selection page from unauthenticated users', async () => {
        localStorage.clear();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/shows/:showId/seats"
                            element={
                                <ProtectedRoute allowedRole="CUSTOMER">
                                    <SeatSelection />
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/login" element={<div>Customer Login Portal</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        expect(screen.getByText('Customer Login Portal')).toBeInTheDocument();
        expect(screen.queryByText(/Interstellar Live/i)).not.toBeInTheDocument();
    });

    it('14. Displays dynamic Seat Categories in legend with correct formatted prices', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Seat Categories')).toBeInTheDocument();
        });

        expect(screen.getByTestId('category-legend-VIP')).toBeInTheDocument();
        expect(screen.getByTestId('category-legend-Standard')).toBeInTheDocument();
        expect(screen.getByText(/VIP/i)).toBeInTheDocument();
        expect(screen.getByText(/₹500/i)).toBeInTheDocument();
        expect(screen.getByText(/Standard/i)).toBeInTheDocument();
        expect(screen.getByText(/₹300/i)).toBeInTheDocument();
    });

    it('15. Exposes accessible seat information including category, price, and status in aria-label', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        const seatA1 = screen.getByTestId('seat-A1');
        expect(seatA1).toHaveAttribute('aria-label', 'Seat A1, VIP, ₹500, Available');

        const seatB1 = screen.getByTestId('seat-B1');
        expect(seatB1).toHaveAttribute('aria-label', 'Seat B1, Standard, ₹300, Reserved / Held');

        const seatB2 = screen.getByTestId('seat-B2');
        expect(seatB2).toHaveAttribute('aria-label', 'Seat B2, Standard, ₹300, Booked');
    });

    it('16. Exposes category information in seat title/tooltip hover state', async () => {
        setupFetchMock();

        render(
            <MemoryRouter initialEntries={[`/shows/${showId}/seats`]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/seats" element={<SeatSelection />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('seat-A1')).toBeInTheDocument();
        });

        const seatA1 = screen.getByTestId('seat-A1');
        expect(seatA1).toHaveAttribute('title', 'Seat A1\nVIP\n₹500\nAvailable');
    });
});
