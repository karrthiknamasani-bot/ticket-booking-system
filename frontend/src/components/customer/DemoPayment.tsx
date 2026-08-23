import React from 'react';
import { RazorpayPayment } from './RazorpayPayment';

export type PaymentMethod = 'UPI' | 'CARD' | 'NET_BANKING';

interface DemoPaymentProps {
    selectedMethod?: PaymentMethod;
    onChangeMethod?: (method: PaymentMethod) => void;
    totalMinor: number;
    isProcessing: boolean;
    onConfirm: () => void;
    disabled?: boolean;
}

export const DemoPayment: React.FC<DemoPaymentProps> = ({
    totalMinor,
    isProcessing,
    onConfirm,
    disabled = false,
}) => {
    return (
        <RazorpayPayment
            totalMinor={totalMinor}
            isProcessing={isProcessing}
            onPay={onConfirm}
            disabled={disabled}
        />
    );
};

export { RazorpayPayment };
