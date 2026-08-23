import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventCard } from '../components/customer/EventCard';
import { Event } from '../types/customer';
import { AdminNavbar } from '../components/admin/AdminNavbar';
import { OrganiserNavbar } from '../components/organiser/OrganiserNavbar';
import { getAssetUrl } from '../utils/assets';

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

describe('CineTicket F9.1: Frontend Posters & Portal Navigation Suite', () => {
    it('1. getAssetUrl helper prepends API_BASE_URL to relative upload paths and preserves external URLs', () => {
        expect(getAssetUrl(null)).toBeUndefined();
        expect(getAssetUrl(undefined)).toBeUndefined();
        expect(getAssetUrl('https://images.unsplash.com/photo-123')).toBe('https://images.unsplash.com/photo-123');
        expect(getAssetUrl('/uploads/posters/poster-1.webp')).toBe('http://localhost:3000/uploads/posters/poster-1.webp');
        expect(getAssetUrl('uploads/posters/poster-2.png')).toBe('http://localhost:3000/uploads/posters/poster-2.png');
    });

    it('2. EventCard renders uploaded poster image using getAssetUrl', () => {
        const mockEvent: Event = {
            id: 'ev-1',
            title: 'Interstellar IMAX',
            type: 'MOVIE',
            description: 'Sci-fi classic',
            poster_url: '/uploads/posters/interstellar.webp',
            status: 'PUBLISHED',
            organiser_id: 'org-1',
            created_at: new Date().toISOString()
        };

        render(
            <MemoryRouter>
                <EventCard event={mockEvent} />
            </MemoryRouter>
        );

        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('src', 'http://localhost:3000/uploads/posters/interstellar.webp');
        expect(img).toHaveAttribute('alt', 'Interstellar IMAX');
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
