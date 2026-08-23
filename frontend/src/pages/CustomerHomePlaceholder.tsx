import React from 'react';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/ui/Button';
import { Film, LogOut, Ticket, Sparkles, User as UserIcon } from 'lucide-react';

export const CustomerHomePlaceholder: React.FC = () => {
    const { user, logout } = useAuth();

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            {/* Top Navigation */}
            <header className="border-b border-[#272B35] bg-[#111318]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#7C5CFF] to-[#22D3EE] flex items-center justify-center shadow-md shadow-[#7C5CFF]/20">
                        <Film className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-lg font-bold tracking-tight text-[#F5F7FA]">
                        Cine<span className="text-[#7C5CFF]">Ticket</span>
                    </span>
                </div>

                <div className="flex items-center gap-4">
                    <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-[#171A21] border border-[#272B35] rounded-full text-xs text-[#9CA3AF]">
                        <UserIcon className="w-3.5 h-3.5 text-[#7C5CFF]" />
                        <span>{user?.email}</span>
                        <span className="px-1.5 py-0.2 bg-[#7C5CFF]/20 text-[#7C5CFF] font-semibold rounded text-[10px]">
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

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-2xl mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mb-6 shadow-xl">
                    <Ticket className="w-8 h-8 text-[#7C5CFF]" />
                </div>

                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171A21] border border-[#272B35] text-xs font-medium text-emerald-400 mb-4">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Task F1: Authentication Foundation Complete</span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F5F7FA] mb-3">
                    Welcome to CineTicket, <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7C5CFF] to-[#22D3EE]">
                        {user?.email}
                    </span>
                </h1>

                <p className="text-sm sm:text-base text-[#9CA3AF] mb-8 leading-relaxed">
                    You are securely authenticated as a <strong>CUSTOMER</strong>. Event Discovery, Show Schedules, and Real-Time Interactive Seat Maps will be unlocked in <strong>Task F2</strong>.
                </p>

                <div className="w-full bg-[#111318] border border-[#272B35] rounded-xl p-5 text-left text-xs space-y-2">
                    <div className="font-semibold text-[#F5F7FA] mb-1">Active Authentication Details:</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">User ID:</strong> {user?.id}</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Email:</strong> {user?.email}</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Role:</strong> {user?.role}</div>
                    <div className="text-[#9CA3AF]"><strong className="text-white">Session Status:</strong> Active (Bearer JWT Persisted)</div>
                </div>
            </main>
        </div>
    );
};
