import { getAssetUrl } from '../../utils/assets';
import React from 'react';
import { Link } from 'react-router-dom';
import { Event } from '../../types/customer';
import { Clapperboard, Music, ArrowRight, Calendar } from 'lucide-react';

interface EventCardProps {
    event: Event;
}

export const EventCard: React.FC<EventCardProps> = ({ event }) => {
    const isMovie = event.type === 'MOVIE';

    return (
        <Link
            to={`/events/${event.id}`}
            className="group flex flex-col bg-[#111318] hover:bg-[#171A21] border border-[#272B35] hover:border-[#7C5CFF]/50 rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-xl hover:shadow-[#7C5CFF]/10 hover:-translate-y-1 text-left"
            data-testid={`event-card-${event.id}`}
        >
            {/* Visual Header Banner */}
            <div className={`h-44 w-full relative flex items-center justify-center overflow-hidden ${
                isMovie
                    ? 'bg-gradient-to-br from-[#1F1934] via-[#161226] to-[#111318]'
                    : 'bg-gradient-to-br from-[#0F232D] via-[#0C1B23] to-[#111318]'
            }`}>
                {event.poster_url ? (
                    <img
                        src={getAssetUrl(event.poster_url)}
                        alt={event.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                ) : (
                    <>
                        {/* Decorative Pattern Lines */}
                        <div className="absolute inset-0 bg-[radial-gradient(#272B35_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />

                        {/* Big Center Icon */}
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 shadow-lg ${
                            isMovie
                                ? 'bg-[#7C5CFF]/20 text-[#7C5CFF] border border-[#7C5CFF]/30'
                                : 'bg-[#22D3EE]/20 text-[#22D3EE] border border-[#22D3EE]/30'
                        }`}>
                            {isMovie ? <Clapperboard className="w-7 h-7" /> : <Music className="w-7 h-7" />}
                        </div>
                    </>
                )}

                {/* Dark gradient overlay for tags legibility */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-transparent to-black/60 pointer-events-none" />

                {/* Category Pill Tag */}
                <div className="absolute top-3 left-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide uppercase shadow-sm ${
                        isMovie
                            ? 'bg-[#7C5CFF] text-white'
                            : 'bg-[#22D3EE] text-black font-semibold'
                    }`}>
                        {isMovie ? <Clapperboard className="w-3 h-3" /> : <Music className="w-3 h-3" />}
                        <span>{event.type}</span>
                    </span>
                </div>

                {/* Status indicator */}
                <div className="absolute top-3 right-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Available</span>
                    </span>
                </div>
            </div>

            {/* Content Body */}
            <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                    <h3 className="text-lg font-bold text-[#F5F7FA] group-hover:text-white line-clamp-2 leading-snug mb-2">
                        {event.title}
                    </h3>
                    <p className="text-xs text-[#9CA3AF] flex items-center gap-1.5 mb-4">
                        <Calendar className="w-3.5 h-3.5 text-[#9CA3AF]" />
                        <span>Published Event</span>
                    </p>
                </div>

                {/* Card CTA Footer */}
                <div className="pt-4 border-t border-[#272B35] flex items-center justify-between text-xs font-semibold text-[#7C5CFF] group-hover:text-[#9A80FF] transition-colors">
                    <span>View Showtimes</span>
                    <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
                </div>
            </div>
        </Link>
    );
};
