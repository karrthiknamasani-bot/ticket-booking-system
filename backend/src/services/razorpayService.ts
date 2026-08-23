import crypto from 'crypto';
import Razorpay from 'razorpay';
import { config } from '../config/env.js';

let razorpayInstance: Razorpay | null = null;

function getRazorpayInstance(): Razorpay {
    if (!razorpayInstance) {
        razorpayInstance = new Razorpay({
            key_id: config.razorpayKeyId,
            key_secret: config.razorpayKeySecret,
        });
    }
    return razorpayInstance;
}

export interface CreateOrderParams {
    amount: number; // in paise
    currency?: string;
    receipt: string;
    notes?: Record<string, string>;
}

export interface RazorpayOrderResult {
    id: string;
    amount: number;
    currency: string;
    receipt?: string;
    status: string;
}

export class RazorpayService {
    /**
     * Creates a Razorpay Order in Test Mode using official Razorpay credentials.
     */
    async createOrder(params: CreateOrderParams): Promise<RazorpayOrderResult> {
        const { amount, currency = 'INR', receipt, notes } = params;

        if (!config.razorpayKeyId || !config.razorpayKeySecret) {
            throw new Error('Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured');
        }

        const rzp = getRazorpayInstance();
        const order = await rzp.orders.create({
            amount,
            currency,
            receipt,
            notes: notes || {},
        });

        return {
            id: order.id,
            amount: Number(order.amount),
            currency: order.currency,
            receipt: order.receipt || receipt,
            status: order.status,
        };
    }

    /**
     * Verifies the Razorpay payment signature using HMAC-SHA256.
     * Formula: HMAC_SHA256(order_id + "|" + payment_id, secret) == signature
     */
    verifySignature(orderId: string, paymentId: string, signature: string): boolean {
        if (!orderId || !paymentId || !signature) {
            return false;
        }

        try {
            const expectedSignature = crypto
                .createHmac('sha256', config.razorpayKeySecret)
                .update(`${orderId}|${paymentId}`)
                .digest('hex');

            const expectedBuf = Buffer.from(expectedSignature, 'utf8');
            const signatureBuf = Buffer.from(signature, 'utf8');

            if (expectedBuf.length !== signatureBuf.length) {
                return false;
            }

            return crypto.timingSafeEqual(expectedBuf, signatureBuf);
        } catch {
            return false;
        }
    }

    /**
     * Helper to generate a valid test signature for automated tests.
     */
    generateTestSignature(orderId: string, paymentId: string, secret: string = config.razorpayKeySecret): string {
        return crypto
            .createHmac('sha256', secret)
            .update(`${orderId}|${paymentId}`)
            .digest('hex');
    }
}

export const razorpayService = new RazorpayService();
