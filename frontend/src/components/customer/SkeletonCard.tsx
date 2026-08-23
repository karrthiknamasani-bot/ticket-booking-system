import React from 'react';

export const SkeletonCard: React.FC = () => {
    return (
        <div className="bg-[#111318] border border-[#272B35] rounded-2xl overflow-hidden animate-pulse">
            <div className="h-36 bg-[#171A21]" />
            <div className="p-5 space-y-3">
                <div className="h-5 bg-[#171A21] rounded-md w-3/4" />
                <div className="h-3 bg-[#171A21] rounded-md w-1/2" />
                <div className="pt-4 border-t border-[#272B35] flex justify-between">
                    <div className="h-4 bg-[#171A21] rounded w-24" />
                    <div className="h-4 bg-[#171A21] rounded w-4" />
                </div>
            </div>
        </div>
    );
};
