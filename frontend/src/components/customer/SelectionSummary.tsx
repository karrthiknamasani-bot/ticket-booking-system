import React from 'react';
import { ShowSeat, Hold } from '../../types/customer';
import { HoldTimer } from './HoldTimer';
import { Ticket, ArrowRight, XCircle, CheckCircle } from 'lucide-react';

interface SelectionSummaryProps {
    selectedSeats: ShowSeat[];
    activeHold: Hold | null;
    isHolding: boolean;
    isReleasing: boolean;
    onHoldSeats: () => void;
    onReleaseHold: () => void;
    onExpireHold: () => void;
    onContinueToCheckout: () => void;
}

export const SelectionSummary: React.FC<SelectionSummaryProps> = ({
    selectedSeats,
    activeHold,
    isHolding,
    isReleasing,
    onHoldSeats,
    onReleaseHold,
    onExpireHold,
    onContinueToCheckout,
}) => {
    const totalMinor = selectedSeats.reduce((acc, seat) => acc + (seat.price_minor || 0), 0);

    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

    const hasSelection = selectedSeats.length > 0;
    const isHoldActive = activeHold && activeHold.status === 'ACTIVE';

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl text-left space-y-5">
            <div className="flex items-center justify-between border-b border-[#272B35] pb-3">
                <div className="flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-[#7C5CFF]" />
                    <h3 className="text-base font-bold text-[#F5F7FA]">Reservation Summary</h3>
                </div>
                <div className="text-xs font-semibold text-[#9CA3AF]">
                    {selectedSeats.length} {selectedSeats.length === 1 ? 'Seat' : 'Seats'}
                </div>
            </div>

            {/* Selected Seat Chips */}
            {hasSelection ? (
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto pr-1">
                    {selectedSeats.map((seat) => (
                        <div
                            key={seat.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171A21] border border-[#7C5CFF]/50 rounded-xl text-xs font-mono text-[#F5F7FA]"
                        >
                            <span className="font-bold">{seat.row}{seat.col}</span>
                            <span className="text-[10px] text-[#9CA3AF]">
                                ({seat.category_name} · ₹{(seat.price_minor || 0) / 100})
                            </span>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="py-4 text-center text-xs text-[#9CA3AF]">
                    No seats selected yet. Click on available seats in the map above.
                </div>
            )}

            {/* Total Price */}
            <div className="flex items-center justify-between pt-2 border-t border-[#272B35]">
                <span className="text-xs text-[#9CA3AF]">Estimated Total</span>
                <span className="text-xl font-extrabold text-[#F5F7FA]" data-testid="selected-total">
                    {formatCurrency(totalMinor)}
                </span>
            </div>

            {/* Hold Timer if active */}
            {isHoldActive && (
                <HoldTimer expiresAt={activeHold.expires_at} onExpire={onExpireHold} />
            )}

            {/* Actions */}
            <div className="space-y-2 pt-2">
                {!isHoldActive ? (
                    <button
                        type="button"
                        disabled={!hasSelection || isHolding}
                        onClick={onHoldSeats}
                        data-testid="hold-seats-button"
                        className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm transition-all ${
                            hasSelection && !isHolding
                                ? 'bg-[#7C5CFF] hover:bg-[#6A48F5] text-white shadow-lg shadow-[#7C5CFF]/30 cursor-pointer active:scale-95'
                                : 'bg-[#272B35] text-[#9CA3AF]/50 cursor-not-allowed'
                        }`}
                    >
                        {isHolding ? (
                            <span>Holding Seats...</span>
                        ) : (
                            <>
                                <CheckCircle className="w-4 h-4" />
                                <span>Hold {selectedSeats.length > 0 ? `(${selectedSeats.length}) Seats` : 'Seats'}</span>
                            </>
                        )}
                    </button>
                ) : (
                    <div className="space-y-2">
                        <button
                            type="button"
                            onClick={onContinueToCheckout}
                            data-testid="checkout-button"
                            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-sm rounded-xl shadow-lg shadow-emerald-500/30 transition-all cursor-pointer active:scale-95"
                        >
                            <span>Continue to Checkout</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>

                        <button
                            type="button"
                            disabled={isReleasing}
                            onClick={onReleaseHold}
                            data-testid="release-hold-button"
                            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-transparent hover:bg-red-500/10 text-red-400 hover:text-red-300 font-semibold text-xs rounded-xl border border-red-500/30 transition-all cursor-pointer"
                        >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{isReleasing ? 'Releasing...' : 'Release Hold & Select Others'}</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
