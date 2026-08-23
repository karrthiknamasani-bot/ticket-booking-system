export interface Hold {
    id: string;
    customer_id: string;
    show_id: string;
    expires_at: Date;
    status: 'ACTIVE' | 'EXPIRED' | 'CONVERTED' | 'CANCELLED';
    created_at: Date;
    updated_at: Date;
}

export interface HoldSeat {
    hold_id: string;
    show_seat_id: string;
}

export interface CreateHoldRequestDTO {
    show_id: string;
    show_seat_ids: string[];
}
