import React from 'react';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/ui/Button';
import { Building2, LogOut, Film, User as UserIcon } from 'lucide-react';

export const OrganiserDashboardPlaceholder: React.FC = () => {
    const { user, logout } = useAuth();

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            {/* Top Navigation */}
            <header className="border-b border-[#272B35] bg-[#111318]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#22D3EE] to-[#7C5CFF] flex items-center justify-center shadow-md shadow-[#22D3EE]/20">
                        <Film className="w-4 h-4 text-black" />
                    </div>
                    <div>
                        <span className="text-lg font-bold tracking-tight text-[#F5F7FA]">
                            Cine<span className="text-[#22D3EE]">Ticket</span>
                        </span>
                        <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold bg-[#22D3EE]/15 text-[#22D3EE] rounded border border-[#22D3EE]/30">
                            PARTNER
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-[#171A21] border border-[#272B35] rounded-full text-xs text-[#9CA3AF]">
                        <UserIcon className="w-3.5 h-3.5 text-[#22D3EE]" />
                        <span>{user?.email}</span>
                        <span className="px-1.5 py-0.2 bg-[#22D3EE]/20 text-[#22D3EE] font-semibold rounded text-[10px]">
                            {user?.role}
                        </span>
                    </div>

                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={logout}
                        leftIcon={<LogOut className="w-3.5 h-3.5" />}
                    >
                        Sign Out
                    </Button>
                </div>
            </header>

            {/* Main Content */}
            <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-2xl mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mb-6 shadow-xl">
                    <Building2 className="w-8 h-8 text-[#22D3EE]" />
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F5F7FA] mb-3">
                    Organiser Workspace
                </h1>

                <p className="text-sm sm:text-base text-[#9CA3AF] mb-8 leading-relaxed">
                    Authenticated partner console for event creation, show scheduling, tiered pricing matrices, and real-time revenue analytics.
                </p>

                <div className="w-full bg-[#111318] border border-[#272B35] rounded-xl p-5 text-left text-xs space-y-2">
                    <div className="font-semibold text-[#F5F7FA] mb-1">Partner Session Info:</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Organiser ID:</strong> {user?.id}</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Account:</strong> {user?.email}</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Authoritative Role:</strong> {user?.role}</div>
                </div>
            </main>
        </div>
    );
};
