import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';

interface ErrorStateProps {
    title?: string;
    message?: string;
    onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
    title = 'Unable to Load Events',
    message = 'There was an issue connecting to CineTicket servers. Please try again.',
    onRetry,
}) => {
    return (
        <div className="w-full py-16 px-4 bg-red-500/5 border border-red-500/20 rounded-2xl flex flex-col items-center justify-center text-center max-w-md mx-auto my-8">
            <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4 text-red-400">
                <AlertTriangle className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-[#F5F7FA] mb-2">{title}</h3>
            <p className="text-xs sm:text-sm text-[#9CA3AF] mb-6 max-w-xs leading-relaxed">
                {message}
            </p>
            {onRetry && (
                <Button
                    variant="primary"
                    size="sm"
                    onClick={onRetry}
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                    Retry Connection
                </Button>
            )}
        </div>
    );
};
