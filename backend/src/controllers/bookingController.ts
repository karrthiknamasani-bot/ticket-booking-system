import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { BookingRepository } from '../repositories/bookingRepository.js';
import { CreateBookingRequestDTO } from '../types/booking.js';
import { razorpayService } from '../services/razorpayService.js';

const bookingRepo = new BookingRepository();

export const confirmBooking = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const body = req.body as CreateBookingRequestDTO;

        if (!body.hold_id || !body.hold_id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid or missing hold_id' });
            return;
        }

        if (!body.idempotency_key || typeof body.idempotency_key !== 'string' || body.idempotency_key.trim() === '') {
            res.status(400).json({ error: 'Missing idempotency_key' });
            return;
        }

        // Verify Razorpay payment signature if payment payload is provided
        if (body.payment) {
            const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body.payment;
            if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
                res.status(400).json({ error: 'Invalid payment signature payload' });
                return;
            }

            const isValid = razorpayService.verifySignature(
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature
            );

            if (!isValid) {
                res.status(400).json({ error: 'Invalid payment signature' });
                return;
            }
        }

        const result = await bookingRepo.confirmBooking(customerId, body.hold_id, body.idempotency_key);
        res.status(201).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else {
            console.error('Confirm Booking Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const listBookings = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const result = await bookingRepo.getCustomerBookings(customerId);
        res.status(200).json(result);
    } catch (error: any) {
        console.error('List Bookings Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getBookingById = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const bookingId = req.params.bookingId as string;

        if (!bookingId || !bookingId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid booking ID' });
            return;
        }

        const result = await bookingRepo.getCustomerBookingById(customerId, bookingId);
        res.status(200).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else {
            console.error('Get Booking By ID Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const cancelBooking = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const bookingId = req.params.bookingId as string;

        if (!bookingId || !bookingId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid booking ID' });
            return;
        }

        const result = await bookingRepo.cancelBooking(customerId, bookingId);
        res.status(200).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else {
            console.error('Cancel Booking Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const resendBookingEmail = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const bookingId = req.params.bookingId as string;

        if (!bookingId || !bookingId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid booking ID' });
            return;
        }

        const result = await bookingRepo.resendConfirmationEmail(customerId, bookingId);
        res.status(200).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else {
            console.error('Resend Booking Email Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

export const resendCancellationEmail = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const customerId = req.user!.userId;
        const bookingId = req.params.bookingId as string;

        if (!bookingId || !bookingId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid booking ID' });
            return;
        }

        const result = await bookingRepo.resendCancellationEmail(customerId, bookingId);
        res.status(200).json(result);
    } catch (error: any) {
        if (error.message && error.message.startsWith('NOT_FOUND:')) {
            res.status(404).json({ error: error.message.replace('NOT_FOUND: ', '') });
        } else if (error.message && error.message.startsWith('VALIDATION_FAILED:')) {
            res.status(400).json({ error: error.message.replace('VALIDATION_FAILED: ', '') });
        } else {
            console.error('Resend Cancellation Email Error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
};

