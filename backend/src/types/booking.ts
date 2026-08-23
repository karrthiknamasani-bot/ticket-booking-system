export interface Booking {
    id: string;
    customer_id: string;
    show_id: string;
    status: 'CONFIRMED' | 'CANCELLED';
    booking_reference: string;
    idempotency_key: string;
    created_at: Date;
    updated_at: Date;
}

export interface BookingItem {
    id: string;
    booking_id: string;
    show_seat_id: string;
    price_at_booking_minor: number;
    created_at: Date;
}

export interface PaymentSignatureDTO {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
}

export interface CreateBookingRequestDTO {
    hold_id: string;
    idempotency_key: string;
    payment?: PaymentSignatureDTO;
}
