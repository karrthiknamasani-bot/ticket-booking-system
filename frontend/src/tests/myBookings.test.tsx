import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MyBookings } from '../pages/MyBookings';
import { customerApi } from '../api/customer';
import { CustomerBookingSummary } from '../types/customer';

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
        getBookings: vi.fn(),
        getBooking: vi.fn(),
        cancelBooking: vi.fn(),
        resendBookingEmail: vi.fn(),
        resendCancellationEmail: vi.fn(),
    },
}));

const mockBookings: CustomerBookingSummary[] = [
    {
        id: 'bkg-1',
        customer_id: 'cust-123',
        show_id: 'show-1',
        booking_reference: 'BKG-OPPEN123',
        idempotency_key: 'idemp-1',
        status: 'CONFIRMED',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        show_start_time: new Date(Date.now() + 86400000 * 2).toISOString(), // 2 days in future (Upcoming)
        show_end_time: new Date(Date.now() + 86400000 * 2 + 7200000).toISOString(),
        event_id: 'evt-1',
        event_title: 'Oppenheimer: 70mm IMAX',
        event_type: 'MOVIE',
        venue_id: 'ven-1',
        venue_name: 'PVR Grand IMAX, Screen 1',
        confirmation_email_status: 'SENT',
        cancellation_email_status: null,
        email_status: 'SENT',
        items: [
            { id: 'bi-1', show_seat_id: 'ss-1', price_at_booking_minor: 45000, row: 'E', col: '5', category_name: 'Premium' },
            { id: 'bi-2', show_seat_id: 'ss-2', price_at_booking_minor: 45000, row: 'E', col: '6', category_name: 'Premium' },
        ],
        total_amount_minor: 90000,
    },
    {
        id: 'bkg-2',
        customer_id: 'cust-123',
        show_id: 'show-2',
        booking_reference: 'BKG-COLDPLAY',
        idempotency_key: 'idemp-2',
        status: 'CONFIRMED',
        created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        updated_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        show_start_time: new Date(Date.now() - 86400000 * 5).toISOString(), // 5 days in past (Past)
        show_end_time: new Date(Date.now() - 86400000 * 5 + 10800000).toISOString(),
        event_id: 'evt-2',
        event_title: 'Coldplay: Music of the Spheres',
        event_type: 'CONCERT',
        venue_id: 'ven-2',
        venue_name: 'DY Patil Stadium',
        confirmation_email_status: 'PENDING',
        cancellation_email_status: null,
        email_status: 'PENDING',
        items: [
            { id: 'bi-3', show_seat_id: 'ss-3', price_at_booking_minor: 75000, row: 'A', col: '12', category_name: 'Lounge' },
        ],
        total_amount_minor: 75000,
    },
    {
        id: 'bkg-3',
        customer_id: 'cust-123',
        show_id: 'show-3',
        booking_reference: 'BKG-DUNE2CANCEL',
        idempotency_key: 'idemp-3',
        status: 'CANCELLED',
        created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
        updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
        show_start_time: new Date(Date.now() + 86400000 * 3).toISOString(),
        show_end_time: new Date(Date.now() + 86400000 * 3 + 7200000).toISOString(),
        event_id: 'evt-3',
        event_title: 'Dune: Part Two',
        event_type: 'MOVIE',
        venue_id: 'ven-1',
        venue_name: 'PVR Grand IMAX, Screen 2',
        confirmation_email_status: 'SENT',
        cancellation_email_status: 'SENT',
        email_status: 'SENT',
        items: [
            { id: 'bi-4', show_seat_id: 'ss-4', price_at_booking_minor: 30000, row: 'F', col: '1', category_name: 'Standard' },
        ],
        total_amount_minor: 30000,
    },
];

