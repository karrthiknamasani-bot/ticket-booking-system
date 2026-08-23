import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getWaitlistOffers, getWaitlistOfferById, acceptWaitlistOffer } from '../controllers/waitlistController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('CUSTOMER'));

router.get('/', getWaitlistOffers);
router.get('/:offerId', getWaitlistOfferById);
router.post('/:offerId/accept', acceptWaitlistOffer);

export const waitlistOfferRouter = router;
