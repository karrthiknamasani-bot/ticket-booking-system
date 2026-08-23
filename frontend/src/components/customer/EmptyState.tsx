import React from 'react';
import { Film, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';

interface EmptyStateProps {
    title?: string;
    message?: string;
    onReset?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
    title = 'No Events Found',
    message = 'No published events match your current search or category filter.',
    onReset,
}) => {
    return (
        <div className="w-full py-16 px-4 bg-[#111318] border border-[#272B35] rounded-2xl flex flex-col items-center justify-center text-center max-w-md mx-auto my-8">
            <div className="w-14 h-14 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mb-4 text-[#9CA3AF]">
                <Film className="w-7 h-7 text-[#7C5CFF]" />
            </div>
            <h3 className="text-lg font-bold text-[#F5F7FA] mb-2">{title}</h3>
            <p className="text-xs sm:text-sm text-[#9CA3AF] mb-6 max-w-xs leading-relaxed">
                {message}
            </p>
            {onReset && (
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={onReset}
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                    Clear Filters
                </Button>
            )}
        </div>
    );
};
