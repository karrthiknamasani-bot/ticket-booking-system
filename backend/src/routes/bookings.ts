import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { 
    confirmBooking, 
    listBookings, 
    getBookingById, 
    cancelBooking, 
    resendBookingEmail, 
    resendCancellationEmail 
} from '../controllers/bookingController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('CUSTOMER'));

router.post('/', confirmBooking);
router.get('/', listBookings);
router.get('/:bookingId', getBookingById);
router.post('/:bookingId/cancel', cancelBooking);
router.post('/:bookingId/resend-email', resendBookingEmail);
router.post('/:bookingId/resend-cancellation-email', resendCancellationEmail);

export { router as bookingRouter };

