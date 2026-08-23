import { Router } from 'express';
import { 
    getVenues, 
    getVenue, 
    createVenue, 
    updateVenueHandler,
    deleteVenueHandler,
    updateVenueLayoutHandler,
    listVenueCategoriesHandler,
    createVenueCategoryHandler,
    updateVenueCategoryHandler
} from '../controllers/venueController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const venueRouter = Router();

// Strict ADMIN RBAC for all venue management routes
venueRouter.use(requireAuth);
venueRouter.use(requireRole('ADMIN'));

venueRouter.get('/', getVenues);
venueRouter.post('/', createVenue);
venueRouter.get('/:venueId', getVenue);
venueRouter.patch('/:venueId', updateVenueHandler);
venueRouter.delete('/:venueId', deleteVenueHandler);
venueRouter.put('/:venueId/layout', updateVenueLayoutHandler);

// Venue-scoped category management
venueRouter.get('/:venueId/seat-categories', listVenueCategoriesHandler);
venueRouter.post('/:venueId/seat-categories', createVenueCategoryHandler);
venueRouter.patch('/:venueId/seat-categories/:categoryId', updateVenueCategoryHandler);

