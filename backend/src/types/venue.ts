export interface Venue {
    id: string;
    name: string;
    is_archived: boolean;
    created_at: Date;
    updated_at: Date;
}

export interface SeatCategory {
    id: string;
    venue_id: string;
    name: string;
    created_at: Date;
}

export interface VenueSeat {
    id: string;
    venue_id: string;
    row: string;
    col: string;
    category_id: string;
    category_name?: string;
    created_at: Date;
}

export interface CreateVenueCategoryDTO {
    name: string;
}

export interface CreateVenueSeatDTO {
    row: string;
    col: string;
    categoryName: string;
}

export interface CreateVenueRequestDTO {
    name: string;
    categories: CreateVenueCategoryDTO[];
    seats: CreateVenueSeatDTO[];
}

export interface UpdateVenueDTO {
    name?: string;
    is_archived?: boolean;
}

export interface UpdateVenueLayoutDTO {
    categories: { id?: string; name: string }[];
    seats: { row: string; col: string; categoryName: string }[];
}

export interface VenueDetail extends Venue {
    categories: SeatCategory[];
    seats: VenueSeat[];
    total_capacity: number;
    has_shows?: boolean;
    total_shows_count?: number;
    upcoming_shows?: any[];
}

export interface AdminVenueListItem {
    id: string;
    name: string;
    is_archived: boolean;
    total_capacity: number;
    created_at: Date;
    updated_at: Date;
    categories: {
        id: string;
        name: string;
        seat_count: number;
    }[];
    upcoming_shows_count: number;
    total_shows_count: number;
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
        timestamp: Date;
    }[];
}
