import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Film, LogOut, User as UserIcon, Menu, X, LayoutDashboard, Calendar, PlusCircle } from 'lucide-react';
import { Button } from '../ui/Button';

export const OrganiserNavbar: React.FC = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const handleLogout = () => {
        logout();
        navigate('/organiser/login');
    };

    const isDashboard = location.pathname === '/organiser';
    const isEvents = location.pathname === '/organiser/events' || location.pathname.startsWith('/organiser/events/');
    const isCreate = location.pathname === '/organiser/events/new';

    return (
        <header className="border-b border-[#272B35] bg-[#08090C]/90 backdrop-blur-md sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                {/* Brand Logo */}
                <div className="flex items-center gap-8">
                    <Link to="/organiser" className="flex items-center gap-2.5 group">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#22D3EE] to-[#7C5CFF] flex items-center justify-center shadow-md shadow-[#22D3EE]/20 group-hover:scale-105 transition-transform">
                            <Film className="w-4 h-4 text-black" />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-lg font-bold tracking-tight text-[#F5F7FA]">
                                Cine<span className="text-[#22D3EE]">Ticket</span>
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-[#22D3EE]/15 text-[#22D3EE] rounded border border-[#22D3EE]/30 tracking-wider">
                                PARTNER
                            </span>
                        </div>
                    </Link>

                    {/* Navigation Links (Desktop) */}
                    <nav className="hidden md:flex items-center gap-1">
                        <Link
                            to="/organiser"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isDashboard
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <LayoutDashboard className="w-3.5 h-3.5" />
                            <span>Dashboard</span>
                        </Link>
                        <Link
                            to="/organiser/events"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isEvents && !isCreate
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <Calendar className="w-3.5 h-3.5 text-[#22D3EE]" />
                            <span>My Events</span>
                        </Link>
                        <Link
                            to="/organiser/events/new"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isCreate
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <PlusCircle className="w-3.5 h-3.5 text-[#7C5CFF]" />
                            <span>Create Event</span>
                        </Link>
                    </nav>
                </div>

                {/* Right Side: User Profile & Logout */}
                <div className="hidden sm:flex items-center gap-4">
                    <div className="flex items-center gap-2.5 px-3 py-1.5 bg-[#111318] border border-[#272B35] rounded-full text-xs text-[#9CA3AF]">
                        <UserIcon className="w-3.5 h-3.5 text-[#22D3EE]" />
                        <span className="font-medium text-[#F5F7FA] max-w-[160px] truncate">{user?.email}</span>
                        <span className="px-1.5 py-0.5 bg-[#22D3EE]/15 text-[#22D3EE] font-semibold rounded text-[10px]">
                            {user?.role}
                        </span>
                    </div>

                    <Link
                        to={user?.role === 'CUSTOMER' ? '/' : '/login'}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#171a21] text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#1f232d] border border-[#272b35] transition-colors flex items-center gap-1.5"
                    >
                        <span>Customer Portal</span>
                    </Link>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleLogout}
                        leftIcon={<LogOut className="w-3.5 h-3.5" />}
                        className="text-xs hover:text-red-400"
                    >
                        Sign Out
                    </Button>
                </div>

                {/* Mobile Menu Button */}
                <div className="md:hidden flex items-center gap-2">
                    <button
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        className="p-2 rounded-lg text-[#9CA3AF] hover:text-white bg-[#111318] border border-[#272B35]"
                        aria-label="Toggle navigation menu"
                    >
                        {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                    </button>
                </div>
            </div>

            {/* Mobile Dropdown Menu */}
            {mobileMenuOpen && (
                <div className="md:hidden border-t border-[#272B35] bg-[#111318] p-4 space-y-3 animate-in slide-in-from-top duration-200">
                    <div className="flex items-center gap-2 pb-3 border-b border-[#272B35] text-xs text-[#9CA3AF]">
                        <UserIcon className="w-4 h-4 text-[#22D3EE]" />
                        <span className="truncate">{user?.email}</span>
                        <span className="px-1.5 py-0.5 bg-[#22D3EE]/15 text-[#22D3EE] font-semibold rounded text-[10px]">
                            {user?.role}
                        </span>
                    </div>

                    <nav className="flex flex-col gap-1">
                        <Link
                            to="/organiser"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <LayoutDashboard className="w-4 h-4 text-[#9CA3AF]" />
                            <span>Dashboard</span>
                        </Link>
                        <Link
                            to="/organiser/events"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <Calendar className="w-4 h-4 text-[#22D3EE]" />
                            <span>My Events</span>
                        </Link>
                        <Link
                            to="/organiser/events/new"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <PlusCircle className="w-4 h-4 text-[#7C5CFF]" />
                            <span>Create Event</span>
                        </Link>
                    </nav>

                    <div className="pt-2 border-t border-[#272B35]">
                        <Button
                            variant="danger"
                            size="sm"
                            fullWidth
                            onClick={handleLogout}
                            leftIcon={<LogOut className="w-4 h-4" />}
                        >
                            Sign Out
                        </Button>
                    </div>
                </div>
            )}
        </header>
    );
};
