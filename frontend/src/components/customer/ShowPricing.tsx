import React from 'react';
import { ShowPricing as ShowPricingType, ShowSeat } from '../../types/customer';
import { Tag, Ticket } from 'lucide-react';

interface ShowPricingProps {
    pricing: ShowPricingType[];
    seats: ShowSeat[];
    onJoinWaitlist?: (categoryId?: string) => void;
}

export const ShowPricing: React.FC<ShowPricingProps> = ({ pricing, seats, onJoinWaitlist }) => {
    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

    // Calculate total vs available seats per category
    const statsByCategory = seats.reduce((acc, seat) => {
        if (!acc[seat.category_name]) {
            acc[seat.category_name] = { total: 0, available: 0, categoryId: seat.category_id };
        }
        acc[seat.category_name].total += 1;
        if (seat.status === 'AVAILABLE') {
            acc[seat.category_name].available += 1;
        }
        return acc;
    }, {} as Record<string, { total: number; available: number; categoryId?: string }>);

    if (pricing.length === 0) {
        return (
            <div className="p-6 bg-[#111318] border border-[#272B35] rounded-2xl text-center text-xs text-[#9CA3AF]">
                Pricing matrix information is currently unavailable for this show.
            </div>
        );
    }

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl text-left">
            <div className="flex items-center gap-2 mb-4">
                <Tag className="w-4 h-4 text-[#7C5CFF]" />
                <h3 className="text-base font-bold text-[#F5F7FA]">Pricing & Categories</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pricing.map((p) => {
                    const stats = statsByCategory[p.category_name] || { total: 0, available: 0 };
                    const isSoldOut = stats.total > 0 && stats.available === 0;

                    return (
                        <div
                            key={p.id || p.category_id}
                            className={`border rounded-xl p-4 transition-all duration-200 flex flex-col justify-between gap-3 ${
                                isSoldOut
                                    ? 'bg-[#18161D] border-rose-500/30 hover:border-rose-500/60'
                                    : 'bg-[#171A21] border-[#272B35] hover:border-[#7C5CFF]/40'
                            }`}
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                    <span className="font-bold text-sm text-[#F5F7FA] uppercase tracking-wide">
                                        {p.category_name}
                                    </span>
                                    {isSoldOut ? (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                            🔴 Sold Out
                                        </span>
                                    ) : (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                            {stats.available} Available
                                        </span>
                                    )}
                                </div>

                                <div className="text-xl font-extrabold text-[#7C5CFF] mb-1">
                                    {formatCurrency(p.price_minor)}
                                </div>

                                <div className="text-[11px] text-[#9CA3AF]">
                                    {stats.total} total tier seats
                                </div>
                            </div>

                            {isSoldOut && onJoinWaitlist && (
                                <button
                                    type="button"
                                    onClick={() => onJoinWaitlist(p.category_id)}
                                    className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-r from-[#7C5CFF] to-[#6344E7] hover:from-[#6A48F5] hover:to-[#5233D8] text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer active:scale-95"
                                    data-testid={`pricing-join-waitlist-${p.category_name.toLowerCase().replace(/\s+/g, '-')}`}
                                >
                                    <Ticket className="w-3.5 h-3.5" />
                                    <span>🎟️ Join Waitlist</span>
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
