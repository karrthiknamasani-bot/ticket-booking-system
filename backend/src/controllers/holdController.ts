import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { HoldRepository } from '../repositories/holdRepository.js';
import { CreateHoldRequestDTO } from '../types/hold.js';

const holdRepo = new HoldRepository();

export const createHold = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const body = req.body as CreateHoldRequestDTO;

        if (!body.show_id || !body.show_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid show_id' });
            return;
        }
        
        if (!body.show_seat_ids || !Array.isArray(body.show_seat_ids) || body.show_seat_ids.length === 0) {
            res.status(400).json({ error: 'show_seat_ids array is required and must not be empty' });
            return;
        }

        for (const seatId of body.show_seat_ids) {
            if (!seatId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
                res.status(400).json({ error: `Invalid seat ID format: ${seatId}` });
                return;
            }
        }

        const hold = await holdRepo.createHold(customerId, body.show_id, body.show_seat_ids);
        res.status(201).json(hold);
    } catch (error: any) {
        if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else if (error.message && error.message.startsWith('CONFLICT:')) {
            res.status(409).json({ error: error.message.replace('CONFLICT: ', '') });
        } else {
            console.error('Create Hold Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const getHold = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const holdId = req.params.holdId as string;
        
        if (!holdId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid hold ID' });
            return;
        }

        const holdData = await holdRepo.getHold(holdId, customerId);
        
        if (!holdData) {
            res.status(404).json({ error: 'Hold not found' });
            return;
        }

        res.status(200).json(holdData);
    } catch (error: any) {
        console.error('Get Hold Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const cancelHold = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const holdId = req.params.holdId as string;
        
        if (!holdId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid hold ID' });
            return;
        }

        const hold = await holdRepo.cancelHold(holdId, customerId);
        res.status(200).json(hold);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else {
            console.error('Cancel Hold Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};
