import React from 'react';
import { ShowSeat } from '../../types/customer';

interface SeatLegendProps {
    seats?: ShowSeat[];
}

export const SeatLegend: React.FC<SeatLegendProps> = ({ seats = [] }) => {
    // Extract unique categories and their lowest/typical price dynamically
    const categoriesMap = new Map<string, number>();
    for (const seat of seats) {
        const cat = seat.category_name || 'Standard';
        if (!categoriesMap.has(cat) || (seat.price_minor && seat.price_minor < (categoriesMap.get(cat) || Infinity))) {
            if (seat.price_minor) {
                categoriesMap.set(cat, seat.price_minor);
            } else if (!categoriesMap.has(cat)) {
                categoriesMap.set(cat, 0);
            }
        }
    }

    const categories = Array.from(categoriesMap.entries()).map(([name, priceMinor]) => ({
        name,
        priceFormatted: priceMinor ? `₹${(priceMinor / 100).toLocaleString('en-IN')}` : '',
        isPremium:
            name.toUpperCase().includes('PREMIUM') ||
            name.toUpperCase().includes('VIP') ||
            name.toUpperCase().includes('RECLINER'),
    }));

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-xl p-4 sm:p-5 space-y-4 text-xs text-[#9CA3AF]">
            {/* Section 1: Seat Categories (Dynamic) */}
            {categories.length > 0 && (
                <div className="space-y-2 pb-3 border-b border-[#272B35]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5F7FA]">
                        Seat Categories
                    </div>
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                        {categories.map((cat) => (
                            <div key={cat.name} className="flex items-center gap-2" data-testid={`category-legend-${cat.name}`}>
                                <div
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                                        cat.isPremium
                                            ? 'bg-[#1A162B] border-[#7C5CFF] shadow-sm shadow-[#7C5CFF]/30'
                                            : 'bg-[#131722] border-[#38BDF8]'
                                    }`}
                                >
                                    <div
                                        className={`w-1.5 h-1.5 rounded-full ${
                                            cat.isPremium ? 'bg-[#7C5CFF]' : 'bg-[#38BDF8]'
                                        }`}
                                    />
                                </div>
                                <span className="font-semibold text-[#F5F7FA]">
                                    {cat.name}
                                    {cat.priceFormatted && (
                                        <span className="text-[#9CA3AF] font-normal"> — {cat.priceFormatted}</span>
                                    )}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Section 2: Seat Status */}
            <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5F7FA]">
                    Seat Status
                </div>
                <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                    {/* Available */}
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-md bg-[#171A21] border border-[#7C5CFF]" />
                        <span>Available</span>
                    </div>

                    {/* Selected */}
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-md bg-[#7C5CFF] border border-[#22D3EE]" />
                        <span>Selected</span>
                    </div>

                    {/* Held */}
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-md bg-amber-500/30 border border-amber-500" />
                        <span>Reserved / Held</span>
                    </div>

                    {/* Booked */}
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-md bg-[#272B35] border border-[#373C4A] opacity-60" />
                        <span>Booked</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
