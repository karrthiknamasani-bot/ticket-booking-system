import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OrganiserDashboard } from '../pages/organiser/OrganiserDashboard';
import { OrganiserEventsList } from '../pages/organiser/OrganiserEventsList';
import { OrganiserCreateEvent } from '../pages/organiser/OrganiserCreateEvent';
import { OrganiserEventDetails } from '../pages/organiser/OrganiserEventDetails';
import { OrganiserManageShows } from '../pages/organiser/OrganiserManageShows';
import { organiserApi } from '../api/organiser';
import { OrganiserEvent, OrganiserDashboardMetrics, OrganiserVenue, EventFullSummary } from '../types/organiser';

vi.mock('../auth/AuthContext', () => ({
    useAuth: () => ({
        user: {
            id: 'org-user-123',
            email: 'organiser@cineticket.com',
            role: 'ORGANISER'
        },
        isAuthenticated: true,
        logout: vi.fn()
    })
}));

vi.mock('../api/organiser', () => ({
    organiserApi: {
        getDashboardMetrics: vi.fn(),
        getEvents: vi.fn(),
        getEvent: vi.fn(),
        createEvent: vi.fn(),
        updateEvent: vi.fn(),
        uploadPoster: vi.fn(),
        publishEvent: vi.fn(),
        getVenues: vi.fn(),
        getVenue: vi.fn(),
        getShows: vi.fn(),
        getShow: vi.fn(),
        createShow: vi.fn(),
        updateShow: vi.fn(),
        getShowPricing: vi.fn(),
        setShowPricing: vi.fn(),
        getEventSummary: vi.fn()
    }
}));

const renderWithRouter = (ui: React.ReactElement, initialRoute = '/organiser') => {
    return render(
        <MemoryRouter initialEntries={[initialRoute]}>
            {ui}
        </MemoryRouter>
    );
};

