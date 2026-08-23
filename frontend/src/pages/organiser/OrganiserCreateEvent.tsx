import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { OrganiserNavbar } from '../../components/organiser/OrganiserNavbar';
import { PosterUpload } from '../../components/organiser/PosterUpload';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { organiserApi } from '../../api/organiser';
import { OrganiserVenue, EventType } from '../../types/organiser';
import { Film, Music, ArrowRight } from 'lucide-react';

export const OrganiserCreateEvent: React.FC = () => {
    const navigate = useNavigate();

    const [title, setTitle] = useState('');
    const [type, setType] = useState<EventType>('MOVIE');
    const [description, setDescription] = useState('');
    const [selectedVenueId, setSelectedVenueId] = useState<string>('');
    const [posterFile, setPosterFile] = useState<File | null>(null);

    const [venues, setVenues] = useState<OrganiserVenue[]>([]);
    const [isLoadingVenues, setIsLoadingVenues] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        const fetchVenues = async () => {
            setIsLoadingVenues(true);
            try {
                const data = await organiserApi.getVenues();
                setVenues(data);
                if (data.length > 0) {
                    setSelectedVenueId(data[0].id);
                }
            } catch (err: any) {
                console.error('Failed to load venues', err);
            } finally {
                setIsLoadingVenues(false);
            }
        };
        fetchVenues();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        if (!title.trim()) {
            setErrorMessage('Event title is required.');
            return;
        }

        setIsSubmitting(true);
        try {
            // 1. Create Event Draft
            const created = await organiserApi.createEvent({
                title: title.trim(),
                type,
                description: description.trim() || undefined
            });

            // 2. If poster file was picked, upload it
            if (posterFile) {
                try {
                    await organiserApi.uploadPoster(created.id, posterFile);
                } catch (uploadErr: any) {
                    console.error('Poster upload warning:', uploadErr);
                }
            }

            // 3. Navigate to Manage Shows for this event
            navigate(`/organiser/events/${created.id}/shows`);
        } catch (err: any) {
            setErrorMessage(err.message || 'Failed to create event.');
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col font-sans selection:bg-[#22D3EE]/30">
            <OrganiserNavbar />

            <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
                <div className="pb-6 border-b border-[#272B35]">
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                        Create New Production
                    </h1>
                    <p className="text-xs sm:text-sm text-[#9CA3AF] mt-1">
                        Step 1 of 2: Set event details and poster. You will schedule shows and pricing next.
                    </p>
                </div>

                {errorMessage && (
                    <div className="mt-6">
                        <Alert variant="error" title="Error" message={errorMessage} onClose={() => setErrorMessage(null)} />
                    </div>
                )}

                <form onSubmit={handleSubmit} className="mt-8 space-y-6">
                    {/* Event Type selector */}
                    <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                            Event Type
                        </label>
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => setType('MOVIE')}
                                className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                                    type === 'MOVIE'
                                        ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white shadow-lg shadow-[#22D3EE]/10'
                                        : 'border-[#272B35] bg-[#111318] text-[#9CA3AF] hover:bg-[#171A21]'
                                }`}
                            >
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                    type === 'MOVIE' ? 'bg-[#22D3EE] text-black' : 'bg-[#171A21] text-[#9CA3AF]'
                                }`}>
                                    <Film className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold">Movie Experience</div>
                                    <div className="text-xs text-[#9CA3AF]">Cinematic theatrical screening</div>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setType('CONCERT')}
                                className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                                    type === 'CONCERT'
                                        ? 'border-[#7C5CFF] bg-[#7C5CFF]/10 text-white shadow-lg shadow-[#7C5CFF]/10'
                                        : 'border-[#272B35] bg-[#111318] text-[#9CA3AF] hover:bg-[#171A21]'
                                }`}
                            >
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                    type === 'CONCERT' ? 'bg-[#7C5CFF] text-white' : 'bg-[#171A21] text-[#9CA3AF]'
                                }`}>
                                    <Music className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="text-sm font-bold">Live Concert</div>
                                    <div className="text-xs text-[#9CA3AF]">Music, stadium or arena show</div>
                                </div>
                            </button>
                        </div>
                    </div>

                    {/* Title */}
                    <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                            Event / Movie Title *
                        </label>
                        <input
                            type="text"
                            required
                            placeholder="e.g. Oppenheimer: 70mm IMAX or Coldplay: World Tour"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full px-4 py-3 bg-[#111318] border border-[#272B35] rounded-xl text-white placeholder-[#6B7280] text-sm focus:outline-none focus:border-[#22D3EE] transition-colors"
                        />
                    </div>

                    {/* Description */}
                    <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                            Description
                        </label>
                        <textarea
                            rows={4}
                            placeholder="Provide a synopsis or production details for customer discovery..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full px-4 py-3 bg-[#111318] border border-[#272B35] rounded-xl text-white placeholder-[#6B7280] text-sm focus:outline-none focus:border-[#22D3EE] transition-colors resize-none"
                        />
                    </div>

                    {/* Poster Upload Component */}
                    <PosterUpload
                        onFileSelected={(file) => setPosterFile(file)}
                        disabled={isSubmitting}
                    />

                    {/* Admin Venue Selection preview */}
                    <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                            Primary Venue
                        </label>
                        {isLoadingVenues ? (
                            <div className="h-12 bg-[#111318] border border-[#272B35] rounded-xl animate-pulse" />
                        ) : (
                            <select
                                value={selectedVenueId}
                                onChange={(e) => setSelectedVenueId(e.target.value)}
                                className="w-full px-4 py-3 bg-[#111318] border border-[#272B35] rounded-xl text-white text-sm focus:outline-none focus:border-[#22D3EE] transition-colors"
                            >
                                {venues.map((v) => (
                                    <option key={v.id} value={v.id} className="bg-[#111318] text-white">
                                        {v.name} ({v.total_capacity} seats · {v.categories?.map((c) => c.name).join(', ')})
                                    </option>
                                ))}
                            </select>
                        )}
                        <p className="text-[11px] text-[#6B7280]">
                            Admin-managed venue layout. You can schedule specific shows and category pricing in the next step.
                        </p>
                    </div>

                    {/* Actions */}
                    <div className="pt-6 border-t border-[#272B35] flex items-center justify-end gap-4">
                        <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            disabled={isSubmitting}
                            onClick={() => navigate('/organiser/events')}
                        >
                            Cancel
                        </Button>

                        <Button
                            type="submit"
                            variant="primary"
                            size="md"
                            isLoading={isSubmitting}
                            rightIcon={<ArrowRight className="w-4 h-4" />}
                        >
                            {isSubmitting ? 'Creating...' : 'Continue to Shows & Pricing'}
                        </Button>
                    </div>
                </form>
            </main>
        </div>
    );
};
