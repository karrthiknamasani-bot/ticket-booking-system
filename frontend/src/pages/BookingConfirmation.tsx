import React from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { Button } from '../components/ui/Button';
import {
    CheckCircle,
    ArrowRight,
    Home,
    Sparkles,
    Copy,
} from 'lucide-react';

export const BookingConfirmation: React.FC = () => {
    const { bookingId } = useParams<{ bookingId: string }>();
    const location = useLocation();

    const state = (location.state as any) || {};
    const booking = state.booking;
    const items = state.items || [];
    const show = state.show;
    const event = state.event;
    const seats = state.seats || [];

    const totalMinor = items.reduce(
        (acc: number, item: any) => acc + (item.price_at_booking_minor || 0),
        seats.reduce((acc: number, s: any) => acc + (s.price_minor || 0), 0)
    );

    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

    const effectiveBookingId = bookingId || booking?.id;
    const bookingRef = booking?.booking_reference || `BK-${(effectiveBookingId || '').slice(0, 8).toUpperCase()}`;

    const handleCopyRef = () => {
        navigator.clipboard?.writeText(bookingRef);
    };

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center text-center space-y-8">
                {/* Success Icon Badge */}
                <div className="relative">
                    <div className="w-20 h-20 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-2xl shadow-emerald-500/20">
                        <CheckCircle className="w-10 h-10 text-emerald-400 animate-in zoom-in-50 duration-300" />
                    </div>
                    <div className="absolute -top-1 -right-1">
                        <span className="flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                        </span>
                    </div>
                </div>

                {/* Main Heading */}
                <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#171A21] border border-[#272B35] text-xs font-semibold text-emerald-400 mb-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Payment Confirmed · Status: CONFIRMED</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F5F7FA]">
                        Booking Confirmed!
                    </h1>
                    <p className="text-sm text-[#9CA3AF] max-w-md mx-auto">
                        Your booking has been successfully confirmed. A confirmation receipt has been scheduled for your registered email.
                    </p>
                </div>

                {/* Booking Reference Card */}
                <div className="w-full max-w-md bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl space-y-4 text-left">
                    <div className="flex items-center justify-between border-b border-[#272B35] pb-4">
                        <div>
                            <span className="text-[11px] font-medium text-[#9CA3AF] uppercase tracking-wider">
                                Booking Reference
                            </span>
                            <div className="font-mono text-lg sm:text-xl font-extrabold text-[#7C5CFF] tracking-wider mt-0.5">
                                {bookingRef}
                            </div>
                        </div>

                        <button
                            onClick={handleCopyRef}
                            type="button"
                            className="p-2 rounded-lg bg-[#171A21] hover:bg-[#272B35] text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors border border-[#272B35]"
                            title="Copy Booking Reference"
                        >
                            <Copy className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-2.5 text-xs text-[#9CA3AF]">
                        <div className="flex justify-between">
                            <span>Event:</span>
                            <span className="font-semibold text-[#F5F7FA]">{event?.title || 'CineTicket Event'}</span>
                        </div>
                        {show?.start_time && (
                            <div className="flex justify-between">
                                <span>Showtime:</span>
                                <span className="font-semibold text-[#F5F7FA]">
                                    {new Date(show.start_time).toLocaleString('en-IN', {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span>Seats:</span>
                            <span className="font-semibold text-[#F5F7FA]">
                                {seats.length > 0
                                    ? seats.map((s: any) => `${s.row}${s.col}`).join(', ')
                                    : `${items.length} Seats`}
                            </span>
                        </div>
                        <div className="flex justify-between border-t border-[#272B35] pt-2 text-sm font-bold">
                            <span className="text-[#F5F7FA]">Total Paid:</span>
                            <span className="text-emerald-400">{formatCurrency(totalMinor)}</span>
                        </div>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-md">
                    <Link to={`/bookings/${effectiveBookingId}/ticket`} className="w-full sm:w-auto flex-1">
                        <Button
                            variant="primary"
                            size="lg"
                            fullWidth
                            rightIcon={<ArrowRight className="w-4 h-4" />}
                            className="shadow-lg shadow-[#7C5CFF]/20"
                        >
                            View Ticket
                        </Button>
                    </Link>

                    <Link to="/" className="w-full sm:w-auto flex-1">
                        <Button variant="secondary" size="lg" fullWidth leftIcon={<Home className="w-4 h-4" />}>
                            Browse Events
                        </Button>
                    </Link>
                </div>
            </main>
        </div>
    );
};
