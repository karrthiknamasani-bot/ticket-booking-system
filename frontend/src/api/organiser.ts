import { api } from './client';
import {
    OrganiserDashboardMetrics,
    OrganiserEvent,
    CreateEventPayload,
    UpdateEventPayload,
    OrganiserVenue,
    OrganiserShow,
    CreateShowPayload,
    UpdateShowPayload,
    ShowPricingItem,
    ShowPricingResponse,
    EventFullSummary
} from '../types/organiser';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

export const organiserApi = {
    // Dashboard metrics
    getDashboardMetrics: (): Promise<OrganiserDashboardMetrics> => {
        return api.get<OrganiserDashboardMetrics>('/organiser/dashboard/metrics');
    },

    // Events management
    getEvents: (status?: string): Promise<OrganiserEvent[]> => {
        return api.get<OrganiserEvent[]>(`/organiser/events${status ? `?status=${status}` : ''}`);
    },

    getEvent: (eventId: string): Promise<OrganiserEvent> => {
        return api.get<OrganiserEvent>(`/organiser/events/${eventId}`);
    },

    createEvent: (data: CreateEventPayload): Promise<OrganiserEvent> => {
        return api.post<OrganiserEvent>('/organiser/events', data);
    },

    updateEvent: (eventId: string, data: UpdateEventPayload): Promise<OrganiserEvent> => {
        return api.patch<OrganiserEvent>(`/organiser/events/${eventId}`, data);
    },

    archiveEvent: (eventId: string): Promise<{ message: string; event: OrganiserEvent }> => {
        return api.patch<{ message: string; event: OrganiserEvent }>(`/organiser/events/${eventId}/archive`, {});
    },

    deleteEvent: (eventId: string): Promise<{ message: string }> => {
        return api.delete<{ message: string }>(`/organiser/events/${eventId}`);
    },

    uploadPoster: async (eventId: string, file: File): Promise<{ message: string; poster_url: string; event: OrganiserEvent }> => {
        const formData = new FormData();
        formData.append('poster', file);

        const token = localStorage.getItem('cineticket_token');
        const response = await fetch(`${API_BASE_URL}/organiser/events/${eventId}/poster`, {
            method: 'POST',
            headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {})
            },
            body: formData
        });

        if (!response.ok) {
            const errJson = await response.json().catch(() => ({}));
            const err: any = new Error(errJson.error || 'Failed to upload poster image');
            err.status = response.status;
            throw err;
        }

        return response.json();
    },

    publishEvent: (eventId: string): Promise<{ message: string; event: OrganiserEvent }> => {
        return api.post<{ message: string; event: OrganiserEvent }>(`/organiser/events/${eventId}/publish`);
    },

    // Venues
    getVenues: (): Promise<OrganiserVenue[]> => {
        return api.get<OrganiserVenue[]>('/organiser/venues');
    },

    getVenue: (venueId: string): Promise<OrganiserVenue> => {
        return api.get<OrganiserVenue>(`/organiser/venues/${venueId}`);
    },

    // Shows
    getShows: (eventId: string): Promise<OrganiserShow[]> => {
        return api.get<OrganiserShow[]>(`/organiser/events/${eventId}/shows`);
    },

    getShow: (eventId: string, showId: string): Promise<OrganiserShow> => {
        return api.get<OrganiserShow>(`/organiser/events/${eventId}/shows/${showId}`);
    },

    createShow: (eventId: string, data: CreateShowPayload): Promise<OrganiserShow> => {
        return api.post<OrganiserShow>(`/organiser/events/${eventId}/shows`, data);
    },

    updateShow: (eventId: string, showId: string, data: UpdateShowPayload): Promise<OrganiserShow> => {
        return api.patch<OrganiserShow>(`/organiser/events/${eventId}/shows/${showId}`, data);
    },

    deleteShow: (eventId: string, showId: string): Promise<{ message: string }> => {
        return api.delete<{ message: string }>(`/organiser/events/${eventId}/shows/${showId}`);
    },

    cancelShow: (eventId: string, showId: string): Promise<{ message: string; show: OrganiserShow; affected_bookings_count: number }> => {
        return api.post<{ message: string; show: OrganiserShow; affected_bookings_count: number }>(`/organiser/events/${eventId}/shows/${showId}/cancel`, {});
    },

    // Pricing
    getShowPricing: (eventId: string, showId: string): Promise<ShowPricingResponse[]> => {
        return api.get<ShowPricingResponse[]>(`/organiser/events/${eventId}/shows/${showId}/pricing`);
    },

    getShowPricingDetails: (eventId: string, showId: string): Promise<any> => {
        return api.get(`/organiser/events/${eventId}/shows/${showId}/pricing?detailed=true`);
    },

    setShowPricing: (
        eventId: string, 
        showId: string, 
        pricing: ShowPricingItem[],
        rowPricing: Array<{ category_id: string; row_label: string; price_minor: number }> = []
    ): Promise<any> => {
        return api.put(`/organiser/events/${eventId}/shows/${showId}/pricing`, { 
            pricing,
            row_pricing: rowPricing 
        });
    },

    // Summary & Analytics
    getEventSummary: (eventId: string): Promise<EventFullSummary> => {
        return api.get<EventFullSummary>(`/organiser/events/${eventId}/summary`);
    }
};
