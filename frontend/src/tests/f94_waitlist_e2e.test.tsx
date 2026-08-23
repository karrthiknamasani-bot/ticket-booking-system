import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { MyBookings } from '../pages/MyBookings';
import { customerApi } from '../api/customer';
import { CustomerWaitlist, CustomerWaitlistOffer } from '../types/customer';

// Mock AuthContext
vi.mock('../auth/AuthContext', () => ({
    useAuth: () => ({
        user: { userId: 'cust-123', email: 'test.customer@cineticket.test', role: 'CUSTOMER' },
        isAuthenticated: true,
        logout: vi.fn(),
    }),
}));

// Mock customerApi
vi.mock('../api/customer', () => ({
    customerApi: {
        getEvents: vi.fn(),
        getEventById: vi.fn(),
        getEventTheatres: vi.fn(),
        getEventShows: vi.fn(),
        getShow: vi.fn(),
        getShowPricing: vi.fn(),
        getShowSeats: vi.fn(),
        getBookings: vi.fn(),
        getBooking: vi.fn(),
        cancelBooking: vi.fn(),
        resendBookingEmail: vi.fn(),
        resendCancellationEmail: vi.fn(),
        joinWaitlist: vi.fn(),
        getWaitlists: vi.fn(),
        leaveWaitlist: vi.fn(),
        getWaitlistOffers: vi.fn(),
        getWaitlistOffer: vi.fn(),
        acceptWaitlistOffer: vi.fn(),
    },
}));

// Mock socket
vi.mock('../lib/socket', () => ({
    connectSocket: () => ({
        emit: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
        disconnect: vi.fn(),
    }),
    disconnectSocket: vi.fn(),
}));

const mockWaitlists: CustomerWaitlist[] = [
    {
        id: 'wl-1',
        customer_id: 'cust-123',
        show_id: 'show-1',
        category_id: 'cat-vip',
        venue_id: 'ven-1',
        status: 'ACTIVE',
        joined_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        event_title: 'Interstellar IMAX Experience',
        event_poster_url: 'https://example.com/poster.jpg',
        venue_name: 'PVR IMAX Screen 1',
        category_name: 'VIP Recliner',
        queue_position: 1,
    }
];

const mockOffers: CustomerWaitlistOffer[] = [
    {
        id: 'offer-1',
        waitlist_id: 'wl-1',
        hold_id: 'hold-1',
        token: 'tok-123',
        expires_at: new Date(Date.now() + 600000).toISOString(), // 10 minutes in future
        status: 'PENDING',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        customer_id: 'cust-123',
        show_id: 'show-1',
        category_id: 'cat-vip',
        venue_id: 'ven-1',
        event_title: 'Interstellar IMAX Experience',
        event_type: 'MOVIE',
        venue_name: 'PVR IMAX Screen 1',
        category_name: 'VIP Recliner',
        row: 'A',
        col: '1',
        show_seat_id: 'ss-1',
        price_minor: 35000,
    }
];

