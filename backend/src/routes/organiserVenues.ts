import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { listOrganiserVenues, getOrganiserVenue } from '../controllers/organiserVenueController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('ORGANISER'));

router.get('/', listOrganiserVenues);
router.get('/:venueId', getOrganiserVenue);

export { router as organiserVenueRouter };
