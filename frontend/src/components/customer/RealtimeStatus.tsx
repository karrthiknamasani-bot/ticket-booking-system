import React from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

interface RealtimeStatusProps {
    status: ConnectionState;
}

export const RealtimeStatus: React.FC<RealtimeStatusProps> = ({ status }) => {
    if (status === 'connected') {
        return (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <Wifi className="w-3 h-3" />
                <span>Live Map Sync</span>
            </div>
        );
    }

    if (status === 'reconnecting') {
        return (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Reconnecting...</span>
            </div>
        );
    }

    return (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold">
            <WifiOff className="w-3 h-3" />
            <span>Live Sync Offline</span>
        </div>
    );
};
