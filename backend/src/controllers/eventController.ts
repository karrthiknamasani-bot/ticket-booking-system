import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { eventRepo } from '../repositories/eventRepository.js';
import { CreateEventRequestDTO, UpdateEventRequestDTO } from '../types/event.js';
import { pool } from '../db/pool.js';
import { uploadImageBuffer, deleteCloudinaryImage } from '../services/cloudinaryService.js';

export const createEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { title, type, description } = req.body as CreateEventRequestDTO;
        const organiserId = req.user!.userId;

        if (!title || typeof title !== 'string' || title.trim() === '') {
            res.status(400).json({ error: 'Title is required' });
            return;
        }

        if (!type || (type !== 'MOVIE' && type !== 'CONCERT')) {
            res.status(400).json({ error: 'Type must be either MOVIE or CONCERT' });
            return;
        }

        const event = await eventRepo.create(title.trim(), type, organiserId, description);
        res.status(201).json(event);
    } catch (error: any) {
        console.error('Create Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        // Check if event exists at all
        const checkRes = await pool.query('SELECT organiser_id FROM Events WHERE id = $1', [eventId]);
        if (checkRes.rowCount === 0) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }
        if (checkRes.rows[0].organiser_id !== organiserId) {
            res.status(403).json({ error: 'Forbidden: You do not own this event' });
            return;
        }

        const event = await eventRepo.getById(eventId, organiserId);
        res.status(200).json(event);
    } catch (error: any) {
        console.error('Get Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const listEvents = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const organiserId = req.user!.userId;
        const statusFilter = req.query.status as string | undefined;
        const events = await eventRepo.listByOrganiserWithStats(organiserId, statusFilter);
        res.status(200).json(events);
    } catch (error: any) {
        console.error('List Events Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getDashboardMetrics = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const organiserId = req.user!.userId;
        const metrics = await eventRepo.getOrganiserDashboardMetrics(organiserId);
        res.status(200).json(metrics);
    } catch (error: any) {
        console.error('Get Dashboard Metrics Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;
        const updates = req.body as UpdateEventRequestDTO;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        if (updates.type && updates.type !== 'MOVIE' && updates.type !== 'CONCERT') {
            res.status(400).json({ error: 'Type must be either MOVIE or CONCERT' });
            return;
        }

        if (updates.status && updates.status !== 'DRAFT' && updates.status !== 'PUBLISHED' && updates.status !== 'ARCHIVED') {
            res.status(400).json({ error: 'Status must be DRAFT, PUBLISHED, or ARCHIVED' });
            return;
        }

        // Check ownership
        const checkRes = await pool.query('SELECT organiser_id FROM Events WHERE id = $1', [eventId]);
        if (checkRes.rowCount === 0) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }
        if (checkRes.rows[0].organiser_id !== organiserId) {
            res.status(403).json({ error: 'Forbidden: You do not own this event' });
            return;
        }

        const updated = await eventRepo.update(eventId, organiserId, updates);
        res.status(200).json(updated);
    } catch (error: any) {
        if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
            return;
        }
        console.error('Update Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const archiveEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const checkRes = await pool.query('SELECT organiser_id FROM Events WHERE id = $1', [eventId]);
        if (checkRes.rowCount === 0) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }
        if (checkRes.rows[0].organiser_id !== organiserId) {
            res.status(403).json({ error: 'Forbidden: You do not own this event' });
            return;
        }

        const archived = await eventRepo.archiveEvent(eventId, organiserId);
        res.status(200).json({ message: 'Event archived successfully', event: archived });
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('FORBIDDEN:')) {
            res.status(403).json({ error: error.message.replace('FORBIDDEN: ', '') });
            return;
        }
        console.error('Archive Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const deleteEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const checkRes = await pool.query('SELECT organiser_id FROM Events WHERE id = $1', [eventId]);
        if (checkRes.rowCount === 0) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }
        if (checkRes.rows[0].organiser_id !== organiserId) {
            res.status(403).json({ error: 'Forbidden: You do not own this event' });
            return;
        }

        // Get event before deletion to retrieve poster_url for cleanup
        const eventToDelete = await eventRepo.getById(eventId, organiserId);

        await eventRepo.deleteEvent(eventId, organiserId);

        // If event had a Cloudinary poster, clean it up safely
        if (eventToDelete?.poster_url) {
            deleteCloudinaryImage(eventToDelete.poster_url).catch((err) => {
                console.warn('Deleted event poster cleanup error (non-fatal):', err.message);
            });
        }

        res.status(200).json({ message: 'Event permanently deleted successfully' });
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
        console.error('Delete Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const uploadPoster = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        if (!req.file || !req.file.buffer) {
            res.status(400).json({ error: 'No file uploaded or invalid file format' });
            return;
        }

        // Fetch existing event to check for old Cloudinary poster cleanup
        const existingEvent = await eventRepo.getById(eventId, organiserId);
        if (!existingEvent) {
            res.status(404).json({ error: 'Event not found or unauthorized' });
            return;
        }

        // Upload buffer directly to Cloudinary
        const uploadResult = await uploadImageBuffer(req.file.buffer, 'cineticket/posters');
        const posterUrl = uploadResult.secure_url;

        const updatedEvent = await eventRepo.update(eventId, organiserId, { poster_url: posterUrl });

        if (!updatedEvent) {
            res.status(404).json({ error: 'Event not found or unauthorized' });
            return;
        }

        // If replacing an old Cloudinary poster, clean up old asset asynchronously
        if (existingEvent.poster_url && existingEvent.poster_url !== posterUrl) {
            deleteCloudinaryImage(existingEvent.poster_url).catch((err) => {
                console.warn('Old poster cleanup error (non-fatal):', err.message);
            });
        }

        res.status(200).json({ message: 'Poster uploaded successfully', poster_url: posterUrl, event: updatedEvent });
    } catch (error: any) {
        console.error('Upload Poster Error:', error);
        res.status(500).json({ error: error.message || 'Internal server error' });
    }
};

export const publishEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const organiserId = req.user!.userId;

        const updated = await eventRepo.update(eventId, organiserId, { status: 'PUBLISHED' });
        if (!updated) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }

        res.status(200).json({ message: 'Event published successfully', event: updated });
    } catch (error: any) {
        if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
            return;
        }
        if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
            return;
        }
        console.error('Publish Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
