export type EventType = 'MOVIE' | 'CONCERT';
export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';

export interface Event {
    id: string;
    title: string;
    description?: string | null;
    poster_url?: string | null;
    type: EventType;
    status: 'DRAFT' | 'PUBLISHED';
    organiser_id: string;
    created_at: string;
}

export interface Show {
    starting_price_minor?: number;
    available_seats_count?: number;
    total_seats_count?: number;
    is_sold_out?: boolean;
    is_booking_ended?: boolean;
    venue_name?: string;
    venue_location?: string;
    screen_name?: string;
    id: string;
    event_id: string;
    venue_id: string;
    start_time: string;
    end_time: string;
    booking_ends_at: string;
    status: 'SCHEDULED' | 'CANCELLED';
    created_at: string;
}

export interface ShowPricing {
    id: string;
    show_id: string;
    category_id: string;
    price_minor: number;
    category_name: string;
}

export interface ShowSeat {
    id: string;
    show_id: string;
    venue_seat_id: string;
    venue_id: string;
    status: SeatStatus;
    row: string;
    col: string | number;
    category_name: string;
    category_id?: string;
    price_minor?: number;
}

export interface Hold {
    id: string;
    customer_id: string;
    show_id: string;
    expires_at: string;
    status: 'ACTIVE' | 'EXPIRED' | 'CONVERTED' | 'CANCELLED';
    created_at: string;
}

export interface HoldDetailsResponse {
    hold: Hold;
    seats: string[];
}

export interface CreateHoldDTO {
    show_id: string;
    show_seat_ids: string[];
}

export interface SeatUpdateEvent {
    show_seat_id: string;
    status: SeatStatus;
}

export interface GetEventsParams {
    type?: EventType;
    search?: string;
    [key: string]: string | number | boolean | undefined;
}

export interface Booking {
    id: string;
    customer_id: string;
    show_id: string;
    status: 'CONFIRMED' | 'CANCELLED';
    booking_reference: string;
    idempotency_key: string;
    created_at: string;
    updated_at: string;
}

export interface BookingItem {
    id: string;
    booking_id?: string;
    show_seat_id: string;
    price_at_booking_minor: number;
    created_at?: string;
    row?: string;
    col?: string | number;
    category_name?: string;
}

export interface RazorpayPaymentPayload {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
}

export interface CreateBookingDTO {
    hold_id: string;
    idempotency_key: string;
    payment?: RazorpayPaymentPayload;
}

export interface RazorpayOrderResponse {
    order_id: string;
    amount: number;
    currency: string;
    key_id: string;
    hold_id: string;
}

export interface BookingResponse {
    booking: Booking;
    items: BookingItem[];
}

export type EmailOutboxStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface BookingWithItems extends Booking {
    items: BookingItem[];
    show_start_time?: string;
    show_end_time?: string;
    event_id?: string;
    event_title?: string;
    event_type?: EventType;
    venue_id?: string;
    venue_name?: string;
    confirmation_email_status?: EmailOutboxStatus | null;
    cancellation_email_status?: EmailOutboxStatus | null;
    email_status?: EmailOutboxStatus | null;
    total_amount_minor?: number | string;
}

export type CustomerBookingItem = BookingItem;

export interface CustomerBookingSummary extends BookingWithItems {
    show_start_time?: string;
    show_end_time?: string;
    show_booking_ends_at?: string;
    event_id?: string;
    event_title?: string;
    event_type?: EventType;
    event_poster_url?: string;
    venue_id?: string;
    venue_name?: string;
    confirmation_email_status?: EmailOutboxStatus | null;
    cancellation_email_status?: EmailOutboxStatus | null;
    email_status?: EmailOutboxStatus | null;
    items: BookingItem[];
    total_amount_minor?: number | string;
}

export interface ResendEmailResponse {
    message: string;
    status: EmailOutboxStatus;
    outbox_id?: string;
}


export interface CustomerTheatreVenue {
    id: string;
    name: string;
    location?: string;
    screen_name?: string;
    capacity: number;
}

export interface CustomerTheatreGroup {
    venue: CustomerTheatreVenue;
    shows: Show[];
}

export interface CustomerTheatresResponse {
    available_dates: string[];
    selected_date: string;
    theatres: CustomerTheatreGroup[];
}

export interface CustomerWaitlist {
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

export interface CustomerWaitlistOffer {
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
    quantity?: number;
    event_title?: string;
    event_type?: EventType;
    event_poster_url?: string | null;
    venue_name?: string;
    category_name?: string;
    start_time?: string;
    end_time?: string;
    row?: string;
    col?: string | number;
    show_seat_id?: string;
    seats?: Array<{ show_seat_id: string; row: string; col: string | number }>;
    hold_status?: string;
    price_minor?: number;
}
