import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { Hero } from '../components/customer/Hero';
import { EventFilters } from '../components/customer/EventFilters';
import { EventGrid } from '../components/customer/EventGrid';
import { customerApi } from '../api/customer';
import { Event, EventType } from '../types/customer';

export const CustomerHome: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const typeParam = searchParams.get('type') as EventType | null;
    const initialType = (typeParam === 'MOVIE' || typeParam === 'CONCERT') ? typeParam : undefined;

    const [selectedType, setSelectedType] = useState<EventType | undefined>(initialType);
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [events, setEvents] = useState<Event[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Sync state with URL params
    useEffect(() => {
        const currentType = searchParams.get('type') as EventType | null;
        setSelectedType((currentType === 'MOVIE' || currentType === 'CONCERT') ? currentType : undefined);
    }, [searchParams]);

    // Debounce search query
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 300);
        return () => clearTimeout(handler);
    }, [searchQuery]);

    const fetchEvents = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await customerApi.getEvents({
                type: selectedType,
                search: debouncedSearch.trim() || undefined,
            });
            setEvents(data);
        } catch (err: any) {
            setError(err.message || 'Failed to retrieve events');
        } finally {
            setIsLoading(false);
        }
    }, [selectedType, debouncedSearch]);

    useEffect(() => {
        fetchEvents();
    }, [fetchEvents]);

    const handleTypeChange = (newType?: EventType) => {
        setSelectedType(newType);
        if (newType) {
            setSearchParams({ type: newType });
        } else {
            setSearchParams({});
        }
    };

    const handleResetFilters = () => {
        setSelectedType(undefined);
        setSearchQuery('');
        setDebouncedSearch('');
        setSearchParams({});
    };

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <Hero
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onClearSearch={() => setSearchQuery('')}
            />

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
                <EventFilters
                    selectedType={selectedType}
                    onTypeChange={handleTypeChange}
                    totalCount={events.length}
                />

                <EventGrid
                    events={events}
                    isLoading={isLoading}
                    error={error}
                    onRetry={fetchEvents}
                    onResetFilters={handleResetFilters}
                />
            </main>
        </div>
    );
};
