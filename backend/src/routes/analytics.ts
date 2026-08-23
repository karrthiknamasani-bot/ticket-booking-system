import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getBookingSummary, getRevenue, getEventFullSummary } from '../controllers/analyticsController.js';

const router = Router({ mergeParams: true });

router.use(requireAuth);
router.use(requireRole('ORGANISER'));

router.get('/booking-summary', getBookingSummary);
router.get('/revenue', getRevenue);
router.get('/summary', getEventFullSummary);

export { router as analyticsRouter };