describe('MyBookings Component (Task F7)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.assign(navigator, {
            clipboard: {
                writeText: vi.fn().mockResolvedValue(undefined),
            },
        });
    });

    it('1. Renders empty state when user has no bookings', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValueOnce([]);

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('No Bookings Found')).toBeInTheDocument();
            expect(screen.getByText('Explore Events')).toBeInTheDocument();
        });
    });

    it('2. Renders list of booking cards with full details, seats, and status badges', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValueOnce(mockBookings);

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Oppenheimer: 70mm IMAX')).toBeInTheDocument();
            expect(screen.getByText('BKG-OPPEN123')).toBeInTheDocument();
            expect(screen.getByText(/Seat E5/i)).toBeInTheDocument();
            expect(screen.getByText(/Seat E6/i)).toBeInTheDocument();
            expect(screen.getByText('PVR Grand IMAX, Screen 1')).toBeInTheDocument();
            expect(screen.getByText('Coldplay: Music of the Spheres')).toBeInTheDocument();
            expect(screen.getByText('Dune: Part Two')).toBeInTheDocument();
        });

        // Check tabs
        expect(screen.getByRole('button', { name: /^All/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Upcoming/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Past/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Cancelled/i })).toBeInTheDocument();
    });

    it('3. Filters bookings by tab: Upcoming, Past, Cancelled', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValue(mockBookings);

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Oppenheimer: 70mm IMAX')).toBeInTheDocument();
        });

        // Switch to Upcoming
        fireEvent.click(screen.getByRole('button', { name: /^Upcoming/i }));
        expect(screen.getByText('Oppenheimer: 70mm IMAX')).toBeInTheDocument();
        expect(screen.queryByText('Coldplay: Music of the Spheres')).not.toBeInTheDocument();
        expect(screen.queryByText('Dune: Part Two')).not.toBeInTheDocument();

        // Switch to Past
        fireEvent.click(screen.getByRole('button', { name: /^Past/i }));
        expect(screen.queryByText('Oppenheimer: 70mm IMAX')).not.toBeInTheDocument();
        expect(screen.getByText('Coldplay: Music of the Spheres')).toBeInTheDocument();
        expect(screen.queryByText('Dune: Part Two')).not.toBeInTheDocument();

        // Switch to Cancelled
        fireEvent.click(screen.getByRole('button', { name: /^Cancelled/i }));
        expect(screen.queryByText('Oppenheimer: 70mm IMAX')).not.toBeInTheDocument();
        expect(screen.queryByText('Coldplay: Music of the Spheres')).not.toBeInTheDocument();
        expect(screen.getByText('Dune: Part Two')).toBeInTheDocument();
    });

    it('4. Copying reference code writes to navigator.clipboard', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValueOnce(mockBookings);

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('BKG-OPPEN123')).toBeInTheDocument();
        });

        const copyBtns = screen.getAllByTitle('Click to copy booking reference');
        fireEvent.click(copyBtns[0]);

        expect(navigator.clipboard.writeText).toHaveBeenCalledWith('BKG-OPPEN123');
    });

    it('5. Cancellation modal opens, allows canceling booking, and updates UI state', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValueOnce(mockBookings);
        vi.mocked(customerApi.cancelBooking).mockResolvedValueOnce({
            ...mockBookings[0],
            status: 'CANCELLED',
        });
        vi.mocked(customerApi.getBookings).mockResolvedValueOnce([
            { ...mockBookings[0], status: 'CANCELLED' },
            mockBookings[1],
            mockBookings[2],
        ]);

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Oppenheimer: 70mm IMAX')).toBeInTheDocument();
        });

        // Click Cancel Booking on upcoming booking
        const cancelBtn = screen.getByRole('button', { name: /cancel booking/i });
        fireEvent.click(cancelBtn);

        // Verify modal opened with warning
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText('Cancel this booking?')).toBeInTheDocument();
        expect(within(dialog).getByText(/This action cannot be undone/i)).toBeInTheDocument();

        // Confirm cancellation in modal
        const modalConfirmBtn = within(dialog).getByRole('button', { name: 'Cancel Booking' });
        fireEvent.click(modalConfirmBtn);

        await waitFor(() => {
            expect(customerApi.cancelBooking).toHaveBeenCalledWith('bkg-1');
            expect(screen.getByText(/Booking cancelled successfully/i)).toBeInTheDocument();
        });
    });

    it('6. Resend Confirmation and Resend Cancellation email triggers API calls', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValue(mockBookings);
        vi.mocked(customerApi.resendBookingEmail).mockResolvedValueOnce({
            message: 'Confirmation email queued',
            status: 'PENDING',
        });
        vi.mocked(customerApi.resendCancellationEmail).mockResolvedValueOnce({
            message: 'Cancellation email queued',
            status: 'PENDING',
        });

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Oppenheimer: 70mm IMAX')).toBeInTheDocument();
        });

        // Click first Resend Confirmation (on bkg-1)
        const resendConfBtns = screen.getAllByRole('button', { name: /resend confirmation/i });
        fireEvent.click(resendConfBtns[0]);

        await waitFor(() => {
            expect(customerApi.resendBookingEmail).toHaveBeenCalledWith('bkg-1');
        });

        // Click Resend Cancellation on Dune 2
        const resendCancelBtn = screen.getByRole('button', { name: /resend cancellation email/i });
        fireEvent.click(resendCancelBtn);

        await waitFor(() => {
            expect(customerApi.resendCancellationEmail).toHaveBeenCalledWith('bkg-3');
        });
    });

    it('7. View Ticket links to canonical F6 ticket viewer route', async () => {
        vi.mocked(customerApi.getBookings).mockResolvedValueOnce(mockBookings);

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Oppenheimer: 70mm IMAX')).toBeInTheDocument();
        });

        const viewTicketLinks = screen.getAllByRole('link', { name: /view ticket/i });
        expect(viewTicketLinks[0]).toHaveAttribute('href', '/bookings/bkg-1/ticket');
    });

    it('8. Displays error state with retry button on network failure', async () => {
        vi.mocked(customerApi.getBookings).mockRejectedValueOnce(new Error('Network disconnected'));

        render(
            <MemoryRouter>
                <MyBookings />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Unable to Load Bookings')).toBeInTheDocument();
            expect(screen.getByText('Network disconnected')).toBeInTheDocument();
            expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
        });
    });
});
