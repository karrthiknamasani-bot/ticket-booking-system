import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { OrganiserNavbar } from '../../components/organiser/OrganiserNavbar';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { organiserApi } from '../../api/organiser';
import { OrganiserEvent, OrganiserShow, OrganiserVenue } from '../../types/organiser';
import {
    Calendar,
    PlusCircle,
    ArrowLeft,
    IndianRupee,
    Tag,
    Layers,
    CheckSquare,
    Square,
    Wand2,
    RotateCcw,
    MoreVertical,
    Trash2,
    Ban,
    AlertTriangle
} from 'lucide-react';

interface RowPricingState {
    row_label: string;
    category_id: string;
    category_name: string;
    priceRupees: string;
    seat_count: number;
}

export const OrganiserManageShows: React.FC = () => {
    const { eventId } = useParams<{ eventId: string }>();

    const [event, setEvent] = useState<OrganiserEvent | null>(null);
    const [shows, setShows] = useState<OrganiserShow[]>([]);
    const [venues, setVenues] = useState<OrganiserVenue[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Active dropdown ID
    const [activeShowDropdownId, setActiveShowDropdownId] = useState<string | null>(null);
    const dropdownRef = useRef<HTMLDivElement | null>(null);

    // Show Creation Modal State
    const [showModalOpen, setShowModalOpen] = useState(false);
    const [venueId, setVenueId] = useState('');
    const [startDate, setStartDate] = useState('');
    const [startTime, setStartTime] = useState('');
    const [endTime, setEndTime] = useState('');
    const [isCreatingShow, setIsCreatingShow] = useState(false);
    const [createShowError, setCreateShowError] = useState<string | null>(null);

    // Pricing Editor Modal State
    const [selectedShowForPricing, setSelectedShowForPricing] = useState<OrganiserShow | null>(null);
    const [pricingCategories, setPricingCategories] = useState<Array<{ id: string; name: string; priceRupees: string }>>([]);
    const [rowPricingList, setRowPricingList] = useState<RowPricingState[]>([]);
    const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
    const [bulkPriceInput, setBulkPriceInput] = useState<string>('');
    const [isSavingPricing, setIsSavingPricing] = useState(false);
    const [pricingError, setPricingError] = useState<string | null>(null);

    // Cancel Show Modal State
    const [cancelTargetShow, setCancelTargetShow] = useState<OrganiserShow | null>(null);
    const [isCancellingShow, setIsCancellingShow] = useState(false);

    // Delete Show Modal State
    const [deleteTargetShow, setDeleteTargetShow] = useState<OrganiserShow | null>(null);
    const [isDeletingShow, setIsDeletingShow] = useState(false);

    const loadData = useCallback(async () => {
        if (!eventId) return;
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const [eventData, showsData, venuesData] = await Promise.all([
                organiserApi.getEvent(eventId),
                organiserApi.getShows(eventId),
                organiserApi.getVenues()
            ]);
            setEvent(eventData);
            setShows(showsData);
            setVenues(venuesData);
            if (venuesData.length > 0) {
                setVenueId(venuesData[0].id);
            }
        } catch (err: any) {
            setErrorMessage(err.message || 'Failed to load show management data.');
        } finally {
            setIsLoading(false);
        }
    }, [eventId]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setActiveShowDropdownId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const openPricingModal = async (show: OrganiserShow) => {
        setSelectedShowForPricing(show);
        setPricingError(null);
        setSelectedRows(new Set());
        setBulkPriceInput('');
        
        try {
            const details = await organiserApi.getShowPricingDetails(eventId!, show.id);
            const venue = venues.find((v) => v.id === show.venue_id);
            const venueCategories = venue?.categories || [];

            // Category pricing
            const catMap = venueCategories.map((c) => {
                const found = details.pricing.find((p: any) => p.category_id === c.id);
                return {
                    id: c.id,
                    name: c.name,
                    priceRupees: found ? (found.price_minor / 100).toString() : '200'
                };
            });
            setPricingCategories(catMap);

            // Row pricing
            const rows: RowPricingState[] = details.venue_rows.map((vr: any) => {
                const foundRowPrice = details.row_pricing.find((rp: any) => rp.row_label === vr.row_label);
                const foundCatPrice = details.pricing.find((cp: any) => cp.category_id === vr.category_id);
                const resolvedMinor = foundRowPrice ? foundRowPrice.price_minor : (foundCatPrice ? foundCatPrice.price_minor : 20000);

                return {
                    row_label: vr.row_label,
                    category_id: vr.category_id,
                    category_name: vr.category_name,
                    seat_count: vr.seat_count,
                    priceRupees: (resolvedMinor / 100).toString()
                };
            });
            setRowPricingList(rows);
        } catch (err) {
            console.error('Failed to load pricing details:', err);
            const venue = venues.find((v) => v.id === show.venue_id);
            const venueCategories = venue?.categories || [];
            setPricingCategories(venueCategories.map(c => ({ id: c.id, name: c.name, priceRupees: '200' })));
            setRowPricingList([]);
        }
    };

    // Bulk Row Actions
    const toggleRowSelect = (rowLabel: string) => {
        const next = new Set(selectedRows);
        if (next.has(rowLabel)) next.delete(rowLabel);
        else next.add(rowLabel);
        setSelectedRows(next);
    };

    const toggleSelectAllRows = () => {
        if (selectedRows.size === rowPricingList.length) {
            setSelectedRows(new Set());
        } else {
            setSelectedRows(new Set(rowPricingList.map(r => r.row_label)));
        }
    };

    const applyBulkPrice = () => {
        const p = parseFloat(bulkPriceInput);
        if (isNaN(p) || p < 0) {
            setPricingError('Please enter a valid non-negative price for selected rows.');
            return;
        }
        setPricingError(null);
        setRowPricingList(prev => prev.map(r => {
            if (selectedRows.has(r.row_label)) {
                return { ...r, priceRupees: bulkPriceInput };
            }
            return r;
        }));
    };

    const applyCategoryDefaultsToRows = () => {
        setRowPricingList(prev => prev.map(r => {
            const cat = pricingCategories.find(c => c.id === r.category_id);
            return {
                ...r,
                priceRupees: cat ? cat.priceRupees : r.priceRupees
            };
        }));
    };

    const applySmartSuggestedPricing = () => {
        if (rowPricingList.length === 0) return;
        const total = rowPricingList.length;
        setRowPricingList(prev => prev.map((r, idx) => {
            let suggested = 200;
            if (idx < Math.ceil(total * 0.35)) {
                suggested = 150;
            } else if (idx < Math.ceil(total * 0.75)) {
                suggested = 200;
            } else {
                suggested = 250;
            }
            return { ...r, priceRupees: suggested.toString() };
        }));
    };

    const handleSavePricing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedShowForPricing || !eventId) return;

        for (const cat of pricingCategories) {
            const val = parseFloat(cat.priceRupees);
            if (isNaN(val) || val < 0) {
                setPricingError(`Category ${cat.name} must have a valid non-negative price.`);
                return;
            }
        }

        for (const row of rowPricingList) {
            const val = parseFloat(row.priceRupees);
            if (isNaN(val) || val < 0) {
                setPricingError(`Row ${row.row_label} must have a valid non-negative price.`);
                return;
            }
        }

        setIsSavingPricing(true);
        setPricingError(null);

        try {
            const categoryPayload = pricingCategories.map((c) => ({
                category_id: c.id,
                price_minor: Math.round(parseFloat(c.priceRupees) * 100)
            }));

            const rowPayload = rowPricingList.map((r) => ({
                row_label: r.row_label,
                category_id: r.category_id,
                price_minor: Math.round(parseFloat(r.priceRupees) * 100)
            }));

            await organiserApi.setShowPricing(eventId, selectedShowForPricing.id, categoryPayload, rowPayload);

            setActionMessage({ type: 'success', text: 'Show pricing matrix updated successfully.' });
            setSelectedShowForPricing(null);
            loadData();
        } catch (err: any) {
            setPricingError(err.message || 'Failed to save pricing.');
        } finally {
            setIsSavingPricing(false);
        }
    };

    const handleCreateShow = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!eventId || !venueId || !startDate || !startTime || !endTime) {
            setCreateShowError('Please fill in all date and timing fields.');
            return;
        }

        const startIso = new Date(`${startDate}T${startTime}:00`).toISOString();
        const endIso = new Date(`${startDate}T${endTime}:00`).toISOString();

        if (new Date(endIso) <= new Date(startIso)) {
            setCreateShowError('Show end time must be strictly after the start time.');
            return;
        }

        setIsCreatingShow(true);
        setCreateShowError(null);

        try {
            await organiserApi.createShow(eventId, {
                venue_id: venueId,
                start_time: startIso,
                end_time: endIso,
                booking_ends_at: startIso
            });

            setShowModalOpen(false);
            setStartDate('');
            setStartTime('');
            setEndTime('');
            setActionMessage({ type: 'success', text: 'Show created successfully with venue seat layout.' });
            loadData();
        } catch (err: any) {
            setCreateShowError(err.message || 'Failed to create show.');
        } finally {
            setIsCreatingShow(false);
        }
    };

    const handleConfirmCancelShow = async () => {
        if (!cancelTargetShow || !eventId) return;
        setIsCancellingShow(true);
        setActionMessage(null);
        try {
            const res = await organiserApi.cancelShow(eventId, cancelTargetShow.id);
            setActionMessage({
                type: 'success',
                text: `Show cancelled successfully. ${res.affected_bookings_count} customer bookings updated.`
            });
            setCancelTargetShow(null);
            loadData();
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Failed to cancel show.' });
        } finally {
            setIsCancellingShow(false);
        }
    };

    const handleConfirmDeleteShow = async () => {
        if (!deleteTargetShow || !eventId) return;
        setIsDeletingShow(true);
        setActionMessage(null);
        try {
            await organiserApi.deleteShow(eventId, deleteTargetShow.id);
            setActionMessage({ type: 'success', text: 'Show was permanently deleted.' });
            setDeleteTargetShow(null);
            loadData();
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Failed to delete show.' });
        } finally {
            setIsDeletingShow(false);
        }
    };

    const isEventArchived = event?.status === 'ARCHIVED';

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <OrganiserNavbar />

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-left">
                        <Link
                            to="/organiser/events"
                            className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-[#F5F7FA] mb-2 transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to Productions</span>
                        </Link>
                        <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
                            Show Schedule & Pricing: <span className="text-[#22D3EE]">{event?.title || 'Loading...'}</span>
                        </h1>
                        <p className="text-xs text-[#9CA3AF] mt-1">
                            Schedule screening showtimes and configure category and row-level ticket pricing.
                        </p>
                    </div>

                    {!isEventArchived && (
                        <Button
                            variant="primary"
                            onClick={() => setShowModalOpen(true)}
                            leftIcon={<PlusCircle className="w-4 h-4" />}
                        >
                            Schedule Show
                        </Button>
                    )}
                </div>

                {isEventArchived && (
                    <div className="mb-6">
                        <Alert
                            variant="warning"
                            message="This production is ARCHIVED. Historical showtimes and pricing records are preserved in read-only mode."
                        />
                    </div>
                )}

                {actionMessage && (
                    <div className="mb-6">
                        <Alert
                            variant={actionMessage.type === 'success' ? 'success' : 'error'}
                            message={actionMessage.text}
                            onClose={() => setActionMessage(null)}
                        />
                    </div>
                )}

                {errorMessage && (
                    <div className="mb-6">
                        <Alert variant="error" message={errorMessage} />
                    </div>
                )}

                {/* Shows Table */}
                <div className="bg-[#111318] border border-[#272B35] rounded-2xl overflow-hidden shadow-xl" ref={dropdownRef}>
                    <div className="p-4 border-b border-[#272B35] flex items-center justify-between bg-[#171A21]/50">
                        <h3 className="text-sm font-bold text-[#F5F7FA] flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-[#22D3EE]" />
                            <span>Scheduled Shows ({shows.length})</span>
                        </h3>
                    </div>

                    {isLoading ? (
                        <div className="p-8 text-center text-xs text-[#9CA3AF] animate-pulse">
                            Loading scheduled shows...
                        </div>
                    ) : shows.length === 0 ? (
                        <div className="p-12 text-center text-xs text-[#9CA3AF]">
                            No shows scheduled yet. Click "Schedule Show" to create your first showtime.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead>
                                    <tr className="border-b border-[#272B35] bg-[#0C0E12] text-[#9CA3AF] font-medium">
                                        <th className="py-3 px-4">Venue / Screen</th>
                                        <th className="py-3 px-4">Date</th>
                                        <th className="py-3 px-4">Showtime</th>
                                        <th className="py-3 px-4">Status</th>
                                        <th className="py-3 px-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#272B35]">
                                    {shows.map((show) => {
                                        const venue = venues.find(v => v.id === show.venue_id);
                                        const isCancelled = show.status === 'CANCELLED';

                                        const startDateFormatted = new Date(show.start_time).toLocaleDateString([], {
                                            weekday: 'short',
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric'
                                        });
                                        const startTimeFormatted = new Date(show.start_time).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        });
                                        const endTimeFormatted = new Date(show.end_time).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        });

                                        return (
                                            <tr key={show.id} className={`hover:bg-[#171A21]/40 transition-colors ${isCancelled ? 'opacity-60 bg-red-950/10' : ''}`}>
                                                <td className="py-3 px-4 font-semibold text-[#F5F7FA]">
                                                    {venue ? `${venue.name} (${venue.screen_name || 'Main Screen'})` : 'Venue'}
                                                </td>
                                                <td className="py-3 px-4 text-gray-300">{startDateFormatted}</td>
                                                <td className="py-3 px-4 text-[#22D3EE] font-mono">
                                                    {startTimeFormatted} – {endTimeFormatted}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded border ${
                                                        isCancelled
                                                            ? 'bg-red-500/15 text-red-400 border-red-500/30'
                                                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                                    }`}>
                                                        {show.status || 'SCHEDULED'}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-right relative">
                                                    <div className="flex items-center justify-end gap-2">
                                                        {!isCancelled && !isEventArchived && (
                                                            <Button
                                                                variant="secondary"
                                                                size="sm"
                                                                onClick={() => openPricingModal(show)}
                                                                leftIcon={<IndianRupee className="w-3.5 h-3.5 text-[#22D3EE]" />}
                                                            >
                                                                Pricing
                                                            </Button>
                                                        )}

                                                        {/* Actions Dropdown Toggle */}
                                                        <div className="relative">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setActiveShowDropdownId(activeShowDropdownId === show.id ? null : show.id)
                                                                }
                                                                className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-[#171A21] cursor-pointer"
                                                                aria-label="Show actions"
                                                            >
                                                                <MoreVertical className="w-4 h-4" />
                                                            </button>

                                                            {activeShowDropdownId === show.id && (
                                                                <div className="absolute right-0 top-8 w-44 bg-[#171A21] border border-[#272B35] rounded-xl shadow-2xl z-30 py-1.5 divide-y divide-[#272B35]/60 text-xs text-left">
                                                                    {!isCancelled && !isEventArchived && (
                                                                        <div className="py-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setActiveShowDropdownId(null);
                                                                                    openPricingModal(show);
                                                                                }}
                                                                                className="w-full flex items-center gap-2 px-3 py-1.5 text-gray-300 hover:text-white hover:bg-[#222733]"
                                                                            >
                                                                                <IndianRupee className="w-3.5 h-3.5 text-[#22D3EE]" />
                                                                                <span>Configure Pricing</span>
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    {!isCancelled && !isEventArchived && (
                                                                        <div className="py-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setActiveShowDropdownId(null);
                                                                                    setCancelTargetShow(show);
                                                                                }}
                                                                                className="w-full flex items-center gap-2 px-3 py-1.5 text-amber-400 hover:bg-amber-500/10 cursor-pointer"
                                                                            >
                                                                                <Ban className="w-3.5 h-3.5" />
                                                                                <span>Cancel Show</span>
                                                                            </button>

                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setActiveShowDropdownId(null);
                                                                                    setDeleteTargetShow(show);
                                                                                }}
                                                                                className="w-full flex items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-red-500/10 cursor-pointer"
                                                                            >
                                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                                <span>Delete Show</span>
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    {(isCancelled || isEventArchived) && (
                                                                        <div className="py-1 px-3 text-[11px] text-gray-500 italic">
                                                                            {isCancelled ? 'Show is cancelled' : 'Event is archived'}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </main>

            {/* Cancel Show Modal */}
            {cancelTargetShow && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-md w-full p-6 text-left shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 text-amber-400">
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                                <Ban className="w-5 h-5" />
                            </div>
                            <h3 className="text-base font-bold text-white">Cancel this show?</h3>
                        </div>

                        <p className="text-xs text-gray-300 leading-relaxed">
                            This show will be cancelled. Existing customer bookings and transaction history will be safely preserved. Cancellation and refund processing will follow the existing payment workflow.
                        </p>

                        <div className="bg-[#171A21] p-3 rounded-xl border border-[#272B35] text-xs font-mono text-gray-300 space-y-1">
                            <div><strong>Showtime:</strong> {new Date(cancelTargetShow.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</div>
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <Button
                                variant="ghost"
                                onClick={() => setCancelTargetShow(null)}
                                disabled={isCancellingShow}
                            >
                                Keep Show
                            </Button>
                            <Button
                                variant="primary"
                                onClick={handleConfirmCancelShow}
                                isLoading={isCancellingShow}
                                className="bg-amber-500 hover:bg-amber-600 text-black font-bold"
                            >
                                Cancel Show
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Show Modal */}
            {deleteTargetShow && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-md w-full p-6 text-left shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 text-red-400">
                            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <h3 className="text-base font-bold text-white">Delete this show?</h3>
                        </div>

                        <p className="text-xs text-gray-300 leading-relaxed">
                            This show has no bookings or transaction history and can be permanently removed.
                        </p>

                        <div className="bg-[#171A21] p-3 rounded-xl border border-[#272B35] text-xs font-mono text-gray-300">
                            <div><strong>Showtime:</strong> {new Date(deleteTargetShow.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</div>
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <Button
                                variant="ghost"
                                onClick={() => setDeleteTargetShow(null)}
                                disabled={isDeletingShow}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="danger"
                                onClick={handleConfirmDeleteShow}
                                isLoading={isDeletingShow}
                            >
                                Delete Show
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Create Show Modal */}
            {showModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-md w-full p-6 text-left shadow-2xl space-y-4">
                        <h3 className="text-lg font-bold text-[#F5F7FA]">Schedule New Show</h3>
                        
                        {createShowError && <Alert variant="error" message={createShowError} />}

                        <form onSubmit={handleCreateShow} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-400 mb-1">Select Venue</label>
                                <select
                                    value={venueId}
                                    onChange={(e) => setVenueId(e.target.value)}
                                    className="w-full bg-[#171A21] border border-[#272B35] rounded-lg px-3 py-2 text-xs text-white"
                                    required
                                >
                                    {venues.map((v) => (
                                        <option key={v.id} value={v.id}>
                                            {v.name} ({v.screen_name || 'Screen 1'})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-400 mb-1">Show Date</label>
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="w-full bg-[#171A21] border border-[#272B35] rounded-lg px-3 py-2 text-xs text-white"
                                    required
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-400 mb-1">Start Time</label>
                                    <input
                                        type="time"
                                        value={startTime}
                                        onChange={(e) => setStartTime(e.target.value)}
                                        className="w-full bg-[#171A21] border border-[#272B35] rounded-lg px-3 py-2 text-xs text-white"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-400 mb-1">End Time</label>
                                    <input
                                        type="time"
                                        value={endTime}
                                        onChange={(e) => setEndTime(e.target.value)}
                                        className="w-full bg-[#171A21] border border-[#272B35] rounded-lg px-3 py-2 text-xs text-white"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setShowModalOpen(false)}
                                    disabled={isCreatingShow}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={isCreatingShow}
                                >
                                    Create Show
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Pricing Modal */}
            {selectedShowForPricing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-2xl w-full p-6 text-left shadow-2xl space-y-6 my-8">
                        <div>
                            <h3 className="text-lg font-bold text-[#F5F7FA] flex items-center gap-2">
                                <IndianRupee className="w-5 h-5 text-[#22D3EE]" />
                                <span>Show Pricing & Row Configuration</span>
                            </h3>
                            <p className="text-xs text-gray-400 mt-1">
                                Configure category base pricing and fine-tune individual row prices.
                            </p>
                        </div>

                        {pricingError && <Alert variant="error" message={pricingError} />}

                        <form onSubmit={handleSavePricing} className="space-y-6">
                            {/* Category Base Pricing */}
                            <div className="bg-[#171A21] border border-[#272B35] rounded-xl p-4 space-y-3">
                                <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                                    <Tag className="w-3.5 h-3.5 text-[#7C5CFF]" />
                                    <span>Category Base Pricing</span>
                                </h4>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {pricingCategories.map((cat, idx) => (
                                        <div key={cat.id} className="bg-[#111318] border border-[#272B35] p-3 rounded-lg">
                                            <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                                                {cat.name} Tier
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-xs text-gray-500">₹</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={cat.priceRupees}
                                                    onChange={(e) => {
                                                        const next = [...pricingCategories];
                                                        next[idx].priceRupees = e.target.value;
                                                        setPricingCategories(next);
                                                    }}
                                                    className="w-full bg-[#171A21] border border-[#272B35] rounded px-2 py-1 text-xs text-white font-mono"
                                                    required
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Row-Level Pricing & Bulk Helpers */}
                            {rowPricingList.length > 0 && (
                                <div className="bg-[#171A21] border border-[#272B35] rounded-xl p-4 space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                                            <Layers className="w-3.5 h-3.5 text-[#22D3EE]" />
                                            <span>Row-Level Pricing Grid ({rowPricingList.length} Rows)</span>
                                        </h4>

                                        <div className="flex items-center gap-2 flex-wrap">
                                            <button
                                                type="button"
                                                onClick={applyCategoryDefaultsToRows}
                                                className="text-[11px] font-medium text-gray-400 hover:text-white bg-[#111318] px-2.5 py-1 rounded border border-[#272B35] flex items-center gap-1"
                                            >
                                                <RotateCcw className="w-3 h-3" />
                                                <span>Apply Category Defaults</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={applySmartSuggestedPricing}
                                                className="text-[11px] font-medium text-[#22D3EE] hover:bg-[#22D3EE]/10 bg-[#111318] px-2.5 py-1 rounded border border-[#22D3EE]/30 flex items-center gap-1"
                                            >
                                                <Wand2 className="w-3 h-3" />
                                                <span>Suggested Pricing</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Bulk action toolbar */}
                                    <div className="flex items-center gap-2 p-2 bg-[#111318] border border-[#272B35] rounded-lg text-xs flex-wrap">
                                        <button
                                            type="button"
                                            onClick={toggleSelectAllRows}
                                            className="text-gray-300 hover:text-white flex items-center gap-1 font-medium px-2 py-1"
                                        >
                                            {selectedRows.size === rowPricingList.length ? (
                                                <CheckSquare className="w-3.5 h-3.5 text-[#22D3EE]" />
                                            ) : (
                                                <Square className="w-3.5 h-3.5 text-gray-500" />
                                            )}
                                            <span>{selectedRows.size > 0 ? `${selectedRows.size} Selected` : 'Select All'}</span>
                                        </button>

                                        <span className="text-gray-600">|</span>

                                        <div className="flex items-center gap-1.5">
                                            <span className="text-gray-400">Set Price: ₹</span>
                                            <input
                                                type="number"
                                                min="0"
                                                placeholder="Price"
                                                value={bulkPriceInput}
                                                onChange={(e) => setBulkPriceInput(e.target.value)}
                                                className="w-20 bg-[#171A21] border border-[#272B35] rounded px-2 py-1 text-xs text-white"
                                            />
                                            <button
                                                type="button"
                                                onClick={applyBulkPrice}
                                                disabled={selectedRows.size === 0}
                                                className="px-2.5 py-1 bg-[#22D3EE] hover:bg-[#1fb8cf] disabled:opacity-40 text-black font-semibold rounded text-xs"
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>

                                    {/* Rows Table */}
                                    <div className="max-h-60 overflow-y-auto border border-[#272B35] rounded-lg">
                                        <table className="w-full text-left text-xs">
                                            <thead className="sticky top-0 bg-[#0C0E12] border-b border-[#272B35] text-gray-400">
                                                <tr>
                                                    <th className="p-2 w-10 text-center"></th>
                                                    <th className="p-2">Row</th>
                                                    <th className="p-2">Category</th>
                                                    <th className="p-2">Seats</th>
                                                    <th className="p-2">Price (₹)</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[#272B35] bg-[#111318]">
                                                {rowPricingList.map((row, idx) => (
                                                    <tr key={row.row_label} className="hover:bg-[#171A21]/60">
                                                        <td className="p-2 text-center">
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedRows.has(row.row_label)}
                                                                onChange={() => toggleRowSelect(row.row_label)}
                                                                className="rounded bg-[#171A21] border-[#272B35] text-[#22D3EE] focus:ring-0 cursor-pointer"
                                                            />
                                                        </td>
                                                        <td className="p-2 font-bold text-white font-mono">{row.row_label}</td>
                                                        <td className="p-2 text-gray-400">{row.category_name}</td>
                                                        <td className="p-2 text-gray-500">{row.seat_count} seats</td>
                                                        <td className="p-2">
                                                            <div className="flex items-center gap-1">
                                                                <span className="text-gray-500">₹</span>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    value={row.priceRupees}
                                                                    onChange={(e) => {
                                                                        const next = [...rowPricingList];
                                                                        next[idx].priceRupees = e.target.value;
                                                                        setRowPricingList(next);
                                                                    }}
                                                                    className="w-24 bg-[#171A21] border border-[#272B35] rounded px-2 py-1 text-xs text-white font-mono"
                                                                    required
                                                                />
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end gap-3 pt-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setSelectedShowForPricing(null)}
                                    disabled={isSavingPricing}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={isSavingPricing}
                                >
                                    Save Pricing
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
