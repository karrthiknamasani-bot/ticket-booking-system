import React, { useState } from 'react';
import { ShowSeat } from '../../types/customer';
import { Seat } from './Seat';
import { Tv, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

interface SeatMapProps {
    seats: ShowSeat[];
    selectedSeatIds: string[];
    heldSeatIds: string[];
    onToggleSeat: (seat: ShowSeat) => void;
}

export const SeatMap: React.FC<SeatMapProps> = ({
    seats,
    selectedSeatIds,
    heldSeatIds,
    onToggleSeat,
}) => {
    const [zoom, setZoom] = useState(1);

    const rows = Array.from(new Set(seats.map((s) => s.row))).sort();

    const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.15, 1.4));
    const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.15, 0.75));
    const handleResetZoom = () => setZoom(1);

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 sm:p-8 shadow-xl space-y-6 text-left relative overflow-hidden">
            {/* Controls Bar */}
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#272B35]">
                <div className="text-xs text-[#9CA3AF]">
                    Click available seats to select. Click again to remove.
                </div>

                <div className="flex items-center gap-1 bg-[#171A21] border border-[#272B35] rounded-xl p-1">
                    <button
                        type="button"
                        onClick={handleZoomOut}
                        aria-label="Zoom out seat map"
                        className="p-1.5 hover:bg-[#272B35] rounded-lg text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                    >
                        <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={handleResetZoom}
                        aria-label="Reset zoom"
                        className="p-1.5 hover:bg-[#272B35] rounded-lg text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={handleZoomIn}
                        aria-label="Zoom in seat map"
                        className="p-1.5 hover:bg-[#272B35] rounded-lg text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                    >
                        <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Cinema Screen Curved Bar */}
            <div className="w-full max-w-lg mx-auto text-center space-y-2 pt-2">
                <div className="h-2.5 w-full bg-gradient-to-r from-transparent via-[#7C5CFF] to-transparent rounded-full shadow-lg shadow-[#7C5CFF]/40" />
                <div className="text-[10px] font-bold tracking-widest uppercase text-[#9CA3AF] flex items-center justify-center gap-1.5">
                    <Tv className="w-3.5 h-3.5 text-[#7C5CFF]" />
                    <span>Cinema Screen / Stage Direction</span>
                </div>
            </div>

            {/* Contained Horizontal Scroll Container with Zoom Transform */}
            <div className="w-full overflow-x-auto py-6 px-2 select-none">
                <div
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'top center', transition: 'transform 0.2s ease-out' }}
                    className="min-w-fit mx-auto flex flex-col items-center gap-3.5"
                >
                    {rows.map((rowName) => {
                        const rowSeats = seats
                            .filter((s) => s.row === rowName)
                            .sort((a, b) => String(a.col).localeCompare(String(b.col), undefined, { numeric: true }));

                        return (
                            <div key={rowName} className="flex items-center gap-3">
                                {/* Row Letter Left */}
                                <span className="w-6 text-center font-mono font-bold text-xs text-[#9CA3AF]">
                                    {rowName}
                                </span>

                                {/* Seat Array */}
                                <div className="flex items-center gap-2">
                                    {rowSeats.map((seat) => (
                                        <Seat
                                            key={seat.id}
                                            seat={seat}
                                            isSelected={selectedSeatIds.includes(seat.id)}
                                            isHeldByMe={heldSeatIds.includes(seat.id)}
                                            onToggle={onToggleSeat}
                                        />
                                    ))}
                                </div>

                                {/* Row Letter Right */}
                                <span className="w-6 text-center font-mono font-bold text-xs text-[#9CA3AF]">
                                    {rowName}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
