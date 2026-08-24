import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { EventDetails } from '../pages/EventDetails';
import { OrganiserManageShows } from '../pages/organiser/OrganiserManageShows';
import { SelectionSummary } from '../components/customer/SelectionSummary';
import { ShowSeat } from '../types/customer';

// Mock customer API
vi.mock('../api/customer', () => ({
    customerApi: {
        getEventById: vi.fn().mockResolvedValue({
            id: 'ev-1',
            title: 'Avengers Endgame',
            type: 'MOVIE',
            description: 'Part of the journey is the end.',
            status: 'PUBLISHED',
            created_at: new Date().toISOString()
        }),
        getEventTheatres: vi.fn().mockResolvedValue({
            available_dates: ['2026-08-24', '2026-08-25'],
            selected_date: '2026-08-24',
            theatres: [
                {
                    venue: {
                        id: 'v-1',
                        name: 'CineTicket Grand Cinema',
                        location: 'Downtown City Center',
                        screen_name: 'Screen 1 (IMAX)',
                        capacity: 100
                    },
                    shows: [
                        {
                            id: 'sh-1',
                            start_time: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
                            end_time: new Date(Date.now() + 27 * 3600 * 1000).toISOString(),
                            booking_ends_at: new Date(Date.now() + 23 * 3600 * 1000).toISOString(),
                            starting_price_minor: 15000,
                            available_seats_count: 85,
                            total_seats_count: 100,
                            is_sold_out: false
                        },
                        {
                            id: 'sh-2',
                            start_time: new Date(Date.now() + 30 * 3600 * 1000).toISOString(),
                            end_time: new Date(Date.now() + 33 * 3600 * 1000).toISOString(),
                            booking_ends_at: new Date(Date.now() + 29 * 3600 * 1000).toISOString(),
                            starting_price_minor: 25000,
                            available_seats_count: 0,
                            total_seats_count: 100,
                            is_sold_out: true
                        }
                    ]
                }
            ]
        })
    }
}));

// Mock organiser API
vi.mock('../api/organiser', () => ({
    organiserApi: {
        getEvent: vi.fn().mockResolvedValue({
            id: 'ev-1',
            title: 'Avengers Endgame',
            type: 'MOVIE',
            status: 'PUBLISHED'
        }),
        getShows: vi.fn().mockResolvedValue([
            {
                id: 'sh-1',
                event_id: 'ev-1',
                venue_id: 'v-1',
                start_time: '2026-08-24T18:30:00.000Z',
                end_time: '2026-08-24T21:30:00.000Z',
                booking_ends_at: '2026-08-24T18:30:00.000Z'
            }
        ]),
        getVenues: vi.fn().mockResolvedValue([
            {
                id: 'v-1',
                name: 'CineTicket Grand Cinema',
                screen_name: 'Screen 1',
                capacity: 100,
                categories: [
                    { id: 'cat-1', name: 'Standard' },
                    { id: 'cat-2', name: 'Premium' }
                ]
            }
        ])
    }
}));

// Mock Auth Context
vi.mock('../auth/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'u-1', email: 'user@cineticket.test', role: 'CUSTOMER' },
        isAuthenticated: true,
        logout: vi.fn()
    })
}));

describe('CineTicket F9.2: Frontend Theatres & Showtimes Discovery Suite', () => {
    it('1. EventDetails renders movie hero, date selector tabs, and theatre grouping', async () => {
        render(
            <MemoryRouter initialEntries={['/events/ev-1']}>
                <Routes>
                    <Route path="/events/:eventId" element={<EventDetails />} />
                </Routes>
            </MemoryRouter>
        );

        // Header & Details
        expect(await screen.findByText('Avengers Endgame')).toBeInTheDocument();
        expect(screen.getByText(/Theatres & Showtimes/i)).toBeInTheDocument();

        // Theatre Group
        expect(await screen.findByText('CineTicket Grand Cinema')).toBeInTheDocument();

        // Showtimes & Starting Prices
        expect(await screen.findByText(/₹150 onwards/i)).toBeInTheDocument();
        expect(await screen.findByText(/SOLD OUT/i)).toBeInTheDocument();
    });

    it('2. SelectionSummary renders individual seat prices and calculated total', () => {
        const mockSelectedSeats: ShowSeat[] = [
            {
                id: 'ss-1',
                show_id: 'sh-1',
                venue_seat_id: 'vs-1',
                venue_id: 'v-1',
                status: 'AVAILABLE',
                row: 'A',
                col: '1',
                category_name: 'Standard',
                price_minor: 15000
            },
            {
                id: 'ss-2',
                show_id: 'sh-1',
                venue_seat_id: 'vs-2',
                venue_id: 'v-1',
                status: 'AVAILABLE',
                row: 'D',
                col: '1',
                category_name: 'Standard',
                price_minor: 20000
            },
            {
                id: 'ss-3',
                show_id: 'sh-1',
                venue_seat_id: 'vs-3',
                venue_id: 'v-1',
                status: 'AVAILABLE',
                row: 'H',
                col: '1',
                category_name: 'Premium',
                price_minor: 25000
            }
        ];

        render(
            <SelectionSummary
                selectedSeats={mockSelectedSeats}
                activeHold={null}
                isHolding={false}
                isReleasing={false}
                onHoldSeats={vi.fn()}
                onReleaseHold={vi.fn()}
                onExpireHold={vi.fn()}
                onContinueToCheckout={vi.fn()}
            />
        );

        // Check seat chips and prices
        expect(screen.getByText(/A1/i)).toBeInTheDocument();
        expect(screen.getByText(/Standard · ₹150/i)).toBeInTheDocument();
        expect(screen.getByText(/D1/i)).toBeInTheDocument();
        expect(screen.getByText(/Standard · ₹200/i)).toBeInTheDocument();
        expect(screen.getByText(/H1/i)).toBeInTheDocument();
        expect(screen.getByText(/Premium · ₹250/i)).toBeInTheDocument();

        // Check calculated total: ₹600
        expect(screen.getByTestId('selected-total')).toHaveTextContent(/₹600/);
    });

    it('3. OrganiserManageShows renders show schedule table and configure pricing button', async () => {
        render(
            <MemoryRouter initialEntries={['/organiser/events/ev-1/shows']}>
                <Routes>
                    <Route path="/organiser/events/:eventId/shows" element={<OrganiserManageShows />} />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText(/Show Schedule & Pricing:/i)).toBeInTheDocument();
        expect(await screen.findByRole('button', { name: /^Pricing$/i })).toBeInTheDocument();
    });
});
