export interface Event {
    id: string;
    title: string;
    description?: string | null;
    poster_url?: string | null;
    organiser_id: string;
    type: 'MOVIE' | 'CONCERT';
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    created_at: Date;
    updated_at: Date;
}

export interface CreateEventRequestDTO {
    title: string;
    description?: string;
    poster_url?: string;
    type: 'MOVIE' | 'CONCERT';
}

export interface UpdateEventRequestDTO {
    title?: string;
    description?: string;
    poster_url?: string;
    type?: 'MOVIE' | 'CONCERT';
    status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}

export interface OrganiserEventWithStats extends Event {
    show_count: number;
    upcoming_show_time: string | null;
    booking_count: number;
    revenue_minor: number;
    venue_name: string | null;
}

export interface OrganiserDashboardMetrics {
    total_events: number;
    published_events: number;
    upcoming_shows: number;
    total_bookings: number;
    total_revenue_minor: number;
}
