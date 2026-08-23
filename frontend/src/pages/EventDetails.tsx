import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { ErrorState } from '../components/customer/ErrorState';
import { WaitlistModal } from '../components/customer/WaitlistModal';
import { customerApi } from '../api/customer';
import { Event, CustomerTheatreGroup } from '../types/customer';
import {
    Clapperboard,
    Music,
    ArrowLeft,
    Calendar,
    MapPin,
    Clock,
    Ticket
} from 'lucide-react';

export const EventDetails: React.FC = () => {
    const { eventId } = useParams<{ eventId: string }>();
    const navigate = useNavigate();

    const [event, setEvent] = useState<Event | null>(null);
    const [theatres, setTheatres] = useState<CustomerTheatreGroup[]>([]);
    const [availableDates, setAvailableDates] = useState<string[]>([]);
    const [selectedDate, setSelectedDate] = useState<string>('');
    const [isLoadingEvent, setIsLoadingEvent] = useState(true);
    const [isLoadingTheatres, setIsLoadingTheatres] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Waitlist Modal State
    const [activeWaitlistModal, setActiveWaitlistModal] = useState<{
        showId: string;
        showTimeStr: string;
        venueName: string;
    } | null>(null);

    const handleOpenWaitlistModal = (showId: string, showTimeStr: string, venueName: string) => {
        setActiveWaitlistModal({ showId, showTimeStr, venueName });
    };

    const handleCloseWaitlistModal = () => {
        setActiveWaitlistModal(null);
    };

    const loadTheatresForDate = useCallback(async (dateToFetch?: string) => {
        if (!eventId) return;
        setIsLoadingTheatres(true);
        try {
            const data = await customerApi.getEventTheatres(eventId, dateToFetch);
            setAvailableDates(data.available_dates || []);
            setTheatres(data.theatres || []);
            if (data.selected_date) {
                setSelectedDate(data.selected_date);
            }
        } catch (err: any) {
            console.error('Failed to load theatres:', err);
        } finally {
            setIsLoadingTheatres(false);
        }
    }, [eventId]);

    const fetchEventData = useCallback(async () => {
        if (!eventId) return;

        setIsLoadingEvent(true);
        setError(null);

        try {
            const eventData = await customerApi.getEventById(eventId);
            setEvent(eventData);
            setIsLoadingEvent(false);

            await loadTheatresForDate();
        } catch (err: any) {
            setError(err.message || 'Failed to load event details');
            setIsLoadingEvent(false);
            setIsLoadingTheatres(false);
        }
    }, [eventId, loadTheatresForDate]);

    useEffect(() => {
        fetchEventData();
    }, [fetchEventData]);

    const handleDateSelect = (dateStr: string) => {
        setSelectedDate(dateStr);
        loadTheatresForDate(dateStr);
    };

    const isMovie = event?.type === 'MOVIE';

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Back Link */}
                <div className="mb-6">
                    <Link
                        to="/"
                        className="inline-flex items-center gap-2 text-xs font-medium text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to All Events</span>
                    </Link>
                </div>

                {error ? (
                    <ErrorState
                        title="Event Unavailable"
                        message={error}
                        onRetry={fetchEventData}
                    />
                ) : isLoadingEvent ? (
                    <div className="space-y-6 animate-pulse">
                        <div className="h-48 bg-[#111318] border border-[#272B35] rounded-2xl" />
                        <div className="h-64 bg-[#111318] border border-[#272B35] rounded-2xl" />
                    </div>
                ) : event ? (
                    <div className="space-y-8">
                        {/* Event Header Banner Card */}
                        <div className="bg-[#111318] border border-[#272B35] rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden flex flex-col md:flex-row gap-6 items-start">
                            {/* Decorative Glow */}
                            <div className="absolute top-0 right-0 w-80 h-80 bg-[#7C5CFF]/10 rounded-full blur-3xl pointer-events-none" />

                            <div className={`w-24 h-24 sm:w-32 sm:h-32 rounded-2xl flex items-center justify-center shrink-0 z-10 shadow-lg border ${
                                isMovie 
                                    ? 'bg-[#7C5CFF]/15 text-[#7C5CFF] border-[#7C5CFF]/30' 
                                    : 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30'
                            }`}>
                                {isMovie ? <Clapperboard className="w-12 h-12 sm:w-16 sm:h-16" /> : <Music className="w-12 h-12 sm:w-16 sm:h-16" />}
                            </div>

                            <div className="relative z-10 flex-1 space-y-4 text-left">
                                <div className="flex items-center gap-2">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wide ${
                                        isMovie
                                            ? 'bg-[#7C5CFF] text-white'
                                            : 'bg-[#22D3EE] text-black font-semibold'
                                    }`}>
                                        {isMovie ? <Clapperboard className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
                                        <span>{event.type}</span>
                                    </span>
                                </div>

                                <div>
                                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#F5F7FA]">
                                        {event.title}
                                    </h1>
                                    <p className="text-sm text-[#9CA3AF] mt-2 leading-relaxed max-w-2xl">
                                        {event.description || 'Experience the magic on the big screen with high-fidelity acoustics and reserved seating.'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Date Selector Tabs */}
                        <div className="space-y-3 text-left">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                                <Calendar className="w-4 h-4 text-[#7C5CFF]" />
                                <span>Select Date</span>
                            </div>

                            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
                                {availableDates.length === 0 ? (
                                    <div className="px-4 py-2.5 bg-[#111318] border border-[#272B35] rounded-xl text-xs text-gray-400">
                                        No upcoming dates available
                                    </div>
                                ) : (
                                    availableDates.map((dateStr) => {
                                        const d = new Date(dateStr);
                                        const isSelected = selectedDate === dateStr;
                                        const dayName = d.toLocaleDateString([], { weekday: 'short' });
                                        const dayNum = d.toLocaleDateString([], { day: 'numeric', month: 'short' });

                                        return (
                                            <button
                                                key={dateStr}
                                                type="button"
                                                onClick={() => handleDateSelect(dateStr)}
                                                className={`px-4 py-2.5 rounded-xl border text-center transition-all min-w-[90px] flex flex-col items-center justify-center cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-[#7C5CFF] border-[#7C5CFF] text-white shadow-lg shadow-[#7C5CFF]/20 scale-105'
                                                        : 'bg-[#111318] border-[#272B35] text-gray-400 hover:text-white hover:border-gray-500'
                                                }`}
                                            >
                                                <span className="text-[10px] font-bold uppercase">{dayName}</span>
                                                <span className="text-xs font-extrabold mt-0.5">{dayNum}</span>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Theatres & Showtimes Grouping */}
                        <div className="space-y-6 text-left">
                            <div className="flex items-center justify-between pb-2 border-b border-[#272B35]">
                                <h3 className="text-base font-bold text-[#F5F7FA] flex items-center gap-2">
                                    <Ticket className="w-5 h-5 text-[#22D3EE]" />
                                    <span>Theatres & Showtimes</span>
                                </h3>
                                {selectedDate && (
                                    <span className="text-xs text-gray-400">
                                        Showing for: <strong className="text-white">{new Date(selectedDate).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
                                    </span>
                                )}
                            </div>

                            {isLoadingTheatres ? (
                                <div className="space-y-4 animate-pulse">
                                    <div className="h-32 bg-[#111318] border border-[#272B35] rounded-2xl" />
                                    <div className="h-32 bg-[#111318] border border-[#272B35] rounded-2xl" />
                                </div>
                            ) : theatres.length === 0 ? (
                                <div className="p-12 bg-[#111318] border border-[#272B35] rounded-2xl text-center space-y-2">
                                    <Calendar className="w-8 h-8 text-gray-500 mx-auto" />
                                    <h4 className="text-sm font-semibold text-white">No shows available for this date.</h4>
                                    <p className="text-xs text-gray-400">
                                        Please select another date from the calendar bar above.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {theatres.map((group) => (
                                        <div
                                            key={group.venue.id}
                                            className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 sm:p-6 shadow-md hover:border-[#373C4A] transition-colors"
                                        >
                                            {/* Venue Info Header */}
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#272B35]/60 gap-2">
                                                <div>
                                                    <h4 className="text-sm sm:text-base font-bold text-[#F5F7FA]">
                                                        {group.venue.name}
                                                    </h4>
                                                    <div className="flex items-center gap-3 text-xs text-gray-400 mt-1">
                                                        {group.venue.screen_name && (
                                                            <span className="text-[#22D3EE] font-medium">
                                                                {group.venue.screen_name}
                                                            </span>
                                                        )}
                                                        {group.venue.location && (
                                                            <span className="flex items-center gap-1 text-gray-500">
                                                                <MapPin className="w-3 h-3" />
                                                                <span>{group.venue.location}</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Showtimes Grid */}
                                            <div className="pt-4 flex items-stretch gap-3 flex-wrap">
                                                {group.shows.map((show) => {
                                                    const timeStr = new Date(show.start_time).toLocaleTimeString([], {
                                                        hour: '2-digit',
                                                        minute: '2-digit'
                                                    });
                                                    const startPriceRupees = (show.starting_price_minor || 0) / 100;
                                                    const isSoldOut = show.is_sold_out || (show.available_seats_count === 0 && (show.total_seats_count || 0) > 0);
                                                    const isEnded = show.is_booking_ended || new Date(show.booking_ends_at).getTime() <= Date.now();

                                                    if (isSoldOut && !isEnded) {
                                                        return (
                                                            <div
                                                                key={show.id}
                                                                className="p-3.5 rounded-2xl border border-rose-500/40 bg-gradient-to-b from-[#1C1820] to-[#14161D] text-left transition-all shadow-md flex flex-col justify-between gap-3 min-w-[210px]"
                                                                data-testid={`sold-out-show-${show.id}`}
                                                            >
                                                                <div>
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <div className="flex items-center gap-1.5 text-xs font-bold font-mono text-gray-300">
                                                                            <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
                                                                            <span>{timeStr}</span>
                                                                        </div>
                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                                                            🔴 SOLD OUT
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-[11px] text-[#9CA3AF] mt-1.5 leading-snug">
                                                                        All tickets currently booked. Join waitlist for instant release offer.
                                                                    </p>
                                                                </div>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenWaitlistModal(show.id, timeStr, group.venue.name)}
                                                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-r from-[#7C5CFF] to-[#6344E7] hover:from-[#6A48F5] hover:to-[#5233D8] text-white font-extrabold text-xs rounded-xl shadow-md shadow-[#7C5CFF]/20 transition-all cursor-pointer active:scale-95"
                                                                    data-testid="join-waitlist-showtime-btn"
                                                                >
                                                                    <Ticket className="w-3.5 h-3.5" />
                                                                    <span>🎟️ Join Waitlist</span>
                                                                </button>
                                                            </div>
                                                        );
                                                    }

                                                    return (
                                                        <button
                                                            key={show.id}
                                                            type="button"
                                                            disabled={isEnded}
                                                            onClick={() => navigate(`/shows/${show.id}`)}
                                                            className={`p-3.5 rounded-2xl border text-left transition-all group flex flex-col justify-between gap-2 min-w-[140px] ${
                                                                isEnded
                                                                    ? 'bg-[#171A21]/40 border-[#272B35]/60 text-gray-600 opacity-60 cursor-not-allowed'
                                                                    : 'bg-[#171A21] border-[#272B35] hover:border-[#22D3EE] hover:bg-[#1F232D] text-white cursor-pointer shadow-sm hover:scale-105'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-1.5 text-xs font-bold font-mono">
                                                                <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
                                                                <span>{timeStr}</span>
                                                            </div>
                                                            <div className="flex items-center justify-between gap-3 text-[11px]">
                                                                {isEnded ? (
                                                                    <span className="text-gray-500 font-medium">ENDED</span>
                                                                ) : startPriceRupees > 0 ? (
                                                                    <span className="text-gray-400 font-medium group-hover:text-gray-300">
                                                                        ₹{startPriceRupees} onwards
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-[#22D3EE] font-medium">Available</span>
                                                                )}
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                ) : null}
            </main>

            {/* Waitlist Selection Modal */}
            {activeWaitlistModal && (
                <WaitlistModal
                    isOpen={Boolean(activeWaitlistModal)}
                    showId={activeWaitlistModal.showId}
                    showTitle={event?.title || 'Show'}
                    showTimeStr={activeWaitlistModal.showTimeStr}
                    venueName={activeWaitlistModal.venueName}
                    onClose={handleCloseWaitlistModal}
                    onWaitlistUpdated={() => loadTheatresForDate(selectedDate)}
                />
            )}
        </div>
    );
};
