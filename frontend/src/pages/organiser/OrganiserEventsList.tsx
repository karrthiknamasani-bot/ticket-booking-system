import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { OrganiserNavbar } from '../../components/organiser/OrganiserNavbar';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { organiserApi } from '../../api/organiser';
import { OrganiserEvent } from '../../types/organiser';
import { getAssetUrl } from '../../utils/assets';
import {
    PlusCircle,
    Clapperboard,
    Music,
    MoreVertical,
    Edit3,
    Calendar,
    Archive,
    Trash2,
    Search,
    AlertTriangle,
    Eye
} from 'lucide-react';

export const OrganiserEventsList: React.FC = () => {
    const navigate = useNavigate();

    const [events, setEvents] = useState<OrganiserEvent[]>([]);
    const [filterTab, setFilterTab] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED'>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Active dropdown ID
    const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);
    const dropdownRef = useRef<HTMLDivElement | null>(null);

    // Modal state for Archive
    const [archiveTargetEvent, setArchiveTargetEvent] = useState<OrganiserEvent | null>(null);
    const [isArchiving, setIsArchiving] = useState(false);

    // Modal state for Delete
    const [deleteTargetEvent, setDeleteTargetEvent] = useState<OrganiserEvent | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const loadEvents = useCallback(async () => {
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const data = await organiserApi.getEvents(filterTab);
            setEvents(data);
        } catch (err: any) {
            setErrorMessage(err.message || 'Failed to load productions.');
        } finally {
            setIsLoading(false);
        }
    }, [filterTab]);

    useEffect(() => {
        loadEvents();
    }, [loadEvents]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setActiveDropdownId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleConfirmArchive = async () => {
        if (!archiveTargetEvent) return;
        setIsArchiving(true);
        setActionMessage(null);
        try {
            await organiserApi.archiveEvent(archiveTargetEvent.id);
            setActionMessage({ type: 'success', text: `"${archiveTargetEvent.title}" has been archived successfully.` });
            setArchiveTargetEvent(null);
            loadEvents();
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Failed to archive event.' });
        } finally {
            setIsArchiving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTargetEvent) return;
        setIsDeleting(true);
        setActionMessage(null);
        try {
            await organiserApi.deleteEvent(deleteTargetEvent.id);
            setActionMessage({ type: 'success', text: `"${deleteTargetEvent.title}" was permanently deleted.` });
            setDeleteTargetEvent(null);
            loadEvents();
        } catch (err: any) {
            setActionMessage({ type: 'error', text: err.message || 'Failed to delete event.' });
        } finally {
            setIsDeleting(false);
        }
    };

    const filteredEvents = events.filter((e) => {
        const matchesSearch = e.title.toLowerCase().includes(searchQuery.toLowerCase());
        if (!matchesSearch) return false;
        if (filterTab === 'ACTIVE') return e.status === 'PUBLISHED' || e.status === 'DRAFT';
        if (filterTab === 'DRAFT') return e.status === 'DRAFT';
        if (filterTab === 'ARCHIVED') return e.status === 'ARCHIVED';
        return true;
    });

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <OrganiserNavbar />

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-left">
                        <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">Productions & Events</h1>
                        <p className="text-xs text-[#9CA3AF] mt-1">
                            Manage all active, scheduled, and historical entertainment titles.
                        </p>
                    </div>

                    <Link to="/organiser/events/new">
                        <Button
                            variant="primary"
                            leftIcon={<PlusCircle className="w-4 h-4" />}
                        >
                            Create Production
                        </Button>
                    </Link>
                </div>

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

                {/* Filter and Search Bar */}
                <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#111318] p-3 rounded-2xl border border-[#272B35]">
                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <button
                            type="button"
                            onClick={() => setFilterTab('ALL')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                filterTab === 'ALL'
                                    ? 'bg-[#7C5CFF] text-white'
                                    : 'text-gray-400 hover:text-white hover:bg-[#171A21]'
                            }`}
                        >
                            All Events
                        </button>
                        <button
                            type="button"
                            onClick={() => setFilterTab('ACTIVE')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                filterTab === 'ACTIVE'
                                    ? 'bg-[#7C5CFF] text-white'
                                    : 'text-gray-400 hover:text-white hover:bg-[#171A21]'
                            }`}
                        >
                            Active
                        </button>
                        <button
                            type="button"
                            onClick={() => setFilterTab('DRAFT')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                filterTab === 'DRAFT'
                                    ? 'bg-[#7C5CFF] text-white'
                                    : 'text-gray-400 hover:text-white hover:bg-[#171A21]'
                            }`}
                        >
                            Drafts
                        </button>
                        <button
                            type="button"
                            onClick={() => setFilterTab('ARCHIVED')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                filterTab === 'ARCHIVED'
                                    ? 'bg-[#7C5CFF] text-white'
                                    : 'text-gray-400 hover:text-white hover:bg-[#171A21]'
                            }`}
                        >
                            Archived / History
                        </button>
                    </div>

                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-gray-500" />
                        <input
                            type="text"
                            placeholder="Search productions..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-[#171A21] border border-[#272B35] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#7C5CFF]"
                        />
                    </div>
                </div>

                {/* Events Grid / List */}
                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-64 bg-[#111318] border border-[#272B35] rounded-2xl animate-pulse" />
                        ))}
                    </div>
                ) : filteredEvents.length === 0 ? (
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-12 text-center space-y-3">
                        <Clapperboard className="w-10 h-10 text-gray-500 mx-auto" />
                        <h3 className="text-sm font-semibold text-white">No productions found</h3>
                        <p className="text-xs text-gray-400 max-w-sm mx-auto">
                            {searchQuery ? 'No events matched your search query.' : 'Click "Create Production" to begin setting up your event.'}
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" ref={dropdownRef}>
                        {filteredEvents.map((event) => {
                            const isArchived = event.status === 'ARCHIVED';
                            const hasBookings = (event.booking_count || 0) > 0;
                            const isDraft = event.status === 'DRAFT';
                            const isDeletable = !hasBookings && isDraft && (event.show_count || 0) === 0;

                            const formatRupees = (minor: number) =>
                                new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(minor / 100);

                            return (
                                <div
                                    key={event.id}
                                    className={`bg-[#111318] border rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all text-left relative ${
                                        isArchived ? 'border-[#272B35]/60 opacity-80' : 'border-[#272B35] hover:border-[#373C4A]'
                                    }`}
                                >
                                    <div>
                                        {/* Card Top: Poster + Title + Actions Button */}
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3 flex-1 min-w-0">
                                                {event.poster_url ? (
                                                    <img
                                                        src={getAssetUrl(event.poster_url)}
                                                        alt={event.title}
                                                        className="w-14 h-20 object-cover rounded-lg border border-[#272B35] shrink-0"
                                                    />
                                                ) : (
                                                    <div className="w-14 h-20 bg-[#171A21] border border-[#272B35] rounded-lg flex items-center justify-center shrink-0">
                                                        {event.type === 'MOVIE' ? (
                                                            <Clapperboard className="w-5 h-5 text-gray-500" />
                                                        ) : (
                                                            <Music className="w-5 h-5 text-gray-500" />
                                                        )}
                                                    </div>
                                                )}

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                                        <span className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                                                            event.type === 'MOVIE'
                                                                ? 'bg-[#7C5CFF]/15 text-[#7C5CFF] border-[#7C5CFF]/30'
                                                                : 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30'
                                                        }`}>
                                                            {event.type}
                                                        </span>

                                                        <span className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                                                            event.status === 'PUBLISHED'
                                                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                                                : event.status === 'ARCHIVED'
                                                                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                                                : 'bg-gray-500/15 text-gray-400 border-gray-500/30'
                                                        }`}>
                                                            {event.status}
                                                        </span>
                                                    </div>

                                                    <h3 className="text-sm font-bold text-white truncate">{event.title}</h3>
                                                    <p className="text-[11px] text-gray-400 line-clamp-2 mt-1">
                                                        {event.description || 'No description provided.'}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Dropdown Toggle */}
                                            <div className="relative shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setActiveDropdownId(activeDropdownId === event.id ? null : event.id)
                                                    }
                                                    className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-[#171A21] cursor-pointer"
                                                    aria-label="Actions menu"
                                                >
                                                    <MoreVertical className="w-4 h-4" />
                                                </button>

                                                {/* Dropdown Menu */}
                                                {activeDropdownId === event.id && (
                                                    <div className="absolute right-0 top-7 w-48 bg-[#171A21] border border-[#272B35] rounded-xl shadow-2xl z-30 py-1.5 divide-y divide-[#272B35]/60 text-xs">
                                                        <div className="py-1">
                                                            <Link
                                                                to={`/organiser/events/${event.id}`}
                                                                className="flex items-center gap-2 px-3 py-2 text-gray-300 hover:text-white hover:bg-[#222733]"
                                                                onClick={() => setActiveDropdownId(null)}
                                                            >
                                                                {isArchived ? <Eye className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                                                                <span>{isArchived ? 'View Details' : 'Edit Event'}</span>
                                                            </Link>
                                                            <Link
                                                                to={`/organiser/events/${event.id}/shows`}
                                                                className="flex items-center gap-2 px-3 py-2 text-gray-300 hover:text-white hover:bg-[#222733]"
                                                                onClick={() => setActiveDropdownId(null)}
                                                            >
                                                                <Calendar className="w-3.5 h-3.5 text-[#22D3EE]" />
                                                                <span>{isArchived ? 'Show History' : 'Manage Shows'}</span>
                                                            </Link>
                                                        </div>

                                                        <div className="py-1">
                                                            {!isArchived && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setActiveDropdownId(null);
                                                                        setArchiveTargetEvent(event);
                                                                    }}
                                                                    className="w-full text-left flex items-center gap-2 px-3 py-2 text-amber-400 hover:bg-amber-500/10 cursor-pointer"
                                                                >
                                                                    <Archive className="w-3.5 h-3.5" />
                                                                    <span>Archive Event</span>
                                                                </button>
                                                            )}

                                                            {isDeletable && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setActiveDropdownId(null);
                                                                        setDeleteTargetEvent(event);
                                                                    }}
                                                                    className="w-full text-left flex items-center gap-2 px-3 py-2 text-red-400 hover:bg-red-500/10 cursor-pointer"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                    <span>Delete Event</span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Card Stats */}
                                        <div className="mt-4 pt-3 border-t border-[#272B35]/60 grid grid-cols-3 gap-2 text-center text-xs">
                                            <div className="bg-[#171A21] p-2 rounded-lg">
                                                <div className="text-[10px] text-gray-400">Shows</div>
                                                <div className="font-bold text-white font-mono mt-0.5">{event.show_count || 0}</div>
                                            </div>
                                            <div className="bg-[#171A21] p-2 rounded-lg">
                                                <div className="text-[10px] text-gray-400">Bookings</div>
                                                <div className="font-bold text-[#22D3EE] font-mono mt-0.5">{event.booking_count || 0}</div>
                                            </div>
                                            <div className="bg-[#171A21] p-2 rounded-lg">
                                                <div className="text-[10px] text-gray-400">Revenue</div>
                                                <div className="font-bold text-emerald-400 font-mono mt-0.5">{formatRupees(event.revenue_minor || 0)}</div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Bottom CTA */}
                                    <div className="mt-4 pt-2">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            className="w-full justify-center"
                                            onClick={() => navigate(`/organiser/events/${event.id}/shows`)}
                                            leftIcon={<Calendar className="w-3.5 h-3.5 text-[#22D3EE]" />}
                                        >
                                            {isArchived ? 'View Showtimes' : 'Manage Showtimes'}
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Archive Confirmation Modal */}
            {archiveTargetEvent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-md w-full p-6 text-left shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 text-amber-400">
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                                <Archive className="w-5 h-5" />
                            </div>
                            <h3 className="text-base font-bold text-white">Archive this event?</h3>
                        </div>

                        <p className="text-xs text-gray-300 leading-relaxed">
                            This event will be removed from active operations and customer discovery, while all historical bookings, show details, and transaction records will remain safely preserved.
                        </p>

                        <div className="bg-[#171A21] p-3 rounded-xl border border-[#272B35] text-xs font-mono text-gray-300">
                            <strong>Title:</strong> {archiveTargetEvent.title}
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <Button
                                variant="ghost"
                                onClick={() => setArchiveTargetEvent(null)}
                                disabled={isArchiving}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="primary"
                                onClick={handleConfirmArchive}
                                isLoading={isArchiving}
                                className="bg-amber-500 hover:bg-amber-600 text-black font-bold"
                            >
                                Archive Event
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {deleteTargetEvent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-[#111318] border border-[#272B35] rounded-2xl max-w-md w-full p-6 text-left shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 text-red-400">
                            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <h3 className="text-base font-bold text-white">Delete this event?</h3>
                        </div>

                        <p className="text-xs text-gray-300 leading-relaxed">
                            This event has no bookings or transaction history and can be permanently removed. This action cannot be undone.
                        </p>

                        <div className="bg-[#171A21] p-3 rounded-xl border border-[#272B35] text-xs font-mono text-gray-300">
                            <strong>Title:</strong> {deleteTargetEvent.title}
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <Button
                                variant="ghost"
                                onClick={() => setDeleteTargetEvent(null)}
                                disabled={isDeleting}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="danger"
                                onClick={handleConfirmDelete}
                                isLoading={isDeleting}
                            >
                                Delete Event
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
