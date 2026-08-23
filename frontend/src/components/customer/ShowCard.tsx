import React from 'react';
import { Link } from 'react-router-dom';
import { Show } from '../../types/customer';
import { Clock, ArrowRight, Ticket } from 'lucide-react';

interface ShowCardProps {
    show: Show;
    onJoinWaitlist?: (showId: string) => void;
}

export const ShowCard: React.FC<ShowCardProps> = ({ show, onJoinWaitlist }) => {
    const startDate = new Date(show.start_time);
    const endDate = new Date(show.end_time);

    const formatTime = (d: Date) => {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    const isSoldOut = (show as any).is_sold_out || ((show as any).available_seats_count === 0 && ((show as any).total_seats_count || 0) > 0);
    const isEnded = (show as any).is_booking_ended || (show.booking_ends_at && new Date(show.booking_ends_at).getTime() <= Date.now());

    return (
        <div
            className={`border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-200 text-left ${
                isSoldOut
                    ? 'bg-[#18161D] border-rose-500/40 hover:border-rose-500/70 shadow-md'
                    : 'bg-[#171A21] border-[#272B35] hover:border-[#7C5CFF]/50 hover:shadow-lg hover:shadow-[#7C5CFF]/10'
            }`}
        >
            <div className="space-y-1">
                <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#7C5CFF]" />
                    <span className="text-base font-bold text-[#F5F7FA]">
                        {formatTime(startDate)}
                    </span>
                    <span className="text-xs text-[#9CA3AF]">
                        to {formatTime(endDate)}
                    </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                    {isSoldOut ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                            🔴 SOLD OUT
                        </span>
                    ) : (
                        <p className="text-[#9CA3AF]">
                            Status: <span className="text-emerald-400 font-semibold">{show.status}</span>
                        </p>
                    )}
                </div>
            </div>

            {isSoldOut && !isEnded ? (
                <button
                    type="button"
                    onClick={() => onJoinWaitlist?.(show.id)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-[#7C5CFF] to-[#6344E7] hover:from-[#6A48F5] hover:to-[#5233D8] text-white text-xs font-extrabold rounded-lg shadow-md shadow-[#7C5CFF]/20 transition-all cursor-pointer active:scale-95"
                    data-testid={`card-join-waitlist-btn-${show.id}`}
                >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>🎟️ Join Waitlist</span>
                </button>
            ) : (
                <Link to={`/shows/${show.id}`}>
                    <button
                        disabled={isEnded}
                        className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg shadow-md transition-all cursor-pointer active:scale-95 ${
                            isEnded
                                ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                                : 'bg-[#7C5CFF] hover:bg-[#6A48F5] text-white shadow-[#7C5CFF]/20'
                        }`}
                    >
                        <span>Select Show</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                </Link>
            )}
        </div>
    );
};
