export interface AdminSeatCategory {
    id: string;
    venue_id?: string;
    name: string;
    seat_count?: number;
    created_at?: string;
}

export interface AdminVenueSeat {
    id?: string;
    venue_id?: string;
    row: string;
    col: string;
    category_id?: string;
    category_name?: string;
    categoryName?: string;
}

export interface AdminVenueListItem {
    id: string;
    name: string;
    is_archived: boolean;
    total_capacity: number;
    created_at: string;
    updated_at: string;
    categories: {
        id: string;
        name: string;
        seat_count: number;
    }[];
    upcoming_shows_count: number;
    total_shows_count: number;
}

export interface AdminVenueDetail {
    id: string;
    name: string;
    is_archived: boolean;
    created_at: string;
    updated_at: string;
    total_capacity: number;
    has_shows?: boolean;
    total_shows_count?: number;
    categories: AdminSeatCategory[];
    seats: AdminVenueSeat[];
    upcoming_shows?: {
        id: string;
        event_id: string;
        event_title: string;
        event_type: string;
        start_time: string;
        end_time: string;
        total_seats: number;
        booked_seats: number;
    }[];
}

export interface CreateVenuePayload {
    name: string;
    categories: { name: string }[];
    seats: { row: string; col: string; categoryName: string }[];
}

export interface UpdateVenuePayload {
    name?: string;
    is_archived?: boolean;
}

export interface UpdateLayoutPayload {
    categories: { id?: string; name: string }[];
    seats: { row: string; col: string; categoryName: string }[];
}

export interface AdminDashboardMetrics {
    total_venues: number;
    active_venues: number;
    archived_venues: number;
    total_capacity: number;
    total_categories: number;
    upcoming_shows: number;
    active_events: number;
    total_bookings: number;
    confirmed_revenue_minor: number;
    recent_activity: {
        id: string;
        type: 'VENUE_CREATED' | 'SHOW_SCHEDULED' | 'BOOKING_CONFIRMED' | 'BOOKING_CANCELLED';
        title: string;
        subtitle: string;
        timestamp: string;
    }[];
}
