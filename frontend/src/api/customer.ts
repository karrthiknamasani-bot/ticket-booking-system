import { api } from './client';
import {
    Event,
    Show,
    ShowPricing,
    ShowSeat,
    Hold,
    HoldDetailsResponse,
    CreateHoldDTO,
    CreateBookingDTO,
    RazorpayOrderResponse,
    BookingResponse,
    CustomerBookingSummary,
    ResendEmailResponse,
    GetEventsParams,
    CustomerWaitlist,
    CustomerWaitlistOffer,
} from '../types/customer';

export const customerApi = {
    getEvents: (params?: GetEventsParams): Promise<Event[]> => {
        return api.get<Event[]>('/customer/events', { params });
    },

    getEventById: (eventId: string): Promise<Event> => {
        return api.get<Event>(`/customer/events/${eventId}`);
    },

    getEventTheatres: (eventId: string, date?: string): Promise<any> => {
        return api.get(`/customer/events/${eventId}/theatres${date ? `?date=${date}` : ''}`);
    },

    getEventShows: (eventId: string): Promise<Show[]> => {
        return api.get<Show[]>(`/customer/events/${eventId}/shows`);
    },

    getShow: (showId: string): Promise<Show> => {
        return api.get<Show>(`/customer/shows/${showId}`);
    },

    getShowPricing: (showId: string): Promise<ShowPricing[]> => {
        return api.get<ShowPricing[]>(`/customer/shows/${showId}/pricing`);
    },

    getShowSeats: (showId: string): Promise<ShowSeat[]> => {
        return api.get<ShowSeat[]>(`/customer/shows/${showId}/seats`);
    },

    createHold: (data: CreateHoldDTO): Promise<Hold> => {
        return api.post<Hold>('/customer/holds', data);
    },

    getHold: (holdId: string): Promise<HoldDetailsResponse> => {
        return api.get<HoldDetailsResponse>(`/customer/holds/${holdId}`);
    },

    cancelHold: (holdId: string): Promise<Hold> => {
        return api.delete<Hold>(`/customer/holds/${holdId}`);
    },

    createBooking: (data: CreateBookingDTO): Promise<BookingResponse> => {
        return api.post<BookingResponse>('/customer/bookings', data);
    },

    createPaymentOrder: (holdId: string): Promise<RazorpayOrderResponse> => {
        return api.post<RazorpayOrderResponse>('/customer/payments/create-order', { hold_id: holdId });
    },

    getBookings: (): Promise<CustomerBookingSummary[]> => {
        return api.get<CustomerBookingSummary[]>('/customer/bookings');
    },

    getBooking: async (bookingId: string): Promise<CustomerBookingSummary> => {
        const bookings = await api.get<CustomerBookingSummary[]>('/customer/bookings');
        const found = bookings.find((b) => b.id === bookingId);
        if (!found) {
            const err: any = new Error('Booking not found or access denied');
            err.status = 404;
            throw err;
        }
        return found;
    },

    cancelBooking: (bookingId: string): Promise<CustomerBookingSummary> => {
        return api.post<CustomerBookingSummary>(`/customer/bookings/${bookingId}/cancel`);
    },

    resendBookingEmail: (bookingId: string): Promise<ResendEmailResponse> => {
        return api.post<ResendEmailResponse>(`/customer/bookings/${bookingId}/resend-email`);
    },

    resendCancellationEmail: (bookingId: string): Promise<ResendEmailResponse> => {
        return api.post<ResendEmailResponse>(`/customer/bookings/${bookingId}/resend-cancellation-email`);
    },

    joinWaitlist: (showId: string, categoryId: string, quantity: number = 1): Promise<CustomerWaitlist> => {
        return api.post<CustomerWaitlist>('/customer/waitlists', { show_id: showId, category_id: categoryId, quantity });
    },

    getWaitlists: (): Promise<CustomerWaitlist[]> => {
        return api.get<CustomerWaitlist[]>('/customer/waitlists');
    },

    leaveWaitlist: (waitlistId: string): Promise<CustomerWaitlist> => {
        return api.delete<CustomerWaitlist>(`/customer/waitlists/${waitlistId}`);
    },

    getWaitlistOffers: (): Promise<CustomerWaitlistOffer[]> => {
        return api.get<CustomerWaitlistOffer[]>('/customer/waitlist-offers');
    },

    getWaitlistOffer: (offerId: string): Promise<CustomerWaitlistOffer> => {
        return api.get<CustomerWaitlistOffer>(`/customer/waitlist-offers/${offerId}`);
    },

    acceptWaitlistOffer: (offerId: string, idempotencyKey?: string): Promise<any> => {
        return api.post(`/customer/waitlist-offers/${offerId}/accept`, { idempotency_key: idempotencyKey });
    },
};
