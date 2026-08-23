import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { Checkout } from '../pages/Checkout';
import { BookingConfirmation } from '../pages/BookingConfirmation';
import { customerApi } from '../api/customer';

// Mock Lucide icons
vi.mock('lucide-react', async (importOriginal) => {
    const actual = await importOriginal<any>();
    return {
        ...actual,
    };
});

describe('Razorpay Checkout & Booking Confirmation Flow (Task F5-R)', () => {
    const mockShowId = 'show-1111-1111-1111-111111111111';
    const mockEventId = 'event-1111-1111-1111-111111111111';
    const mockHoldId = 'hold-1111-1111-1111-111111111111';

    const futureExpiry = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const pastExpiry = new Date(Date.now() - 10 * 1000).toISOString();

    const mockHold = {
        id: mockHoldId,
        customer_id: 'cust-1',
        show_id: mockShowId,
        expires_at: futureExpiry,
        status: 'ACTIVE' as const,
        created_at: new Date().toISOString(),
    };

    const mockShow = {
        id: mockShowId,
        event_id: mockEventId,
        venue_id: 'venue-1',
        start_time: '2026-08-28T18:30:00Z',
        end_time: '2026-08-28T21:30:00Z',
        booking_ends_at: '2026-08-28T18:00:00Z',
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

    const mockPricing = [
        { id: 'p-1', show_id: mockShowId, category_id: 'cat-1', price_minor: 50000, category_name: 'PREMIUM' },
        { id: 'p-2', show_id: mockShowId, category_id: 'cat-2', price_minor: 30000, category_name: 'STANDARD' },
    ];

    const mockSeats = [
        {
            id: 'seat-1',
            show_id: mockShowId,
            venue_seat_id: 'vs-1',
            venue_id: 'venue-1',
            status: 'HELD' as const,
            row: 'A',
            col: 1,
            category_name: 'PREMIUM',
            price_minor: 50000,
        },
        {
            id: 'seat-2',
            show_id: mockShowId,
            venue_seat_id: 'vs-2',
            venue_id: 'venue-1',
            status: 'HELD' as const,
            row: 'A',
            col: 2,
            category_name: 'PREMIUM',
            price_minor: 50000,
        },
    ];

    let capturedOptions: any = null;
    const mockOpen = vi.fn();
    const mockOn = vi.fn();

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('cineticket_token', 'mock-jwt-token');
        localStorage.setItem(
            'cineticket_user',
            JSON.stringify({ id: 'cust-1', email: 'demo.customer@cineticket.test', role: 'CUSTOMER' })
        );

        vi.spyOn(customerApi, 'getHold').mockResolvedValue({
            hold: mockHold,
            seats: ['seat-1', 'seat-2'],
        });
        vi.spyOn(customerApi, 'getShow').mockResolvedValue(mockShow);
        vi.spyOn(customerApi, 'getEventById').mockResolvedValue(mockEvent);
        vi.spyOn(customerApi, 'getShowPricing').mockResolvedValue(mockPricing);
        vi.spyOn(customerApi, 'getShowSeats').mockResolvedValue(mockSeats);

        vi.spyOn(customerApi, 'createPaymentOrder').mockResolvedValue({
            order_id: 'order_test_12345',
            amount: 100000,
            currency: 'INR',
            key_id: 'rzp_test_key_123',
            hold_id: mockHoldId,
        });

        capturedOptions = null;
        mockOpen.mockClear();
        mockOn.mockClear();

        window.Razorpay = vi.fn().mockImplementation(function (options: any) {
            capturedOptions = options;
            return {
                open: mockOpen,
                on: mockOn,
            };
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('1. Checkout loads active hold and event details', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('CineTicket Demo Movie')).toBeInTheDocument();
        });

        expect(screen.getByText('Row A · Seat 1')).toBeInTheDocument();
        expect(screen.getByText('Row A · Seat 2')).toBeInTheDocument();
    });

    it('2. Correct authoritative total amount is calculated and displayed', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('CineTicket Demo Movie')).toBeInTheDocument();
        });

        // 2 seats * 500 = 1000 INR
        const totalElements = screen.getAllByText('₹1,000');
        expect(totalElements.length).toBeGreaterThan(0);
        expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
    });

    it('3. Razorpay order information is requested from backend upon clicking Pay', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        const payButton = screen.getByText(/Pay ₹1,000 with Razorpay/i);
        fireEvent.click(payButton);

        await waitFor(() => {
            expect(customerApi.createPaymentOrder).toHaveBeenCalledWith(mockHoldId);
        });
    });

    it('4. Razorpay checkout modal opens with correct public key and order id', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(window.Razorpay).toHaveBeenCalled();
            expect(mockOpen).toHaveBeenCalled();
        });

        expect(capturedOptions.key).toBe('rzp_test_key_123');
        expect(capturedOptions.order_id).toBe('order_test_12345');
        expect(capturedOptions.amount).toBe(100000);
    });

    it('5. Payment cancellation in Razorpay modal is handled gracefully', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(mockOpen).toHaveBeenCalled();
        });

        // Trigger user modal dismissal
        capturedOptions.modal.ondismiss();

        await waitFor(() => {
            expect(screen.getByText(/Payment was cancelled. Your seat hold remains active/i)).toBeInTheDocument();
        });
    });

    it('6. Payment failure event is handled and displays error alert', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        let failureCallback: any;
        mockOn.mockImplementation((event: string, callback: any) => {
            if (event === 'payment.failed') {
                failureCallback = callback;
            }
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(mockOpen).toHaveBeenCalled();
        });

        if (failureCallback) {
            failureCallback({ error: { description: 'Bank server timeout' } });
        }

        await waitFor(() => {
            expect(screen.getByText(/Payment failed: Bank server timeout/i)).toBeInTheDocument();
        });
    });

    it('7. Successful Razorpay response is sent to backend with signature verification', async () => {
        const createBookingSpy = vi.spyOn(customerApi, 'createBooking').mockResolvedValue({
            booking: {
                id: 'bkg-123',
                customer_id: 'cust-1',
                show_id: mockShowId,
                status: 'CONFIRMED',
                booking_reference: 'BKG-SUCCESS1',
                idempotency_key: 'idem-1',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
            items: [
                { id: 'item-1', booking_id: 'bkg-123', show_seat_id: 'seat-1', price_at_booking_minor: 50000, created_at: new Date().toISOString() },
                { id: 'item-2', booking_id: 'bkg-123', show_seat_id: 'seat-2', price_at_booking_minor: 50000, created_at: new Date().toISOString() },
            ],
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                        <Route path="/bookings/:bookingId/confirmation" element={<div>Booking Confirmation Page</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(mockOpen).toHaveBeenCalled();
        });

        // Trigger Razorpay success callback
        await capturedOptions.handler({
            razorpay_order_id: 'order_test_12345',
            razorpay_payment_id: 'pay_test_99999',
            razorpay_signature: 'valid_signature_hash',
        });

        await waitFor(() => {
            expect(createBookingSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    hold_id: mockHoldId,
                    payment: {
                        razorpay_order_id: 'order_test_12345',
                        razorpay_payment_id: 'pay_test_99999',
                        razorpay_signature: 'valid_signature_hash',
                    },
                })
            );
        });
    });

    it('8. Backend verification success navigates to booking confirmation', async () => {
        vi.spyOn(customerApi, 'createBooking').mockResolvedValue({
            booking: {
                id: 'bkg-123',
                customer_id: 'cust-1',
                show_id: mockShowId,
                status: 'CONFIRMED',
                booking_reference: 'BKG-SUCCESS1',
                idempotency_key: 'idem-1',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
            items: [],
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                        <Route path="/bookings/:bookingId/confirmation" element={<div>Booking Confirmation Page</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(mockOpen).toHaveBeenCalled();
        });

        await capturedOptions.handler({
            razorpay_order_id: 'order_test_12345',
            razorpay_payment_id: 'pay_test_99999',
            razorpay_signature: 'valid_signature_hash',
        });

        await waitFor(() => {
            expect(screen.getByText('Booking Confirmation Page')).toBeInTheDocument();
        });
    });

    it('9. Invalid signature error does not confirm booking and displays error', async () => {
        vi.spyOn(customerApi, 'createBooking').mockRejectedValue({
            status: 400,
            message: 'Invalid payment signature',
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(mockOpen).toHaveBeenCalled();
        });

        await capturedOptions.handler({
            razorpay_order_id: 'order_test_12345',
            razorpay_payment_id: 'pay_test_99999',
            razorpay_signature: 'tampered_signature',
        });

        await waitFor(() => {
            expect(screen.getByText(/Payment signature verification failed/i)).toBeInTheDocument();
        });
    });

    it('10. Expired hold displays expiration screen and blocks payment', async () => {
        vi.spyOn(customerApi, 'getHold').mockResolvedValue({
            hold: {
                ...mockHold,
                expires_at: pastExpiry,
            },
            seats: ['seat-1'],
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Your seat hold has expired/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/Return to Seat Selection/i)).toBeInTheDocument();
    });

    it('11. Preserves idempotency key across retry requests for the same hold', async () => {
        localStorage.setItem(`cineticket_idempotency_${mockHoldId}`, 'test-custom-idempotency-key');

        const createBookingSpy = vi.spyOn(customerApi, 'createBooking').mockResolvedValue({
            booking: {
                id: 'bkg-123',
                customer_id: 'cust-1',
                show_id: mockShowId,
                status: 'CONFIRMED',
                booking_reference: 'BKG-IDEM1',
                idempotency_key: 'test-custom-idempotency-key',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
            items: [],
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(mockOpen).toHaveBeenCalled();
        });

        await capturedOptions.handler({
            razorpay_order_id: 'order_test_12345',
            razorpay_payment_id: 'pay_test_99999',
            razorpay_signature: 'valid_signature_hash',
        });

        await waitFor(() => {
            expect(createBookingSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    idempotency_key: 'test-custom-idempotency-key',
                })
            );
        });
    });

    it('12. Existing F4 hold behavior and countdown remain intact', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Seats held for/i)).toBeInTheDocument();
        });

        expect(screen.getByText('Row A · Seat 1')).toBeInTheDocument();
        expect(screen.getByText('Row A · Seat 2')).toBeInTheDocument();
    });

    it('13. Booking confirmation links to F6 digital ticket viewer', async () => {
        const mockBooking = {
            id: 'bkg-confirmed-1',
            customer_id: 'cust-1',
            show_id: mockShowId,
            status: 'CONFIRMED' as const,
            booking_reference: 'BKG-TICKET123',
            idempotency_key: 'idem-key',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/bookings/${mockBooking.id}/confirmation`,
                        state: {
                            booking: mockBooking,
                            items: [],
                            show: mockShow,
                            event: mockEvent,
                            seats: mockSeats,
                        },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/bookings/:bookingId/confirmation" element={<BookingConfirmation />} />
                        <Route path="/bookings/:bookingId/ticket" element={<div>Digital Ticket Page</div>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('BKG-TICKET123')).toBeInTheDocument();
        });

        const viewTicketLink = screen.getByText('View Ticket').closest('a');
        expect(viewTicketLink).toHaveAttribute('href', `/bookings/${mockBooking.id}/ticket`);
    });

    it('14. Hold survives checkout page refresh using localStorage', async () => {
        localStorage.setItem(`cineticket_active_hold_${mockShowId}`, mockHoldId);

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        // No location.state (simulates browser refresh)
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('CineTicket Demo Movie')).toBeInTheDocument();
        });

        expect(screen.getByText('Row A · Seat 1')).toBeInTheDocument();
        expect(screen.getByText('Row A · Seat 2')).toBeInTheDocument();
        expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        expect(screen.queryByText(/Your seat hold could not be found/i)).not.toBeInTheDocument();
    });

    it('15. Missing hold displays clean unavailable state with Back to Seat Selection', async () => {
        vi.spyOn(customerApi, 'getHold').mockRejectedValue({
            status: 404,
            message: 'Hold not found',
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: 'non-existent-hold' },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Your seat hold could not be found/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/Back to Seat Selection/i)).toBeInTheDocument();
        expect(screen.queryByText(/Pay ₹1,000 with Razorpay/i)).not.toBeInTheDocument();
    });

    it('16. Hold with mismatched show_id is rejected and displays unavailable state', async () => {
        vi.spyOn(customerApi, 'getHold').mockResolvedValue({
            hold: {
                ...mockHold,
                show_id: 'different-show-id',
            },
            seats: ['seat-1'],
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Your seat hold could not be found/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/Back to Seat Selection/i)).toBeInTheDocument();
        expect(screen.queryByText(/Pay ₹1,000 with Razorpay/i)).not.toBeInTheDocument();
    });

    it('17. Razorpay create-order failure transitions to unavailable state without contradictory seats', async () => {
        vi.spyOn(customerApi, 'createPaymentOrder').mockRejectedValue({
            status: 404,
            message: 'Hold not found or does not belong to customer',
        });

        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText(/Pay ₹1,000 with Razorpay/i));

        await waitFor(() => {
            expect(screen.getByText(/Your seat hold could not be found/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/Back to Seat Selection/i)).toBeInTheDocument();
        expect(screen.queryByText(/Pay ₹1,000 with Razorpay/i)).not.toBeInTheDocument();
    });

    it('18. Valid active hold never shows contradictory error banner', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: `/shows/${mockShowId}/checkout`,
                        state: { holdId: mockHoldId },
                    },
                ]}
            >
                <AuthProvider>
                    <Routes>
                        <Route path="/shows/:showId/checkout" element={<Checkout />} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('CineTicket Demo Movie')).toBeInTheDocument();
        });

        expect(screen.queryByText(/Your seat hold could not be found/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Your seat hold has expired/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Pay ₹1,000 with Razorpay/i)).toBeEnabled();
    });
});
