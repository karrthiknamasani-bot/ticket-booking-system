import React from 'react';
import { ShowSeat } from '../../types/customer';
import { SeatLegend } from './SeatLegend';
import { Eye, Tv } from 'lucide-react';

interface VenueTopologyPreviewProps {
    seats: ShowSeat[];
}

export const VenueTopologyPreview: React.FC<VenueTopologyPreviewProps> = ({ seats }) => {
    if (seats.length === 0) {
        return (
            <div className="p-8 bg-[#111318] border border-[#272B35] rounded-2xl text-center text-xs text-[#9CA3AF]">
                Venue seating topology is currently unavailable.
            </div>
        );
    }

    // Group seats by row in ascending order
    const rows = Array.from(new Set(seats.map((s) => s.row))).sort();

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 sm:p-8 shadow-xl text-left space-y-6">
            {/* Header & Preview Note */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#272B35]">
                <div>
                    <h3 className="text-base font-bold text-[#F5F7FA] flex items-center gap-2">
                        <Eye className="w-4 h-4 text-[#22D3EE]" />
                        <span>Venue Seating Layout Preview</span>
                    </h3>
                    <p className="text-xs text-[#9CA3AF] mt-0.5">
                        Read-only seat topology. Interactive selection will unlock in the next step.
                    </p>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#171A21] border border-[#272B35] rounded-full text-[11px] font-medium text-[#22D3EE] self-start sm:self-auto">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE] animate-pulse" />
                    <span>{seats.length} Total Materialized Seats</span>
                </div>
            </div>

            {/* Cinema Screen Indicator */}
            <div className="w-full max-w-xl mx-auto text-center space-y-2 pt-2">
                <div className="h-2 w-full bg-gradient-to-r from-transparent via-[#7C5CFF]/60 to-transparent rounded-full shadow-lg shadow-[#7C5CFF]/30" />
                <div className="text-[10px] font-bold tracking-widest uppercase text-[#9CA3AF] flex items-center justify-center gap-1.5">
                    <Tv className="w-3 h-3 text-[#7C5CFF]" />
                    <span>Screen / Stage Direction</span>
                </div>
            </div>

            {/* Contained Horizontal Scroll Matrix */}
            <div className="w-full overflow-x-auto py-4 px-2 select-none">
                <div className="min-w-fit mx-auto flex flex-col items-center gap-3">
                    {rows.map((rowName) => {
                        const rowSeats = seats
                            .filter((s) => s.row === rowName)
                            .sort((a, b) => String(a.col).localeCompare(String(b.col), undefined, { numeric: true }));

                        return (
                            <div key={rowName} className="flex items-center gap-3">
                                {/* Row Letter Label Left */}
                                <span className="w-6 text-center font-mono font-bold text-xs text-[#9CA3AF]">
                                    {rowName}
                                </span>

                                {/* Row Seats */}
                                <div className="flex items-center gap-2">
                                    {rowSeats.map((seat) => {
                                        const isAvailable = seat.status === 'AVAILABLE';
                                        const isHeld = seat.status === 'HELD';

                                        return (
                                            <div
                                                key={seat.id}
                                                data-testid={`seat-preview-${seat.row}${seat.col}`}
                                                aria-label={`Seat ${seat.row}${seat.col} (${seat.category_name}) - ${seat.status}`}
                                                className={`w-8 h-8 rounded-lg flex flex-col items-center justify-center text-[10px] font-mono font-semibold transition-all cursor-default ${
                                                    isAvailable
                                                        ? 'bg-[#171A21] text-[#F5F7FA] border border-[#7C5CFF]/60 shadow-sm'
                                                        : isHeld
                                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500'
                                                        : 'bg-[#272B35] text-[#9CA3AF]/50 border border-[#373C4A] opacity-50 cursor-not-allowed'
                                                }`}
                                            >
                                                <span>{seat.col}</span>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Row Letter Label Right */}
                                <span className="w-6 text-center font-mono font-bold text-xs text-[#9CA3AF]">
                                    {rowName}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Status & Category Legend */}
            <SeatLegend />
        </div>
    );
};
