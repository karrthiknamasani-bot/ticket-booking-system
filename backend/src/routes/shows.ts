import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { 
    createShow, 
    listShows, 
    getShow, 
    updateShow, 
    deleteShow, 
    cancelShow 
} from '../controllers/showController.js';

const router = Router({ mergeParams: true });

router.use(requireAuth);
router.use(requireRole('ORGANISER'));

router.post('/', createShow);
router.get('/', listShows);
router.get('/:showId', getShow);
router.put('/:showId', updateShow);
router.patch('/:showId', updateShow);
router.delete('/:showId', deleteShow);
router.post('/:showId/cancel', cancelShow);
router.patch('/:showId/cancel', cancelShow);

export { router as showRouter };
