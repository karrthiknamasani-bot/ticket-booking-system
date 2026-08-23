import { api } from './client';
import { 
    AdminDashboardMetrics, 
    AdminVenueListItem, 
    AdminVenueDetail, 
    CreateVenuePayload, 
    UpdateVenuePayload, 
    UpdateLayoutPayload, 
    AdminSeatCategory 
} from '../types/admin';

export const adminApi = {
    getDashboardMetrics: (): Promise<{ metrics: AdminDashboardMetrics }> => {
        return api.get<{ metrics: AdminDashboardMetrics }>('/admin/dashboard/metrics');
    },

    getVenues: (params?: { search?: string; status?: string }): Promise<{ venues: AdminVenueListItem[] }> => {
        const searchParams = new URLSearchParams();
        if (params?.search) searchParams.append('search', params.search);
        if (params?.status) searchParams.append('status', params.status);
        const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
        return api.get<{ venues: AdminVenueListItem[] }>(`/admin/venues${query}`);
    },

    getVenue: (venueId: string): Promise<{ venue: AdminVenueDetail }> => {
        return api.get<{ venue: AdminVenueDetail }>(`/admin/venues/${venueId}`);
    },

    createVenue: (data: CreateVenuePayload): Promise<{ venue: AdminVenueDetail }> => {
        return api.post<{ venue: AdminVenueDetail }>('/admin/venues', data);
    },

    updateVenue: (venueId: string, data: UpdateVenuePayload): Promise<{ venue: AdminVenueDetail }> => {
        return api.patch<{ venue: AdminVenueDetail }>(`/admin/venues/${venueId}`, data);
    },

    archiveVenue: (venueId: string): Promise<{ message: string; venue: { id: string; name: string; is_archived: boolean } }> => {
        return api.delete<{ message: string; venue: { id: string; name: string; is_archived: boolean } }>(`/admin/venues/${venueId}`);
    },

    updateVenueLayout: (venueId: string, data: UpdateLayoutPayload): Promise<{ venue: AdminVenueDetail }> => {
        return api.put<{ venue: AdminVenueDetail }>(`/admin/venues/${venueId}/layout`, data);
    },

    getVenueCategories: (venueId: string): Promise<{ categories: AdminSeatCategory[] }> => {
        return api.get<{ categories: AdminSeatCategory[] }>(`/admin/venues/${venueId}/seat-categories`);
    },

    createVenueCategory: (venueId: string, name: string): Promise<{ category: AdminSeatCategory }> => {
        return api.post<{ category: AdminSeatCategory }>(`/admin/venues/${venueId}/seat-categories`, { name });
    },

    updateVenueCategory: (venueId: string, categoryId: string, name: string): Promise<{ category: AdminSeatCategory }> => {
        return api.patch<{ category: AdminSeatCategory }>(`/admin/venues/${venueId}/seat-categories/${categoryId}`, { name });
    }
};
