import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { Button } from '../components/ui/Button';
import { ArrowLeft, Ticket, Sparkles } from 'lucide-react';

export const SeatSelectionPlaceholder: React.FC = () => {
    const { showId } = useParams<{ showId: string }>();

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mb-6 shadow-xl">
                    <Ticket className="w-8 h-8 text-[#7C5CFF]" />
                </div>

                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171A21] border border-[#272B35] text-xs font-medium text-emerald-400 mb-4">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Task F3 Complete: Show Details & Pricing Matrix Locked</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F5F7FA] mb-3">
                    Interactive Seat Selection Gateway
                </h1>

                <p className="text-sm text-[#9CA3AF] max-w-md mx-auto mb-8 leading-relaxed">
                    You have entered the seat reservation flow for Show <code className="text-[#7C5CFF] font-mono text-xs">{showId}</code>. Interactive seat click handlers, live WebSocket concurrency updates, and 10-minute hold timers will unlock in <strong>Task F4</strong>.
                </p>

                <div className="w-full bg-[#111318] border border-[#272B35] rounded-xl p-5 text-left text-xs space-y-2 mb-8 max-w-md">
                    <div className="font-semibold text-[#F5F7FA] mb-1">State Check:</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Show ID:</strong> {showId}</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Upcoming Feature:</strong> Interactive Seat Selection & Hold Timer (Task F4)</div>
                </div>

                <Link to={`/shows/${showId}`}>
                    <Button variant="secondary" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                        Back to Show Details
                    </Button>
                </Link>
            </main>
        </div>
    );
};
