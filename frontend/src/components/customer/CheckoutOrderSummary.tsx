import React from 'react';
import { ShowSeat } from '../../types/customer';
import { CheckoutTimer } from './CheckoutTimer';
import { ShieldCheck, Receipt } from 'lucide-react';

interface CheckoutOrderSummaryProps {
    seats: ShowSeat[];
    expiresAt: string;
    onExpire: () => void;
}

export const CheckoutOrderSummary: React.FC<CheckoutOrderSummaryProps> = ({
    seats,
    expiresAt,
    onExpire,
}) => {
    const totalMinor = seats.reduce((acc, seat) => acc + (seat.price_minor || 0), 0);

    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl text-left space-y-5">
            <div className="flex items-center justify-between border-b border-[#272B35] pb-4">
                <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#7C5CFF]" />
                    <h2 className="text-base font-bold text-[#F5F7FA]">Order Summary</h2>
                </div>
                {expiresAt && <CheckoutTimer expiresAt={expiresAt} onExpire={onExpire} />}
            </div>

            <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between text-[#9CA3AF]">
                    <span>Tickets ({seats.length} {seats.length === 1 ? 'seat' : 'seats'})</span>
                    <span className="text-[#F5F7FA] font-medium">{formatCurrency(totalMinor)}</span>
                </div>

                <div className="flex items-center justify-between text-[#9CA3AF]">
                    <span>Convenience Fee</span>
                    <span className="text-emerald-400 font-medium">Free</span>
                </div>

                <div className="flex items-center justify-between text-[#9CA3AF]">
                    <span>Taxes & GST (Included)</span>
                    <span className="text-[#F5F7FA] font-medium">₹0.00</span>
                </div>

                <div className="border-t border-[#272B35] pt-3 flex items-baseline justify-between">
                    <div>
                        <span className="text-sm font-bold text-[#F5F7FA]">Total Payable</span>
                        <p className="text-[10px] text-[#9CA3AF]">Inclusive of all taxes</p>
                    </div>
                    <span className="text-2xl font-extrabold text-[#7C5CFF]">
                        {formatCurrency(totalMinor)}
                    </span>
                </div>
            </div>

            <div className="rounded-xl bg-[#171A21]/60 border border-[#272B35] p-3 flex items-center gap-2.5 text-[11px] text-[#9CA3AF]">
                <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>Guaranteed seat reservation with instant e-ticket emission.</span>
            </div>
        </div>
    );
};
