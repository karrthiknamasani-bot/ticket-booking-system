import { Request, Response } from 'express';
import { 
    listAdminVenues, 
    getVenueById, 
    createVenueWithLayout, 
    updateVenue,
    setVenueArchived,
    updateVenueLayout,
    listSeatCategoriesByVenue,
    createSeatCategory,
    updateSeatCategory,
    getAdminDashboardMetrics
} from '../repositories/venueRepository.js';
import { CreateVenueRequestDTO, UpdateVenueDTO, UpdateVenueLayoutDTO } from '../types/venue.js';

export const getVenues = async (req: Request, res: Response) => {
    try {
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const status = (req.query.status === 'active' || req.query.status === 'archived' || req.query.status === 'all') 
            ? req.query.status 
            : undefined;

        const venues = await listAdminVenues({ search, status });
        return res.status(200).json({ venues });
    } catch (err: any) {
        console.error('Error listing venues:', err.message);
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve venues' } });
    }
};

export const getVenue = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId || !venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid venue ID format' } });
        }
        
        const venue = await getVenueById(venueId);
        if (!venue) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Venue not found' } });
        }

        return res.status(200).json({ venue });
    } catch (err: any) {
        console.error('Error retrieving venue:', err.message);
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve venue' } });
    }
};

export const createVenue = async (req: Request, res: Response) => {
    try {
        const body = req.body as CreateVenueRequestDTO;
        
        if (!body.name || typeof body.name !== 'string' || body.name.trim() === '') {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Venue name is required' } });
        }
        
        if (!Array.isArray(body.categories) || body.categories.length === 0) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'At least one seat category is required' } });
        }

        const categoryNames = new Set(body.categories.map(c => c.name?.trim().toUpperCase()));
        if (categoryNames.size !== body.categories.length) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Category names must be unique within a venue' } });
        }

        if (!Array.isArray(body.seats) || body.seats.length === 0) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'At least one seat is required in the layout' } });
        }

        const seatIdentities = new Set<string>();
        for (const seat of body.seats) {
            if (!seat.row || !seat.col || !seat.categoryName) {
                return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Each seat must have row, col, and categoryName' } });
            }
            const trimmedCat = seat.categoryName.trim().toUpperCase();
            if (!categoryNames.has(trimmedCat)) {
                return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: `Category '${seat.categoryName}' referenced by seat not found in categories list` } });
            }
            const rowClean = seat.row.trim().toUpperCase();
            const colClean = seat.col.trim();
            const identity = `${rowClean}-${colClean}`;
            if (seatIdentities.has(identity)) {
                return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: `Duplicate seat coordinate found: Row ${rowClean}, Col ${colClean}` } });
            }
            seatIdentities.add(identity);
        }

        const venueId = await createVenueWithLayout(
            body.name.trim(), 
            body.categories.map(c => ({ name: c.name.trim() })), 
            body.seats.map(s => ({ row: s.row.trim().toUpperCase(), col: s.col.trim(), categoryName: s.categoryName.trim() }))
        );
        const venueDetails = await getVenueById(venueId);
        
        return res.status(201).json({ venue: venueDetails });
    } catch (err: any) {
        console.error('Error creating venue:', err.message);
        if (err.code === '23505') {
            return res.status(409).json({ error: { code: 'CONFLICT', message: 'A conflicting record already exists' } });
        }
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create venue' } });
    }
};

export const updateVenueHandler = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId || !venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid venue ID format' } });
        }

        const body = req.body as UpdateVenueDTO;
        if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim() === '')) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Venue name cannot be empty' } });
        }

        const venue = await updateVenue(venueId, body);
        if (!venue) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Venue not found' } });
        }

        const details = await getVenueById(venueId);
        return res.status(200).json({ venue: details });
    } catch (err: any) {
        console.error('Error updating venue:', err.message);
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update venue' } });
    }
};

export const deleteVenueHandler = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId || !venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid venue ID format' } });
        }

        // Safe archival (sets is_archived = true)
        const venue = await setVenueArchived(venueId, true);
        if (!venue) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Venue not found' } });
        }

        return res.status(200).json({ 
            message: 'Venue successfully archived',
            venue: {
                id: venue.id,
                name: venue.name,
                is_archived: venue.is_archived
            }
        });
    } catch (err: any) {
        console.error('Error archiving venue:', err.message);
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to archive venue' } });
    }
};

