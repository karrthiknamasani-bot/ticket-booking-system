import React from 'react';
import { ShowSeat } from '../../types/customer';

interface SeatProps {
    seat: ShowSeat;
    isSelected: boolean;
    isHeldByMe: boolean;
    onToggle: (seat: ShowSeat) => void;
}

export const Seat: React.FC<SeatProps> = React.memo(({ seat, isSelected, isHeldByMe, onToggle }) => {
    const isAvailable = seat.status === 'AVAILABLE';
    const isHeld = seat.status === 'HELD';
    const isBooked = seat.status === 'BOOKED';

    const canSelect = isAvailable || isSelected;

    const handleClick = () => {
        if (canSelect && !isHeldByMe) {
            onToggle(seat);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if ((e.key === 'Enter' || e.key === ' ') && canSelect && !isHeldByMe) {
            e.preventDefault();
            onToggle(seat);
        }
    };

    const category = seat.category_name || 'Standard';
    const isPremium =
        category.toUpperCase().includes('PREMIUM') ||
        category.toUpperCase().includes('VIP') ||
        category.toUpperCase().includes('RECLINER');
    const priceFormatted = seat.price_minor ? `₹${(seat.price_minor / 100).toLocaleString('en-IN')}` : '';

    // Determine visual styling state
    let stateStyle = isPremium
        ? 'bg-[#1A162B] text-[#F5F7FA] border-[#7C5CFF] hover:bg-[#7C5CFF]/20 hover:border-[#A78BFA] hover:scale-105 cursor-pointer shadow-sm shadow-[#7C5CFF]/15'
        : 'bg-[#131722] text-[#F5F7FA] border-[#38BDF8]/70 hover:bg-[#38BDF8]/20 hover:border-[#38BDF8] hover:scale-105 cursor-pointer shadow-sm';
    let statusText = 'Available';

    if (isHeldByMe) {
        stateStyle = 'bg-emerald-500 text-black font-extrabold border-emerald-400 shadow-md shadow-emerald-500/30 cursor-default';
        statusText = 'Held by you';
    } else if (isSelected) {
        stateStyle = 'bg-[#7C5CFF] text-white font-extrabold border-[#22D3EE] ring-2 ring-[#22D3EE]/50 scale-105 shadow-lg shadow-[#7C5CFF]/40 cursor-pointer';
        statusText = 'Selected';
    } else if (isHeld) {
        stateStyle = 'bg-amber-500/20 text-amber-300 border-amber-500/70 cursor-not-allowed opacity-80';
        statusText = 'Reserved / Held';
    } else if (isBooked) {
        stateStyle = 'bg-[#272B35] text-[#9CA3AF]/40 border-[#373C4A] cursor-not-allowed opacity-40';
        statusText = 'Booked';
    }

    // Accessible text: "Seat A4, Premium, ₹500, Available"
    const ariaLabel = priceFormatted
        ? `Seat ${seat.row}${seat.col}, ${category}, ${priceFormatted}, ${statusText}`
        : `Seat ${seat.row}${seat.col}, ${category}, ${statusText}`;

    // Tooltip hover state
    const tooltipText = priceFormatted
        ? `Seat ${seat.row}${seat.col}\n${category}\n${priceFormatted}\n${statusText}`
        : `Seat ${seat.row}${seat.col}\n${category}\n${statusText}`;

    return (
        <button
            type="button"
            disabled={!canSelect && !isHeldByMe}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            data-testid={`seat-${seat.row}${seat.col}`}
            aria-label={ariaLabel}
            title={tooltipText}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex flex-col items-center justify-center text-[10px] sm:text-xs font-mono font-semibold transition-all duration-150 border focus:outline-none focus:ring-2 focus:ring-[#7C5CFF] relative group ${stateStyle}`}
        >
            <span className="leading-none">{seat.col}</span>
            {isAvailable && (
                <span
                    className={`w-1 h-1 rounded-full mt-0.5 ${
                        isPremium ? 'bg-[#7C5CFF]' : 'bg-[#38BDF8]'
                    }`}
                />
            )}
        </button>
    );
});

Seat.displayName = 'Seat';
