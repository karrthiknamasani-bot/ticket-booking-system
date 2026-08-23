import React from 'react';
import { CreditCard, Smartphone, Building2, Lock, ShieldCheck, Zap } from 'lucide-react';
import { Button } from '../ui/Button';

interface RazorpayPaymentProps {
    totalMinor: number;
    isProcessing: boolean;
    onPay: () => void;
    disabled?: boolean;
}

export const RazorpayPayment: React.FC<RazorpayPaymentProps> = ({
    totalMinor,
    isProcessing,
    onPay,
    disabled = false,
}) => {
    const formatCurrency = (minor: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(minor / 100);
    };

    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-6 shadow-xl text-left space-y-5">
            {/* Header */}
            <div className="space-y-1">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                            <ShieldCheck className="w-4 h-4" />
                        </div>
                        <h2 className="text-base font-bold text-[#F5F7FA]">Razorpay Payment</h2>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-[10px] font-semibold text-blue-400">
                        <Zap className="w-3 h-3" />
                        Test Mode
                    </span>
                </div>
                <p className="text-xs text-[#9CA3AF]">
                    Official Razorpay Sandbox checkout with full end-to-end cryptographic verification.
                </p>
            </div>

            {/* Methods Preview */}
            <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[#171A21]/60 border border-[#272B35] text-center space-y-1">
                    <Smartphone className="w-4 h-4 mx-auto text-emerald-400" />
                    <div className="text-[11px] font-medium text-[#F5F7FA]">UPI / QR</div>
                    <div className="text-[9px] text-[#9CA3AF]">GPay, PhonePe</div>
                </div>

                <div className="p-3 rounded-xl bg-[#171A21]/60 border border-[#272B35] text-center space-y-1">
                    <CreditCard className="w-4 h-4 mx-auto text-[#7C5CFF]" />
                    <div className="text-[11px] font-medium text-[#F5F7FA]">Cards</div>
                    <div className="text-[9px] text-[#9CA3AF]">Visa, Master, RuPay</div>
                </div>

                <div className="p-3 rounded-xl bg-[#171A21]/60 border border-[#272B35] text-center space-y-1">
                    <Building2 className="w-4 h-4 mx-auto text-cyan-400" />
                    <div className="text-[11px] font-medium text-[#F5F7FA]">Net Banking</div>
                    <div className="text-[9px] text-[#9CA3AF]">50+ Banks</div>
                </div>
            </div>

            {/* Security Notice */}
            <div className="p-3 rounded-xl bg-[#171A21]/40 border border-[#272B35] flex items-center gap-2.5 text-[11px] text-[#9CA3AF]">
                <Lock className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                <span>Sandbox Test Mode — Use test UPI/cards. No real funds will be charged.</span>
            </div>

            {/* Main Action Button */}
            <Button
                type="button"
                variant="primary"
                size="lg"
                fullWidth
                disabled={disabled || isProcessing}
                isLoading={isProcessing}
                onClick={onPay}
                className="font-bold shadow-lg shadow-[#7C5CFF]/25 cursor-pointer"
            >
                {isProcessing ? 'Processing Payment...' : `Pay ${formatCurrency(totalMinor)} with Razorpay`}
            </Button>
        </div>
    );
};
