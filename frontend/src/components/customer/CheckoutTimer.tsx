import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';

interface CheckoutTimerProps {
    expiresAt: string;
    onExpire: () => void;
}

export const CheckoutTimer: React.FC<CheckoutTimerProps> = ({ expiresAt, onExpire }) => {
    const calculateRemaining = () => {
        const diff = new Date(expiresAt).getTime() - Date.now();
        return Math.max(0, Math.floor(diff / 1000));
    };

    const [remainingSeconds, setRemainingSeconds] = useState<number>(calculateRemaining);

    useEffect(() => {
        setRemainingSeconds(calculateRemaining());

        const interval = setInterval(() => {
            const current = calculateRemaining();
            setRemainingSeconds(current);
            if (current <= 0) {
                clearInterval(interval);
                onExpire();
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [expiresAt, onExpire]);

    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    const formatted = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

    const isUrgent = remainingSeconds <= 60 && remainingSeconds > 0;
    const isExpired = remainingSeconds <= 0;

    if (isExpired) {
        return (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4" />
                <span>Hold Expired</span>
            </div>
        );
    }

    return (
        <div
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                isUrgent
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 animate-pulse'
                    : 'bg-[#171A21] border-[#272B35] text-emerald-400'
            }`}
            role="timer"
            aria-live="polite"
            aria-label={`Seats held for ${formatted}`}
        >
            <Clock className={`w-4 h-4 ${isUrgent ? 'text-amber-400' : 'text-emerald-400'}`} />
            <span>Seats held for {formatted}</span>
        </div>
    );
};
