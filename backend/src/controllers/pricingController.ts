import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { PricingRepository } from '../repositories/pricingRepository.js';
import { UpsertPricingRequestDTO } from '../types/pricing.js';

const pricingRepo = new PricingRepository();

export const upsertPricing = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const showId = req.params.showId as string;
        const organiserId = req.user!.userId;
        const body = req.body as UpsertPricingRequestDTO;
        
        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        if (!showId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid show ID' });
            return;
        }

        if (!body.pricing || !Array.isArray(body.pricing)) {
            res.status(400).json({ error: 'Invalid payload: pricing array is required' });
            return;
        }

        for (const row of body.pricing) {
            if (!row.category_id || typeof row.price_minor !== 'number') {
                res.status(400).json({ error: 'Invalid payload: each category row must contain category_id and price_minor' });
                return;
            }
            if (!row.category_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
                res.status(400).json({ error: `Invalid category ID: ${row.category_id}` });
                return;
            }
        }

        if (body.row_pricing && Array.isArray(body.row_pricing)) {
            for (const r of body.row_pricing) {
                if (!r.category_id || !r.row_label || typeof r.price_minor !== 'number') {
                    res.status(400).json({ error: 'Invalid payload: each row pricing item must contain row_label, category_id, and price_minor' });
                    return;
                }
            }
        }

        const pricing = await pricingRepo.upsertPricingMatrix(
            eventId, 
            showId, 
            organiserId, 
            body.pricing, 
            body.row_pricing || []
        );
        res.status(200).json(pricing);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else if (error.code === '23503') { 
            res.status(400).json({ error: 'Database constraint violation (e.g. invalid category for this venue)' });
        } else if (error.code === '23514') {
            res.status(400).json({ error: 'Price constraint violation (e.g. negative price)' });
        } else {
            console.error('Upsert Pricing Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const getPricing = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const showId = req.params.showId as string;
        const organiserId = req.user!.userId;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i) || 
            !showId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid ID formats' });
            return;
        }

        if (req.query.detailed === 'true') {
            const detailed = await pricingRepo.getPricingDetails(eventId, showId, organiserId);
            res.json(detailed);
            return;
        }

        const pricing = await pricingRepo.getPricingMatrix(eventId, showId, organiserId);
        res.json(pricing);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
            return;
        }
        console.error('Get Pricing Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
