export interface JoinWaitlistRequestDTO {
    show_id: string;
    category_id: string;
    quantity?: number;
}

export interface AcceptWaitlistOfferDTO {
    idempotency_key?: string;
    payment_id?: string;
}

export interface WaitlistDTO {
    id: string;
    customer_id: string;
    show_id: string;
    category_id: string;
    venue_id: string;
    quantity?: number;
    joined_at: string;
    status: 'ACTIVE' | 'FULFILLED' | 'CANCELLED';
    updated_at: string;
    event_title?: string;
    event_poster_url?: string | null;
    venue_name?: string;
    category_name?: string;
    start_time?: string;
    end_time?: string;
    queue_position?: number | null;
}

export interface WaitlistOfferDTO {
    id: string;
    waitlist_id: string;
    hold_id: string;
    token: string;
    expires_at: string;
    status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'DECLINED';
    created_at: string;
    updated_at: string;
    customer_id?: string;
    show_id?: string;
    category_id?: string;
    venue_id?: string;
    event_title?: string;
    event_type?: string;
    event_poster_url?: string | null;
    venue_name?: string;
    category_name?: string;
    start_time?: string;
    end_time?: string;
    row?: string;
    col?: string;
    show_seat_id?: string;
    hold_status?: string;
    price_minor?: number;
}
