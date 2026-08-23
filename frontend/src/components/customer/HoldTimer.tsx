import React, { useState, useEffect } from 'react';
import { Timer, AlertTriangle } from 'lucide-react';

interface HoldTimerProps {
    expiresAt: string;
    onExpire: () => void;
}

export const HoldTimer: React.FC<HoldTimerProps> = ({ expiresAt, onExpire }) => {
    const [timeLeftMs, setTimeLeftMs] = useState<number>(() => {
        return Math.max(0, new Date(expiresAt).getTime() - Date.now());
    });

    useEffect(() => {
        const updateTimer = () => {
            const diff = new Date(expiresAt).getTime() - Date.now();
            if (diff <= 0) {
                setTimeLeftMs(0);
                onExpire();
            } else {
                setTimeLeftMs(diff);
            }
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);

        return () => clearInterval(interval);
    }, [expiresAt, onExpire]);

    const totalSeconds = Math.floor(timeLeftMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const isUrgent = totalSeconds > 0 && totalSeconds <= 60;

    return (
        <div
            data-testid="hold-timer"
            className={`flex items-center justify-between p-3.5 rounded-xl border transition-colors ${
                isUrgent
                    ? 'bg-red-500/10 border-red-500/40 text-red-400 animate-pulse'
                    : 'bg-[#171A21] border-[#7C5CFF]/40 text-[#F5F7FA]'
            }`}
        >
            <div className="flex items-center gap-2 text-xs font-semibold">
                {isUrgent ? <AlertTriangle className="w-4 h-4 text-red-400" /> : <Timer className="w-4 h-4 text-[#7C5CFF]" />}
                <span>{isUrgent ? 'Hold expiring soon:' : 'Seats reserved for:'}</span>
            </div>

            <div className="font-mono text-base font-extrabold tracking-wider">
                {formattedTime}
            </div>
        </div>
    );
};
