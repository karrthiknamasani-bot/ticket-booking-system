import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { joinWaitlist, leaveWaitlist, getWaitlists } from '../controllers/waitlistController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('CUSTOMER'));

router.post('/', joinWaitlist);
router.get('/', getWaitlists);
router.delete('/:waitlistId', leaveWaitlist);

export const waitlistRouter = router;
