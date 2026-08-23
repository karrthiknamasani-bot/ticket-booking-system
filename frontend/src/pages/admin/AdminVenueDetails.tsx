import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AdminNavbar } from '../../components/admin/AdminNavbar';
import { SeatLayoutBuilder } from '../../components/admin/SeatLayoutBuilder';
import { adminApi } from '../../api/admin';
import { AdminVenueDetail } from '../../types/admin';

export const AdminVenueDetails: React.FC = () => {
    const { venueId } = useParams<{ venueId: string }>();
    const [venue, setVenue] = useState<AdminVenueDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchVenue = async () => {
        if (!venueId) return;
        try {
            setLoading(true);
            const res = await adminApi.getVenue(venueId);
            setVenue(res.venue);
        } catch (err: any) {
            console.error('Failed to load venue details:', err);
            setError(err.message || 'Failed to load venue details');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVenue();
    }, [venueId]);

    const handleToggleArchive = async () => {
        if (!venue) return;
        try {
            if (venue.is_archived) {
                await adminApi.updateVenue(venue.id, { is_archived: false });
            } else {
                if (!confirm(`Archive "${venue.name}"? It will no longer be available for new shows.`)) return;
                await adminApi.archiveVenue(venue.id);
            }
            fetchVenue();
        } catch (err: any) {
            alert(err.message || 'Failed to update status');
        }
    };

    return (
        <div className="min-h-screen bg-[#08090c] text-white pb-12">
            <AdminNavbar />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {loading ? (
                    <div className="space-y-6">
                        <div className="h-20 bg-[#111318] rounded-xl border border-[#272b35] animate-pulse" />
                        <div className="h-96 bg-[#111318] rounded-xl border border-[#272b35] animate-pulse" />
                    </div>
                ) : error || !venue ? (
                    <div className="p-6 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400">
                        {error || 'Venue not found'}
                    </div>
                ) : (
                    <div className="space-y-8">
                        {/* Header Banner */}
                        <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div>
                                <div className="flex items-center space-x-3">
                                    <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                        {venue.name}
                                    </h1>
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                        venue.is_archived
                                            ? 'bg-gray-500/10 text-gray-400 border border-gray-500/20'
                                            : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                    }`}>
                                        {venue.is_archived ? 'Archived' : 'Active'}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-400 mt-1 font-mono">
                                    Venue ID: {venue.id}
                                </p>
                            </div>

                            <div className="flex items-center space-x-3">
                                <Link
                                    to={`/admin/venues/${venue.id}/layout`}
                                    className="px-4 py-2 bg-[#7c5cff] hover:bg-[#6b47ff] text-white text-xs font-bold rounded-xl shadow-lg shadow-purple-500/20 transition-colors"
                                >
                                    Edit Layout
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleToggleArchive}
                                    className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                                        venue.is_archived
                                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                            : 'bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20'
                                    }`}
                                >
                                    {venue.is_archived ? 'Activate Venue' : 'Archive Venue'}
                                </button>
                            </div>
                        </div>

                        {/* Capacity & Categories Summary */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                    Total Capacity
                                </div>
                                <div className="text-3xl font-black text-white font-mono">
                                    {venue.total_capacity}
                                </div>
                            </div>

                            <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                    Configured Tiers
                                </div>
                                <div className="text-3xl font-black text-[#7c5cff] font-mono">
                                    {venue.categories.length}
                                </div>
                            </div>

                            <div className="bg-[#111318] p-5 rounded-xl border border-[#272b35]">
                                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
                                    Upcoming Shows
                                </div>
                                <div className="text-3xl font-black text-emerald-400 font-mono">
                                    {venue.upcoming_shows?.length || 0}
                                </div>
                            </div>
                        </div>

                        {/* Visual Layout Preview */}
                        <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-base font-bold text-white">
                                    Seating Layout Preview
                                </h3>
                                <Link
                                    to={`/admin/venues/${venue.id}/layout`}
                                    className="text-xs text-purple-400 hover:text-purple-300 font-semibold"
                                >
                                    Open Visual Editor →
                                </Link>
                            </div>

                            <SeatLayoutBuilder
                                initialCategories={venue.categories.map(c => ({ name: c.name }))}
                                initialSeats={venue.seats.map(s => ({ row: s.row, col: s.col, categoryName: s.category_name || s.categoryName || 'STANDARD' }))}
                                onChange={() => {}}
                                readOnly={true}
                            />
                        </div>

                        {/* Scheduled Shows on this Venue */}
                        <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                            <h3 className="text-base font-bold text-white mb-4">
                                Scheduled Shows
                            </h3>
                            {venue.upcoming_shows && venue.upcoming_shows.length > 0 ? (
                                <div className="divide-y divide-[#272b35]">
                                    {venue.upcoming_shows.map(show => (
                                        <div key={show.id} className="py-3 flex items-center justify-between">
                                            <div>
                                                <div className="text-sm font-semibold text-white">
                                                    {show.event_title} ({show.event_type})
                                                </div>
                                                <div className="text-xs text-gray-400">
                                                    {new Date(show.start_time).toLocaleString('en-IN')}
                                                </div>
                                            </div>
                                            <span className="text-xs font-mono text-gray-300">
                                                {show.booked_seats} / {show.total_seats} booked
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-6 text-sm text-gray-500">
                                    No shows currently scheduled on this venue.
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};
