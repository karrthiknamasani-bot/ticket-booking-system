import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { analyticsRepo } from '../repositories/analyticsRepository.js';

export const getBookingSummary = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!eventId || !eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const isOwner = await analyticsRepo.checkEventOwnership(organiserId, eventId);
        if (!isOwner) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }

        const summary = await analyticsRepo.getBookingSummary(eventId);
        res.status(200).json(summary);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: 'Event not found' });
        } else {
            console.error('Get Booking Summary Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const getRevenue = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!eventId || !eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const isOwner = await analyticsRepo.checkEventOwnership(organiserId, eventId);
        if (!isOwner) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }

        const revenue = await analyticsRepo.getRevenue(eventId);
        res.status(200).json(revenue);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: 'Event not found' });
        } else {
            console.error('Get Revenue Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const getEventFullSummary = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!eventId || !eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const isOwner = await analyticsRepo.checkEventOwnership(organiserId, eventId);
        if (!isOwner) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }

        const fullSummary = await analyticsRepo.getFullEventSummary(eventId);
        res.status(200).json(fullSummary);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: 'Event not found' });
        } else {
            console.error('Get Event Full Summary Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};
