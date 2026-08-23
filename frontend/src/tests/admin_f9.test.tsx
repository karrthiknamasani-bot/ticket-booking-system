import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminDashboard } from '../pages/admin/AdminDashboard';
import { AdminVenuesList } from '../pages/admin/AdminVenuesList';
import { AdminCreateVenue } from '../pages/admin/AdminCreateVenue';
import { AdminVenueDetails } from '../pages/admin/AdminVenueDetails';
import { AdminVenueLayout } from '../pages/admin/AdminVenueLayout';
import { adminApi } from '../api/admin';
import { AdminDashboardMetrics, AdminVenueListItem, AdminVenueDetail } from '../types/admin';

vi.mock('../auth/AuthContext', () => ({
    useAuth: () => ({
        user: {
            id: 'admin-user-123',
            email: 'admin@cineticket.test',
            role: 'ADMIN'
        },
        isAuthenticated: true,
        logout: vi.fn()
    })
}));

vi.mock('../api/admin', () => ({
    adminApi: {
        getDashboardMetrics: vi.fn(),
        getVenues: vi.fn(),
        getVenue: vi.fn(),
        createVenue: vi.fn(),
        updateVenue: vi.fn(),
        archiveVenue: vi.fn(),
        updateVenueLayout: vi.fn(),
        getVenueCategories: vi.fn(),
        createVenueCategory: vi.fn(),
        updateVenueCategory: vi.fn()
    }
}));

const renderWithRouter = (ui: React.ReactElement, initialRoute = '/admin') => {
    return render(
        <MemoryRouter initialEntries={[initialRoute]}>
            {ui}
        </MemoryRouter>
    );
};

