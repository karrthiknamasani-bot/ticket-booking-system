import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { customerApi } from '../api/customer';
import { BookingWithItems, Show, Event, ShowSeat } from '../types/customer';
import { QRCodeSVG } from 'qrcode.react';
import {
    Film,
    Calendar,
    Clock,
    MapPin,
    Copy,
    Check,
    Printer,
    Share2,
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    XCircle,
    Sparkles,
    Ticket as TicketIcon,
    Armchair,
} from 'lucide-react';

export const TicketViewer: React.FC = () => {
    const { bookingId } = useParams<{ bookingId: string }>();

    const [booking, setBooking] = useState<BookingWithItems | null>(null);
    const [show, setShow] = useState<Show | null>(null);
    const [event, setEvent] = useState<Event | null>(null);
    const [seats, setSeats] = useState<ShowSeat[]>([]);

    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [errorCode, setErrorCode] = useState<number | null>(null);
    const [copied, setCopied] = useState(false);

    const loadTicket = useCallback(async () => {
        if (!bookingId) return;

        setIsLoading(true);
        setErrorMessage(null);
        setErrorCode(null);

        try {
            // 1. Fetch real booking from backend
            const fetchedBooking = await customerApi.getBooking(bookingId);
            setBooking(fetchedBooking);

            // 2. Fetch associated show, event, and seats
            const showData = await customerApi.getShow(fetchedBooking.show_id);
            setShow(showData);

            const [eventData, seatsData] = await Promise.all([
                customerApi.getEventById(showData.event_id),
                customerApi.getShowSeats(fetchedBooking.show_id),
            ]);

            setEvent(eventData);

            // Match booked items to seat topologies
            const bookedSeatIds = fetchedBooking.items.map((item: any) => item.show_seat_id);
            const matchingSeats = seatsData.filter((s) => bookedSeatIds.includes(s.id));
            setSeats(matchingSeats);
        } catch (err: any) {
            const status =
                err.status ||
                (typeof err.message === 'string' && err.message.includes('401')
                    ? 401
                    : typeof err.message === 'string' && err.message.includes('403')
                    ? 403
                    : typeof err.message === 'string' && err.message.includes('404')
                    ? 404
                    : typeof err.message === 'string' && err.message.includes('500')
                    ? 500
                    : undefined);
            setErrorCode(status || null);

            if (status === 401) {
                setErrorMessage('Your session has expired. Please sign in again.');
            } else if (status === 403) {
                setErrorMessage("You don't have access to this booking.");
            } else if (status === 404) {
                setErrorMessage('Booking not found.');
            } else if (status === 500) {
                setErrorMessage('Unable to load your ticket.');
            } else {
                setErrorMessage('Unable to connect to CineTicket.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [bookingId]);

    useEffect(() => {
        loadTicket();
    }, [loadTicket]);

    const handleCopyReference = () => {
        if (!booking?.booking_reference) return;
        navigator.clipboard?.writeText(booking.booking_reference);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handlePrint = () => {
        window.print();
    };

    const handleShare = async () => {
        if (!booking || !event) return;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: `CineTicket: ${event.title}`,
                    text: `Here is my ticket for ${event.title} (Booking Ref: ${booking.booking_reference})`,
                    url: window.location.href,
                });
            } catch {
                // Ignore user cancellation
            }
        }
    };

    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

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

    const totalMinor = booking?.items.reduce(
        (sum, item) => sum + (item.price_at_booking_minor || 0),
        0
    ) || 0;

    // SKELETON LOADING STATE
    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
                <CustomerNavbar />
                <main className="flex-1 max-w-xl w-full mx-auto px-4 py-12 space-y-6">
                    <div className="h-6 w-36 bg-[#171A21] rounded-lg animate-pulse" />
                    <div className="bg-[#111318] border border-[#272B35] rounded-3xl p-8 space-y-6 animate-pulse">
                        <div className="flex justify-between items-center">
                            <div className="h-6 w-28 bg-[#171A21] rounded-md" />
                            <div className="h-6 w-24 bg-[#171A21] rounded-full" />
                        </div>
                        <div className="h-8 w-3/4 bg-[#171A21] rounded-lg" />
                        <div className="h-16 w-full bg-[#171A21] rounded-xl" />
                        <div className="h-px bg-[#272B35] my-4" />
                        <div className="grid grid-cols-2 gap-4">
                            <div className="h-12 bg-[#171A21] rounded-xl" />
                            <div className="h-12 bg-[#171A21] rounded-xl" />
                        </div>
                        <div className="w-44 h-44 mx-auto bg-[#171A21] rounded-2xl" />
                    </div>
                </main>
            </div>
        );
    }

    // ERROR STATE
    if (errorMessage || !booking) {
        return (
            <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
                <CustomerNavbar />
                <main className="flex-1 max-w-md w-full mx-auto px-4 py-16 text-center space-y-6">
                    <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto">
                        <AlertCircle className="w-8 h-8 text-rose-400" />
                    </div>

                    <div className="space-y-2">
                        <h1 className="text-2xl font-bold text-[#F5F7FA]">Ticket Unavailable</h1>
                        <p className="text-sm text-[#9CA3AF]">{errorMessage || 'Unable to display ticket.'}</p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                        {errorCode !== 401 && errorCode !== 403 && errorCode !== 404 && (
                            <Button variant="primary" onClick={loadTicket}>
                                Retry
                            </Button>
                        )}
                        <Link to="/">
                            <Button variant="secondary">Browse Events</Button>
                        </Link>
                    </div>
                </main>
            </div>
        );
    }

    const isConfirmed = booking.status === 'CONFIRMED';
    const isCancelled = booking.status === 'CANCELLED';

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            {/* Screen-only Navbar */}
            <div className="print:hidden">
                <CustomerNavbar />
            </div>

            <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
                {/* Back Link & Actions Bar (Screen only) */}
                <div className="flex items-center justify-between gap-4 print:hidden">
                    <Link
                        to="/"
                        className="inline-flex items-center gap-2 text-xs font-semibold text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Home</span>
                    </Link>

                    <div className="flex items-center gap-2">
                        {typeof navigator !== 'undefined' && 'share' in navigator && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleShare}
                                leftIcon={<Share2 className="w-4 h-4" />}
                                className="hidden sm:inline-flex"
                            >
                                Share
                            </Button>
                        )}

                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={handlePrint}
                            leftIcon={<Printer className="w-4 h-4" />}
                        >
                            Print Ticket
                        </Button>
                    </div>
                </div>

                {/* Status Notice if Cancelled */}
                {isCancelled && (
                    <div className="print:hidden">
                        <Alert
                            variant="error"
                            message="This booking has been cancelled and is no longer valid for entry."
                        />
                    </div>
                )}

                {/* CINEMATIC DIGITAL TICKET CONTAINER */}
                <div
                    id="cineticket-digital-ticket"
                    className="relative bg-[#111318] border border-[#272B35] rounded-3xl overflow-hidden shadow-2xl shadow-black/80 print:shadow-none print:border-black print:text-black print:bg-white"
                >
                    {/* Top Decorative Header */}
                    <div className="bg-gradient-to-r from-[#7C5CFF]/15 via-[#22D3EE]/10 to-[#7C5CFF]/15 border-b border-[#272B35] px-6 sm:px-8 py-4 flex items-center justify-between print:border-b-2 print:border-black">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-[#7C5CFF] flex items-center justify-center shadow-md shadow-[#7C5CFF]/30 print:bg-black">
                                <Film className="w-4 h-4 text-white" />
                            </div>
                            <div>
                                <span className="text-sm font-black tracking-tight text-[#F5F7FA] print:text-black">
                                    Cine<span className="text-[#7C5CFF] print:text-black">Ticket</span>
                                </span>
                                <span className="block text-[10px] font-semibold text-[#9CA3AF] uppercase tracking-widest print:text-gray-600">
                                    Digital E-Ticket
                                </span>
                            </div>
                        </div>

                        {/* Status Badge */}
                        <div>
                            {isConfirmed && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold print:border-black print:text-black">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    CONFIRMED
                                </span>
                            )}
                            {isCancelled && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-bold print:border-black print:text-black">
                                    <XCircle className="w-3.5 h-3.5" />
                                    CANCELLED
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Main Ticket Body */}
                    <div className="p-6 sm:p-8 space-y-6 text-left">
                        {/* Event Title & Type */}
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C5CFF] uppercase tracking-wider print:text-gray-800">
                                <Sparkles className="w-3 h-3" />
                                <span>{event?.type || 'MOVIE'}</span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5F7FA] tracking-tight leading-tight print:text-black">
                                {event?.title || 'CineTicket Feature'}
                            </h1>
                        </div>

                        {/* Schedule & Venue Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#171A21]/60 border border-[#272B35] text-xs print:bg-gray-50 print:border-gray-300">
                            <div className="space-y-1">
                                <span className="text-[10px] uppercase font-bold text-[#9CA3AF] tracking-wider print:text-gray-500">
                                    Date & Showtime
                                </span>
                                <div className="flex items-center gap-2 text-[#F5F7FA] font-semibold print:text-black">
                                    <Calendar className="w-4 h-4 text-[#7C5CFF] print:text-black flex-shrink-0" />
                                    <span>{show?.start_time ? formatDate(show.start_time) : 'Upcoming'}</span>
                                </div>
                                <div className="flex items-center gap-2 text-[#9CA3AF] print:text-gray-700">
                                    <Clock className="w-4 h-4 text-[#7C5CFF] print:text-black flex-shrink-0" />
                                    <span>
                                        {show?.start_time ? formatTime(show.start_time) : ''}
                                        {show?.end_time ? ` — ${formatTime(show.end_time)}` : ''}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <span className="text-[10px] uppercase font-bold text-[#9CA3AF] tracking-wider print:text-gray-500">
                                    Venue
                                </span>
                                <div className="flex items-center gap-2 text-[#F5F7FA] font-semibold print:text-black">
                                    <MapPin className="w-4 h-4 text-[#7C5CFF] print:text-black flex-shrink-0" />
                                    <span>CineTicket Grand Cinema</span>
                                </div>
                                <p className="text-[11px] text-[#9CA3AF] pl-6 print:text-gray-600">
                                    Screen 1 · Dolby Atmos 4K Laser
                                </p>
                            </div>
                        </div>

                        {/* Perforated Divider Styling */}
                        <div className="relative my-6 print:my-4">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t-2 border-dashed border-[#272B35] print:border-gray-400" />
                            </div>
                            {/* Left and right notch cutouts */}
                            <div className="absolute -left-10 sm:-left-12 -top-3 w-6 h-6 rounded-full bg-[#08090C] border-r border-[#272B35] print:hidden" />
                            <div className="absolute -right-10 sm:-right-12 -top-3 w-6 h-6 rounded-full bg-[#08090C] border-l border-[#272B35] print:hidden" />
                        </div>

                        {/* Booked Seats Breakdown */}
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-[#9CA3AF] uppercase tracking-wider print:text-gray-600 flex items-center gap-1.5">
                                    <Armchair className="w-3.5 h-3.5 text-[#7C5CFF] print:text-black" />
                                    <span>Booked Seats ({booking.items.length})</span>
                                </span>
                                <span className="text-xs font-bold text-[#F5F7FA] print:text-black">
                                    Total: {formatCurrency(totalMinor)}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {booking.items.map((item, idx) => {
                                    const matchingSeat = seats.find((s) => s.id === item.show_seat_id);
                                    const label = matchingSeat ? `Row ${matchingSeat.row} · Seat ${matchingSeat.col}` : `Seat #${idx + 1}`;
                                    const category = matchingSeat?.category_name || 'Standard';

                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between p-3 rounded-xl bg-[#171A21]/50 border border-[#272B35] text-xs print:bg-white print:border-gray-300"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-7 h-7 rounded-lg bg-[#272B35]/70 flex items-center justify-center font-bold text-[11px] text-[#F5F7FA] print:bg-gray-200 print:text-black">
                                                    {matchingSeat ? `${matchingSeat.row}${matchingSeat.col}` : `#${idx + 1}`}
                                                </div>
                                                <div>
                                                    <span className="font-semibold text-[#F5F7FA] print:text-black block">
                                                        {label}
                                                    </span>
                                                    <span className="text-[10px] text-[#9CA3AF] print:text-gray-500 uppercase">
                                                        {category}
                                                    </span>
                                                </div>
                                            </div>

                                            <span className="font-bold text-[#F5F7FA] print:text-black">
                                                {formatCurrency(item.price_at_booking_minor)}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Booking Reference & QR Code Section */}
                        <div className="pt-4 border-t border-[#272B35] print:border-gray-300 flex flex-col sm:flex-row items-center justify-between gap-6">
                            {/* Left: Booking Reference & Info */}
                            <div className="space-y-3 w-full sm:w-auto text-left">
                                <div>
                                    <span className="text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider print:text-gray-500">
                                        Booking Reference
                                    </span>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <span className="font-mono text-xl sm:text-2xl font-black text-[#7C5CFF] tracking-wider print:text-black">
                                            {booking.booking_reference}
                                        </span>

                                        <button
                                            type="button"
                                            onClick={handleCopyReference}
                                            className="p-1.5 rounded-lg bg-[#171A21] hover:bg-[#272B35] text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors border border-[#272B35] print:hidden focus:outline-none focus:ring-2 focus:ring-[#7C5CFF]"
                                            aria-label="Copy booking reference"
                                            title="Copy booking reference"
                                        >
                                            {copied ? (
                                                <Check className="w-4 h-4 text-emerald-400" />
                                            ) : (
                                                <Copy className="w-4 h-4" />
                                            )}
                                        </button>
                                        {copied && (
                                            <span className="text-[10px] font-bold text-emerald-400 animate-in fade-in-50 print:hidden">
                                                Copied!
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="text-[11px] text-[#9CA3AF] space-y-1 print:text-gray-600">
                                    <p className="flex items-center gap-1.5">
                                        <TicketIcon className="w-3.5 h-3.5 text-emerald-400 print:text-black" />
                                        <span>Instant digital entry confirmation</span>
                                    </p>
                                    <p className="text-[10px] text-[#6B7280] print:text-gray-500">
                                        Your ticket confirmation will be sent to your registered email.
                                    </p>
                                </div>
                            </div>

                            {/* Right: High Contrast QR Code */}
                            <div className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-white text-black shadow-lg border border-white">
                                <QRCodeSVG
                                    value={booking.booking_reference}
                                    size={140}
                                    level="M"
                                    fgColor="#000000"
                                    bgColor="#FFFFFF"
                                    role="img"
                                    aria-label={`QR code for booking ${booking.booking_reference}`}
                                />
                                <span className="font-mono text-[10px] font-bold text-black tracking-widest uppercase">
                                    {booking.booking_reference}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Footer Notice */}
                    <div className="bg-[#171A21]/80 border-t border-[#272B35] px-6 py-3 text-center text-[11px] font-medium text-[#9CA3AF] print:bg-white print:border-t-2 print:border-black print:text-black">
                        Present this QR code at entry · CineTicket Guaranteed Admission
                    </div>
                </div>
            </main>
        </div>
    );
};
