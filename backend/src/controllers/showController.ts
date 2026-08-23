import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { showRepo } from '../repositories/showRepository.js';
import { CreateShowRequestDTO, UpdateShowRequestDTO } from '../types/show.js';
import { pool } from '../db/pool.js';

export const createShow = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;
        const { venue_id, start_time, end_time, booking_ends_at } = req.body as CreateShowRequestDTO;

        if (!venue_id || !start_time || !end_time || !booking_ends_at) {
            res.status(400).json({ error: 'Missing required show fields' });
            return;
        }

        const start = new Date(start_time);
        const end = new Date(end_time);
        const cutoff = new Date(booking_ends_at);

        if (isNaN(start.getTime()) || isNaN(end.getTime()) || isNaN(cutoff.getTime())) {
            res.status(400).json({ error: 'Invalid date formats' });
            return;
        }

        if (end <= start) {
            res.status(400).json({ error: 'End time must be after start time' });
            return;
        }

        if (cutoff > start) {
            res.status(400).json({ error: 'Booking ends at must be before or equal to start time' });
            return;
        }

        const result = await showRepo.createShowWithSeats(
            eventId,
            venue_id,
            start.toISOString(),
            end.toISOString(),
            cutoff.toISOString(),
            organiserId
        );

        res.status(201).json(result.show);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('FORBIDDEN:')) {
            res.status(403).json({ error: error.message.replace('FORBIDDEN: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
            return;
        }
        console.error('Create Show Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const listShows = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        const eventCheck = await pool.query('SELECT organiser_id FROM Events WHERE id = $1', [eventId]);
        if (eventCheck.rowCount === 0) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }
        if (eventCheck.rows[0].organiser_id !== organiserId) {
            res.status(403).json({ error: 'Forbidden: You do not own this event' });
            return;
        }

        const shows = await showRepo.listShows(eventId, organiserId);
        res.status(200).json(shows);
    } catch (error: any) {
        console.error('List Shows Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getShow = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const showId = req.params.showId as string;
        const organiserId = req.user!.userId;

        const show = await showRepo.getShow(eventId, showId, organiserId);
        if (!show) {
            res.status(404).json({ error: 'Show not found' });
            return;
        }

        res.status(200).json(show);
    } catch (error: any) {
        console.error('Get Show Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateShow = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const showId = req.params.showId as string;
        const organiserId = req.user!.userId;
        const updates = req.body as UpdateShowRequestDTO;

        const updated = await showRepo.updateShow(eventId, showId, organiserId, updates);
        if (!updated) {
            res.status(404).json({ error: 'Show not found' });
            return;
        }

        res.status(200).json(updated);
    } catch (error: any) {
        if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
            return;
        }
        console.error('Update Show Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const deleteShow = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const showId = req.params.showId as string;
        const organiserId = req.user!.userId;

        await showRepo.deleteShow(eventId, showId, organiserId);
        res.status(200).json({ message: 'Show permanently deleted successfully' });
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('FORBIDDEN:')) {
            res.status(403).json({ error: error.message.replace('FORBIDDEN: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
            return;
        }
        console.error('Delete Show Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const cancelShow = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const showId = req.params.showId as string;
        const organiserId = req.user!.userId;

        const result = await showRepo.cancelShow(eventId, showId, organiserId);
        res.status(200).json({
            message: 'Show cancelled successfully. Customer bookings and history have been preserved.',
            show: result.show,
            affected_bookings_count: result.affected_bookings_count
        });
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('FORBIDDEN:')) {
            res.status(403).json({ error: error.message.replace('FORBIDDEN: ', '') });
            return;
        }
        console.error('Cancel Show Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
