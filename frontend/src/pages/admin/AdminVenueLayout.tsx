import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AdminNavbar } from '../../components/admin/AdminNavbar';
import { SeatLayoutBuilder, LayoutSeat } from '../../components/admin/SeatLayoutBuilder';
import { adminApi } from '../../api/admin';
import { AdminVenueDetail } from '../../types/admin';

export const AdminVenueLayout: React.FC = () => {
    const { venueId } = useParams<{ venueId: string }>();
    const navigate = useNavigate();
    const [venue, setVenue] = useState<AdminVenueDetail | null>(null);
    const [categories, setCategories] = useState<{ name: string }[]>([]);
    const [seats, setSeats] = useState<LayoutSeat[]>([]);
    const [capacity, setCapacity] = useState<number>(0);
    const [isReadOnly, setIsReadOnly] = useState<boolean>(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    useEffect(() => {
        const load = async () => {
            if (!venueId) return;
            try {
                setLoading(true);
                const res = await adminApi.getVenue(venueId);
                setVenue(res.venue);
                const cats = res.venue.categories.map(c => ({ name: c.name }));
                const initialSeats: LayoutSeat[] = res.venue.seats.map(s => ({
                    row: s.row,
                    col: s.col,
                    categoryName: s.category_name || s.categoryName || 'STANDARD'
                }));
                setCategories(cats);
                setSeats(initialSeats);
                setCapacity(initialSeats.length);

                const hasShows = Boolean(
                    res.venue.has_shows ||
                    (res.venue.upcoming_shows && res.venue.upcoming_shows.length > 0) ||
                    (res.venue.total_shows_count && res.venue.total_shows_count > 0)
                );
                setIsReadOnly(hasShows);
            } catch (err: any) {
                console.error('Failed to load layout:', err);
                setError(err.message || 'Failed to load layout');
            } finally {
                setLoading(false);
            }
        };

        load();
    }, [venueId]);

    const handleLayoutChange = (newCats: { name: string }[], newSeats: LayoutSeat[], newCap: number) => {
        if (isReadOnly) return;
        setCategories(newCats);
        setSeats(newSeats);
        setCapacity(newCap);
    };

    const handleSave = async () => {
        if (!venueId || isReadOnly) return;
        if (seats.length === 0) {
            setError('Cannot save an empty seat layout');
            return;
        }

        try {
            setSaving(true);
            setError(null);
            setSuccessMessage(null);
            await adminApi.updateVenueLayout(venueId, {
                categories,
                seats
            });
            setSuccessMessage('Layout successfully updated and saved!');
            setTimeout(() => {
                navigate(`/admin/venues/${venueId}`);
            }, 1000);
        } catch (err: any) {
            console.error('Failed to save layout:', err);
            // Handle race condition: if backend returns 409 or rejects because shows exist
            if (err.status === 409 || (err.message && err.message.includes('existing scheduled shows'))) {
                setIsReadOnly(true);
            }
            setError(err.message || 'Failed to update layout');
        } finally {
            setSaving(false);
        }
    };

    const handleDuplicate = () => {
        if (!venue) return;
        navigate('/admin/venues/new', {
            state: {
                name: `${venue.name} (Copy)`,
                categories,
                seats
            }
        });
    };

    return (
        <div className="min-h-screen bg-[#08090c] text-white pb-12">
            <AdminNavbar />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {loading ? (
                    <div className="h-96 bg-[#111318] rounded-xl border border-[#272b35] animate-pulse" />
                ) : error && !venue ? (
                    <div className="p-6 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400">
                        {error}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div>
                                <div className="flex items-center space-x-2 text-xs text-gray-400 mb-1">
                                    <Link to="/admin/venues" className="hover:text-white">Venues</Link>
                                    <span>/</span>
                                    <Link to={`/admin/venues/${venueId}`} className="hover:text-white">{venue?.name}</Link>
                                    <span>/</span>
                                    <span className="text-purple-400 font-semibold">Visual Layout Editor</span>
                                </div>
                                <div className="flex items-center space-x-3">
                                    <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                        {venue?.name} — Seat Topology
                                    </h1>
                                    {isReadOnly && (
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                            READ ONLY (LOCKED)
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center space-x-3">
                                {isReadOnly && (
                                    <button
                                        type="button"
                                        onClick={handleDuplicate}
                                        className="px-4 py-2 bg-[#171a21] hover:bg-[#1f232d] text-purple-300 text-sm font-semibold rounded-xl border border-purple-500/30 transition-colors"
                                    >
                                        Duplicate as New Venue
                                    </button>
                                )}
                                <Link
                                    to={`/admin/venues/${venueId}`}
                                    className="px-4 py-2 bg-[#171a21] hover:bg-[#1f232d] text-gray-300 text-sm font-semibold rounded-xl border border-[#272b35] transition-colors"
                                >
                                    Cancel
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={saving || capacity === 0 || isReadOnly}
                                    title={isReadOnly ? 'Cannot edit layout of a venue with active shows. Duplicate to a new venue.' : 'Save layout changes'}
                                    className="px-6 py-2 bg-[#7c5cff] hover:bg-[#6b47ff] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-lg shadow-purple-500/20 transition-all"
                                >
                                    {saving ? 'Saving...' : 'Save Layout'}
                                </button>
                            </div>
                        </div>

                        {isReadOnly && (
                            <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 flex items-center justify-between">
                                <div>
                                    <strong className="font-bold">Topology Locked:</strong> This venue has scheduled shows. To protect existing customer tickets and historical bookings, direct modifications are locked. Click <strong>"Duplicate as New Venue"</strong> to create an editable venue with this layout.
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
                                {error}
                            </div>
                        )}

                        {successMessage && (
                            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-sm text-emerald-400">
                                {successMessage}
                            </div>
                        )}

                        {/* Editor Canvas */}
                        <div className="bg-[#111318] p-6 rounded-2xl border border-[#272b35]">
                            <SeatLayoutBuilder
                                initialCategories={categories}
                                initialSeats={seats}
                                onChange={handleLayoutChange}
                                readOnly={isReadOnly}
                            />
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
};
