import { getAssetUrl } from '../../utils/assets';
import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { OrganiserNavbar } from '../../components/organiser/OrganiserNavbar';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { organiserApi } from '../../api/organiser';
import { OrganiserDashboardMetrics, OrganiserEvent } from '../../types/organiser';
import {
    Calendar,
    CheckCircle2,
    Clock,
    Ticket,
    TrendingUp,
    PlusCircle,
    ArrowRight,
    Film,
    Music
} from 'lucide-react';

export const OrganiserDashboard: React.FC = () => {
    const [metrics, setMetrics] = useState<OrganiserDashboardMetrics | null>(null);
    const [events, setEvents] = useState<OrganiserEvent[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const [metricsData, eventsData] = await Promise.all([
                organiserApi.getDashboardMetrics(),
                organiserApi.getEvents()
            ]);
            setMetrics(metricsData);
            setEvents(eventsData);
        } catch (err: any) {
            setErrorMessage(err.message || 'Failed to load organiser dashboard.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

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

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-[#272B35]">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                            Partner Dashboard
                        </h1>
                        <p className="text-xs sm:text-sm text-[#9CA3AF] mt-1">
                            Real-time overview of your live productions, show schedules, seat inventory, and revenue.
                        </p>
                    </div>

                    <Link to="/organiser/events/new">
                        <Button variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
                            Create New Event
                        </Button>
                    </Link>
                </div>

                {errorMessage && (
                    <div className="mt-6">
                        <Alert variant="error" title="Error" message={errorMessage} onClose={() => setErrorMessage(null)} />
                    </div>
                )}

                {isLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-8">
                        {[1, 2, 3, 4, 5].map((n) => (
                            <div key={n} className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 animate-pulse space-y-3">
                                <div className="h-4 bg-[#1E222D] rounded w-1/2" />
                                <div className="h-8 bg-[#1E222D] rounded w-3/4" />
                            </div>
                        ))}
                    </div>
                ) : (
                    <>
                        {/* Summary Metrics Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-8">
                            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                    <span>Total Events</span>
                                    <Calendar className="w-4 h-4 text-[#7C5CFF]" />
                                </div>
                                <div className="text-2xl sm:text-3xl font-extrabold text-white">
                                    {metrics?.total_events || 0}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">All created productions</div>
                            </div>

                            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                    <span>Published</span>
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                </div>
                                <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400">
                                    {metrics?.published_events || 0}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">Live for discovery</div>
                            </div>

                            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                    <span>Upcoming Shows</span>
                                    <Clock className="w-4 h-4 text-[#22D3EE]" />
                                </div>
                                <div className="text-2xl sm:text-3xl font-extrabold text-[#22D3EE]">
                                    {metrics?.upcoming_shows || 0}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">Future scheduled shows</div>
                            </div>

                            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                    <span>Total Bookings</span>
                                    <Ticket className="w-4 h-4 text-amber-400" />
                                </div>
                                <div className="text-2xl sm:text-3xl font-extrabold text-amber-400">
                                    {metrics?.total_bookings || 0}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">Confirmed tickets sold</div>
                            </div>

                            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs text-[#9CA3AF] font-semibold">
                                    <span>Total Revenue</span>
                                    <TrendingUp className="w-4 h-4 text-[#7C5CFF]" />
                                </div>
                                <div className="text-xl sm:text-2xl font-extrabold text-white truncate">
                                    {formatCurrency(metrics?.total_revenue_minor)}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">Confirmed booking revenue</div>
                            </div>
                        </div>

                        {/* Recent Events Section */}
                        <div className="mt-10 space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-lg font-bold text-white tracking-tight">Recent Productions</h2>
                                <Link to="/organiser/events" className="text-xs font-semibold text-[#22D3EE] hover:underline flex items-center gap-1">
                                    <span>View All Events</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>

                            {events.length === 0 ? (
                                <div className="text-center py-16 px-4 bg-[#111318] border border-[#272B35] rounded-2xl max-w-md mx-auto space-y-4">
                                    <div className="w-12 h-12 rounded-xl bg-[#171A21] border border-[#272B35] flex items-center justify-center text-[#22D3EE] mx-auto">
                                        <Film className="w-6 h-6" />
                                    </div>
                                    <h3 className="text-base font-bold text-white">No Productions Yet</h3>
                                    <p className="text-xs text-[#9CA3AF]">
                                        Create your first movie or concert production to schedule shows and start selling tickets.
                                    </p>
                                    <Link to="/organiser/events/new">
                                        <Button variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
                                            Create First Event
                                        </Button>
                                    </Link>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {events.slice(0, 6).map((evt) => (
                                        <div
                                            key={evt.id}
                                            className="bg-[#111318] border border-[#272B35] rounded-2xl p-5 space-y-4 hover:border-[#3B4252] transition-all flex flex-col justify-between"
                                        >
                                            <div className="space-y-3">
                                                <div className="flex items-start gap-3">
                                                    {evt.poster_url ? (
                                                        <img
                                                            src={getAssetUrl(evt.poster_url)}
                                                            alt={evt.title}
                                                            className="w-16 h-24 object-cover rounded-xl border border-[#272B35] shrink-0"
                                                        />
                                                    ) : (
                                                        <div className="w-16 h-24 rounded-xl bg-[#171A21] border border-[#272B35] flex items-center justify-center text-[#9CA3AF] shrink-0">
                                                            {evt.type === 'MOVIE' ? <Film className="w-6 h-6" /> : <Music className="w-6 h-6" />}
                                                        </div>
                                                    )}

                                                    <div className="space-y-1 min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#1E222D] text-[#9CA3AF] border border-[#272B35]">
                                                                {evt.type}
                                                            </span>
                                                            <span
                                                                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                                                    evt.status === 'PUBLISHED'
                                                                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                                                        : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                                                }`}
                                                            >
                                                                {evt.status}
                                                            </span>
                                                        </div>

                                                        <h3 className="text-sm sm:text-base font-bold text-white truncate">
                                                            {evt.title}
                                                        </h3>

                                                        {evt.venue_name && (
                                                            <div className="text-xs text-[#9CA3AF] truncate">
                                                                📍 {evt.venue_name}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1E222D] text-xs text-[#9CA3AF]">
                                                    <div>
                                                        <span className="text-[10px] text-[#6B7280]">Shows</span>
                                                        <div className="font-bold text-white">{evt.show_count || 0}</div>
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-[#6B7280]">Revenue</span>
                                                        <div className="font-bold text-white">{formatCurrency(evt.revenue_minor)}</div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 pt-2">
                                                <Link to={`/organiser/events/${evt.id}/shows`} className="flex-1">
                                                    <Button variant="secondary" size="sm" fullWidth className="text-xs">
                                                        Manage Shows
                                                    </Button>
                                                </Link>
                                                <Link to={`/organiser/events/${evt.id}`}>
                                                    <Button variant="ghost" size="sm" className="text-xs">
                                                        Details
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </main>
        </div>
    );
};
