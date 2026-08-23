import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { OrganiserEventsList } from '../pages/organiser/OrganiserEventsList';
import { OrganiserManageShows } from '../pages/organiser/OrganiserManageShows';
import { organiserApi } from '../api/organiser';

vi.mock('../api/organiser', () => ({
    organiserApi: {
        getEvents: vi.fn().mockImplementation((status?: string) => {
            if (status === 'ARCHIVED') {
                return Promise.resolve([
                    {
                        id: 'ev-archived',
                        title: 'Archived Classical Play',
                        type: 'CONCERT',
                        status: 'ARCHIVED',
                        show_count: 5,
                        booking_count: 50,
                        revenue_minor: 1000000
                    }
                ]);
            }
            return Promise.resolve([
                {
                    id: 'ev-draft-unused',
                    title: 'New Upcoming Movie (Draft)',
                    type: 'MOVIE',
                    status: 'DRAFT',
                    show_count: 0,
                    booking_count: 0,
                    revenue_minor: 0
                },
                {
                    id: 'ev-published-booked',
                    title: 'Blockbuster Cinema Epic',
                    type: 'MOVIE',
                    status: 'PUBLISHED',
                    show_count: 3,
                    booking_count: 120,
                    revenue_minor: 2400000
                }
            ]);
        }),
        getEvent: vi.fn().mockResolvedValue({
            id: 'ev-published-booked',
            title: 'Blockbuster Cinema Epic',
            type: 'MOVIE',
            status: 'PUBLISHED'
        }),
        getShows: vi.fn().mockResolvedValue([
            {
                id: 'sh-active',
                event_id: 'ev-published-booked',
                venue_id: 'v-1',
                start_time: '2026-08-25T10:00:00.000Z',
                end_time: '2026-08-25T13:00:00.000Z',
                booking_ends_at: '2026-08-25T09:45:00.000Z',
                status: 'SCHEDULED'
            },
            {
                id: 'sh-cancelled',
                event_id: 'ev-published-booked',
                venue_id: 'v-1',
                start_time: '2026-08-25T18:00:00.000Z',
                end_time: '2026-08-25T21:00:00.000Z',
                booking_ends_at: '2026-08-25T17:45:00.000Z',
                status: 'CANCELLED'
            }
        ]),
        getVenues: vi.fn().mockResolvedValue([
            {
                id: 'v-1',
                name: 'CineTicket Cinema 1',
                screen_name: 'Audi 1',
                total_capacity: 100,
                categories: [{ id: 'cat-1', name: 'Standard' }]
            }
        ]),
        archiveEvent: vi.fn().mockResolvedValue({ message: 'Event archived successfully' }),
        deleteEvent: vi.fn().mockResolvedValue({ message: 'Event deleted' }),
        cancelShow: vi.fn().mockResolvedValue({ message: 'Show cancelled', affected_bookings_count: 5 }),
        deleteShow: vi.fn().mockResolvedValue({ message: 'Show deleted' })
    }
}));

vi.mock('../auth/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'org-1', email: 'org@cineticket.test', role: 'ORGANISER' },
        isAuthenticated: true,
        logout: vi.fn()
    })
}));

describe('CineTicket F9.3: Frontend Organiser Lifecycle Suite', () => {
    it('1. OrganiserEventsList renders filter tabs (All, Active, Archived) and state-aware action menus', async () => {
        render(
            <MemoryRouter initialEntries={['/organiser/events']}>
                <OrganiserEventsList />
            </MemoryRouter>
        );

        // Filter tabs
        expect(await screen.findByRole('button', { name: /All Events/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Active$/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Archived \/ History/i })).toBeInTheDocument();

        // Check both events rendered
        expect(await screen.findByText('New Upcoming Movie (Draft)')).toBeInTheDocument();
        expect(await screen.findByText('Blockbuster Cinema Epic')).toBeInTheDocument();

        // Open actions menu for unused draft event
        const actionButtons = screen.getAllByLabelText('Actions menu');
        fireEvent.click(actionButtons[0]);

        // Unused draft event allows Delete Event
        expect(await screen.findByText('Delete Event')).toBeInTheDocument();

        // Click Delete Event to open confirmation modal
        fireEvent.click(screen.getByText('Delete Event'));
        expect(screen.getByText('Delete this event?')).toBeInTheDocument();
        expect(screen.getByText(/This event has no bookings or transaction history/i)).toBeInTheDocument();
    });

    it('2. OrganiserEventsList Archive confirmation modal works safely', async () => {
        render(
            <MemoryRouter initialEntries={['/organiser/events']}>
                <OrganiserEventsList />
            </MemoryRouter>
        );

        expect(await screen.findByText('Blockbuster Cinema Epic')).toBeInTheDocument();

        // Open actions menu for booked published event
        const actionButtons = screen.getAllByLabelText('Actions menu');
        fireEvent.click(actionButtons[1]);

        // Booked event allows Archive Event
        expect(await screen.findByText('Archive Event')).toBeInTheDocument();

        // Click Archive Event to open modal
        fireEvent.click(screen.getByText('Archive Event'));
        expect(screen.getByText('Archive this event?')).toBeInTheDocument();
        expect(screen.getByText(/removed from active operations and customer discovery/i)).toBeInTheDocument();

        // Click Confirm Archive
        const confirmBtn = screen.getByRole('button', { name: /^Archive Event$/i });
        fireEvent.click(confirmBtn);

        await waitFor(() => {
            expect(organiserApi.archiveEvent).toHaveBeenCalledWith('ev-published-booked');
        });
    });

    it('3. OrganiserManageShows renders status badges and Cancel Show confirmation modal', async () => {
        render(
            <MemoryRouter initialEntries={['/organiser/events/ev-published-booked/shows']}>
                <Routes>
                    <Route path="/organiser/events/:eventId/shows" element={<OrganiserManageShows />} />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText(/Scheduled Shows/i)).toBeInTheDocument();
        expect(screen.getByText('SCHEDULED')).toBeInTheDocument();
        expect(screen.getByText('CANCELLED')).toBeInTheDocument();

        // Open actions on scheduled show
        const showActionBtns = screen.getAllByLabelText('Show actions');
        fireEvent.click(showActionBtns[0]);

        expect(await screen.findByText('Cancel Show')).toBeInTheDocument();

        // Open Cancel Show modal
        fireEvent.click(screen.getByText('Cancel Show'));
        expect(screen.getByText('Cancel this show?')).toBeInTheDocument();
        expect(screen.getByText(/Existing customer bookings and transaction history will be safely preserved/i)).toBeInTheDocument();

        // Confirm cancellation
        fireEvent.click(screen.getByRole('button', { name: /^Cancel Show$/i }));
        await waitFor(() => {
            expect(organiserApi.cancelShow).toHaveBeenCalledWith('ev-published-booked', 'sh-active');
        });
    });
});
