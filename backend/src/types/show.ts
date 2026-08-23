export interface Show {
    id: string;
    event_id: string;
    venue_id: string;
    start_time: Date;
    end_time: Date;
    booking_ends_at: Date;
    status: 'SCHEDULED' | 'CANCELLED';
    created_at: Date;
    updated_at: Date;
}

export interface ShowSeat {
    id: string;
    show_id: string;
    venue_seat_id: string;
    venue_id: string;
    status: 'AVAILABLE' | 'HELD' | 'BOOKED';
    created_at: Date;
    updated_at: Date;
}

export interface CreateShowRequestDTO {
    venue_id: string;
    start_time: string;
    end_time: string;
    booking_ends_at: string;
}

export interface UpdateShowRequestDTO {
    start_time?: string;
    end_time?: string;
    booking_ends_at?: string;
    status?: 'SCHEDULED' | 'CANCELLED';
}
