import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AdminNavbar } from '../../components/admin/AdminNavbar';
import { SeatLayoutBuilder, LayoutSeat } from '../../components/admin/SeatLayoutBuilder';
import { adminApi } from '../../api/admin';

export const AdminCreateVenue: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const prefill = location.state as { name?: string; categories?: { name: string }[]; seats?: LayoutSeat[] } | null;

    const [venueName, setVenueName] = useState(prefill?.name || '');
    const [categories, setCategories] = useState<{ name: string }[]>(
        prefill?.categories && prefill.categories.length > 0
            ? prefill.categories
            : [
                { name: 'STANDARD' },
                { name: 'PREMIUM' },
                { name: 'VIP' }
            ]
    );
    const [seats, setSeats] = useState<LayoutSeat[]>(prefill?.seats || []);
    const [capacity, setCapacity] = useState<number>(prefill?.seats?.length || 0);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleLayoutChange = (newCats: { name: string }[], newSeats: LayoutSeat[], newCap: number) => {
        setCategories(newCats);
        setSeats(newSeats);
        setCapacity(newCap);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = venueName.trim();
        if (!trimmedName) {
            setError('Venue name is required');
            return;
        }

        if (seats.length === 0) {
            setError('Please configure at least one seat in the layout builder');
            return;
        }

        try {
            setSubmitting(true);
            setError(null);
            const res = await adminApi.createVenue({
                name: trimmedName,
                categories,
                seats
            });
            navigate(`/admin/venues/${res.venue.id}`);
        } catch (err: any) {
            console.error('Failed to create venue:', err);
            setError(err.message || 'Failed to create venue');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#08090c] text-white pb-12">
            <AdminNavbar />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="mb-8">
                    <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                        Create New Venue
                    </h1>
                    <p className="text-sm text-gray-400 mt-1">
                        Step-by-step guided venue creation & visual seat layout designer.
                    </p>
                </div>

                {error && (
                    <div className="p-4 mb-6 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-8">
                    {/* Step 1: Venue Metadata */}
                    <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                        <h2 className="text-base font-bold text-white mb-4">
                            Step 1: Venue Information
                        </h2>
                        <div className="max-w-md">
                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">
                                Venue / Screen Name *
                            </label>
                            <input
                                type="text"
                                value={venueName}
                                onChange={e => setVenueName(e.target.value)}
                                placeholder="e.g., Grand Cinema Screen 1"
                                required
                                className="w-full px-4 py-2.5 bg-[#171a21] border border-[#272b35] rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                            />
                        </div>
                    </div>

                    {/* Step 2: Visual Seat Layout Builder */}
                    <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-base font-bold text-white">
                                    Step 2: Visual Seat Topology
                                </h2>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    Click cells to toggle seats/aisles and assign tiers.
                                </p>
                            </div>
                            <span className="text-xs font-mono font-bold px-3 py-1 bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded-lg">
                                {capacity} Seats Placed
                            </span>
                        </div>

                        <SeatLayoutBuilder
                            initialCategories={categories}
                            initialSeats={seats}
                            onChange={handleLayoutChange}
                        />
                    </div>

                    {/* Submit Actions */}
                    <div className="flex items-center justify-end space-x-4">
                        <button
                            type="button"
                            onClick={() => navigate('/admin/venues')}
                            className="px-5 py-2.5 bg-[#171a21] hover:bg-[#1f232d] text-gray-300 text-sm font-semibold rounded-xl border border-[#272b35] transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting || capacity === 0}
                            className="px-6 py-2.5 bg-[#7c5cff] hover:bg-[#6b47ff] disabled:opacity-50 text-white text-sm font-bold rounded-xl shadow-lg shadow-purple-500/20 transition-all"
                        >
                            {submitting ? 'Creating Venue...' : 'Save & Create Venue'}
                        </button>
                    </div>
                </form>
            </main>
        </div>
    );
};
