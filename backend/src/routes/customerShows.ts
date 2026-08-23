import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getCustomerShow, getCustomerShowSeats, getCustomerShowPricing } from '../controllers/customerDiscoveryController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('CUSTOMER'));

router.get('/:showId', getCustomerShow);
router.get('/:showId/seats', getCustomerShowSeats);
router.get('/:showId/pricing', getCustomerShowPricing);

export { router as customerShowRouter };
