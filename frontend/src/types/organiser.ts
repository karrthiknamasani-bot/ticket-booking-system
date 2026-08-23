export type EventType = 'MOVIE' | 'CONCERT';
export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface OrganiserEvent {
    id: string;
    title: string;
    description?: string | null;
    poster_url?: string | null;
    organiser_id: string;
    type: EventType;
    status: EventStatus;
    created_at: string;
    updated_at: string;
    show_count?: number;
    upcoming_show_time?: string | null;
    booking_count?: number;
    revenue_minor?: number;
    venue_name?: string | null;
}

export interface CreateEventPayload {
    title: string;
    description?: string;
    poster_url?: string;
    type: EventType;
}

export interface UpdateEventPayload {
    title?: string;
    description?: string;
    poster_url?: string;
    type?: EventType;
    status?: EventStatus;
}

export interface OrganiserSeatCategory {
    id: string;
    name: string;
    seat_count?: number;
}

export interface OrganiserVenue {
    id: string;
    name: string;
    screen_name?: string;
    location?: string;
    total_capacity: number;
    capacity?: number;
    categories: OrganiserSeatCategory[];
    seats?: Array<{
        id: string;
        row: string;
        col: string;
        category_id: string;
        category_name: string;
    }>;
}

export interface OrganiserShow {
    id: string;
    status?: 'SCHEDULED' | 'CANCELLED';
    event_id: string;
    venue_id: string;
    start_time: string;
    end_time: string;
    booking_ends_at: string;
    created_at: string;
    updated_at: string;
}

export interface CreateShowPayload {
    venue_id: string;
    start_time: string;
    end_time: string;
    booking_ends_at: string;
}

export interface UpdateShowPayload {
    start_time?: string;
    end_time?: string;
    booking_ends_at?: string;
}

export interface ShowPricingItem {
    category_id: string;
    price_minor: number;
    category_name?: string;
}

export interface ShowPricingResponse {
    id: string;
    show_id: string;
    category_id: string;
    price_minor: number;
    category_name?: string;
}

export interface ShowMetrics {
    show_id: string;
    start_time: string;
    end_time?: string;
    venue_name?: string;
    total_capacity: number;
    booked_seats: number;
    available_seats: number;
    held_seats: number;
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    revenue_minor: number;
}

export interface EventBookingSummary {
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    total_revenue_minor: number;
}

export interface EventFullSummary {
    event_id: string;
    summary: EventBookingSummary;
    shows_breakdown: ShowMetrics[];
}

export interface OrganiserDashboardMetrics {
    total_events: number;
    published_events: number;
    upcoming_shows: number;
    total_bookings: number;
    total_revenue_minor: number;
}

export interface OrganiserPricing {
    id?: string;
    show_id?: string;
    category_id: string;
    venue_id?: string;
    row_label?: string | null;
    price_minor: number;
}

export interface OrganiserVenueRow {
    row_label: string;
    category_id: string;
    category_name: string;
    seat_count: number;
}

export interface OrganiserPricingDetail {
    show_id: string;
    venue_id: string;
    pricing: Array<OrganiserPricing & { category_name?: string }>;
    row_pricing: Array<OrganiserPricing & { category_name?: string }>;
    venue_rows: OrganiserVenueRow[];
}
