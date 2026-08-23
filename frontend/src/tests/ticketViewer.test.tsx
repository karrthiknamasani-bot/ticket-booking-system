import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { TicketViewer } from '../pages/TicketViewer';
import { customerApi } from '../api/customer';
import { BookingWithItems } from '../types/customer';

describe('TicketViewer Component (Task F6)', () => {
    const mockBookingId = 'bk-1111-1111-1111-111111111111';
    const mockShowId = 'show-1111-1111-1111-111111111111';
    const mockEventId = 'event-1111-1111-1111-111111111111';

    const mockBooking: BookingWithItems = {
        id: mockBookingId,
        customer_id: 'cust-1',
        show_id: mockShowId,
        status: 'CONFIRMED',
        booking_reference: 'BK-REAL-8F2K7Q',
        idempotency_key: 'idem-12345',
        created_at: '2026-08-27T10:00:00Z',
        updated_at: '2026-08-27T10:00:00Z',
        items: [
            {
                id: 'item-1',
                booking_id: mockBookingId,
                show_seat_id: 'seat-1',
                price_at_booking_minor: 50000,
                created_at: '2026-08-27T10:00:00Z',
            },
            {
                id: 'item-2',
                booking_id: mockBookingId,
                show_seat_id: 'seat-2',
                price_at_booking_minor: 50000,
                created_at: '2026-08-27T10:00:00Z',
            },
        ],
    };

    const mockShow = {
        id: mockShowId,
        event_id: mockEventId,
        venue_id: 'venue-1',
        start_time: '2026-08-27T18:30:00Z',
        end_time: '2026-08-27T21:30:00Z',
        booking_ends_at: '2026-08-27T18:00:00Z',
        status: 'SCHEDULED' as const,
        created_at: '2026-08-20T10:00:00Z',
    };

    const mockEvent = {
        id: mockEventId,
        title: 'CineTicket Demo Movie',
        type: 'MOVIE' as const,
        status: 'PUBLISHED' as const,
        organiser_id: 'org-1',
        created_at: '2026-08-20T10:00:00Z',
    };

    const mockSeats = [
        {
            id: 'seat-1',
            show_id: mockShowId,
            venue_seat_id: 'vs-1',
            venue_id: 'venue-1',
            status: 'BOOKED' as const,
            row: 'A',
            col: 2,
            category_name: 'PREMIUM',
            price_minor: 50000,
        },
        {
            id: 'seat-2',
            show_id: mockShowId,
            venue_seat_id: 'vs-2',
            venue_id: 'venue-1',
            status: 'BOOKED' as const,
            row: 'A',
            col: 3,
            category_name: 'PREMIUM',
            price_minor: 50000,
        },
    ];

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('cineticket_token', 'mock-jwt-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'cust-1', email: 'demo.customer@cineticket.test', role: 'CUSTOMER' })
        );

        vi.spyOn(customerApi, 'getBooking').mockResolvedValue(mockBooking);
        vi.spyOn(customerApi, 'getShow').mockResolvedValue(mockShow);
        vi.spyOn(customerApi, 'getEventById').mockResolvedValue(mockEvent);
        vi.spyOn(customerApi, 'getShowSeats').mockResolvedValue(mockSeats);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const renderTicketViewer = (bookingId: string = mockBookingId) => {
        return render(
            <MemoryRouter initialEntries={[`/bookings/${bookingId}/ticket`]}>
                <AuthProvider>
                    <Routes>
                        <Route
                            path="/bookings/:bookingId/ticket"
                            element={
                                <ProtectedRoute allowedRole="CUSTOMER">
                                    <TicketViewer />
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/login" element={<div>Customer Login Portal</div>} />
                        <Route path="/" element={<div>Customer Home</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );
    };

    it('1. Ticket page loads booking from backend API', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('CineTicket Demo Movie')).toBeInTheDocument();
        });

        expect(customerApi.getBooking).toHaveBeenCalledWith(mockBookingId);
        expect(customerApi.getShow).toHaveBeenCalledWith(mockShowId);
        expect(customerApi.getEventById).toHaveBeenCalledWith(mockEventId);
    });

    it('2. Displays real booking reference', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getAllByText('BK-REAL-8F2K7Q').length).toBeGreaterThan(0);
        });
    });

    it('3. Displays event title and type', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('CineTicket Demo Movie')).toBeInTheDocument();
        });
        expect(screen.getByText('MOVIE')).toBeInTheDocument();
    });

    it('4. Displays show date and formatted start/end times', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('Date & Showtime')).toBeInTheDocument();
        });

        expect(screen.getByText(/2026/i)).toBeInTheDocument();
    });

    it('5. Displays venue and screen info', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('CineTicket Grand Cinema')).toBeInTheDocument();
        });
        expect(screen.getByText(/Screen 1 · Dolby Atmos 4K Laser/i)).toBeInTheDocument();
    });

    it('6. Displays seats with Row, Column, and Category', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText(/Booked Seats/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/Row A · Seat 2/i)).toBeInTheDocument();
        expect(screen.getByText(/Row A · Seat 3/i)).toBeInTheDocument();
        expect(screen.getAllByText(/PREMIUM/i).length).toBeGreaterThan(0);
    });

    it('7. Displays total amount formatted in ₹ INR (₹1,000)', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText(/Total: ₹1,000/i)).toBeInTheDocument();
        });
    });

    it('8. Displays confirmed status badge', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('CONFIRMED')).toBeInTheDocument();
        });
    });

    it('9. Generates QR code using real booking reference', async () => {
        renderTicketViewer();

        await waitFor(() => {
            const qrImg = screen.getByRole('img', { name: /QR code for booking BK-REAL-8F2K7Q/i });
            expect(qrImg).toBeInTheDocument();
        });
    });

    it('10. QR code does not contain JWT, password, or secret tokens', async () => {
        renderTicketViewer();

        await waitFor(() => {
            const qrImg = screen.getByRole('img', { name: /QR code for booking BK-REAL-8F2K7Q/i });
            const label = qrImg.getAttribute('aria-label') || '';
            expect(label).not.toContain('mock-jwt-token');
            expect(label).not.toContain('password');
            expect(label).toEqual('QR code for booking BK-REAL-8F2K7Q');
        });
    });

    it('11. Copy booking reference copies real reference to clipboard', async () => {
        const writeTextMock = vi.fn().mockResolvedValue(undefined);
        Object.assign(navigator, {
            clipboard: {
                writeText: writeTextMock,
            },
        });

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /copy booking reference/i })).toBeInTheDocument();
        });

        const copyBtn = screen.getByRole('button', { name: /copy booking reference/i });
        fireEvent.click(copyBtn);

        expect(writeTextMock).toHaveBeenCalledWith('BK-REAL-8F2K7Q');
        await waitFor(() => {
            expect(screen.getByText('Copied!')).toBeInTheDocument();
        });
    });

    it('12. Print button triggers window.print()', async () => {
        const printMock = vi.fn();
        window.print = printMock;

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /print ticket/i })).toBeInTheDocument();
        });

        const printBtn = screen.getByRole('button', { name: /print ticket/i });
        fireEvent.click(printBtn);

        expect(printMock).toHaveBeenCalledTimes(1);
    });

    it('13. Print layout hides screen elements via print:hidden class', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /print ticket/i })).toBeInTheDocument();
        });

        const printButton = screen.getByRole('button', { name: /print ticket/i });
        expect(printButton.closest('[class*="print:hidden"]')).toBeInTheDocument();
    });

    it('14. Handles 401 unauthenticated session', async () => {
        vi.spyOn(customerApi, 'getBooking').mockRejectedValue({
            status: 401,
            message: 'Unauthorized',
        });

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('Your session has expired. Please sign in again.')).toBeInTheDocument();
        });
    });

    it('15. Handles 403 forbidden access', async () => {
        vi.spyOn(customerApi, 'getBooking').mockRejectedValue({
            status: 403,
            message: 'Forbidden',
        });

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText("You don't have access to this booking.")).toBeInTheDocument();
        });
    });

    it('16. Handles 404 booking not found', async () => {
        vi.spyOn(customerApi, 'getBooking').mockRejectedValue({
            status: 404,
            message: 'Booking not found',
        });

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('Booking not found.')).toBeInTheDocument();
        });
    });

    it('17. Handles 500 server error with retry button', async () => {
        vi.spyOn(customerApi, 'getBooking').mockRejectedValue({
            status: 500,
            message: 'Internal Server Error',
        });

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('Unable to load your ticket.')).toBeInTheDocument();
        });
        expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });

    it('18. Handles network connection error', async () => {
        vi.spyOn(customerApi, 'getBooking').mockRejectedValue(new Error('Network error'));

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('Unable to connect to CineTicket.')).toBeInTheDocument();
        });
    });

    it('19. Redirects unauthenticated access to /login', () => {
        localStorage.clear();

        renderTicketViewer();

        expect(screen.getByText('Customer Login Portal')).toBeInTheDocument();
    });

    it('20. Does not render ticket details if another customer booking is rejected with 403/404', async () => {
        vi.spyOn(customerApi, 'getBooking').mockRejectedValue({
            status: 403,
            message: 'Forbidden',
        });

        renderTicketViewer('other-customer-booking-id');

        await waitFor(() => {
            expect(screen.getByText("You don't have access to this booking.")).toBeInTheDocument();
        });

        expect(screen.queryByText('BK-REAL-8F2K7Q')).not.toBeInTheDocument();
        expect(screen.queryByText('CineTicket Demo Movie')).not.toBeInTheDocument();
    });

    it('21. Cancelled booking is displayed as CANCELLED rather than CONFIRMED', async () => {
        vi.spyOn(customerApi, 'getBooking').mockResolvedValue({
            ...mockBooking,
            status: 'CANCELLED',
        });

        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText('CANCELLED')).toBeInTheDocument();
        });

        expect(screen.getByText(/This booking has been cancelled and is no longer valid for entry./i)).toBeInTheDocument();
        expect(screen.queryByText('CONFIRMED')).not.toBeInTheDocument();
    });

    it('22. Renders email notice about ticket confirmation', async () => {
        renderTicketViewer();

        await waitFor(() => {
            expect(screen.getByText(/Your ticket confirmation will be sent to your registered email/i)).toBeInTheDocument();
        });
    });
});
