import React, { useState, useEffect } from 'react';
import { customerApi } from '../../api/customer';
import { ShowPricing, ShowSeat, CustomerWaitlist } from '../../types/customer';
import { X, Users, CheckCircle2, AlertCircle, Ticket, Sparkles, Loader2, Minus, Plus } from 'lucide-react';

interface WaitlistModalProps {
    showId: string;
    showTitle?: string;
    showTimeStr?: string;
    venueName?: string;
    isOpen: boolean;
    onClose: () => void;
    onWaitlistUpdated?: () => void;
}

export const WaitlistModal: React.FC<WaitlistModalProps> = ({
    showId,
    showTitle = 'Show Event',
    showTimeStr,
    venueName,
    isOpen,
    onClose,
    onWaitlistUpdated,
}) => {
    const [pricing, setPricing] = useState<ShowPricing[]>([]);
    const [seats, setSeats] = useState<ShowSeat[]>([]);
    const [myWaitlists, setMyWaitlists] = useState<CustomerWaitlist[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmittingCatId, setIsSubmittingCatId] = useState<string | null>(null);
    const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [quantities, setQuantities] = useState<Record<string, number>>({});

    const loadModalData = async () => {
        if (!showId) return;
        setIsLoading(true);
        try {
            const [pricingData, seatsData, waitlistData] = await Promise.all([
                customerApi.getShowPricing(showId).catch(() => []),
                customerApi.getShowSeats(showId).catch(() => []),
                customerApi.getWaitlists().catch(() => []),
            ]);

            setPricing(Array.isArray(pricingData) ? pricingData : []);
            setSeats(Array.isArray(seatsData) ? seatsData : []);
            setMyWaitlists(Array.isArray(waitlistData) ? waitlistData : []);
        } catch {
            setFeedbackMessage({ type: 'error', text: 'Failed to load show categories.' });
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen && showId) {
            setFeedbackMessage(null);
            loadModalData();
        }
    }, [isOpen, showId]);

    if (!isOpen) return null;

    // Aggregate category status
    const categoryStats = pricing.map((p) => {
        const catSeats = seats.filter((s) => s.category_name === p.category_name);
        const total = catSeats.length;
        const available = catSeats.filter((s) => s.status === 'AVAILABLE').length;
        const isSoldOut = total > 0 && available === 0;
        const activeWl = myWaitlists.find(
            (w) => w.show_id === showId && w.category_id === p.category_id && w.status === 'ACTIVE'
        );

        return {
            ...p,
            total,
            available,
            isSoldOut,
            activeWaitlist: activeWl,
        };
    });

    const getQuantityForCategory = (catId: string) => {
        return quantities[catId] || 1;
    };

    const handleQuantityChange = (catId: string, delta: number) => {
        setQuantities((prev) => {
            const current = prev[catId] || 1;
            const next = Math.max(1, Math.min(10, current + delta));
            return { ...prev, [catId]: next };
        });
    };

    const handleJoin = async (categoryId: string, categoryName: string) => {
        setIsSubmittingCatId(categoryId);
        setFeedbackMessage(null);
        const qty = getQuantityForCategory(categoryId);
        try {
            const res = await customerApi.joinWaitlist(showId, categoryId, qty);
            setFeedbackMessage({
                type: 'success',
                text: `You're on the waitlist for ${categoryName}! Quantity: ${qty} ticket${qty > 1 ? 's' : ''} | Queue Position: #${res.queue_position || 1} (WAITING)`,
            });
            await loadModalData();
            if (onWaitlistUpdated) onWaitlistUpdated();
        } catch (err: any) {
            setFeedbackMessage({
                type: 'error',
                text: err.message || 'Unable to join waitlist. Please try again.',
            });
        } finally {
            setIsSubmittingCatId(null);
        }
    };

    const handleLeave = async (waitlistId: string) => {
        setIsSubmittingCatId(waitlistId);
        setFeedbackMessage(null);
        try {
            await customerApi.leaveWaitlist(waitlistId);
            setFeedbackMessage({
                type: 'success',
                text: 'You have left the waitlist.',
            });
            await loadModalData();
            if (onWaitlistUpdated) onWaitlistUpdated();
        } catch (err: any) {
            setFeedbackMessage({
                type: 'error',
                text: err.message || 'Unable to leave waitlist.',
            });
        } finally {
            setIsSubmittingCatId(null);
        }
    };

    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
        }).format(minor / 100);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in" data-testid="waitlist-modal-backdrop">
            <div
                className="bg-[#111318] border border-[#272B35] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden text-left"
                role="dialog"
                aria-modal="true"
                aria-labelledby="waitlist-modal-title"
                data-testid="waitlist-modal"
            >
                {/* Modal Header */}
                <div className="p-6 border-b border-[#272B35] flex items-start justify-between gap-4 bg-[#171A21]/50">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                🔴 SOLD OUT
                            </span>
                            <span className="text-xs text-[#9CA3AF]">Automatic Priority Queue</span>
                        </div>
                        <h2 id="waitlist-modal-title" className="text-lg sm:text-xl font-extrabold text-[#F5F7FA]">
                            🎟️ Join Waitlist for {showTitle}
                        </h2>
                        <div className="text-xs text-[#9CA3AF] flex flex-wrap items-center gap-2">
                            {venueName && <span>{venueName}</span>}
                            {venueName && showTimeStr && <span>•</span>}
                            {showTimeStr && <span>{showTimeStr}</span>}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#272B35] transition-colors cursor-pointer"
                        aria-label="Close dialog"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Notice Box */}
                <div className="p-4 mx-6 mt-6 bg-[#1A1D24] border border-[#272B35] rounded-2xl flex items-start gap-3 text-xs text-[#9CA3AF]">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                        <strong className="text-white">No payment is charged to join.</strong> You will be assigned a strict FIFO queue position. When tickets are cancelled, we'll email you with a time-limited booking link to complete payment and claim your seats.
                    </p>
                </div>

                {/* Feedback Toast */}
                {feedbackMessage && (
                    <div
                        className={`mx-6 mt-4 p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-medium ${
                            feedbackMessage.type === 'success'
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        }`}
                        data-testid="waitlist-feedback"
                    >
                        {feedbackMessage.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                        ) : (
                            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                        )}
                        <span>{feedbackMessage.text}</span>
                    </div>
                )}

                {/* Categories List */}
                <div className="p-6 space-y-4 max-h-[50vh] overflow-y-auto">
                    {isLoading ? (
                        <div className="py-12 flex flex-col items-center justify-center space-y-3">
                            <Loader2 className="w-6 h-6 text-[#7C5CFF] animate-spin" />
                            <span className="text-xs text-[#9CA3AF]">Loading seat categories...</span>
                        </div>
                    ) : categoryStats.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[#9CA3AF]">
                            No categories available for this show.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                                Select Desired Seat Category & Quantity:
                            </div>

                            {categoryStats.map((cat) => {
                                const isPendingAction = isSubmittingCatId === cat.category_id || isSubmittingCatId === cat.activeWaitlist?.id;
                                const qty = getQuantityForCategory(cat.category_id);

                                return (
                                    <div
                                        key={cat.id || cat.category_id}
                                        className={`p-4 rounded-2xl border transition-all ${
                                            cat.activeWaitlist
                                                ? 'bg-amber-500/10 border-amber-500/40 shadow-sm'
                                                : 'bg-[#171A21] border-[#272B35] hover:border-[#7C5CFF]/50'
                                        }`}
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-extrabold text-sm text-white">
                                                        {cat.category_name}
                                                    </h3>
                                                    <span className="text-xs font-bold text-[#7C5CFF]">
                                                        {formatCurrency(cat.price_minor)}
                                                    </span>
                                                </div>

                                                <div className="mt-1 text-[11px] text-[#9CA3AF]">
                                                    {cat.isSoldOut ? (
                                                        <span className="text-rose-400 font-semibold">
                                                            🔴 All {cat.total} seats booked
                                                        </span>
                                                    ) : (
                                                        <span className="text-emerald-400 font-semibold">
                                                            {cat.available} seats available
                                                        </span>
                                                    )}
                                                </div>

                                                {cat.activeWaitlist && (
                                                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold">
                                                        <Users className="w-3.5 h-3.5 shrink-0" />
                                                        <span>
                                                            ✅ You're on the waitlist • {cat.activeWaitlist.quantity || 1} Ticket{(cat.activeWaitlist.quantity || 1) > 1 ? 's' : ''} • Position #{cat.activeWaitlist.queue_position || 1} (WAITING)
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            {cat.activeWaitlist ? (
                                                <div className="self-end sm:self-center">
                                                    <button
                                                        type="button"
                                                        disabled={isPendingAction}
                                                        onClick={() => handleLeave(cat.activeWaitlist!.id)}
                                                        className="px-3 py-1.5 bg-[#1F232D] hover:bg-rose-500/20 text-[#9CA3AF] hover:text-rose-400 border border-[#272B35] font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                                                    >
                                                        {isPendingAction ? 'Leaving...' : 'Leave Queue'}
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                                                    {/* Quantity Selector */}
                                                    <div className="flex items-center gap-2 bg-[#101217] border border-[#272B35] px-2 py-1 rounded-xl">
                                                        <span className="text-[11px] text-gray-400 font-medium mr-1 hidden sm:inline">Qty:</span>
                                                        <button
                                                            type="button"
                                                            disabled={qty <= 1 || isPendingAction}
                                                            onClick={() => handleQuantityChange(cat.category_id, -1)}
                                                            className="p-1 rounded bg-[#1F232D] text-gray-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                                            aria-label="Decrease quantity"
                                                            data-testid={`qty-minus-${cat.category_name.toLowerCase().replace(/\s+/g, '-')}`}
                                                        >
                                                            <Minus className="w-3 h-3" />
                                                        </button>
                                                        <span className="text-xs font-bold text-white w-4 text-center" data-testid={`qty-value-${cat.category_name.toLowerCase().replace(/\s+/g, '-')}`}>
                                                            {qty}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={qty >= 10 || isPendingAction}
                                                            onClick={() => handleQuantityChange(cat.category_id, 1)}
                                                            className="p-1 rounded bg-[#1F232D] text-gray-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                                            aria-label="Increase quantity"
                                                            data-testid={`qty-plus-${cat.category_name.toLowerCase().replace(/\s+/g, '-')}`}
                                                        >
                                                            <Plus className="w-3 h-3" />
                                                        </button>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        disabled={isPendingAction}
                                                        onClick={() => handleJoin(cat.category_id, cat.category_name)}
                                                        className="px-4 py-2 bg-[#7C5CFF] hover:bg-[#6A48F5] text-white font-bold text-xs rounded-xl shadow-md shadow-[#7C5CFF]/20 transition-all cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                                                        data-testid={`join-waitlist-${cat.category_name.toLowerCase().replace(/\s+/g, '-')}`}
                                                    >
                                                        {isPendingAction ? (
                                                            <>
                                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                <span>Joining...</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Ticket className="w-3.5 h-3.5" />
                                                                <span>Join Waitlist ({qty})</span>
                                                            </>
                                                        )}
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Modal Footer */}
                <div className="p-4 border-t border-[#272B35] bg-[#171A21]/30 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2 bg-[#272B35] hover:bg-[#323742] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                        Done / Close
                    </button>
                </div>
            </div>
        </div>
    );
};