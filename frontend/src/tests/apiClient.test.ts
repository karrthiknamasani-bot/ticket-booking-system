import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ApiClient } from '../api/client';

describe('ApiClient', () => {
    let client: ApiClient;

    beforeEach(() => {
        client = new ApiClient('http://test-api.local');
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('injects Bearer token from localStorage when present', async () => {
        localStorage.setItem('cineticket_token', 'test-jwt-token-123');

        const mockFetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ status: 'ok' }),
        });
        globalThis.fetch = mockFetch;

        await client.get('/test-endpoint');

        expect(mockFetch).toHaveBeenCalledWith(
            'http://test-api.local/test-endpoint',
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: 'Bearer test-jwt-token-123',
                    'Content-Type': 'application/json',
                }),
            })
        );
    });

    it('handles query parameters accurately', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ([]),
        });
        globalThis.fetch = mockFetch;

        await client.get('/customer/events', {
            params: { type: 'MOVIE', search: 'matrix' },
        });

        expect(mockFetch).toHaveBeenCalledWith(
            'http://test-api.local/customer/events?type=MOVIE&search=matrix',
            expect.anything()
        );
    });

    it('extracts error messages from 400/401/409 responses', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 401,
            json: async () => ({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }),
        });

        await expect(client.post('/auth/login', { email: 'a@b.com', password: 'wrong' })).rejects.toMatchObject({
            message: 'Invalid email or password',
            status: 401,
            code: 'INVALID_CREDENTIALS',
        });
    });

    it('throws network error when fetch fails', async () => {
        globalThis.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

        await expect(client.get('/health')).rejects.toMatchObject({
            message: 'Unable to connect to CineTicket server. Please check that backend is running.',
            status: 0,
            code: 'NETWORK_ERROR',
        });
    });
});
