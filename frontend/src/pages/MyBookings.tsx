import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Spinner } from '../components/ui/Spinner';
import { customerApi } from '../api/customer';
import { CustomerBookingSummary, CustomerWaitlist, CustomerWaitlistOffer, EmailOutboxStatus } from '../types/customer';
import {
    Ticket as TicketIcon,
    Film,
    Music,
    Calendar,
    Clock,
    MapPin,
    Copy,
    Check,
    AlertCircle,
    CheckCircle2,
    XCircle,
    Mail,
    RotateCcw,
    X,
    Armchair,
    ArrowRight,
    Users,
    Sparkles
} from 'lucide-react';

type FilterTab = 'ALL' | 'UPCOMING' | 'PAST' | 'CANCELLED' | 'WAITLIST';

export const MyBookings: React.FC = () => {
    const [bookings, setBookings] = useState<CustomerBookingSummary[]>([]);
    const [waitlists, setWaitlists] = useState<CustomerWaitlist[]>([]);
    const [waitlistOffers, setWaitlistOffers] = useState<CustomerWaitlistOffer[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<FilterTab>('ALL');

    // Action states
    const [copiedRef, setCopiedRef] = useState<string | null>(null);
    const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [resendingEmailId, setResendingEmailId] = useState<string | null>(null);
    const [acceptingOfferId, setAcceptingOfferId] = useState<string | null>(null);
    const [leavingWaitlistId, setLeavingWaitlistId] = useState<string | null>(null);

    // Cancellation modal state
    const [selectedBookingForCancel, setSelectedBookingForCancel] = useState<CustomerBookingSummary | null>(null);
    const [isCanceling, setIsCanceling] = useState(false);
    const [cancelError, setCancelError] = useState<string | null>(null);

    const loadBookings = useCallback(async () => {
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const [bData, wlData, offersData] = await Promise.all([
                customerApi.getBookings(),
                typeof customerApi.getWaitlists === 'function' ? customerApi.getWaitlists().catch(() => []) : Promise.resolve([]),
                typeof customerApi.getWaitlistOffers === 'function' ? customerApi.getWaitlistOffers().catch(() => []) : Promise.resolve([]),
            ]);
            setBookings(Array.isArray(bData) ? bData : []);
            setWaitlists(Array.isArray(wlData) ? wlData : []);
            setWaitlistOffers(Array.isArray(offersData) ? offersData : []);
        } catch (err: any) {
            setErrorMessage(err.message || 'Unable to load your bookings. Please try again.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    const [nowTime, setNowTime] = useState<number>(Date.now());

    useEffect(() => {
        loadBookings();
        // Automatic periodic polling every 5 seconds for real-time offer notifications
        const pollInterval = setInterval(() => {
            loadBookings();
        }, 5000);
        // Local clock ticker every second for countdowns
        const clockInterval = setInterval(() => {
            setNowTime(Date.now());
        }, 1000);

        return () => {
            clearInterval(pollInterval);
            clearInterval(clockInterval);
        };
    }, [loadBookings]);

    const handleCopyReference = (ref: string) => {
        navigator.clipboard.writeText(ref);
        setCopiedRef(ref);
        setTimeout(() => setCopiedRef(null), 2500);
    };

    const handleResendConfirmation = async (bookingId: string) => {
        setResendingEmailId(bookingId);
        setActionMessage(null);
        try {
            const res = await customerApi.resendBookingEmail(bookingId);
            setActionMessage({ type: 'success', text: res.message || 'Confirmation email queued successfully.' });
            const updated = await customerApi.getBookings();
            setBookings(updated);
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Unable to send confirmation email.' });
        } finally {
            setResendingEmailId(null);
        }
    };

    const handleResendCancellation = async (bookingId: string) => {
        setResendingEmailId(bookingId);
        setActionMessage(null);
        try {
            const res = await customerApi.resendCancellationEmail(bookingId);
            setActionMessage({ type: 'success', text: res.message || 'Cancellation email queued successfully.' });
            const updated = await customerApi.getBookings();
            setBookings(updated);
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Unable to send cancellation email.' });
        } finally {
            setResendingEmailId(null);
        }
    };

    const handleConfirmCancel = async () => {
        if (!selectedBookingForCancel) return;
        setIsCanceling(true);
        setCancelError(null);
        try {
            await customerApi.cancelBooking(selectedBookingForCancel.id);
            setActionMessage({ type: 'success', text: 'Booking cancelled successfully. Seats have been released.' });
            setSelectedBookingForCancel(null);
            const updated = await customerApi.getBookings();
            setBookings(updated);
        } catch (err: any) {
            setCancelError(err.message || 'Failed to cancel booking. Please try again.');
        } finally {
            setIsCanceling(false);
        }
    };

    const handleAcceptOffer = async (offerId: string) => {
        setAcceptingOfferId(offerId);
        setActionMessage(null);
        try {
            await customerApi.acceptWaitlistOffer(offerId);
            setActionMessage({ type: 'success', text: 'Waitlist offer accepted! Booking confirmed.' });
            await loadBookings();
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Unable to accept waitlist offer. It may have expired.' });
            await loadBookings();
        } finally {
            setAcceptingOfferId(null);
        }
    };

    const handleLeaveWaitlist = async (waitlistId: string) => {
        setLeavingWaitlistId(waitlistId);
        setActionMessage(null);
        try {
            await customerApi.leaveWaitlist(waitlistId);
            setActionMessage({ type: 'success', text: 'Left waitlist successfully.' });
            await loadBookings();
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Unable to leave waitlist.' });
        } finally {
            setLeavingWaitlistId(null);
        }
    };

    // Filter computation
    const now = new Date();

    const getShowTime = (b: CustomerBookingSummary) => {
        return b.show_start_time ? new Date(b.show_start_time) : new Date(b.created_at);
    };

    const counts = useMemo(() => {
        const total = bookings.length;
        const upcoming = bookings.filter((b) => b.status === 'CONFIRMED' && getShowTime(b) > now).length;
        const past = bookings.filter((b) => b.status === 'CONFIRMED' && getShowTime(b) <= now).length;
        const cancelled = bookings.filter((b) => b.status === 'CANCELLED').length;
        const waitlist = waitlists.filter((w) => w.status === 'ACTIVE').length + waitlistOffers.filter((o) => o.status === 'PENDING').length;
        return { total, upcoming, past, cancelled, waitlist };
    }, [bookings, waitlists, waitlistOffers, now]);

    const filteredBookings = useMemo(() => {
        switch (activeTab) {
            case 'UPCOMING':
                return bookings.filter((b) => b.status === 'CONFIRMED' && getShowTime(b) > now);
            case 'PAST':
                return bookings.filter((b) => b.status === 'CONFIRMED' && getShowTime(b) <= now);
            case 'CANCELLED':
                return bookings.filter((b) => b.status === 'CANCELLED');
            default:
                return bookings;
        }
    }, [bookings, activeTab, now]);

    const formatCurrency = (minor?: number | string) => {
        if (minor === undefined || minor === null) return '₹0';
        const num = typeof minor === 'string' ? parseInt(minor, 10) : minor;
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
        }).format((num || 0) / 100);
    };

    const formatShowDate = (dateStr?: string) => {
        if (!dateStr) return '';
        try {
            return new Date(dateStr).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const formatShowTime = (startStr?: string, endStr?: string) => {
        if (!startStr) return '';
        try {
            const start = new Date(startStr).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
            });
            if (!endStr) return start;
            const end = new Date(endStr).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
            });
            return `${start} - ${end}`;
        } catch {
            return startStr;
        }
    };

    const renderEmailBadge = (status?: EmailOutboxStatus | null) => {
        if (!status || status === 'PENDING') {
            return (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    Email Queued
                </span>
            );
        }
        if (status === 'SENT') {
            return (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Check className="w-3 h-3 text-emerald-400" />
                    Email Sent
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
                <AlertCircle className="w-3 h-3 text-red-400" />
                Email Failed
            </span>
        );
    };

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col font-sans selection:bg-[#7C5CFF]/30">
            <CustomerNavbar />

            <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#272B35]">
                    <div>
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#7C5CFF] to-[#22D3EE] flex items-center justify-center shadow-lg shadow-[#7C5CFF]/20">
                                <TicketIcon className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F5F7FA]">
                                    My Bookings
                                </h1>
                                <p className="text-xs sm:text-sm text-[#9CA3AF]">
                                    Manage your tickets, view QR passes, and track email notifications.
                                </p>
                            </div>
                        </div>
                    </div>

                    <Link to="/">
                        <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
                            Browse Events
                        </Button>
                    </Link>
                </div>

                {/* Toast / Global Action Messages */}
                {actionMessage && (
                    <div className="mt-4">
                        <Alert
                            variant={actionMessage.type === 'success' ? 'success' : 'error'}
                            title={actionMessage.type === 'success' ? 'Success' : 'Notice'}
                            message={actionMessage.text}
                            onClose={() => setActionMessage(null)}
                        />
                    </div>
                )}

                {/* Filter Tabs */}
                <div className="flex items-center gap-2 mt-6 overflow-x-auto pb-2 border-b border-[#1E222D]">
                    <button
                        onClick={() => setActiveTab('ALL')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeTab === 'ALL'
                                ? 'bg-[#7C5CFF] text-white shadow-md shadow-[#7C5CFF]/25'
                                : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#171A21] border border-[#272B35]'
                        }`}
                    >
                        All
                        <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                activeTab === 'ALL' ? 'bg-white/20 text-white' : 'bg-[#1E222D] text-[#9CA3AF]'
                            }`}
                        >
                            {counts.total}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('UPCOMING')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeTab === 'UPCOMING'
                                ? 'bg-[#7C5CFF] text-white shadow-md shadow-[#7C5CFF]/25'
                                : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#171A21] border border-[#272B35]'
                        }`}
                    >
                        Upcoming
                        <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                activeTab === 'UPCOMING' ? 'bg-white/20 text-white' : 'bg-[#1E222D] text-[#9CA3AF]'
                            }`}
                        >
                            {counts.upcoming}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('PAST')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeTab === 'PAST'
                                ? 'bg-[#7C5CFF] text-white shadow-md shadow-[#7C5CFF]/25'
                                : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#171A21] border border-[#272B35]'
                        }`}
                    >
                        Past
                        <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                activeTab === 'PAST' ? 'bg-white/20 text-white' : 'bg-[#1E222D] text-[#9CA3AF]'
                            }`}
                        >
                            {counts.past}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('CANCELLED')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeTab === 'CANCELLED'
                                ? 'bg-[#7C5CFF] text-white shadow-md shadow-[#7C5CFF]/25'
                                : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#171A21] border border-[#272B35]'
                        }`}
                    >
                        Cancelled
                        <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                activeTab === 'CANCELLED' ? 'bg-white/20 text-white' : 'bg-[#1E222D] text-[#9CA3AF]'
                            }`}
                        >
                            {counts.cancelled}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('WAITLIST')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
                            activeTab === 'WAITLIST'
                                ? 'bg-[#7C5CFF] text-white shadow-md shadow-[#7C5CFF]/25'
                                : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#171A21] border border-[#272B35]'
                        }`}
                    >
                        Waitlists & Offers
                        <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                activeTab === 'WAITLIST' ? 'bg-amber-400 text-black' : 'bg-[#1E222D] text-[#9CA3AF]'
                            }`}
                        >
                            {counts.waitlist}
                        </span>
                    </button>
                </div>

                {/* Top Active Offers Notification */}
                {waitlistOffers.some((o) => o.status === 'PENDING' && new Date(o.expires_at) > now) && (
                    <div className="p-4 mt-6 bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border border-amber-500/50 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-lg shadow-amber-500/5 animate-in fade-in">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-amber-500/20 rounded-xl border border-amber-500/30 text-amber-400">
                                <Sparkles className="w-5 h-5 animate-pulse" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-amber-200">
                                    You have an active Waitlist Seat Offer!
                                </h3>
                                <p className="text-xs text-amber-300/80">
                                    A seat just became available for one of your waitlisted shows. Claim it before the timer expires!
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setActiveTab('WAITLIST')}
                            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-xl shadow transition-all cursor-pointer"
                        >
                            View Active Offers ({waitlistOffers.filter((o) => o.status === 'PENDING' && new Date(o.expires_at) > now).length})
                        </button>
                    </div>
                )}

                {/* Content Area */}
                {isLoading ? (
                    <div className="space-y-4 mt-6">
                        {[1, 2, 3].map((n) => (
                            <div
                                key={n}
                                className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 animate-pulse space-y-4"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="h-4 bg-[#1E222D] rounded w-1/4" />
                                    <div className="h-6 bg-[#1E222D] rounded w-20" />
                                </div>
                                <div className="h-6 bg-[#1E222D] rounded w-1/2" />
                                <div className="h-4 bg-[#1E222D] rounded w-1/3" />
                                <div className="h-10 bg-[#1E222D] rounded w-full" />
                            </div>
                        ))}
                    </div>
                ) : errorMessage ? (
                    <div className="mt-8 text-center py-12 px-4 bg-[#111318] border border-[#272B35] rounded-2xl">
                        <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                        <h3 className="text-lg font-bold text-white mb-2">Unable to Load Bookings</h3>
                        <p className="text-sm text-[#9CA3AF] mb-6">{errorMessage}</p>
                        <Button variant="secondary" size="sm" onClick={loadBookings} leftIcon={<RotateCcw className="w-4 h-4" />}>
                            Try Again
                        </Button>
                    </div>
                ) : activeTab === 'WAITLIST' ? (
                    <div className="space-y-6 mt-6">
                        {/* 1. Active Offers */}
                        {waitlistOffers.filter((o) => o.status === 'PENDING' && new Date(o.expires_at) > now).length > 0 && (
                            <div className="space-y-3">
                                <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                                    <Sparkles className="w-4 h-4" />
                                    <span>Active Time-Limited Offers</span>
                                </h3>

                                <div className="grid grid-cols-1 gap-4">
                                    {waitlistOffers
                                        .filter((o) => o.status === 'PENDING' || o.status === 'EXPIRED')
                                        .map((offer) => {
                                            const isExpired = offer.status === 'EXPIRED' || new Date(offer.expires_at).getTime() <= nowTime;
                                            const remainingMs = Math.max(0, new Date(offer.expires_at).getTime() - nowTime);
                                            const mins = Math.floor(remainingMs / 60000);
                                            const secs = Math.floor((remainingMs % 60000) / 1000);
                                            const countdownStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

                                            return (
                                                <div
                                                    key={offer.id}
                                                    className={`bg-[#111318] border rounded-2xl p-5 sm:p-6 shadow-lg flex flex-wrap items-center justify-between gap-4 ${
                                                        isExpired
                                                            ? 'border-zinc-700/60 opacity-80'
                                                            : 'border-amber-500/50 shadow-amber-500/10'
                                                    }`}
                                                >
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className={`px-2.5 py-0.5 font-bold text-[11px] rounded-md border ${
                                                                    isExpired
                                                                        ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                                                                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
                                                                }`}
                                                            >
                                                                {isExpired ? 'OFFER EXPIRED' : '🎟️ YOUR WAITLIST OFFER IS READY'}
                                                            </span>
                                                            {!isExpired ? (
                                                                <span className="text-xs font-mono font-bold text-amber-300 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/40">
                                                                    Offer expires in: {countdownStr}
                                                                </span>
                                                            ) : (
                                                                <span className="text-xs text-rose-400">
                                                                    Offer expired. The ticket has been offered to the next customer in the queue.
                                                                </span>
                                                            )}
                                                        </div>
                                                        <h4 className="text-lg font-bold text-white">
                                                            {offer.event_title || 'Show Event'}
                                                        </h4>
                                                        <div className="text-xs text-[#9CA3AF] flex flex-wrap items-center gap-3">
                                                            <span>{offer.venue_name || 'Venue'}</span>
                                                            <span>•</span>
                                                            <span>Category: <strong className="text-white">{offer.category_name}</strong></span>
                                                            <span>•</span>
                                                            <span>
                                                                Seats ({offer.quantity || 1}):{' '}
                                                                <strong className={isExpired ? 'text-zinc-400' : 'text-amber-400'}>
                                                                    {offer.seats && offer.seats.length > 0
                                                                        ? offer.seats.map((s) => `${s.row}${s.col}`).join(', ')
                                                                        : `${offer.row}${offer.col}`}
                                                                </strong>
                                                            </span>
                                                            <span>•</span>
                                                            <span>Total: <strong className="text-white">{formatCurrency((offer.price_minor || 0) * (offer.quantity || 1))}</strong></span>
                                                        </div>
                                                    </div>

                                                    {!isExpired && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAcceptOffer(offer.id)}
                                                            disabled={acceptingOfferId === offer.id}
                                                            className="px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                                                        >
                                                            {acceptingOfferId === offer.id ? 'Claiming...' : 'Accept & Book Seat'}
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                </div>
                            </div>
                        )}

                        {/* 2. Active Waitlists */}
                        <div className="space-y-3">
                            <h3 className="text-sm font-bold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-2">
                                <Users className="w-4 h-4 text-[#7C5CFF]" />
                                <span>Active Queue Positions</span>
                            </h3>

                            {waitlists.filter((w) => w.status === 'ACTIVE').length === 0 ? (
                                <div className="text-center py-10 px-4 bg-[#111318] border border-[#272B35] rounded-2xl text-xs text-[#9CA3AF]">
                                    You are not currently in any waitlist queues.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-4">
                                    {waitlists
                                        .filter((w) => w.status === 'ACTIVE')
                                        .map((wl) => (
                                            <div
                                                key={wl.id}
                                                className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                                            >
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="px-2.5 py-0.5 bg-[#7C5CFF]/20 text-[#A78BFA] font-bold text-xs rounded-md border border-[#7C5CFF]/30">
                                                            Queue Position #{wl.queue_position || 1}
                                                        </span>
                                                        <span className="text-[11px] text-[#9CA3AF]">
                                                            Joined {new Date(wl.joined_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                                        </span>
                                                    </div>
                                                    <h4 className="text-base font-bold text-white">
                                                        {wl.event_title || 'Event'}
                                                    </h4>
                                                    <div className="text-xs text-[#9CA3AF] flex flex-wrap items-center gap-3">
                                                        <span>{wl.venue_name || 'Venue'}</span>
                                                        <span>•</span>
                                                        <span>Category: <strong className="text-white">{wl.category_name}</strong></span>
                                                        {wl.quantity && (
                                                            <>
                                                                <span>•</span>
                                                                <span>Requested: <strong className="text-[#A78BFA]">{wl.quantity} {wl.quantity === 1 ? 'ticket' : 'tickets'}</strong></span>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => handleLeaveWaitlist(wl.id)}
                                                    disabled={leavingWaitlistId === wl.id}
                                                    className="px-3 py-1.5 bg-[#171A21] hover:bg-rose-500/20 text-[#9CA3AF] hover:text-rose-400 border border-[#272B35] font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                                                >
                                                    {leavingWaitlistId === wl.id ? 'Leaving...' : 'Leave Waitlist'}
                                                </button>
                                            </div>
                                        ))}
                                </div>
                            )}
                        </div>
                    </div>
                ) : filteredBookings.length === 0 ? (
                    <div className="mt-8 text-center py-16 px-4 bg-[#111318] border border-[#272B35] rounded-2xl max-w-md mx-auto">
                        <div className="w-14 h-14 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mx-auto mb-4 text-[#7C5CFF]">
                            <TicketIcon className="w-7 h-7" />
                        </div>
                        <h3 className="text-lg font-bold text-[#F5F7FA] mb-2">
                            {activeTab === 'ALL'
                                ? 'No Bookings Found'
                                : `No ${activeTab.toLowerCase()} bookings`}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#9CA3AF] mb-6">
                            {activeTab === 'ALL'
                                ? "You haven't made any bookings yet. Discover movies and concerts happening soon."
                                : `You do not have any ${activeTab.toLowerCase()} bookings at this time.`}
                        </p>
                        <Link to="/">
                            <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
                                Explore Events
                            </Button>
                        </Link>
                    </div>
                ) : (
                    <div className="space-y-6 mt-6">
                        {filteredBookings.map((booking) => {
                            const isConfirmed = booking.status === 'CONFIRMED';
                            const isCancelled = booking.status === 'CANCELLED';
                            const showTime = getShowTime(booking);
                            const isShowFuture = showTime > now;
                            const canCancel = isConfirmed && isShowFuture;

                            return (
                                <div
                                    key={booking.id}
                                    className={`bg-[#111318] border rounded-2xl p-5 sm:p-6 transition-all hover:border-[#3B4252] ${
                                        isCancelled
                                            ? 'border-[#272B35]/60 opacity-90'
                                            : 'border-[#272B35] shadow-lg shadow-black/20'
                                    }`}
                                >
                                    {/* Top row: Badges, References, Status */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1E222D]">
                                        <div className="flex flex-wrap items-center gap-2">
                                            {/* Type badge */}
                                            {booking.event_type && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-[#1E222D] text-[#9CA3AF] border border-[#272B35]">
                                                    {booking.event_type === 'MOVIE' ? (
                                                        <Film className="w-3 h-3 text-[#7C5CFF]" />
                                                    ) : (
                                                        <Music className="w-3 h-3 text-[#22D3EE]" />
                                                    )}
                                                    {booking.event_type}
                                                </span>
                                            )}

                                            {/* Reference badge with copy */}
                                            <button
                                                onClick={() => handleCopyReference(booking.booking_reference)}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-[#171A21] text-[#E2E8F0] border border-[#272B35] hover:border-[#7C5CFF] transition-colors"
                                                title="Click to copy booking reference"
                                            >
                                                <span>{booking.booking_reference}</span>
                                                {copiedRef === booking.booking_reference ? (
                                                    <Check className="w-3 h-3 text-emerald-400" />
                                                ) : (
                                                    <Copy className="w-3 h-3 text-[#9CA3AF]" />
                                                )}
                                            </button>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {/* Email status badge */}
                                            {isConfirmed && renderEmailBadge(booking.confirmation_email_status || booking.email_status)}
                                            {isCancelled && renderEmailBadge(booking.cancellation_email_status || booking.email_status)}

                                            {/* Booking status badge */}
                                            {isConfirmed ? (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                                    <CheckCircle2 className="w-3 h-3" />
                                                    Confirmed
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                                    <XCircle className="w-3 h-3" />
                                                    Cancelled
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Middle Content: Event, Date/Time, Venue, Seats */}
                                    <div className="py-4 grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                                        {/* Col 1: Event & Venue */}
                                        <div className="md:col-span-2 space-y-3">
                                            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug">
                                                {booking.event_title || 'Event Booking'}
                                            </h3>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-[#9CA3AF]">
                                                {booking.show_start_time && (
                                                    <div className="flex items-center gap-2">
                                                        <Calendar className="w-4 h-4 text-[#7C5CFF] shrink-0" />
                                                        <span>{formatShowDate(booking.show_start_time)}</span>
                                                    </div>
                                                )}
                                                {booking.show_start_time && (
                                                    <div className="flex items-center gap-2">
                                                        <Clock className="w-4 h-4 text-[#22D3EE] shrink-0" />
                                                        <span>{formatShowTime(booking.show_start_time, booking.show_end_time)}</span>
                                                    </div>
                                                )}
                                                {booking.venue_name && (
                                                    <div className="flex items-center gap-2 sm:col-span-2">
                                                        <MapPin className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                                                        <span className="truncate">{booking.venue_name}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Seats list */}
                                            <div className="pt-2">
                                                <div className="text-xs text-[#9CA3AF] font-semibold mb-1.5 flex items-center gap-1.5">
                                                    <Armchair className="w-3.5 h-3.5 text-[#7C5CFF]" />
                                                    <span>
                                                        {booking.items.length} {booking.items.length === 1 ? 'Seat' : 'Seats'}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {booking.items.map((seat, idx) => (
                                                        <span
                                                            key={seat.id || idx}
                                                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                                                isCancelled
                                                                    ? 'bg-[#171A21] text-[#9CA3AF] border-[#272B35] line-through'
                                                                    : 'bg-[#171A21] text-[#F5F7FA] border-[#272B35]'
                                                            }`}
                                                        >
                                                            Seat {seat.row || ''}{seat.col || ''}
                                                            {seat.category_name && (
                                                                <span className="text-[10px] text-[#9CA3AF] font-normal ml-1">
                                                                    ({seat.category_name})
                                                                </span>
                                                            )}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Col 2: Total Price & Notice */}
                                        <div className="bg-[#171A21] border border-[#272B35] rounded-xl p-4 flex flex-col justify-between h-full">
                                            <div>
                                                <span className="text-xs font-medium text-[#9CA3AF]">Total Paid</span>
                                                <div className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
                                                    {formatCurrency(booking.total_amount_minor)}
                                                </div>
                                                <div className="text-[11px] text-[#6B7280] mt-1">
                                                    {booking.items.length} ticket{booking.items.length > 1 ? 's' : ''} · Tax included
                                                </div>
                                            </div>

                                            {isCancelled && (
                                                <div className="mt-3 pt-3 border-t border-[#272B35] text-[11px] text-rose-400">
                                                    Seats released to availability.
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Bottom row: Action Buttons */}
                                    <div className="pt-4 border-t border-[#1E222D] flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                            {/* Resend Confirmation button */}
                                            {isConfirmed && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    disabled={resendingEmailId === booking.id}
                                                    onClick={() => handleResendConfirmation(booking.id)}
                                                    leftIcon={
                                                        resendingEmailId === booking.id ? (
                                                            <Spinner size="sm" />
                                                        ) : (
                                                            <Mail className="w-3.5 h-3.5" />
                                                        )
                                                    }
                                                    className="text-xs hover:text-[#7C5CFF]"
                                                >
                                                    {resendingEmailId === booking.id ? 'Sending...' : 'Resend Confirmation'}
                                                </Button>
                                            )}

                                            {/* Resend Cancellation button */}
                                            {isCancelled && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    disabled={resendingEmailId === booking.id}
                                                    onClick={() => handleResendCancellation(booking.id)}
                                                    leftIcon={
                                                        resendingEmailId === booking.id ? (
                                                            <Spinner size="sm" />
                                                        ) : (
                                                            <Mail className="w-3.5 h-3.5" />
                                                        )
                                                    }
                                                    className="text-xs hover:text-rose-400"
                                                >
                                                    {resendingEmailId === booking.id ? 'Sending...' : 'Resend Cancellation Email'}
                                                </Button>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 ml-auto">
                                            {/* Cancel booking action */}
                                            {canCancel && (
                                                <Button
                                                    variant="danger"
                                                    size="sm"
                                                    onClick={() => {
                                                        setSelectedBookingForCancel(booking);
                                                        setCancelError(null);
                                                    }}
                                                    className="text-xs"
                                                >
                                                    Cancel Booking
                                                </Button>
                                            )}

                                            {/* View Ticket (Canonical F6 viewer) */}
                                            <Link to={`/bookings/${booking.id}/ticket`}>
                                                <Button
                                                    variant={isConfirmed ? 'primary' : 'secondary'}
                                                    size="sm"
                                                    leftIcon={<TicketIcon className="w-3.5 h-3.5" />}
                                                    className="text-xs"
                                                >
                                                    View Ticket
                                                </Button>
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Cancellation Confirmation Modal */}
            {selectedBookingForCancel && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="cancel-modal-title"
                >
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
                                    <AlertCircle className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 id="cancel-modal-title" className="text-lg font-bold text-white">
                                        Cancel this booking?
                                    </h3>
                                    <p className="text-xs text-[#9CA3AF]">Please confirm your cancellation request.</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setSelectedBookingForCancel(null)}
                                disabled={isCanceling}
                                className="text-[#9CA3AF] hover:text-white p-1 rounded-lg"
                                aria-label="Close dialog"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Booking Summary Box */}
                        <div className="bg-[#171A21] border border-[#272B35] rounded-xl p-4 space-y-2 text-xs text-[#9CA3AF]">
                            <div className="flex justify-between">
                                <span className="font-semibold text-[#E2E8F0]">Movie/Event:</span>
                                <span className="text-white font-medium text-right">{selectedBookingForCancel.event_title}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="font-semibold text-[#E2E8F0]">Show:</span>
                                <span className="text-white text-right">
                                    {formatShowDate(selectedBookingForCancel.show_start_time)} (
                                    {formatShowTime(selectedBookingForCancel.show_start_time)})
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="font-semibold text-[#E2E8F0]">Venue:</span>
                                <span className="text-white text-right">{selectedBookingForCancel.venue_name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="font-semibold text-[#E2E8F0]">Seats:</span>
                                <span className="text-white font-mono text-right">
                                    {selectedBookingForCancel.items.map((s) => `${s.row || ''}${s.col || ''}`).join(', ')}
                                </span>
                            </div>
                            <div className="flex justify-between pt-2 border-t border-[#272B35]">
                                <span className="font-semibold text-[#E2E8F0]">Total Amount:</span>
                                <span className="text-white font-bold text-right">
                                    {formatCurrency(selectedBookingForCancel.total_amount_minor)}
                                </span>
                            </div>
                        </div>

                        {/* Irreversible Warning Box */}
                        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-300 leading-relaxed">
                            ⚠️ <strong>Warning:</strong> This action cannot be undone. Your booked seats will be released
                            immediately and made available to other customers.
                        </div>

                        {cancelError && (
                            <Alert variant="error" title="Error" message={cancelError} onClose={() => setCancelError(null)} />
                        )}

                        {/* Modal Action Buttons */}
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={isCanceling}
                                onClick={() => setSelectedBookingForCancel(null)}
                            >
                                Keep Booking
                            </Button>
                            <Button
                                variant="danger"
                                size="sm"
                                disabled={isCanceling}
                                isLoading={isCanceling}
                                onClick={handleConfirmCancel}
                            >
                                {isCanceling ? 'Canceling...' : 'Cancel Booking'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
