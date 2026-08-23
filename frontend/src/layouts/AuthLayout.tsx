import React from 'react';
import { Link } from 'react-router-dom';
import { Film, ShieldCheck, Ticket, Sparkles } from 'lucide-react';

interface AuthLayoutProps {
    children: React.ReactNode;
    subtitle?: string;
    portalType?: 'customer' | 'organiser' | 'admin';
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
    children,
    subtitle = 'Your seat. Your moment.',
    portalType = 'customer',
}) => {
    const isCustomer = portalType === 'customer';
    const isOrganiser = portalType === 'organiser';
    const isAdmin = portalType === 'admin';

    return (
        <div className="min-h-screen w-full bg-[#08090C] flex flex-col lg:flex-row">
            {/* Left Column: Atmospheric Cinematic Hero (Desktop) */}
            <div className="relative hidden lg:flex lg:w-1/2 flex-col justify-between p-12 bg-gradient-to-br from-[#111318] via-[#0D0F14] to-[#08090C] border-r border-[#272B35] overflow-hidden">
                {/* Subtle Ambient Background Elements */}
                <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#7C5CFF]/15 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-[#22D3EE]/10 rounded-full blur-3xl pointer-events-none" />

                {/* Brand Header */}
                <Link to="/" className="relative z-10 flex items-center gap-3 hover:opacity-90 transition-opacity w-fit">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#7C5CFF] to-[#22D3EE] flex items-center justify-center shadow-lg shadow-[#7C5CFF]/25">
                        <Film className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <span className="text-xl font-bold tracking-tight text-[#F5F7FA]">
                            Cine<span className="text-[#7C5CFF]">Ticket</span>
                        </span>
                        {isOrganiser && (
                            <span className="ml-2 px-2 py-0.5 text-[10px] font-semibold bg-[#22D3EE]/15 text-[#22D3EE] rounded border border-[#22D3EE]/30">
                                PARTNERS
                            </span>
                        )}
                        {isAdmin && (
                            <span className="ml-2 px-2 py-0.5 text-[10px] font-semibold bg-red-500/15 text-red-400 rounded border border-red-500/30">
                                CONSOLE
                            </span>
                        )}
                    </div>
                </Link>

                {/* Cinematic Centerpiece */}
                <div className="relative z-10 max-w-lg my-auto py-12 text-left">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171A21] border border-[#272B35] text-xs font-medium text-[#9CA3AF] mb-6">
                        <Sparkles className="w-3.5 h-3.5 text-[#7C5CFF]" />
                        <span>High-Concurrency Booking Infrastructure</span>
                    </div>

                    <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight text-[#F5F7FA] leading-tight mb-4">
                        {isCustomer && (
                            <>
                                Reserve in seconds. <br />
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7C5CFF] to-[#22D3EE]">
                                    Experience the magic.
                                </span>
                            </>
                        )}
                        {isOrganiser && (
                            <>
                                Empower your events. <br />
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#22D3EE] to-[#7C5CFF]">
                                    Real-time analytics & sales.
                                </span>
                            </>
                        )}
                        {isAdmin && (
                            <>
                                System Infrastructure. <br />
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-[#7C5CFF]">
                                    Venues, layouts & controls.
                                </span>
                            </>
                        )}
                    </h1>

                    <p className="text-base text-[#9CA3AF] leading-relaxed max-w-md">
                        {isCustomer &&
                            'Ultra-fast seat holds, interactive venue maps, automated waitlists, and instant QR ticketing.'}
                        {isOrganiser &&
                            'Full control over show scheduling, tiered pricing matrices, automated waitlists, and live revenue tracking.'}
                        {isAdmin &&
                            'Manage venue topologies, immutable seating structures, and global configuration safely.'}
                    </p>

                    {/* Feature badges */}
                    <div className="grid grid-cols-2 gap-4 mt-8 pt-8 border-t border-[#272B35]">
                        <div className="flex items-start gap-3">
                            <Ticket className="w-5 h-5 text-[#7C5CFF] mt-0.5 flex-shrink-0" />
                            <div>
                                <h4 className="text-sm font-semibold text-[#F5F7FA]">Zero Race-Conditions</h4>
                                <p className="text-xs text-[#9CA3AF]">Pessimistic lock ordering with deterministic TTL holds.</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <ShieldCheck className="w-5 h-5 text-[#22D3EE] mt-0.5 flex-shrink-0" />
                            <div>
                                <h4 className="text-sm font-semibold text-[#F5F7FA]">Automated Waitlists</h4>
                                <p className="text-xs text-[#9CA3AF]">FIFO seat reassignment with transactional email outbox.</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Tagline */}
                <div className="relative z-10 text-xs text-[#9CA3AF]/60 flex items-center justify-between">
                    <span>{subtitle}</span>
                    <span>© {new Date().getFullYear()} CineTicket Platform</span>
                </div>
            </div>

            {/* Right Column: Authentication Card Area */}
            <div className="w-full lg:w-1/2 flex flex-col justify-center items-center p-6 sm:p-12 md:p-16">
                {/* Mobile Branding */}
                <Link to="/" className="lg:hidden flex items-center gap-2.5 mb-8 hover:opacity-90 transition-opacity">
                    <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-[#7C5CFF] to-[#22D3EE] flex items-center justify-center">
                        <Film className="w-4 h-4 text-white" />
                    </div>
                    <span className="text-xl font-bold tracking-tight text-[#F5F7FA]">
                        Cine<span className="text-[#7C5CFF]">Ticket</span>
                    </span>
                    {isOrganiser && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#22D3EE]/15 text-[#22D3EE] rounded border border-[#22D3EE]/30">
                            PARTNERS
                        </span>
                    )}
                    {isAdmin && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-500/15 text-red-400 rounded border border-red-500/30">
                            CONSOLE
                        </span>
                    )}
                </Link>

                {/* Auth Form Card Container */}
                <div className="w-full max-w-md">
                    {children}
                </div>
            </div>
        </div>
    );
};
