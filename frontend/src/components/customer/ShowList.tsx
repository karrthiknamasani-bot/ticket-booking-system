import React from 'react';
import { Show } from '../../types/customer';
import { ShowCard } from './ShowCard';
import { Calendar } from 'lucide-react';

interface ShowListProps {
    shows: Show[];
    isLoading: boolean;
}

export const ShowList: React.FC<ShowListProps> = ({ shows, isLoading }) => {
    if (isLoading) {
        return (
            <div className="space-y-3 animate-pulse">
                {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-16 bg-[#171A21] border border-[#272B35] rounded-xl" />
                ))}
            </div>
        );
    }

    if (shows.length === 0) {
        return (
            <div className="p-8 bg-[#111318] border border-[#272B35] rounded-xl text-center">
                <Calendar className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2 opacity-60" />
                <h4 className="text-sm font-semibold text-[#F5F7FA] mb-1">No Upcoming Shows</h4>
                <p className="text-xs text-[#9CA3AF]">
                    There are no scheduled showtimes for this event right now. Please check back later.
                </p>
            </div>
        );
    }

    // Group shows by date
    const groupedShows = shows.reduce((acc, show) => {
        const dateKey = new Date(show.start_time).toLocaleDateString([], {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
        if (!acc[dateKey]) {
            acc[dateKey] = [];
        }
        acc[dateKey].push(show);
        return acc;
    }, {} as Record<string, Show[]>);

    return (
        <div className="space-y-6">
            {Object.entries(groupedShows).map(([dateLabel, dateShows]) => (
                <div key={dateLabel} className="space-y-3">
                    <div className="flex items-center gap-2 pb-2 border-b border-[#272B35]">
                        <Calendar className="w-4 h-4 text-[#7C5CFF]" />
                        <h4 className="text-sm font-bold text-[#F5F7FA] tracking-wide uppercase">
                            {dateLabel}
                        </h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {dateShows.map((show) => (
                            <ShowCard key={show.id} show={show} />
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
};