describe('Task F9: Frontend Admin Workspace & Layout Builder Tests', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('1. Admin Dashboard renders operations console with metrics and recent activity', async () => {
        const mockMetrics: AdminDashboardMetrics = {
            total_venues: 8,
            active_venues: 6,
            archived_venues: 2,
            total_capacity: 1200,
            total_categories: 4,
            upcoming_shows: 15,
            active_events: 10,
            total_bookings: 450,
            confirmed_revenue_minor: 25000000,
            recent_activity: [
                {
                    id: 'act-1',
                    type: 'VENUE_CREATED',
                    title: 'IMAX Screen 1',
                    subtitle: 'Venue Created',
                    timestamp: new Date().toISOString()
                }
            ]
        };

        vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue({ metrics: mockMetrics });

        renderWithRouter(<AdminDashboard />);

        expect(screen.getByText(/Platform Operations Console/i)).toBeInTheDocument();
        await waitFor(() => {
            expect(screen.getByText('8')).toBeInTheDocument();
            expect(screen.getByText('1200')).toBeInTheDocument();
            expect(screen.getByText('15')).toBeInTheDocument();
            expect(screen.getByText('IMAX Screen 1')).toBeInTheDocument();
        });
    });

    it('2. Admin Venues List renders venues table with search and capacity', async () => {
        const mockVenues: AdminVenueListItem[] = [
            {
                id: 'venue-1',
                name: 'Grand Cinema Hall 1',
                is_archived: false,
                total_capacity: 180,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                categories: [
                    { id: 'c1', name: 'STANDARD', seat_count: 120 },
                    { id: 'c2', name: 'VIP', seat_count: 60 }
                ],
                upcoming_shows_count: 3,
                total_shows_count: 5
            }
        ];

        vi.mocked(adminApi.getVenues).mockResolvedValue({ venues: mockVenues });

        renderWithRouter(<AdminVenuesList />);

        expect(screen.getByText(/Venue Management/i)).toBeInTheDocument();
        await waitFor(() => {
            expect(screen.getByText('Grand Cinema Hall 1')).toBeInTheDocument();
            expect(screen.getByText('180 seats')).toBeInTheDocument();
            expect(screen.getByText('Active')).toBeInTheDocument();
        });
    });

    it('3. Admin Create Venue renders step-by-step wizard and seat layout builder', async () => {
        renderWithRouter(<AdminCreateVenue />, '/admin/venues/new');

        expect(screen.getByText(/Create New Venue/i)).toBeInTheDocument();
        expect(screen.getByPlaceholderText(/e.g., Grand Cinema Screen 1/i)).toBeInTheDocument();
        expect(screen.getByText(/Cinema Screen/i)).toBeInTheDocument();
        expect(screen.getByText(/Capacity Breakdown/i)).toBeInTheDocument();
    });

    it('4. Admin Venue Details renders overview, capacity summary, and scheduled shows', async () => {
        const mockDetail: AdminVenueDetail = {
            id: 'venue-123',
            name: 'PVR IMAX Screen',
            is_archived: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            total_capacity: 100,
            has_shows: true,
            total_shows_count: 1,
            categories: [
                { id: 'c1', name: 'STANDARD' },
                { id: 'c2', name: 'PREMIUM' }
            ],
            seats: [
                { row: 'A', col: '1', categoryName: 'PREMIUM' },
                { row: 'A', col: '2', categoryName: 'PREMIUM' },
                { row: 'B', col: '1', categoryName: 'STANDARD' }
            ],
            upcoming_shows: [
                {
                    id: 'show-1',
                    event_id: 'ev-1',
                    event_title: 'Avengers: Endgame',
                    event_type: 'MOVIE',
                    start_time: new Date().toISOString(),
                    end_time: new Date().toISOString(),
                    total_seats: 100,
                    booked_seats: 45
                }
            ]
        };

        vi.mocked(adminApi.getVenue).mockResolvedValue({ venue: mockDetail });

        render(
            <MemoryRouter initialEntries={['/admin/venues/venue-123']}>
                <Routes>
                    <Route path="/admin/venues/:venueId" element={<AdminVenueDetails />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('PVR IMAX Screen')).toBeInTheDocument();
            expect(screen.getByText('100')).toBeInTheDocument();
            expect(screen.getByText(/Avengers: Endgame/i)).toBeInTheDocument();
        });
    });

    it('5. CASE 1: Venue without scheduled shows is fully EDITABLE with Save Layout enabled', async () => {
        const mockDetail: AdminVenueDetail = {
            id: 'venue-editable',
            name: 'Brand New Screen',
            is_archived: false,
            has_shows: false,
            total_shows_count: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            total_capacity: 2,
            categories: [{ id: 'c1', name: 'STANDARD' }],
            seats: [
                { row: 'A', col: '1', categoryName: 'STANDARD' },
                { row: 'A', col: '2', categoryName: 'STANDARD' }
            ],
            upcoming_shows: []
        };

        vi.mocked(adminApi.getVenue).mockResolvedValue({ venue: mockDetail });

        render(
            <MemoryRouter initialEntries={['/admin/venues/venue-editable/layout']}>
                <Routes>
                    <Route path="/admin/venues/:venueId/layout" element={<AdminVenueLayout />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Brand New Screen — Seat Topology/i)).toBeInTheDocument();
            const saveBtn = screen.getByRole('button', { name: /Save Layout/i });
            expect(saveBtn).not.toBeDisabled();
            expect(screen.getByText(/Active Tier:/i)).toBeInTheDocument();
            expect(screen.getByPlaceholderText('+ New Tier')).toBeInTheDocument();
            expect(screen.getByText(/Rows:/i)).toBeInTheDocument();
            expect(screen.getByText(/Columns:/i)).toBeInTheDocument();
        });
    });

    it('6. CASE 2: Venue with scheduled shows is READ-ONLY with Save Layout disabled', async () => {
        const mockDetailWithShows: AdminVenueDetail = {
            id: 'venue-locked',
            name: 'CineTicket Grand Cinema',
            is_archived: false,
            has_shows: true,
            total_shows_count: 3,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            total_capacity: 48,
            categories: [
                { id: 'c1', name: 'STANDARD' },
                { id: 'c2', name: 'PREMIUM' }
            ],
            seats: [
                { row: 'A', col: '1', categoryName: 'PREMIUM' }
            ],
            upcoming_shows: [
                {
                    id: 's-1',
                    event_id: 'e-1',
                    event_title: 'Inception',
                    event_type: 'MOVIE',
                    start_time: new Date().toISOString(),
                    end_time: new Date().toISOString(),
                    total_seats: 48,
                    booked_seats: 10
                }
            ]
        };

        vi.mocked(adminApi.getVenue).mockResolvedValue({ venue: mockDetailWithShows });

        render(
            <MemoryRouter initialEntries={['/admin/venues/venue-locked/layout']}>
                <Routes>
                    <Route path="/admin/venues/:venueId/layout" element={<AdminVenueLayout />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/CineTicket Grand Cinema — Seat Topology/i)).toBeInTheDocument();
        });

        expect(screen.getByText(/READ ONLY \(LOCKED\)/i)).toBeInTheDocument();
        expect(screen.getByText(/Topology Locked:/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Duplicate as New Venue/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Save Layout/i })).toBeDisabled();
        expect(screen.getByText(/Configured Tiers:/i)).toBeInTheDocument();
        expect(screen.queryByPlaceholderText('+ New Tier')).not.toBeInTheDocument();
        expect(screen.queryByText('Rows:')).not.toBeInTheDocument();
    });

    it('7. CASE 3: Race condition (409 Conflict on Save) switches editor to read-only with safety banner', async () => {
        const mockDetail: AdminVenueDetail = {
            id: 'venue-race',
            name: 'Screen Beta',
            is_archived: false,
            has_shows: false,
            total_shows_count: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            total_capacity: 1,
            categories: [{ id: 'c1', name: 'STANDARD' }],
            seats: [{ row: 'A', col: '1', categoryName: 'STANDARD' }],
            upcoming_shows: []
        };

        vi.mocked(adminApi.getVenue).mockResolvedValue({ venue: mockDetail });
        
        const conflictErr: any = new Error('Cannot modify layout of a venue with existing scheduled shows. Create a new venue or archive this venue to preserve historical show topology.');
        conflictErr.status = 409;
        vi.mocked(adminApi.updateVenueLayout).mockRejectedValue(conflictErr);

        render(
            <MemoryRouter initialEntries={['/admin/venues/venue-race/layout']}>
                <Routes>
                    <Route path="/admin/venues/:venueId/layout" element={<AdminVenueLayout />} />
                </Routes>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Screen Beta — Seat Topology/i)).toBeInTheDocument();
        });

        const saveBtn = screen.getByRole('button', { name: /Save Layout/i });
        expect(saveBtn).not.toBeDisabled();

        fireEvent.click(saveBtn);

        await waitFor(() => {
            expect(screen.getByText(/Cannot modify layout of a venue with existing scheduled shows/i)).toBeInTheDocument();
            expect(screen.getByText(/READ ONLY \(LOCKED\)/i)).toBeInTheDocument();
            expect(screen.getByRole('button', { name: /Save Layout/i })).toBeDisabled();
        });
    });
});
