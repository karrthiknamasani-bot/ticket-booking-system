import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { upsertPricing, getPricing } from '../controllers/pricingController.js';

const router = Router({ mergeParams: true });

router.use(requireAuth);
router.use(requireRole('ORGANISER'));

router.put('/', upsertPricing);
router.post('/', upsertPricing);
router.get('/', getPricing);

export { router as pricingRouter };
