import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { waitlistRepo } from '../repositories/waitlistRepository.js';
import { JoinWaitlistRequestDTO } from '../types/waitlist.js';

export const joinWaitlist = async (req: AuthRequest, res: Response) => {
    try {
        const customerId = req.user!.userId;
        const body = req.body as JoinWaitlistRequestDTO;

        if (!body.show_id || !body.show_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid show_id' });
            return;
        }

        if (!body.category_id || !body.category_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid category_id' });
            return;
        }

        const quantity = body.quantity !== undefined ? Number(body.quantity) : 1;
        if (isNaN(quantity) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
            res.status(400).json({ error: 'Invalid quantity. Must be an integer between 1 and 10.' });
            return;
        }

        const result = await waitlistRepo.joinWaitlist(customerId, body.show_id, body.category_id, quantity);
        res.status(201).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
        } else {
            console.error('Join Waitlist Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const leaveWaitlist = async (req: AuthRequest, res: Response) => {
    try {
        const customerId = req.user!.userId;
        const waitlistId = req.params.waitlistId as string;

        if (!waitlistId || !waitlistId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid waitlist ID' });
            return;
        }

        const result = await waitlistRepo.leaveWaitlist(customerId, waitlistId);
        res.status(200).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else {
            console.error('Leave Waitlist Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const getWaitlists = async (req: AuthRequest, res: Response) => {
    try {
        const customerId = req.user!.userId;
        const results = await waitlistRepo.getWaitlists(customerId);
        res.status(200).json(results);
    } catch (error) {
        console.error('Get Waitlists Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getWaitlistOffers = async (req: AuthRequest, res: Response) => {
    try {
        const customerId = req.user!.userId;
        const results = await waitlistRepo.getWaitlistOffers(customerId);
        res.status(200).json(results);
    } catch (error) {
        console.error('Get Waitlist Offers Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getWaitlistOfferById = async (req: AuthRequest, res: Response) => {
    try {
        const customerId = req.user!.userId;
        const offerId = req.params.offerId as string;

        if (!offerId || !offerId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid offer ID' });
            return;
        }

        const result = await waitlistRepo.getWaitlistOfferById(customerId, offerId);
        res.status(200).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('FORBIDDEN:')) {
            res.status(403).json({ error: error.message.replace('FORBIDDEN: ', '') });
        } else {
            console.error('Get Waitlist Offer By ID Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const acceptWaitlistOffer = async (req: AuthRequest, res: Response) => {
    try {
        const customerId = req.user!.userId;
        const offerId = req.params.offerId as string;
        const { idempotency_key } = req.body || {};

        if (!offerId || !offerId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid offer ID' });
            return;
        }

        const result = await waitlistRepo.acceptWaitlistOffer(customerId, offerId, idempotency_key);
        res.status(201).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('FORBIDDEN:')) {
            res.status(403).json({ error: error.message.replace('FORBIDDEN: ', '') });
        } else if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else {
            console.error('Accept Waitlist Offer Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};
