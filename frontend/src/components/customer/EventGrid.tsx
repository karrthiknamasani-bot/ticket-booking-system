import React from 'react';
import { Event } from '../../types/customer';
import { EventCard } from './EventCard';
import { SkeletonCard } from './SkeletonCard';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';

interface EventGridProps {
    events: Event[];
    isLoading: boolean;
    error: string | null;
    onRetry: () => void;
    onResetFilters: () => void;
}

export const EventGrid: React.FC<EventGridProps> = ({
    events,
    isLoading,
    error,
    onRetry,
    onResetFilters,
}) => {
    if (isLoading) {
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" data-testid="event-grid-loading">
                {Array.from({ length: 8 }).map((_, i) => (
                    <SkeletonCard key={i} />
                ))}
            </div>
        );
    }

    if (error) {
        return <ErrorState message={error} onRetry={onRetry} />;
    }

    if (events.length === 0) {
        return <EmptyState onReset={onResetFilters} />;
    }

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" data-testid="event-grid">
            {events.map((event) => (
                <EventCard key={event.id} event={event} />
            ))}
        </div>
    );
};
