import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
    createEvent,
    getEvent,
    listEvents,
    updateEvent,
    publishEvent,
    archiveEvent,
    deleteEvent
} from '../controllers/eventController.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('ORGANISER'));

router.post('/', createEvent);
router.get('/', listEvents);
router.get('/:eventId', getEvent);
router.put('/:eventId', updateEvent);
router.patch('/:eventId', updateEvent);
router.post('/:eventId/publish', publishEvent);
router.post('/:eventId/archive', archiveEvent);
router.patch('/:eventId/archive', archiveEvent);
router.delete('/:eventId', deleteEvent);

export { router as eventRouter };
