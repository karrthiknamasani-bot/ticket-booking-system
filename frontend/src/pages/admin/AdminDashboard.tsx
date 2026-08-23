import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AdminNavbar } from '../../components/admin/AdminNavbar';
import { adminApi } from '../../api/admin';
import { AdminDashboardMetrics } from '../../types/admin';

export const AdminDashboard: React.FC = () => {
    const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchMetrics = async () => {
            try {
                setLoading(true);
                const res = await adminApi.getDashboardMetrics();
                setMetrics(res.metrics);
            } catch (err: any) {
                console.error('Failed to load admin metrics:', err);
                setError(err.message || 'Failed to load operations metrics');
            } finally {
                setLoading(false);
            }
        };

        fetchMetrics();
    }, []);

    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0
        }).format(minor / 100);
    };

    return (
        <div className="min-h-screen bg-[#08090c] text-white">
            <AdminNavbar />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Platform Operations Console
                        </h1>
                        <p className="text-sm text-gray-400 mt-1">
                            Live platform infrastructure, venue topology, and system metrics.
                        </p>
                    </div>

                    <div className="flex items-center space-x-3">
                        <Link
                            to="/admin/venues/new"
                            className="inline-flex items-center px-4 py-2 bg-[#7c5cff] hover:bg-[#6b47ff] text-white text-sm font-bold rounded-xl shadow-lg shadow-purple-500/20 transition-colors"
                        >
                            + Create Venue
                        </Link>
                        <Link
                            to="/admin/venues"
                            className="inline-flex items-center px-4 py-2 bg-[#171a21] hover:bg-[#1f232d] text-gray-200 text-sm font-bold rounded-xl border border-[#272b35] transition-colors"
                        >
                            Manage Venues
                        </Link>
                    </div>
                </div>

                {error && (
                    <div className="p-4 mb-6 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
                        {error}
                    </div>
                )}

                {/* Metrics Cards Grid */}
                {loading ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i} className="h-28 bg-[#111318] rounded-xl border border-[#272b35] animate-pulse" />
                        ))}
                    </div>
                ) : metrics ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                        <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                Total Venues
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                                {metrics.total_venues}
                            </div>
                            <div className="text-xs text-emerald-400 mt-2 font-medium">
                                {metrics.active_venues} Active · {metrics.archived_venues} Archived
                            </div>
                        </div>

                        <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                Total Seat Capacity
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-[#7c5cff] font-mono">
                                {metrics.total_capacity}
                            </div>
                            <div className="text-xs text-gray-400 mt-2">
                                Across active venues
                            </div>
                        </div>

                        <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                Upcoming Shows
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                                {metrics.upcoming_shows}
                            </div>
                            <div className="text-xs text-gray-400 mt-2">
                                Scheduled & active
                            </div>
                        </div>

                        <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                Confirmed Revenue
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono">
                                {formatCurrency(metrics.confirmed_revenue_minor)}
                            </div>
                            <div className="text-xs text-gray-400 mt-2">
                                {metrics.total_bookings} Total Bookings
                            </div>
                        </div>
                    </div>
                ) : null}

                {/* Operations Insights & Activity Feed */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Quick Access Actions */}
                    <div className="lg:col-span-1 space-y-4">
                        <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                            <h3 className="text-base font-bold text-white mb-4">
                                Operational Workflows
                            </h3>
                            <div className="space-y-3">
                                <Link
                                    to="/admin/venues/new"
                                    className="flex items-center justify-between p-3.5 bg-[#171a21] hover:bg-[#1f232d] rounded-xl border border-[#272b35] transition-colors group"
                                >
                                    <div>
                                        <div className="text-sm font-bold text-white group-hover:text-[#7c5cff] transition-colors">
                                            + Create New Venue
                                        </div>
                                        <div className="text-xs text-gray-400">
                                            Define screen topology & seat tiers
                                        </div>
                                    </div>
                                    <span className="text-gray-500 group-hover:text-white">→</span>
                                </Link>

                                <Link
                                    to="/admin/venues"
                                    className="flex items-center justify-between p-3.5 bg-[#171a21] hover:bg-[#1f232d] rounded-xl border border-[#272b35] transition-colors group"
                                >
                                    <div>
                                        <div className="text-sm font-bold text-white group-hover:text-[#7c5cff] transition-colors">
                                            Visual Seat Layouts
                                        </div>
                                        <div className="text-xs text-gray-400">
                                            Configure cinema grid & seat categories
                                        </div>
                                    </div>
                                    <span className="text-gray-500 group-hover:text-white">→</span>
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Recent Operational Activity Feed */}
                    <div className="lg:col-span-2">
                        <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                            <h3 className="text-base font-bold text-white mb-4">
                                Recent System Activity
                            </h3>

                            {metrics?.recent_activity && metrics.recent_activity.length > 0 ? (
                                <div className="divide-y divide-[#272b35]">
                                    {metrics.recent_activity.map(item => (
                                        <div key={item.id} className="py-3 flex items-center justify-between">
                                            <div className="flex items-center space-x-3">
                                                <div className={`w-2 h-2 rounded-full ${
                                                    item.type === 'BOOKING_CONFIRMED'
                                                        ? 'bg-emerald-500'
                                                        : item.type === 'BOOKING_CANCELLED'
                                                        ? 'bg-red-500'
                                                        : item.type === 'VENUE_CREATED'
                                                        ? 'bg-purple-500'
                                                        : 'bg-sky-500'
                                                }`} />
                                                <div>
                                                    <div className="text-sm font-semibold text-gray-200">
                                                        {item.title}
                                                    </div>
                                                    <div className="text-xs text-gray-400">
                                                        {item.subtitle}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="text-xs text-gray-500 font-mono">
                                                {new Date(item.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-8 text-sm text-gray-500">
                                    No recent activity recorded yet.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
};
