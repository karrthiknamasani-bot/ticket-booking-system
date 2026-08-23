import React from 'react';

export const ShowSkeleton: React.FC = () => {
    return (
        <div className="space-y-6 animate-pulse" data-testid="show-details-loading">
            <div className="h-4 bg-[#171A21] rounded w-32" />
            <div className="h-48 bg-[#111318] border border-[#272B35] rounded-2xl" />
            <div className="h-40 bg-[#111318] border border-[#272B35] rounded-2xl" />
            <div className="h-64 bg-[#111318] border border-[#272B35] rounded-2xl" />
        </div>
    );
};
