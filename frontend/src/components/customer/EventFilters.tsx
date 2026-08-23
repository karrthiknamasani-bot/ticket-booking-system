import React from 'react';
import { EventType } from '../../types/customer';
import { Clapperboard, Music, Layers } from 'lucide-react';

interface EventFiltersProps {
    selectedType?: EventType;
    onTypeChange: (type?: EventType) => void;
    totalCount: number;
}

export const EventFilters: React.FC<EventFiltersProps> = ({
    selectedType,
    onTypeChange,
    totalCount,
}) => {
    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            {/* Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                <button
                    onClick={() => onTypeChange(undefined)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer select-none ${
                        !selectedType
                            ? 'bg-[#7C5CFF] text-white shadow-lg shadow-[#7C5CFF]/20'
                            : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] border border-[#272B35] hover:border-[#373C4A]'
                    }`}
                >
                    <Layers className="w-3.5 h-3.5" />
                    <span>All Events</span>
                </button>

                <button
                    onClick={() => onTypeChange('MOVIE')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer select-none ${
                        selectedType === 'MOVIE'
                            ? 'bg-[#7C5CFF] text-white shadow-lg shadow-[#7C5CFF]/20'
                            : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] border border-[#272B35] hover:border-[#373C4A]'
                    }`}
                >
                    <Clapperboard className="w-3.5 h-3.5" />
                    <span>Movies</span>
                </button>

                <button
                    onClick={() => onTypeChange('CONCERT')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer select-none ${
                        selectedType === 'CONCERT'
                            ? 'bg-[#22D3EE] text-black shadow-lg shadow-[#22D3EE]/20'
                            : 'bg-[#111318] text-[#9CA3AF] hover:text-[#F5F7FA] border border-[#272B35] hover:border-[#373C4A]'
                    }`}
                >
                    <Music className="w-3.5 h-3.5" />
                    <span>Concerts</span>
                </button>
            </div>

            {/* Results Count */}
            <div className="text-xs text-[#9CA3AF] font-medium text-left sm:text-right">
                Showing <strong className="text-[#F5F7FA] font-bold">{totalCount}</strong> {totalCount === 1 ? 'event' : 'events'}
            </div>
        </div>
    );
};
