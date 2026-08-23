import React from 'react';
import { Search, Sparkles, X } from 'lucide-react';

interface HeroProps {
    searchQuery: string;
    onSearchChange: (query: string) => void;
    onClearSearch: () => void;
}

export const Hero: React.FC<HeroProps> = ({
    searchQuery,
    onSearchChange,
    onClearSearch,
}) => {
    return (
        <section className="relative overflow-hidden pt-12 pb-14 px-4 sm:px-6 lg:px-8 border-b border-[#272B35] bg-gradient-to-b from-[#111318] via-[#0D0F14] to-[#08090C]">
            {/* Ambient Background Glow */}
            <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-[#7C5CFF]/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute top-10 right-10 w-72 h-72 bg-[#22D3EE]/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative max-w-4xl mx-auto text-center z-10">
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171A21] border border-[#272B35] text-xs font-medium text-[#9CA3AF] mb-5">
                    <Sparkles className="w-3.5 h-3.5 text-[#7C5CFF]" />
                    <span>Real-Time Seat Booking Platform</span>
                </div>

                {/* Main Heading */}
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#F5F7FA] leading-tight mb-4">
                    Find Your Next{' '}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7C5CFF] via-[#A78BFA] to-[#22D3EE]">
                        Experience
                    </span>
                </h1>

                <p className="text-sm sm:text-base text-[#9CA3AF] max-w-xl mx-auto mb-8 leading-relaxed">
                    Movies, concerts, and unforgettable moments — discover published events, explore upcoming showtimes, and reserve your seats with zero race-conditions.
                </p>

                {/* Central Search Bar */}
                <div className="max-w-2xl mx-auto">
                    <div className="relative flex items-center">
                        <Search className="absolute left-4 w-5 h-5 text-[#9CA3AF] pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search events by title..."
                            value={searchQuery}
                            onChange={(e) => onSearchChange(e.target.value)}
                            className="w-full bg-[#111318] text-[#F5F7FA] placeholder-[#9CA3AF]/60 rounded-xl pl-12 pr-10 py-3.5 text-sm sm:text-base border border-[#272B35] focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/30 transition-all shadow-xl shadow-black/40 outline-none"
                            aria-label="Search events"
                        />
                        {searchQuery && (
                            <button
                                onClick={onClearSearch}
                                className="absolute right-3.5 text-[#9CA3AF] hover:text-[#F5F7FA] p-1 transition-colors"
                                aria-label="Clear search query"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
};