export const updateVenueLayoutHandler = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId || !venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid venue ID format' } });
        }

        const body = req.body as UpdateVenueLayoutDTO;
        if (!Array.isArray(body.categories) || body.categories.length === 0) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'At least one seat category is required' } });
        }

        const categoryNames = new Set(body.categories.map(c => c.name?.trim().toUpperCase()));
        if (categoryNames.size !== body.categories.length) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Category names must be unique within a venue' } });
        }

        if (!Array.isArray(body.seats) || body.seats.length === 0) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Layout must contain at least one seat' } });
        }

        const seatIdentities = new Set<string>();
        for (const seat of body.seats) {
            if (!seat.row || !seat.col || !seat.categoryName) {
                return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Each seat must have row, col, and categoryName' } });
            }
            const trimmedCat = seat.categoryName.trim().toUpperCase();
            if (!categoryNames.has(trimmedCat)) {
                return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: `Category '${seat.categoryName}' referenced by seat not found in categories list` } });
            }
            const rowClean = seat.row.trim().toUpperCase();
            const colClean = seat.col.trim();
            const identity = `${rowClean}-${colClean}`;
            if (seatIdentities.has(identity)) {
                return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: `Duplicate seat coordinate found: Row ${rowClean}, Col ${colClean}` } });
            }
            seatIdentities.add(identity);
        }

        const updatedDetails = await updateVenueLayout(
            venueId,
            body.categories.map(c => ({ id: c.id, name: c.name.trim() })),
            body.seats.map(s => ({ row: s.row.trim().toUpperCase(), col: s.col.trim(), categoryName: s.categoryName.trim() }))
        );

        return res.status(200).json({ venue: updatedDetails });
    } catch (err: any) {
        console.error('Error updating venue layout:', err.message);
        if (err.message.includes('NOT_FOUND')) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Venue not found' } });
        }
        if (err.message.includes('VALIDATION_FAILED')) {
            return res.status(409).json({ error: { code: 'CONFLICT', message: err.message.replace('VALIDATION_FAILED: ', '') } });
        }
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update venue layout' } });
    }
};

export const listVenueCategoriesHandler = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId || !venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid venue ID format' } });
        }

        const categories = await listSeatCategoriesByVenue(venueId);
        return res.status(200).json({ categories });
    } catch (err: any) {
        console.error('Error listing categories:', err.message);
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve categories' } });
    }
};

export const createVenueCategoryHandler = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId || !venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid venue ID format' } });
        }

        const name = req.body?.name;
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Category name is required' } });
        }

        const category = await createSeatCategory(venueId, name.trim());
        return res.status(201).json({ category });
    } catch (err: any) {
        console.error('Error creating category:', err.message);
        if (err.message.includes('NOT_FOUND')) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Venue not found' } });
        }
        if (err.code === '23505') {
            return res.status(409).json({ error: { code: 'CONFLICT', message: 'Category name already exists for this venue' } });
        }
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create category' } });
    }
};

export const updateVenueCategoryHandler = async (req: Request, res: Response) => {
    try {
        const venueId = req.params.venueId as string;
        const categoryId = req.params.categoryId as string;
        if (!venueId || !categoryId) {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Invalid IDs' } });
        }

        const name = req.body?.name;
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Category name is required' } });
        }

        const category = await updateSeatCategory(venueId, categoryId, name.trim());
        if (!category) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Category or venue not found' } });
        }

        return res.status(200).json({ category });
    } catch (err: any) {
        console.error('Error updating category:', err.message);
        if (err.code === '23505') {
            return res.status(409).json({ error: { code: 'CONFLICT', message: 'Category name already exists for this venue' } });
        }
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update category' } });
    }
};

export const getAdminDashboardMetricsHandler = async (_req: Request, res: Response) => {
    try {
        const metrics = await getAdminDashboardMetrics();
        return res.status(200).json({ metrics });
    } catch (err: any) {
        console.error('Error fetching admin metrics:', err.message);
        return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve admin dashboard metrics' } });
    }
};

