import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AdminNavbar } from '../../components/admin/AdminNavbar';
import { adminApi } from '../../api/admin';
import { AdminVenueListItem } from '../../types/admin';

export const AdminVenuesList: React.FC = () => {
    const [venues, setVenues] = useState<AdminVenueListItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');

    const fetchVenues = async () => {
        try {
            setLoading(true);
            const res = await adminApi.getVenues({
                search: search || undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined
            });
            setVenues(res.venues);
        } catch (err: any) {
            console.error('Failed to fetch venues:', err);
            setError(err.message || 'Failed to fetch venues');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVenues();
    }, [statusFilter]);

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        fetchVenues();
    };

    const handleToggleArchive = async (venue: AdminVenueListItem) => {
        try {
            if (venue.is_archived) {
                // Activate
                await adminApi.updateVenue(venue.id, { is_archived: false });
            } else {
                // Archive
                if (!confirm(`Are you sure you want to archive "${venue.name}"? It will no longer be available for new shows.`)) {
                    return;
                }
                await adminApi.archiveVenue(venue.id);
            }
            fetchVenues();
        } catch (err: any) {
            alert(err.message || 'Failed to update venue status');
        }
    };

    return (
        <div className="min-h-screen bg-[#08090c] text-white">
            <AdminNavbar />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Top Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Venue Management
                        </h1>
                        <p className="text-sm text-gray-400 mt-1">
                            Auditoriums, screening halls, and visual seat layouts.
                        </p>
                    </div>

                    <Link
                        to="/admin/venues/new"
                        className="inline-flex items-center justify-center px-4 py-2.5 bg-[#7c5cff] hover:bg-[#6b47ff] text-white text-sm font-bold rounded-xl shadow-lg shadow-purple-500/20 transition-colors"
                    >
                        + Create Venue
                    </Link>
                </div>

                {/* Filters & Search */}
                <div className="bg-[#111318] p-4 rounded-xl border border-[#272b35] mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <form onSubmit={handleSearchSubmit} className="flex-1 w-full flex items-center space-x-2">
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search venues by name..."
                            className="w-full max-w-md px-3.5 py-2 text-sm bg-[#171a21] border border-[#272b35] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                        />
                        <button
                            type="submit"
                            className="px-4 py-2 text-sm font-semibold bg-[#1f232d] hover:bg-[#282d3a] text-gray-200 rounded-lg border border-[#272b35] transition-colors"
                        >
                            Search
                        </button>
                    </form>

                    <div className="flex items-center space-x-1.5 self-start sm:self-auto">
                        <span className="text-xs text-gray-400 font-semibold mr-1">Status:</span>
                        {(['all', 'active', 'archived'] as const).map(status => (
                            <button
                                key={status}
                                type="button"
                                onClick={() => setStatusFilter(status)}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                                    statusFilter === status
                                        ? 'bg-[#7c5cff] text-white'
                                        : 'bg-[#171a21] text-gray-400 hover:text-white border border-[#272b35]'
                                }`}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                {error && (
                    <div className="p-4 mb-6 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
                        {error}
                    </div>
                )}

                {/* Venues Table / Grid */}
                {loading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="h-20 bg-[#111318] rounded-xl border border-[#272b35] animate-pulse" />
                        ))}
                    </div>
                ) : venues.length === 0 ? (
                    <div className="bg-[#111318] p-12 text-center rounded-2xl border border-[#272b35]">
                        <p className="text-gray-400 text-sm mb-4">No venues found matching your criteria.</p>
                        <Link
                            to="/admin/venues/new"
                            className="px-4 py-2 bg-[#7c5cff] text-white text-xs font-bold rounded-lg"
                        >
                            + Create First Venue
                        </Link>
                    </div>
                ) : (
                    <div className="bg-[#111318] rounded-2xl border border-[#272b35] overflow-hidden shadow-xl">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#171a21] text-gray-400 text-xs uppercase tracking-wider font-semibold border-b border-[#272b35]">
                                    <tr>
                                        <th className="py-3.5 px-4 sm:px-6">Venue Name</th>
                                        <th className="py-3.5 px-4">Status</th>
                                        <th className="py-3.5 px-4">Capacity</th>
                                        <th className="py-3.5 px-4">Seat Tiers</th>
                                        <th className="py-3.5 px-4">Shows</th>
                                        <th className="py-3.5 px-4 sm:px-6 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#272b35]">
                                    {venues.map(venue => (
                                        <tr key={venue.id} className="hover:bg-[#14171f] transition-colors">
                                            <td className="py-4 px-4 sm:px-6 font-bold text-white">
                                                <Link to={`/admin/venues/${venue.id}`} className="hover:text-[#7c5cff] transition-colors">
                                                    {venue.name}
                                                </Link>
                                            </td>
                                            <td className="py-4 px-4">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                                    venue.is_archived
                                                        ? 'bg-gray-500/10 text-gray-400 border border-gray-500/20'
                                                        : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                                }`}>
                                                    {venue.is_archived ? 'Archived' : 'Active'}
                                                </span>
                                            </td>
                                            <td className="py-4 px-4 font-mono font-bold text-gray-200">
                                                {venue.total_capacity} seats
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="flex flex-wrap gap-1">
                                                    {venue.categories.map(cat => (
                                                        <span
                                                            key={cat.id}
                                                            className="text-[11px] px-2 py-0.5 rounded bg-[#1f232d] text-gray-300 border border-[#272b35]"
                                                        >
                                                            {cat.name} ({cat.seat_count})
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="py-4 px-4 text-xs text-gray-400">
                                                {venue.upcoming_shows_count} upcoming
                                            </td>
                                            <td className="py-4 px-4 sm:px-6 text-right space-x-2">
                                                <Link
                                                    to={`/admin/venues/${venue.id}`}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-[#1f232d] hover:bg-[#282d3a] text-gray-300 rounded border border-[#272b35] transition-colors"
                                                >
                                                    Details
                                                </Link>
                                                <Link
                                                    to={`/admin/venues/${venue.id}/layout`}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 rounded border border-purple-500/30 transition-colors"
                                                >
                                                    Edit Layout
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleArchive(venue)}
                                                    className={`px-2.5 py-1 text-xs font-semibold rounded border transition-colors ${
                                                        venue.is_archived
                                                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                                            : 'bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20'
                                                    }`}
                                                >
                                                    {venue.is_archived ? 'Activate' : 'Archive'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};
