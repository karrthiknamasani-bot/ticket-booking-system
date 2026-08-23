import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

interface AlertProps {
    variant?: 'error' | 'success' | 'info' | 'warning';
    title?: string;
    message: string;
    onClose?: () => void;
}

export const Alert: React.FC<AlertProps> = ({
    variant = 'error',
    title,
    message,
    onClose,
}) => {
    const variants = {
        error: {
            bg: 'bg-red-500/10 border-red-500/30 text-red-200',
            icon: <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />,
        },
        success: {
            bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200',
            icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />,
        },
        warning: {
            bg: 'bg-amber-500/10 border-amber-500/30 text-amber-200',
            icon: <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />,
        },
        info: {
            bg: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200',
            icon: <Info className="w-4 h-4 text-cyan-400 flex-shrink-0" />,
        },
    };

    const config = variants[variant];

    return (
        <div className={`flex items-start gap-3 p-3.5 rounded-lg border text-sm ${config.bg}`}>
            <div className="mt-0.5">{config.icon}</div>
            <div className="flex-1 text-left">
                {title && <p className="font-semibold text-xs mb-0.5">{title}</p>}
                <p className="text-xs leading-relaxed opacity-90">{message}</p>
            </div>
            {onClose && (
                <button
                    onClick={onClose}
                    className="opacity-70 hover:opacity-100 transition-opacity p-0.5"
                    aria-label="Dismiss alert"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            )}
        </div>
    );
};
