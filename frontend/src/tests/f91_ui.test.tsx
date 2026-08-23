import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventCard } from '../components/customer/EventCard';
import { Event } from '../types/customer';
import { AdminNavbar } from '../components/admin/AdminNavbar';
import { OrganiserNavbar } from '../components/organiser/OrganiserNavbar';

vi.mock('../auth/AuthContext', () => ({
    useAuth: () => ({
        user: {
            id: 'u1',
            email: 'admin@cineticket.test',
            role: 'ADMIN'
        },
        isAuthenticated: true,
        logout: vi.fn()
    })
}));

describe('CineTicket F9.1: Frontend Clean Event Cards & Portal Navigation Suite', () => {
    it('1. EventCard renders event title and movie category icon badge cleanly', () => {
        const mockEvent: Event = {
            id: 'ev-1',
            title: 'Interstellar IMAX',
            type: 'MOVIE',
            description: 'Sci-fi classic',
            status: 'PUBLISHED',
            organiser_id: 'org-1',
            created_at: new Date().toISOString()
        };

        render(
            <MemoryRouter>
                <EventCard event={mockEvent} />
            </MemoryRouter>
        );

        expect(screen.getByText('Interstellar IMAX')).toBeInTheDocument();
        expect(screen.getByText('MOVIE')).toBeInTheDocument();
    });

    it('3. AdminNavbar renders "Customer Portal" navigation link', () => {
        render(
            <MemoryRouter>
                <AdminNavbar />
            </MemoryRouter>
        );

        const link = screen.getByRole('link', { name: /Customer Portal/i });
        expect(link).toBeInTheDocument();
        expect(link).toHaveAttribute('href', '/login');
    });

    it('4. OrganiserNavbar renders "Customer Portal" navigation link', () => {
        render(
            <MemoryRouter>
                <OrganiserNavbar />
            </MemoryRouter>
        );

        const links = screen.getAllByRole('link', { name: /Customer Portal/i });
        expect(links.length).toBeGreaterThanOrEqual(1);
        expect(links[0]).toHaveAttribute('href', '/login');
    });
});
