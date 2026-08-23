import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createPaymentOrder } from '../controllers/paymentController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('CUSTOMER'));

router.post('/create-order', createPaymentOrder);

export { router as paymentRouter };
