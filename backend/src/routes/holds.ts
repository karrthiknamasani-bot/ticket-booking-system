import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createHold, getHold, cancelHold } from '../controllers/holdController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('CUSTOMER'));

router.post('/', createHold);
router.get('/:holdId', getHold);
router.delete('/:holdId', cancelHold);

export { router as holdRouter };
