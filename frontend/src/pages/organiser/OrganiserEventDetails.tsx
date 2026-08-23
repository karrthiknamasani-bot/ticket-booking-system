import { getAssetUrl } from '../../utils/assets';
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { OrganiserNavbar } from '../../components/organiser/OrganiserNavbar';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { organiserApi } from '../../api/organiser';
import { OrganiserEvent, EventFullSummary } from '../../types/organiser';
import {
    Calendar,
    Film,
    Music,
    Ticket,
    TrendingUp,
    CheckCircle2,
    AlertCircle,
    PlusCircle,
    ArrowLeft,
    Check
} from 'lucide-react';

export const OrganiserEventDetails: React.FC = () => {
    const { eventId } = useParams<{ eventId: string }>();

    const [event, setEvent] = useState<OrganiserEvent | null>(null);
    const [summary, setSummary] = useState<EventFullSummary | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [isPublishing, setIsPublishing] = useState(false);

    const loadEventData = useCallback(async () => {
        if (!eventId) return;
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const [eventData, summaryData] = await Promise.all([
                organiserApi.getEvent(eventId),
                organiserApi.getEventSummary(eventId).catch(() => null)
            ]);
            setEvent(eventData);
            setSummary(summaryData);
        } catch (err: any) {
            setErrorMessage(err.message || 'Failed to load event details.');
        } finally {
            setIsLoading(false);
        }
    }, [eventId]);

    useEffect(() => {
        loadEventData();
    }, [loadEventData]);

    const handlePublish = async () => {
        if (!eventId) return;
        setIsPublishing(true);
        setActionMessage(null);
        try {
            const res = await organiserApi.publishEvent(eventId);
            setActionMessage({ type: 'success', text: 'Event successfully published! It is now live in Customer Discovery.' });
            setEvent(res.event);
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Unable to publish event. Please ensure shows and pricing are set.' });
        } finally {
            setIsPublishing(false);
        }
    };

    const formatCurrency = (minor?: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0
        }).format((minor || 0) / 100);
    };

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col font-sans selection:bg-[#22D3EE]/30">
            <OrganiserNavbar />

            <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
                {/* Back button */}
                <div className="mb-4">
                    <Link to="/organiser/events" className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-white transition-colors">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to My Events</span>
                    </Link>
                </div>

                {actionMessage && (
                    <div className="mb-6">
                        <Alert
                            variant={actionMessage.type === 'success' ? 'success' : 'error'}
                            title={actionMessage.type === 'success' ? 'Success' : 'Notice'}
                            message={actionMessage.text}
                            onClose={() => setActionMessage(null)}
                        />
                    </div>
                )}

                {errorMessage && (
                    <div className="mb-6">
                        <Alert variant="error" title="Error" message={errorMessage} onClose={() => setErrorMessage(null)} />
                    </div>
                )}

                {isLoading ? (
                    <div className="space-y-6 animate-pulse">
                        <div className="h-10 bg-[#111318] rounded-xl w-1/3" />
                        <div className="h-48 bg-[#111318] rounded-2xl" />
                    </div>
                ) : event ? (
                    <div className="space-y-8">
                        {/* Event Hero Card */}
                        <div className="bg-[#111318] border border-[#272B35] rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row gap-6 items-start">
                            {event.poster_url ? (
                                <img
                                    src={getAssetUrl(event.poster_url)}
                                    alt={event.title}
                                    className="w-32 sm:w-40 h-48 sm:h-60 object-cover rounded-2xl border border-[#272B35] shadow-xl shrink-0"
                                />
                            ) : (
                                <div className="w-32 sm:w-40 h-48 sm:h-60 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center text-[#9CA3AF] shrink-0">
                                    {event.type === 'MOVIE' ? <Film className="w-10 h-10" /> : <Music className="w-10 h-10" />}
                                </div>
                            )}

                            <div className="flex-1 space-y-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded bg-[#1E222D] text-[#9CA3AF] border border-[#272B35]">
                                        {event.type}
                                    </span>
                                    <span
                                        className={`text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded border ${
                                            event.status === 'PUBLISHED'
                                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                                : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                        }`}
                                    >
                                        {event.status}
                                    </span>
                                </div>

                                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                                    {event.title}
                                </h1>

                                <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">
                                    {event.description || 'No description provided for this production.'}
                                </p>

                                <div className="pt-2 flex flex-wrap items-center gap-3">
                                    <Link to={`/organiser/events/${event.id}/shows`}>
                                        <Button variant="primary" size="sm" leftIcon={<Calendar className="w-4 h-4" />}>
                                            Manage Shows & Pricing
                                        </Button>
                                    </Link>

                                    {event.status === 'DRAFT' && (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            isLoading={isPublishing}
                                            disabled={isPublishing}
                                            onClick={handlePublish}
                                            leftIcon={<Check className="w-4 h-4 text-emerald-400" />}
                                        >
                                            Publish Event
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Booking & Revenue Summary */}
                        <div className="space-y-4">
                            <h2 className="text-lg font-bold text-white tracking-tight">Authoritative Booking Metrics</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                    <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                        <span>Total Bookings</span>
                                        <Ticket className="w-4 h-4 text-amber-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-white">
                                        {summary?.summary.total_bookings || 0}
                                    </div>
                                    <div className="text-[11px] text-[#6B7280]">All transactions created</div>
                                </div>

                                <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                    <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                        <span>Confirmed</span>
                                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-emerald-400">
                                        {summary?.summary.confirmed_bookings || 0}
                                    </div>
                                    <div className="text-[11px] text-[#6B7280]">Active paid tickets</div>
                                </div>

                                <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                    <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                        <span>Cancelled</span>
                                        <AlertCircle className="w-4 h-4 text-rose-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-rose-400">
                                        {summary?.summary.cancelled_bookings || 0}
                                    </div>
                                    <div className="text-[11px] text-[#6B7280]">Released bookings</div>
                                </div>

                                <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                    <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                        <span>Total Revenue</span>
                                        <TrendingUp className="w-4 h-4 text-[#7C5CFF]" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-white">
                                        {formatCurrency(summary?.summary.total_revenue_minor)}
                                    </div>
                                    <div className="text-[11px] text-[#6B7280]">Confirmed revenue</div>
                                </div>
                            </div>
                        </div>

                        {/* Show-Level Breakdown */}
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-lg font-bold text-white tracking-tight">Show-Level Seat & Revenue Breakdown</h2>
                                <Link to={`/organiser/events/${event.id}/shows`}>
                                    <Button variant="secondary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
                                        Add Show
                                    </Button>
                                </Link>
                            </div>

                            {summary?.shows_breakdown.length === 0 ? (
                                <div className="p-8 text-center bg-[#111318] border border-[#272B35] rounded-2xl text-xs text-[#9CA3AF]">
                                    No shows scheduled for this event yet.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {summary?.shows_breakdown.map((s) => (
                                        <div
                                            key={s.show_id}
                                            className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                                        >
                                            <div className="space-y-1 min-w-0">
                                                <div className="text-sm font-bold text-white">
                                                    {new Date(s.start_time).toLocaleDateString('en-IN', {
                                                        weekday: 'short',
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric'
                                                    })} · {new Date(s.start_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                                <div className="text-xs text-[#9CA3AF]">
                                                    📍 {s.venue_name || 'Admin Venue'}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-6 text-xs text-[#9CA3AF]">
                                                <div>
                                                    <span className="text-[10px] text-[#6B7280]">Capacity</span>
                                                    <div className="font-bold text-white">{s.total_capacity}</div>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] text-[#6B7280]">Booked</span>
                                                    <div className="font-bold text-emerald-400">{s.booked_seats}</div>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] text-[#6B7280]">Available</span>
                                                    <div className="font-bold text-white">{s.available_seats}</div>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] text-[#6B7280]">Revenue</span>
                                                    <div className="font-bold text-white">{formatCurrency(s.revenue_minor)}</div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                ) : null}
            </main>
        </div>
    );
};