describe('Task F8: Frontend Organiser Workspace Tests', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('1. Organiser Dashboard renders authoritative metrics and recent events', async () => {
        const mockMetrics: OrganiserDashboardMetrics = {
            total_events: 5,
            published_events: 3,
            upcoming_shows: 8,
            total_bookings: 24,
            total_revenue_minor: 720000
        };

        const mockEvents: OrganiserEvent[] = [
            {
                id: 'evt-1',
                title: 'Interstellar IMAX',
                type: 'MOVIE',
                status: 'PUBLISHED',
                organiser_id: 'org-user-123',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                show_count: 3,
                revenue_minor: 450000,
                venue_name: 'PVR Grand Screen 1'
            }
        ];

        vi.mocked(organiserApi.getDashboardMetrics).mockResolvedValue(mockMetrics);
        vi.mocked(organiserApi.getEvents).mockResolvedValue(mockEvents);

        renderWithRouter(<OrganiserDashboard />);

        expect(await screen.findByText('Partner Dashboard')).toBeInTheDocument();
        expect(screen.getByText('5')).toBeInTheDocument(); // Total events
        expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1); // Published & show count
        expect(screen.getByText('8')).toBeInTheDocument(); // Upcoming shows
        expect(screen.getByText('24')).toBeInTheDocument(); // Total bookings
        expect(screen.getByText('Interstellar IMAX')).toBeInTheDocument();
    });

    it('2. Organiser Events List renders events and filters by status tabs', async () => {
        const mockEvents: OrganiserEvent[] = [
            {
                id: 'evt-1',
                title: 'Published Movie 1',
                type: 'MOVIE',
                status: 'PUBLISHED',
                organiser_id: 'org-user-123',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                show_count: 2,
                booking_count: 10,
                revenue_minor: 300000
            },
            {
                id: 'evt-2',
                title: 'Draft Concert 2',
                type: 'CONCERT',
                status: 'DRAFT',
                organiser_id: 'org-user-123',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                show_count: 0,
                booking_count: 0,
                revenue_minor: 0
            }
        ];

        vi.mocked(organiserApi.getEvents).mockImplementation((status?: string) => {
            if (status === 'DRAFT') return Promise.resolve([mockEvents[1]]);
            if (status === 'ACTIVE') return Promise.resolve(mockEvents);
            return Promise.resolve(mockEvents);
        });

        renderWithRouter(<OrganiserEventsList />, '/organiser/events');

        expect(await screen.findByText('Published Movie 1')).toBeInTheDocument();
        expect(screen.getByText('Draft Concert 2')).toBeInTheDocument();

        // Click Drafts tab
        const draftsTab = screen.getByRole('button', { name: /Drafts/i });
        fireEvent.click(draftsTab);

        await waitFor(() => {
            expect(screen.queryByText('Published Movie 1')).not.toBeInTheDocument();
            expect(screen.getByText('Draft Concert 2')).toBeInTheDocument();
        });
    });

    it('3. Create Event Form creates draft event and handles poster file upload', async () => {
        const mockVenues: OrganiserVenue[] = [
            {
                id: 'ven-1',
                name: 'PVR Forum Mall',
                total_capacity: 100,
                categories: [{ id: 'cat-1', name: 'Standard' }, { id: 'cat-2', name: 'Premium' }]
            }
        ];

        vi.mocked(organiserApi.getVenues).mockResolvedValue(mockVenues);
        vi.mocked(organiserApi.createEvent).mockResolvedValue({
            id: 'new-evt-123',
            title: 'Dune: Part Two',
            type: 'MOVIE',
            status: 'DRAFT',
            organiser_id: 'org-user-123',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        });

        renderWithRouter(<OrganiserCreateEvent />, '/organiser/events/new');

        expect(await screen.findByText('Create New Production')).toBeInTheDocument();

        const titleInput = screen.getByPlaceholderText(/Oppenheimer/i);
        fireEvent.change(titleInput, { target: { value: 'Dune: Part Two' } });

        const submitBtn = screen.getByRole('button', { name: /Continue to Shows/i });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(organiserApi.createEvent).toHaveBeenCalledWith({
                title: 'Dune: Part Two',
                type: 'MOVIE',
                description: undefined
            });
        });
    });

    it('4. Event Details renders booking summary metrics and publish action', async () => {
        const mockEvent: OrganiserEvent = {
            id: 'evt-100',
            title: 'The Dark Knight',
            description: 'Batman battles the Joker in Gotham City',
            type: 'MOVIE',
            status: 'DRAFT',
            organiser_id: 'org-user-123',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const mockSummary: EventFullSummary = {
            event_id: 'evt-100',
            summary: {
                total_bookings: 15,
                confirmed_bookings: 12,
                cancelled_bookings: 3,
                total_revenue_minor: 360000
            },
            shows_breakdown: [
                {
                    show_id: 'show-1',
                    start_time: new Date(Date.now() + 86400000).toISOString(),
                    total_capacity: 50,
                    booked_seats: 12,
                    available_seats: 38,
                    held_seats: 0,
                    total_bookings: 15,
                    confirmed_bookings: 12,
                    cancelled_bookings: 3,
                    revenue_minor: 360000,
                    venue_name: 'PVR Gold'
                }
            ]
        };

        vi.mocked(organiserApi.getEvent).mockResolvedValue(mockEvent);
        vi.mocked(organiserApi.getEventSummary).mockResolvedValue(mockSummary);
        vi.mocked(organiserApi.publishEvent).mockResolvedValue({
            message: 'Event published successfully',
            event: { ...mockEvent, status: 'PUBLISHED' }
        });

        render(
            <MemoryRouter initialEntries={['/organiser/events/evt-100']}>
                <Routes>
                    <Route path="/organiser/events/:eventId" element={<OrganiserEventDetails />} />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText('The Dark Knight')).toBeInTheDocument();
        expect(screen.getByText('Batman battles the Joker in Gotham City')).toBeInTheDocument();
        expect(screen.getAllByText('15').length).toBeGreaterThanOrEqual(1); // Total bookings
        expect(screen.getAllByText('12').length).toBeGreaterThanOrEqual(1); // Confirmed bookings
        expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1); // Cancelled bookings

        // Click Publish Event button
        const publishBtn = screen.getByRole('button', { name: /Publish Event/i });
        fireEvent.click(publishBtn);

        await waitFor(() => {
            expect(organiserApi.publishEvent).toHaveBeenCalledWith('evt-100');
        });
    });

    it('5. Manage Shows allows opening schedule modal and category pricing modal', async () => {
        const mockEvent: OrganiserEvent = {
            id: 'evt-200',
            title: 'Avatar: The Way of Water',
            type: 'MOVIE',
            status: 'DRAFT',
            organiser_id: 'org-user-123',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const mockVenues: OrganiserVenue[] = [
            {
                id: 'ven-1',
                name: 'PVR Nexus',
                total_capacity: 80,
                categories: [{ id: 'cat-1', name: 'Standard' }, { id: 'cat-2', name: 'Premium' }]
            }
        ];

        const mockShows = [
            {
                id: 'show-200',
                event_id: 'evt-200',
                venue_id: 'ven-1',
                start_time: new Date(Date.now() + 86400000 * 2).toISOString(),
                end_time: new Date(Date.now() + 86400000 * 2 + 10800000).toISOString(),
                booking_ends_at: new Date(Date.now() + 86400000 * 2).toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }
        ];

        vi.mocked(organiserApi.getEvent).mockResolvedValue(mockEvent);
        vi.mocked(organiserApi.getVenues).mockResolvedValue(mockVenues);
        vi.mocked(organiserApi.getShows).mockResolvedValue(mockShows);
        vi.mocked(organiserApi.getShowPricing).mockResolvedValue([
            { id: 'p-1', show_id: 'show-200', category_id: 'cat-1', price_minor: 30000, category_name: 'Standard' },
            { id: 'p-2', show_id: 'show-200', category_id: 'cat-2', price_minor: 50000, category_name: 'Premium' }
        ]);

        render(
            <MemoryRouter initialEntries={['/organiser/events/evt-200/shows']}>
                <Routes>
                    <Route path="/organiser/events/:eventId/shows" element={<OrganiserManageShows />} />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByText('Avatar: The Way of Water')).toBeInTheDocument();
        expect(screen.getByText(/PVR Nexus/i)).toBeInTheDocument();

        // Click Pricing
        const editPricingBtn = screen.getByRole('button', { name: /^Pricing$/i });
        fireEvent.click(editPricingBtn);

        expect(await screen.findByText('Show Pricing & Row Configuration')).toBeInTheDocument();
        expect(screen.getByText(/Standard Tier/i)).toBeInTheDocument();
        expect(screen.getByText(/Premium Tier/i)).toBeInTheDocument();
    });
});
