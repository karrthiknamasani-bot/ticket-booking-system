import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { SeatMap } from '../components/customer/SeatMap';
import { SeatLegend } from '../components/customer/SeatLegend';
import { SelectionSummary } from '../components/customer/SelectionSummary';
import { RealtimeStatus, ConnectionState } from '../components/customer/RealtimeStatus';
import { ShowSkeleton } from '../components/customer/ShowSkeleton';
import { ErrorState } from '../components/customer/ErrorState';
import { customerApi } from '../api/customer';
import { getSocket } from '../lib/socket';
import { Show, Event, ShowSeat, Hold, ShowPricing, CustomerWaitlist, CustomerWaitlistOffer, SeatUpdateEvent } from '../types/customer';
import { ArrowLeft, AlertCircle, CheckCircle2, Users, Sparkles } from 'lucide-react';

export const SeatSelection: React.FC = () => {
    const { showId } = useParams<{ showId: string }>();
    const navigate = useNavigate();

    const [show, setShow] = useState<Show | null>(null);
    const [event, setEvent] = useState<Event | null>(null);
    const [seats, setSeats] = useState<ShowSeat[]>([]);
    const [pricing, setPricing] = useState<ShowPricing[]>([]);
    const [waitlists, setWaitlists] = useState<CustomerWaitlist[]>([]);
    const [waitlistOffers, setWaitlistOffers] = useState<CustomerWaitlistOffer[]>([]);
    const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
    const [activeHold, setActiveHold] = useState<Hold | null>(null);
    const [heldSeatIds, setHeldSeatIds] = useState<string[]>([]);

    const [connectionStatus, setConnectionStatus] = useState<ConnectionState>('disconnected');
    const [isLoading, setIsLoading] = useState(true);
    const [isHolding, setIsHolding] = useState(false);
    const [isReleasing, setIsReleasing] = useState(false);
    const [waitlistActionCategoryId, setWaitlistActionCategoryId] = useState<string | null>(null);
    const [acceptingOfferId, setAcceptingOfferId] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [conflictToast, setConflictToast] = useState<string | null>(null);
    const [successToast, setSuccessToast] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        if (!showId) return;

        setIsLoading(true);
        setErrorMessage(null);

        try {
            const [showData, seatsData, pricingData] = await Promise.all([
                customerApi.getShow(showId),
                customerApi.getShowSeats(showId),
                customerApi.getShowPricing(showId).catch(() => []),
            ]);

            setShow(showData);
            setSeats(seatsData);
            setPricing(pricingData);

            if (showData.event_id) {
                try {
                    const eventData = await customerApi.getEventById(showData.event_id);
                    setEvent(eventData);
                } catch {
                    // Non-fatal
                }
            }

            // Load waitlist state and active offers
            try {
                const [wlData, offersData] = await Promise.all([
                    typeof customerApi.getWaitlists === 'function' ? customerApi.getWaitlists().catch(() => []) : Promise.resolve([]),
                    typeof customerApi.getWaitlistOffers === 'function' ? customerApi.getWaitlistOffers().catch(() => []) : Promise.resolve([]),
                ]);
                setWaitlists(Array.isArray(wlData) ? wlData : []);
                setWaitlistOffers(Array.isArray(offersData) ? offersData : []);
            } catch {
                // Non-fatal if unauthenticated
            }

            // Check if user has an active hold saved in localStorage for this show
            const savedHoldId = localStorage.getItem(`cineticket_active_hold_${showId}`);
            if (savedHoldId) {
                try {
                    const holdDetails = await customerApi.getHold(savedHoldId);
                    if (holdDetails.hold.status === 'ACTIVE') {
                        setActiveHold(holdDetails.hold);
                        setHeldSeatIds(holdDetails.seats);
                        setSelectedSeatIds(holdDetails.seats);
                    } else {
                        localStorage.removeItem(`cineticket_active_hold_${showId}`);
                    }
                } catch {
                    localStorage.removeItem(`cineticket_active_hold_${showId}`);
                }
            }
        } catch (err: any) {
            setErrorMessage(err.message || 'Failed to load seating map');
        } finally {
            setIsLoading(false);
        }
    }, [showId]);

    // Initialize data
    useEffect(() => {
        loadData();
    }, [loadData]);

    // WebSocket Integration
    useEffect(() => {
        if (!showId) return;

        const socket = getSocket();

        const onConnect = () => {
            setConnectionStatus('connected');
            socket.emit('subscribe', showId);
        };

        const onDisconnect = () => {
            setConnectionStatus('disconnected');
        };

        const onReconnectAttempt = () => {
            setConnectionStatus('reconnecting');
        };

        const onSeatUpdate = (payload: SeatUpdateEvent) => {
            setSeats((prevSeats) =>
                prevSeats.map((seat) =>
                    seat.id === payload.show_seat_id ? { ...seat, status: payload.status } : seat
                )
            );

            if (payload.status !== 'AVAILABLE') {
                setSelectedSeatIds((prevSelected) => {
                    if (prevSelected.includes(payload.show_seat_id)) {
                        setConflictToast('One or more of your selected seats was just reserved by another customer.');
                        return prevSelected.filter((id) => id !== payload.show_seat_id);
                    }
                    return prevSelected;
                });
            }
        };

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.io.on('reconnect_attempt', onReconnectAttempt);
        socket.io.on('reconnect', () => {
            onConnect();
            loadData();
        });
        socket.on('seat_update', onSeatUpdate);

        if (!socket.connected) {
            socket.connect();
        } else {
            onConnect();
        }

        return () => {
            socket.emit('unsubscribe', showId);
            socket.off('connect', onConnect);
            socket.off('disconnect', onDisconnect);
            socket.off('seat_update', onSeatUpdate);
        };
    }, [showId, loadData]);

    // Handle Seat Selection Toggle
    const handleToggleSeat = (seat: ShowSeat) => {
        if (activeHold) return;

        setSelectedSeatIds((prev) => {
            if (prev.includes(seat.id)) {
                return prev.filter((id) => id !== seat.id);
            }
            return [...prev, seat.id];
        });
    };

    // Hold creation
    const handleHoldSeats = async () => {
        if (!showId || selectedSeatIds.length === 0) return;

        setIsHolding(true);
        setConflictToast(null);

        try {
            const holdRes = await customerApi.createHold({
                show_id: showId,
                show_seat_ids: selectedSeatIds,
            });

            setActiveHold(holdRes);
            setHeldSeatIds(selectedSeatIds);
            localStorage.setItem(`cineticket_active_hold_${showId}`, holdRes.id);
            localStorage.setItem('cineticket_active_hold', holdRes.id);
        } catch (err: any) {
            if (err.status === 409 || (err.message && err.message.includes('409'))) {
                setConflictToast('One or more selected seats were just taken. Your selection has been updated.');
                const refreshed = await customerApi.getShowSeats(showId);
                setSeats(refreshed);
                const availableIds = new Set(refreshed.filter((s) => s.status === 'AVAILABLE').map((s) => s.id));
                setSelectedSeatIds((prev) => prev.filter((id) => availableIds.has(id)));
            } else {
                setConflictToast(err.message || 'Could not hold seats. Please try again.');
            }
        } finally {
            setIsHolding(false);
        }
    };

    // Release hold
    const handleReleaseHold = async () => {
        if (!activeHold) return;

        setIsReleasing(true);
        try {
            await customerApi.cancelHold(activeHold.id);
        } catch {
            // Ignore error on cancel
        } finally {
            localStorage.removeItem(`cineticket_active_hold_${showId}`);
            localStorage.removeItem('cineticket_active_hold');
            setActiveHold(null);
            setHeldSeatIds([]);
            setSelectedSeatIds([]);
            setIsReleasing(false);
            const refreshed = await customerApi.getShowSeats(showId!);
            setSeats(refreshed);
        }
    };

    // Hold expiration callback
    const handleExpireHold = () => {
        localStorage.removeItem(`cineticket_active_hold_${showId}`);
        localStorage.removeItem('cineticket_active_hold');
        setActiveHold(null);
        setHeldSeatIds([]);
        setSelectedSeatIds([]);
        setConflictToast('Your seat hold has expired. Please select your seats again.');
        if (showId) {
            customerApi.getShowSeats(showId).then(setSeats).catch(() => {});
        }
    };

    const handleContinueToCheckout = () => {
        if (!activeHold || !showId) return;
        navigate(`/shows/${showId}/checkout`, { state: { holdId: activeHold.id } });
    };

    // Waitlist Join Handler
    const handleJoinWaitlist = async (categoryId: string) => {
        if (!showId) return;
        setWaitlistActionCategoryId(categoryId);
        setConflictToast(null);
        setSuccessToast(null);

        try {
            const res = await customerApi.joinWaitlist(showId, categoryId);
            setSuccessToast(`Joined waitlist successfully! Your position: #${res.queue_position || 1}`);
            const updatedWaitlists = await customerApi.getWaitlists();
            setWaitlists(updatedWaitlists);
        } catch (err: any) {
            setConflictToast(err.message || 'Unable to join waitlist.');
        } finally {
            setWaitlistActionCategoryId(null);
        }
    };

    // Waitlist Leave Handler
    const handleLeaveWaitlist = async (waitlistId: string) => {
        setWaitlistActionCategoryId(waitlistId);
        setConflictToast(null);
        setSuccessToast(null);

        try {
            await customerApi.leaveWaitlist(waitlistId);
            setSuccessToast('Left waitlist successfully.');
            const updatedWaitlists = await customerApi.getWaitlists();
            setWaitlists(updatedWaitlists);
        } catch (err: any) {
            setConflictToast(err.message || 'Unable to leave waitlist.');
        } finally {
            setWaitlistActionCategoryId(null);
        }
    };

    // Waitlist Offer Accept Handler
    const handleAcceptOffer = async (offerId: string) => {
        setAcceptingOfferId(offerId);
        setConflictToast(null);
        try {
            const res = await customerApi.acceptWaitlistOffer(offerId);
            setSuccessToast('Waitlist offer accepted! Booking confirmed.');
            if (res.booking?.id) {
                navigate(`/bookings/${res.booking.id}/confirmation`);
            } else {
                loadData();
            }
        } catch (err: any) {
            setConflictToast(err.message || 'Unable to accept waitlist offer. It may have expired.');
            loadData();
        } finally {
            setAcceptingOfferId(null);
        }
    };

    const selectedSeatsObjects = seats.filter((s) => selectedSeatIds.includes(s.id));

    const pricingList = Array.isArray(pricing) ? pricing : (pricing as any)?.category_pricing || [];
    const waitlistsList = Array.isArray(waitlists) ? waitlists : [];
    const offersList = Array.isArray(waitlistOffers) ? waitlistOffers : [];

    // Derive active waitlist offer for this show
    const activeOfferForShow = offersList.find(
        (o) => o.show_id === showId && o.status === 'PENDING' && new Date(o.expires_at) > new Date()
    );

    // Derive category statuses
    const categoryStatusMap = pricingList.map((p: ShowPricing) => {
        const catSeats = seats.filter((s) => s.category_name === p.category_name);
        const total = catSeats.length;
        const available = catSeats.filter((s) => s.status === 'AVAILABLE').length;
        const isSoldOut = total > 0 && available === 0;
        const activeWl = waitlistsList.find(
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

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                {/* Back Link & Realtime Status Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            to={showId ? `/shows/${showId}` : '/'}
                            className="inline-flex items-center gap-2 text-xs font-medium text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>{event ? `Back to ${event.title} Details` : 'Back to Show Details'}</span>
                        </Link>
                        {event && (
                            <div className="flex flex-wrap items-center gap-3 mt-1">
                                <h1 className="text-xl sm:text-2xl font-extrabold text-[#F5F7FA] tracking-tight">
                                    {event.title}
                                </h1>
                                {show && (
                                    <span className="text-xs text-[#9CA3AF] bg-[#171A21] px-2.5 py-1 rounded-lg border border-[#272B35]">
                                        {new Date(show.start_time).toLocaleDateString([], { month: 'short', day: 'numeric' })} • {new Date(show.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    <RealtimeStatus status={connectionStatus} />
                </div>

                {/* Active Offer Banner */}
                {activeOfferForShow && (
                    <div className="p-4 bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border border-amber-500/50 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-lg shadow-amber-500/5 animate-in fade-in">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-amber-500/20 rounded-xl border border-amber-500/30 text-amber-400">
                                <Sparkles className="w-5 h-5 animate-pulse" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-amber-200">
                                    Exclusive Waitlist Seat Offer Available!
                                </h3>
                                <p className="text-xs text-amber-300/80">
                                    Seat {activeOfferForShow.row}{activeOfferForShow.col} ({activeOfferForShow.category_name}) has been reserved for you.
                                    Offer expires at {new Date(activeOfferForShow.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => handleAcceptOffer(activeOfferForShow.id)}
                            disabled={acceptingOfferId === activeOfferForShow.id}
                            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-xl shadow transition-all cursor-pointer disabled:opacity-50"
                        >
                            {acceptingOfferId === activeOfferForShow.id ? 'Claiming...' : 'Claim & Book Seat Now'}
                        </button>
                    </div>
                )}

                {/* Conflict Toast Alert */}
                {conflictToast && (
                    <div className="p-4 bg-amber-500/15 border border-amber-500/40 rounded-xl flex items-center justify-between gap-3 text-amber-300 text-xs font-medium animate-in fade-in">
                        <div className="flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                            <span>{conflictToast}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setConflictToast(null)}
                            className="text-xs text-amber-400/80 hover:text-white font-bold cursor-pointer"
                        >
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Success Toast Alert */}
                {successToast && (
                    <div className="p-4 bg-emerald-500/15 border border-emerald-500/40 rounded-xl flex items-center justify-between gap-3 text-emerald-300 text-xs font-medium animate-in fade-in">
                        <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                            <span>{successToast}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSuccessToast(null)}
                            className="text-xs text-emerald-400/80 hover:text-white font-bold cursor-pointer"
                        >
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Sold Out & Waitlist Category Bar */}
                {categoryStatusMap.some((c: any) => c.isSoldOut) && (
                    <div className="p-4 bg-[#12141A] border border-[#272B35] rounded-2xl space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#F5F7FA]">
                            <Users className="w-4 h-4 text-amber-400" />
                            <span>Sold Out Categories — Join the Waitlist for Automatic Priority Release</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {categoryStatusMap
                                .filter((c: any) => c.isSoldOut)
                                .map((cat: any) => (
                                    <div
                                        key={cat.id}
                                        className="p-3 bg-[#171A21] border border-[#272B35] rounded-xl flex items-center justify-between gap-2"
                                    >
                                        <div>
                                            <div className="text-xs font-bold text-[#F5F7FA]">
                                                {cat.category_name}
                                            </div>
                                            <div className="text-[11px] text-rose-400 font-semibold">
                                                SOLD OUT
                                            </div>
                                        </div>

                                        {cat.activeWaitlist ? (
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] font-bold px-2 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg">
                                                    Position #{cat.activeWaitlist.queue_position || 1}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleLeaveWaitlist(cat.activeWaitlist!.id)}
                                                    disabled={waitlistActionCategoryId === cat.activeWaitlist!.id}
                                                    className="text-[11px] text-[#9CA3AF] hover:text-rose-400 underline cursor-pointer disabled:opacity-50"
                                                >
                                                    Leave
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handleJoinWaitlist(cat.category_id)}
                                                disabled={waitlistActionCategoryId === cat.category_id}
                                                className="px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {waitlistActionCategoryId === cat.category_id ? 'Joining...' : 'Join Waitlist'}
                                            </button>
                                        )}
                                    </div>
                                ))}
                        </div>
                    </div>
                )}

                {errorMessage ? (
                    <ErrorState
                        title="Unable to Load Seat Map"
                        message={errorMessage}
                        onRetry={loadData}
                    />
                ) : isLoading ? (
                    <ShowSkeleton />
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                        {/* Interactive Seat Map (2 Columns) */}
                        <div className="lg:col-span-2 space-y-6">
                            <SeatMap
                                seats={seats}
                                selectedSeatIds={selectedSeatIds}
                                heldSeatIds={heldSeatIds}
                                onToggleSeat={handleToggleSeat}
                            />

                            <SeatLegend seats={seats} />
                        </div>

                        {/* Summary & Hold Timer Panel (1 Column) */}
                        <div className="lg:col-span-1 sticky top-24">
                            <SelectionSummary
                                selectedSeats={selectedSeatsObjects}
                                activeHold={activeHold}
                                isHolding={isHolding}
                                isReleasing={isReleasing}
                                onHoldSeats={handleHoldSeats}
                                onReleaseHold={handleReleaseHold}
                                onExpireHold={handleExpireHold}
                                onContinueToCheckout={handleContinueToCheckout}
                            />
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};
