import React from 'react';
import { ShowSeat } from '../../types/customer';
import { Armchair, Sparkles } from 'lucide-react';

interface CheckoutSeatListProps {
    seats: ShowSeat[];
}

export const CheckoutSeatList: React.FC<CheckoutSeatListProps> = ({ seats }) => {
    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F5F7FA] flex items-center gap-2">
                    <Armchair className="w-4 h-4 text-[#7C5CFF]" />
                    <span>Reserved Seats ({seats.length})</span>
                </h3>
                <span className="text-xs text-[#9CA3AF]">Allocated</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {seats.map((seat) => {
                    const isPremium = seat.category_name.toUpperCase() === 'PREMIUM' || seat.category_name.toUpperCase() === 'VIP';
                    return (
                        <div
                            key={seat.id}
                            className="flex items-center justify-between p-3 rounded-xl bg-[#171A21]/60 border border-[#272B35] hover:border-[#7C5CFF]/40 transition-colors"
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-[#272B35]/70 flex items-center justify-center font-bold text-xs text-[#F5F7FA]">
                                    {seat.row}{seat.col}
                                </div>
                                <div className="text-left">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-semibold text-[#F5F7FA]">
                                            Row {seat.row} · Seat {seat.col}
                                        </span>
                                    </div>
                                    <span
                                        className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded ${
                                            isPremium
                                                ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                                                : 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20'
                                        }`}
                                    >
                                        {isPremium && <Sparkles className="w-2.5 h-2.5" />}
                                        {seat.category_name}
                                    </span>
                                </div>
                            </div>

                            <div className="text-right font-semibold text-xs text-[#F5F7FA]">
                                {formatCurrency(seat.price_minor || 0)}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
