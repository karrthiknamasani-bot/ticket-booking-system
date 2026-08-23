import React from 'react';
import { Link } from 'react-router-dom';
import { Show, Event } from '../../types/customer';
import { ArrowLeft, Clapperboard, Music, Clock, Calendar, ShieldCheck, MapPin } from 'lucide-react';

interface ShowHeroProps {
    show: Show;
    event?: Event | null;
}

export const ShowHero: React.FC<ShowHeroProps> = ({ show, event }) => {
    const startDate = new Date(show.start_time);
    const endDate = new Date(show.end_time);
    const bookingCutoff = new Date(show.booking_ends_at);

    const isMovie = event?.type === 'MOVIE';

    const formatDate = (d: Date) => {
        return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
    };

    const formatTime = (d: Date) => {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    return (
        <div className="space-y-4">
            {/* Back Navigation */}
            <div>
                <Link
                    to={event ? `/events/${event.id}` : '/'}
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{event ? `Back to ${event.title}` : 'Back to Events'}</span>
                </Link>
            </div>

            {/* Header Card */}
            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 sm:p-8 shadow-xl relative overflow-hidden text-left">
                <div className="absolute top-0 right-0 w-80 h-80 bg-[#7C5CFF]/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-4">
                    {/* Pills */}
                    <div className="flex flex-wrap items-center gap-2">
                        {event && (
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wide ${
                                isMovie ? 'bg-[#7C5CFF] text-white' : 'bg-[#22D3EE] text-black font-semibold'
                            }`}>
                                {isMovie ? <Clapperboard className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
                                <span>{event.type}</span>
                            </span>
                        )}

                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{show.status}</span>
                        </span>
                    </div>

                    {/* Title */}
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#F5F7FA] tracking-tight">
                        {event?.title || 'Show Overview'}
                    </h1>

                    {/* Show Timing & Venue Meta Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-2 text-xs text-[#9CA3AF]">
                        <div className="flex items-center gap-2 bg-[#171A21] border border-[#272B35] rounded-xl p-3">
                            <Calendar className="w-4 h-4 text-[#7C5CFF]" />
                            <div>
                                <div className="text-[10px] uppercase font-bold text-[#9CA3AF]/70">Date</div>
                                <div className="font-semibold text-[#F5F7FA]">{formatDate(startDate)}</div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 bg-[#171A21] border border-[#272B35] rounded-xl p-3">
                            <Clock className="w-4 h-4 text-[#22D3EE]" />
                            <div>
                                <div className="text-[10px] uppercase font-bold text-[#9CA3AF]/70">Time</div>
                                <div className="font-semibold text-[#F5F7FA]">{formatTime(startDate)} – {formatTime(endDate)}</div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 bg-[#171A21] border border-[#272B35] rounded-xl p-3 sm:col-span-2 md:col-span-1">
                            <MapPin className="w-4 h-4 text-emerald-400" />
                            <div className="truncate">
                                <div className="text-[10px] uppercase font-bold text-[#9CA3AF]/70">Booking Cutoff</div>
                                <div className="font-semibold text-[#F5F7FA] truncate">Until {formatTime(bookingCutoff)}</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