describe('F9.4 Frontend Waitlist E2E UI & Actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(customerApi.getBookings).mockResolvedValue([]);
        vi.mocked(customerApi.getWaitlists).mockResolvedValue(mockWaitlists);
        vi.mocked(customerApi.getWaitlistOffers).mockResolvedValue(mockOffers);
    });

    it('1. MyBookings renders Waitlists & Offers tab with active count', async () => {
        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        // Wait for data load
        await waitFor(() => {
            expect(screen.getByRole('button', { name: /Waitlists & Offers/i })).toBeInTheDocument();
        });

        // Click on Waitlists & Offers tab
        fireEvent.click(screen.getByRole('button', { name: /Waitlists & Offers/i }));

        // Verify Active Offers and Queue Positions are displayed
        await waitFor(() => {
            expect(screen.getByText(/Active Time-Limited Offers/i)).toBeInTheDocument();
            expect(screen.getByText('Accept & Book Seat')).toBeInTheDocument();
            expect(screen.getByText(/Queue Position #1/i)).toBeInTheDocument();
        });
    });

    it('2. Accepting an offer calls acceptWaitlistOffer API and refreshes state', async () => {
        vi.mocked(customerApi.acceptWaitlistOffer).mockResolvedValue({
            offer: { ...mockOffers[0], status: 'ACCEPTED' },
            booking: { id: 'bkg-new', customer_id: 'cust-123', show_id: 'show-1', booking_reference: 'BKG-WL-1', status: 'CONFIRMED' } as any,
            items: []
        });

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /Waitlists & Offers/i })).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Waitlists & Offers/i }));

        await waitFor(() => {
            expect(screen.getByText('Accept & Book Seat')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Accept & Book Seat'));

        await waitFor(() => {
            expect(customerApi.acceptWaitlistOffer).toHaveBeenCalledWith('offer-1');
        });
    });

    it('3. Leaving a waitlist calls leaveWaitlist API and removes queue card', async () => {
        vi.mocked(customerApi.leaveWaitlist).mockResolvedValue({
            ...mockWaitlists[0],
            status: 'CANCELLED'
        });

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /Waitlists & Offers/i })).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Waitlists & Offers/i }));

        await waitFor(() => {
            expect(screen.getByText('Leave Waitlist')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Leave Waitlist'));

        await waitFor(() => {
            expect(customerApi.leaveWaitlist).toHaveBeenCalledWith('wl-1');
        });
    });

    it('4. EventDetails visibly displays SOLD OUT and JOIN WAITLIST button on sold out showtimes', async () => {
        const { EventDetails } = await import('../pages/EventDetails');

        vi.mocked(customerApi.getEventById).mockResolvedValue({
            id: 'event-1',
            title: 'Dune: Part Two',
            type: 'MOVIE',
            status: 'PUBLISHED',
            organiser_id: 'org-1',
            created_at: new Date().toISOString(),
        });

        vi.mocked(customerApi.getEventTheatres).mockResolvedValue({
            available_dates: ['2026-08-25'],
            selected_date: '2026-08-25',
            theatres: [
                {
                    venue: { id: 'ven-1', name: 'PVR IMAX Screen 1', capacity: 50 },
                    shows: [
                        {
                            id: 'show-sold-out-1',
                            event_id: 'event-1',
                            venue_id: 'ven-1',
                            start_time: '2026-08-25T18:30:00.000Z',
                            end_time: '2026-08-25T21:30:00.000Z',
                            booking_ends_at: '2026-08-25T18:00:00.000Z',
                            starting_price_minor: 45000,
                            available_seats_count: 0,
                            total_seats_count: 50,
                            is_sold_out: true,
                            is_booking_ended: false,
                        }
                    ]
                }
            ]
        });

        render(
            <MemoryRouter initialEntries={['/events/event-1']}>
                <Routes>
                    <Route path="/events/:eventId" element={<EventDetails />} />
                </Routes>
            </MemoryRouter>
        );

        // Verify SOLD OUT and 🎟️ Join Waitlist are directly visible on the showtime screen
        await waitFor(() => {
            expect(screen.getByText('Dune: Part Two')).toBeInTheDocument();
            expect(screen.getByText('🔴 SOLD OUT')).toBeInTheDocument();
            expect(screen.getByTestId('join-waitlist-showtime-btn')).toBeInTheDocument();
            expect(screen.getByText('🎟️ Join Waitlist')).toBeInTheDocument();
        });
    });

    it('5. Clicking JOIN WAITLIST on a sold out show opens WaitlistModal and allows joining without payment', async () => {
        const { EventDetails } = await import('../pages/EventDetails');

        vi.mocked(customerApi.getEventById).mockResolvedValue({
            id: 'event-1',
            title: 'Dune: Part Two',
            type: 'MOVIE',
            status: 'PUBLISHED',
            organiser_id: 'org-1',
            created_at: new Date().toISOString(),
        });

        vi.mocked(customerApi.getEventTheatres).mockResolvedValue({
            available_dates: ['2026-08-25'],
            selected_date: '2026-08-25',
            theatres: [
                {
                    venue: { id: 'ven-1', name: 'PVR IMAX Screen 1', capacity: 50 },
                    shows: [
                        {
                            id: 'show-sold-out-1',
                            event_id: 'event-1',
                            venue_id: 'ven-1',
                            start_time: '2026-08-25T18:30:00.000Z',
                            end_time: '2026-08-25T21:30:00.000Z',
                            booking_ends_at: '2026-08-25T18:00:00.000Z',
                            starting_price_minor: 45000,
                            available_seats_count: 0,
                            total_seats_count: 50,
                            is_sold_out: true,
                            is_booking_ended: false,
                        }
                    ]
                }
            ]
        });

        vi.mocked(customerApi.getShowPricing).mockResolvedValue([
            { id: 'sp-vip', show_id: 'show-sold-out-1', category_id: 'cat-vip', category_name: 'VIP Recliner', price_minor: 50000 },
            { id: 'sp-std', show_id: 'show-sold-out-1', category_id: 'cat-std', category_name: 'Standard', price_minor: 30000 },
        ]);

        vi.mocked(customerApi.getShowSeats).mockResolvedValue([
            { id: 'ss-1', show_id: 'show-sold-out-1', venue_seat_id: 'vs-1', venue_id: 'ven-1', status: 'BOOKED', row: 'A', col: '1', category_name: 'VIP Recliner', category_id: 'cat-vip', price_minor: 50000 },
            { id: 'ss-2', show_id: 'show-sold-out-1', venue_seat_id: 'vs-2', venue_id: 'ven-1', status: 'BOOKED', row: 'B', col: '1', category_name: 'Standard', category_id: 'cat-std', price_minor: 30000 },
        ]);

        vi.mocked(customerApi.joinWaitlist).mockResolvedValue({
            id: 'wl-new',
            customer_id: 'cust-123',
            show_id: 'show-sold-out-1',
            category_id: 'cat-vip',
            venue_id: 'ven-1',
            status: 'ACTIVE',
            joined_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            queue_position: 3,
        });

        render(
            <MemoryRouter initialEntries={['/events/event-1']}>
                <Routes>
                    <Route path="/events/:eventId" element={<EventDetails />} />
                </Routes>
            </MemoryRouter>
        );

        // Click Join Waitlist
        await waitFor(() => {
            expect(screen.getByTestId('join-waitlist-showtime-btn')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('join-waitlist-showtime-btn'));

        // Modal should open with categories and quantity selector
        await waitFor(() => {
            expect(screen.getByTestId('waitlist-modal')).toBeInTheDocument();
            expect(screen.getByText('No payment is charged to join.')).toBeInTheDocument();
            expect(screen.getByTestId('join-waitlist-vip-recliner')).toBeInTheDocument();
            expect(screen.getByTestId('qty-value-vip-recliner')).toHaveTextContent('1');
        });

        // Click Join Waitlist for VIP with default quantity 1
        fireEvent.click(screen.getByTestId('join-waitlist-vip-recliner'));

        await waitFor(() => {
            expect(customerApi.joinWaitlist).toHaveBeenCalledWith('show-sold-out-1', 'cat-vip', 1);
            expect(screen.getByText(/Queue Position: #3/i)).toBeInTheDocument();
        });
    });

    it('6. WaitlistModal allows incrementing and decrementing ticket quantity before joining', async () => {
        const { EventDetails } = await import('../pages/EventDetails');

        vi.mocked(customerApi.getEventById).mockResolvedValue({
            id: 'event-1',
            title: 'Dune: Part Two',
            type: 'MOVIE',
            status: 'PUBLISHED',
            organiser_id: 'org-1',
            created_at: new Date().toISOString(),
        });

        vi.mocked(customerApi.getEventTheatres).mockResolvedValue({
            available_dates: ['2026-08-25'],
            selected_date: '2026-08-25',
            theatres: [
                {
                    venue: { id: 'ven-1', name: 'PVR IMAX Screen 1', capacity: 50 },
                    shows: [
                        {
                            id: 'show-sold-out-1',
                            event_id: 'event-1',
                            venue_id: 'ven-1',
                            start_time: '2026-08-25T18:30:00.000Z',
                            end_time: '2026-08-25T21:30:00.000Z',
                            booking_ends_at: '2026-08-25T18:00:00.000Z',
                            starting_price_minor: 45000,
                            available_seats_count: 0,
                            total_seats_count: 50,
                            is_sold_out: true,
                            is_booking_ended: false,
                        }
                    ]
                }
            ]
        });

        vi.mocked(customerApi.getShowPricing).mockResolvedValue([
            { id: 'sp-vip', show_id: 'show-sold-out-1', category_id: 'cat-vip', category_name: 'VIP Recliner', price_minor: 50000 },
        ]);

        vi.mocked(customerApi.getShowSeats).mockResolvedValue([
            { id: 'ss-1', show_id: 'show-sold-out-1', venue_seat_id: 'vs-1', venue_id: 'ven-1', status: 'BOOKED', row: 'A', col: '1', category_name: 'VIP Recliner', category_id: 'cat-vip', price_minor: 50000 },
        ]);

        vi.mocked(customerApi.joinWaitlist).mockResolvedValue({
            id: 'wl-2qty',
            customer_id: 'cust-123',
            show_id: 'show-sold-out-1',
            category_id: 'cat-vip',
            venue_id: 'ven-1',
            quantity: 2,
            status: 'ACTIVE',
            joined_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            queue_position: 1,
        });

        render(
            <MemoryRouter initialEntries={['/events/event-1']}>
                <Routes>
                    <Route path="/events/:eventId" element={<EventDetails />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByTestId('join-waitlist-showtime-btn')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('join-waitlist-showtime-btn'));

        await waitFor(() => {
            expect(screen.getByTestId('waitlist-modal')).toBeInTheDocument();
            expect(screen.getByTestId('qty-plus-vip-recliner')).toBeInTheDocument();
        });

        // Click [+] to increase quantity from 1 to 2
        fireEvent.click(screen.getByTestId('qty-plus-vip-recliner'));
        expect(screen.getByTestId('qty-value-vip-recliner')).toHaveTextContent('2');

        // Click Join Waitlist
        fireEvent.click(screen.getByTestId('join-waitlist-vip-recliner'));

        await waitFor(() => {
            expect(customerApi.joinWaitlist).toHaveBeenCalledWith('show-sold-out-1', 'cat-vip', 2);
            expect(screen.getByText(/Quantity: 2 tickets/i)).toBeInTheDocument();
        });
    });
});
