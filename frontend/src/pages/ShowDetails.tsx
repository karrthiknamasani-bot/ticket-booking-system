import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { ShowHero } from '../components/customer/ShowHero';
import { ShowPricing } from '../components/customer/ShowPricing';
import { VenueTopologyPreview } from '../components/customer/VenueTopologyPreview';
import { ShowSkeleton } from '../components/customer/ShowSkeleton';
import { ErrorState } from '../components/customer/ErrorState';
import { WaitlistModal } from '../components/customer/WaitlistModal';
import { customerApi } from '../api/customer';
import { Show, Event, ShowPricing as ShowPricingType, ShowSeat } from '../types/customer';
import { ArrowRight, Ticket, Users } from 'lucide-react';

export const ShowDetails: React.FC = () => {
    const { showId } = useParams<{ showId: string }>();

    const [show, setShow] = useState<Show | null>(null);
    const [event, setEvent] = useState<Event | null>(null);
    const [pricing, setPricing] = useState<ShowPricingType[]>([]);
    const [seats, setSeats] = useState<ShowSeat[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isWaitlistModalOpen, setIsWaitlistModalOpen] = useState(false);

    const fetchShowData = async () => {
        if (!showId) return;

        setIsLoading(true);
        setError(null);

        try {
            // Concurrent fetch of show, pricing, and seats
            const [showData, pricingData, seatsData] = await Promise.all([
                customerApi.getShow(showId),
                customerApi.getShowPricing(showId),
                customerApi.getShowSeats(showId),
            ]);

            setShow(showData);
            setPricing(pricingData);
            setSeats(seatsData);

            // Fetch event details using show.event_id
            if (showData.event_id) {
                try {
                    const eventData = await customerApi.getEventById(showData.event_id);
                    setEvent(eventData);
                } catch {
                    // Non-fatal if event details cannot be loaded
                }
            }
        } catch (err: any) {
            setError(err.message || 'Failed to load show details');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchShowData();
    }, [showId]);

    const totalSeats = seats.length;
    const availableSeats = seats.filter((s) => s.status === 'AVAILABLE').length;
    const isShowSoldOut = totalSeats > 0 && availableSeats === 0;

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
                {error ? (
                    <ErrorState
                        title="Show Unavailable"
                        message={error}
                        onRetry={fetchShowData}
                    />
                ) : isLoading ? (
                    <ShowSkeleton />
                ) : show ? (
                    <>
                        {/* Show Hero Header */}
                        <ShowHero show={show} event={event} />

                        {/* Sold Out Global Show Banner */}
                        {isShowSoldOut && (
                            <div className="p-5 bg-gradient-to-r from-rose-500/20 via-purple-500/20 to-rose-500/20 border border-rose-500/40 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 text-left shadow-xl" data-testid="show-sold-out-banner">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="px-2.5 py-0.5 rounded text-[11px] font-extrabold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                            🔴 ALL TICKETS SOLD OUT
                                        </span>
                                    </div>
                                    <h3 className="text-base font-bold text-white">
                                        Want to get notified if tickets are cancelled?
                                    </h3>
                                    <p className="text-xs text-[#9CA3AF]">
                                        Join our FIFO waitlist queue. If another customer cancels, tickets are automatically offered to the waitlist.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setIsWaitlistModalOpen(true)}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#7C5CFF] to-[#6344E7] hover:from-[#6A48F5] hover:to-[#5233D8] text-white text-xs font-extrabold rounded-xl shadow-lg shadow-[#7C5CFF]/25 transition-all cursor-pointer active:scale-95"
                                    data-testid="hero-join-waitlist-btn"
                                >
                                    <Users className="w-4 h-4" />
                                    <span>🎟️ Join Waitlist Queue</span>
                                </button>
                            </div>
                        )}

                        {/* Pricing & Seat Categories Matrix */}
                        <ShowPricing
                            pricing={pricing}
                            seats={seats}
                            onJoinWaitlist={() => setIsWaitlistModalOpen(true)}
                        />

                        {/* Read-Only Venue Seat Topology Preview */}
                        <VenueTopologyPreview seats={seats} />

                        {/* Sticky Bottom Action Bar */}
                        <div className="sticky bottom-4 z-30 p-4 bg-[#111318]/95 backdrop-blur-md border border-[#272B35] rounded-2xl shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="text-left">
                                <div className="text-xs font-bold text-[#F5F7FA]">
                                    {isShowSoldOut ? '🔴 This show is completely sold out' : 'Ready to pick your seats?'}
                                </div>
                                <div className="text-[11px] text-[#9CA3AF]">
                                    {isShowSoldOut
                                        ? 'Join the waitlist to receive immediate priority when a ticket is cancelled.'
                                        : 'Live hold reservation will begin in the interactive seat map.'}
                                </div>
                            </div>

                            {isShowSoldOut ? (
                                <button
                                    type="button"
                                    onClick={() => setIsWaitlistModalOpen(true)}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-[#7C5CFF] to-[#6344E7] hover:from-[#6A48F5] hover:to-[#5233D8] text-white text-sm font-extrabold rounded-xl shadow-lg shadow-[#7C5CFF]/30 transition-all cursor-pointer active:scale-95"
                                    data-testid="sold-out-bottom-waitlist-cta"
                                >
                                    <Ticket className="w-4 h-4" />
                                    <span>🎟️ Join Waitlist</span>
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            ) : (
                                <Link to={`/shows/${show.id}/seats`} className="w-full sm:w-auto">
                                    <button
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#7C5CFF] hover:bg-[#6A48F5] text-white text-sm font-bold rounded-xl shadow-lg shadow-[#7C5CFF]/30 transition-all cursor-pointer active:scale-95"
                                        data-testid="select-seats-cta"
                                    >
                                        <Ticket className="w-4 h-4" />
                                        <span>Select Seats</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </button>
                                </Link>
                            )}
                        </div>

                        {/* Waitlist Modal */}
                        <WaitlistModal
                            isOpen={isWaitlistModalOpen}
                            showId={show.id}
                            showTitle={event?.title || 'Show'}
                            showTimeStr={new Date(show.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            onClose={() => setIsWaitlistModalOpen(false)}
                            onWaitlistUpdated={fetchShowData}
                        />
                    </>
                ) : null}
            </main>
        </div>
    );
};
