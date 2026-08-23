import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { CheckoutSeatList } from '../components/customer/CheckoutSeatList';
import { CheckoutOrderSummary } from '../components/customer/CheckoutOrderSummary';
import { RazorpayPayment } from '../components/customer/RazorpayPayment';
import { loadRazorpayScript, RazorpayResponse } from '../lib/razorpay';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { customerApi } from '../api/customer';
import { Show, Event, ShowSeat, Hold } from '../types/customer';
import {
    Film,
    MapPin,
    Calendar,
    Clock,
    ArrowLeft,
    AlertCircle,
    Lock,
} from 'lucide-react';

type HoldState = 'LOADING' | 'VALID' | 'NOT_FOUND' | 'EXPIRED';

export const Checkout: React.FC = () => {
    const { showId } = useParams<{ showId: string }>();
    const navigate = useNavigate();
    const location = useLocation();

    const [show, setShow] = useState<Show | null>(null);
    const [event, setEvent] = useState<Event | null>(null);
    const [hold, setHold] = useState<Hold | null>(null);
    const [seats, setSeats] = useState<ShowSeat[]>([]);

    const [holdState, setHoldState] = useState<HoldState>('LOADING');
    const [isProcessing, setIsProcessing] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [errorType, setErrorType] = useState<'GENERAL' | 'CONFLICT' | 'AUTH'>('GENERAL');

    // Idempotency key reference
    const idempotencyKeyRef = useRef<string>('');

    const clearHoldStorage = useCallback(() => {
        if (showId) {
            localStorage.removeItem(`cineticket_active_hold_${showId}`);
        }
        localStorage.removeItem('cineticket_active_hold');
    }, [showId]);

    const loadCheckoutData = useCallback(async () => {
        if (!showId) return;

        setHoldState('LOADING');
        setErrorMessage(null);

        try {
            // 1. Determine active hold ID (from route state or localStorage scoped to show)
            const savedHoldId =
                (location.state as any)?.holdId ||
                localStorage.getItem(`cineticket_active_hold_${showId}`) ||
                localStorage.getItem('cineticket_active_hold');

            if (!savedHoldId) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('NOT_FOUND');
                return;
            }

            // 2. Fetch authoritative hold details from backend
            let holdResponse;
            try {
                holdResponse = await customerApi.getHold(savedHoldId);
            } catch (err: any) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('NOT_FOUND');
                return;
            }

            const currentHold = holdResponse?.hold;
            if (!currentHold) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('NOT_FOUND');
                return;
            }

            // 3. Verify hold show_id matches current route show
            if (currentHold.show_id !== showId) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('NOT_FOUND');
                return;
            }

            // 4. Verify hold status is ACTIVE and expires_at is in future
            const isExpired = new Date(currentHold.expires_at).getTime() <= Date.now();
            if (currentHold.status !== 'ACTIVE' || isExpired) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('EXPIRED');
                return;
            }

            // 5. Initialize or retrieve persistent idempotency key for this hold
            let existingKey = localStorage.getItem(`cineticket_idempotency_${currentHold.id}`);
            if (!existingKey) {
                existingKey = crypto.randomUUID();
                localStorage.setItem(`cineticket_idempotency_${currentHold.id}`, existingKey);
            }
            idempotencyKeyRef.current = existingKey;

            // 6. Concurrently fetch show, seats, pricing, and event
            const [showData, seatsData, pricingData] = await Promise.all([
                customerApi.getShow(showId),
                customerApi.getShowSeats(showId),
                customerApi.getShowPricing(showId),
            ]);

            setShow(showData);

            const eventData = await customerApi.getEventById(showData.event_id);
            setEvent(eventData);

            // Filter and price the seats that belong to this hold
            const heldSeatIds = holdResponse.seats || [];
            const matchingSeats = seatsData
                .filter((s) => heldSeatIds.includes(s.id))
                .map((seat) => {
                    const priceInfo = pricingData.find((p) => p.category_name === seat.category_name);
                    return {
                        ...seat,
                        price_minor: priceInfo ? priceInfo.price_minor : seat.price_minor || 0,
                    };
                });

            if (matchingSeats.length === 0) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('NOT_FOUND');
                return;
            }

            setHold(currentHold);
            setSeats(matchingSeats);
            setHoldState('VALID');
        } catch (err: any) {
            setHold(null);
            setSeats([]);
            setHoldState('NOT_FOUND');
            setErrorMessage(err.message || 'Failed to load checkout details. Please try again.');
        }
    }, [showId, location.state, clearHoldStorage]);

    useEffect(() => {
        loadCheckoutData();
    }, [loadCheckoutData]);

    const handleExpire = () => {
        setHold(null);
        setSeats([]);
        setHoldState('EXPIRED');
        clearHoldStorage();
    };

    const handleInitiateRazorpayPayment = async () => {
        if (holdState !== 'VALID' || !hold || !showId || isProcessing) return;

        // Check if hold expired locally before creating order
        if (new Date(hold.expires_at).getTime() <= Date.now()) {
            handleExpire();
            return;
        }

        setIsProcessing(true);
        setErrorMessage(null);

        try {
            // 1. Ensure Razorpay Checkout script is loaded
            await loadRazorpayScript();

            if (!window.Razorpay) {
                throw new Error('Razorpay SDK failed to initialize. Please check your network connection.');
            }

            // 2. Request backend to create Razorpay Order
            const orderInfo = await customerApi.createPaymentOrder(hold.id);

            // 3. Configure Razorpay checkout options
            const options = {
                key: orderInfo.key_id,
                amount: orderInfo.amount,
                currency: orderInfo.currency || 'INR',
                name: 'CineTicket',
                description: `${event?.title || 'Event'} - ${seats.length} Tickets`,
                order_id: orderInfo.order_id,
                handler: async (response: RazorpayResponse) => {
                    try {
                        const res = await customerApi.createBooking({
                            hold_id: hold.id,
                            idempotency_key: idempotencyKeyRef.current || crypto.randomUUID(),
                            payment: {
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_signature: response.razorpay_signature,
                            },
                        });

                        // Clear active hold references on successful conversion
                        clearHoldStorage();
                        if (hold.id) {
                            localStorage.removeItem(`cineticket_idempotency_${hold.id}`);
                        }

                        // Navigate to F5 Booking Confirmation Gateway
                        const bookingId = res.booking.id;
                        navigate(`/bookings/${bookingId}/confirmation`, {
                            replace: true,
                            state: {
                                booking: res.booking,
                                items: res.items,
                                show,
                                event,
                                seats,
                            },
                        });
                    } catch (err: any) {
                        setIsProcessing(false);
                        const status = err.status;
                        const message = err.message || '';

                        if (status === 400 && message.includes('signature')) {
                            setErrorType('GENERAL');
                            setErrorMessage('Payment signature verification failed. Your card has not been charged.');
                        } else if (status === 404) {
                            setHold(null);
                            setSeats([]);
                            clearHoldStorage();
                            setHoldState('NOT_FOUND');
                        } else if (status === 409 || message.includes('CONFLICT') || message.includes('expired')) {
                            setHold(null);
                            setSeats([]);
                            clearHoldStorage();
                            setHoldState('EXPIRED');
                        } else {
                            setErrorType('GENERAL');
                            setErrorMessage(message || 'Unable to confirm booking. Reconciling transaction.');
                        }
                    }
                },
                modal: {
                    ondismiss: () => {
                        setIsProcessing(false);
                        setErrorMessage('Payment was cancelled. Your seat hold remains active.');
                    },
                },
                theme: {
                    color: '#7C5CFF',
                },
            };

            const rzp = new window.Razorpay(options);
            rzp.on?.('payment.failed', (response: any) => {
                setIsProcessing(false);
                setErrorMessage(`Payment failed: ${response?.error?.description || 'Transaction declined'}`);
            });
            rzp.open();
        } catch (err: any) {
            setIsProcessing(false);
            const status = err.status;
            const message = err.message || '';

            if (status === 404 || message.includes('not found')) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('NOT_FOUND');
            } else if (status === 409 || message.includes('CONFLICT') || message.includes('expired') || message.includes('already HELD')) {
                setHold(null);
                setSeats([]);
                clearHoldStorage();
                setHoldState('EXPIRED');
            } else if (status === 401) {
                setErrorType('AUTH');
                setErrorMessage('Your session has expired. Please sign in again.');
            } else {
                setErrorType('GENERAL');
                setErrorMessage(message || 'Unable to initialize Razorpay checkout.');
            }
        }
    };

    const totalMinor = seats.reduce((acc, seat) => acc + (seat.price_minor || 0), 0);

    const formatDate = (iso: string) => {
        const d = new Date(iso);
        return d.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    };

    const formatTime = (iso: string) => {
        const d = new Date(iso);
        return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    if (holdState === 'LOADING') {
        return (
            <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
                <CustomerNavbar />
                <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center justify-center">
                    <div className="w-12 h-12 border-4 border-[#7C5CFF] border-t-transparent rounded-full animate-spin mb-4" />
                    <p className="text-sm text-[#9CA3AF]">Securing checkout details...</p>
                </main>
            </div>
        );
    }

    if (holdState === 'NOT_FOUND') {
        return (
            <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
                <CustomerNavbar />
                <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto mb-6">
                        <AlertCircle className="w-8 h-8 text-rose-400" />
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5F7FA] tracking-tight mb-2">
                        Your seat hold could not be found.
                    </h1>
                    <p className="text-sm text-[#9CA3AF] mb-8 leading-relaxed">
                        The requested seat hold does not exist, was released, or belongs to a different session.
                    </p>

                    <Link to={showId ? `/shows/${showId}/seats` : '/'}>
                        <Button variant="primary" size="lg" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                            Back to Seat Selection
                        </Button>
                    </Link>
                </main>
            </div>
        );
    }

    if (holdState === 'EXPIRED' || !hold) {
        return (
            <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
                <CustomerNavbar />
                <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto mb-6">
                        <AlertCircle className="w-8 h-8 text-amber-400" />
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5F7FA] tracking-tight mb-2">
                        Your seat hold has expired.
                    </h1>
                    <p className="text-sm text-[#9CA3AF] mb-8 leading-relaxed">
                        Holds are released automatically after 5 minutes so other moviegoers have a chance to reserve seats.
                    </p>

                    <Link to={showId ? `/shows/${showId}/seats` : '/'}>
                        <Button variant="primary" size="lg" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                            Return to Seat Selection
                        </Button>
                    </Link>
                </main>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                {/* Header Back Navigation */}
                <div className="flex items-center justify-between">
                    <Link
                        to={`/shows/${showId}/seats`}
                        className="inline-flex items-center gap-2 text-xs font-semibold text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Back to Seat Selection</span>
                    </Link>

                    <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Secure Checkout</span>
                    </div>
                </div>

                {errorMessage && (
                    <div>
                        <Alert
                            variant={errorType === 'CONFLICT' ? 'warning' : 'error'}
                            message={errorMessage}
                            onClose={() => setErrorMessage(null)}
                        />
                    </div>
                )}

                {/* 2-Column Responsive Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left Column: Event & Seat Details (7 cols) */}
                    <div className="lg:col-span-7 space-y-6">
                        {/* Event & Show Card */}
                        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl text-left space-y-4">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#7C5CFF] uppercase tracking-wider">
                                <Film className="w-3.5 h-3.5" />
                                <span>{event?.type || 'EVENT'}</span>
                            </div>

                            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5F7FA] tracking-tight">
                                {event?.title || 'Loading Event...'}
                            </h1>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#272B35] text-xs text-[#9CA3AF]">
                                <div className="flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-[#7C5CFF]" />
                                    <span>CineTicket Cinema</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-[#7C5CFF]" />
                                    <span>{show?.start_time ? formatDate(show.start_time) : 'Upcoming'}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-[#7C5CFF]" />
                                    <span>{show?.start_time ? formatTime(show.start_time) : ''}</span>
                                </div>
                            </div>
                        </div>

                        {/* Seat List Card */}
                        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl text-left">
                            <CheckoutSeatList seats={seats} />
                        </div>
                    </div>

                    {/* Right Column: Order Summary & Demo Payment (5 cols) */}
                    <div className="lg:col-span-5 space-y-6">
                        <CheckoutOrderSummary
                            seats={seats}
                            expiresAt={hold.expires_at}
                            onExpire={handleExpire}
                        />

                        <RazorpayPayment
                            totalMinor={totalMinor}
                            isProcessing={isProcessing}
                            onPay={handleInitiateRazorpayPayment}
                            disabled={holdState !== 'VALID'}
                        />
                    </div>
                </div>
            </main>
        </div>
    );
};
