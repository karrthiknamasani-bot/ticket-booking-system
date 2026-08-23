import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Film, LogOut, User as UserIcon, Menu, X, Music, Clapperboard, Home, Ticket } from 'lucide-react';
import { Button } from '../ui/Button';

export const CustomerNavbar: React.FC = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const isHome = location.pathname === '/' && !location.search;
    const isMovies = location.search.includes('type=MOVIE');
    const isConcerts = location.search.includes('type=CONCERT');
    const isBookings = location.pathname.startsWith('/bookings');

    return (
        <header className="border-b border-[#272B35] bg-[#08090C]/90 backdrop-blur-md sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                {/* Brand Logo */}
                <div className="flex items-center gap-8">
                    <Link to="/" className="flex items-center gap-2.5 group">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#7C5CFF] to-[#22D3EE] flex items-center justify-center shadow-md shadow-[#7C5CFF]/20 group-hover:scale-105 transition-transform">
                            <Film className="w-4 h-4 text-white" />
                        </div>
                        <span className="text-lg font-bold tracking-tight text-[#F5F7FA]">
                            Cine<span className="text-[#7C5CFF]">Ticket</span>
                        </span>
                    </Link>

                    {/* Navigation Links (Desktop) */}
                    <nav className="hidden md:flex items-center gap-1">
                        <Link
                            to="/"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isHome
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <Home className="w-3.5 h-3.5" />
                            <span>All Events</span>
                        </Link>
                        <Link
                            to="/?type=MOVIE"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isMovies
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <Clapperboard className="w-3.5 h-3.5 text-[#7C5CFF]" />
                            <span>Movies</span>
                        </Link>
                        <Link
                            to="/?type=CONCERT"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isConcerts
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <Music className="w-3.5 h-3.5 text-[#22D3EE]" />
                            <span>Concerts</span>
                        </Link>
                        <Link
                            to="/bookings"
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                                isBookings
                                    ? 'bg-[#171A21] text-[#F5F7FA] border border-[#272B35]'
                                    : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-[#111318]'
                            }`}
                        >
                            <Ticket className="w-3.5 h-3.5 text-[#7C5CFF]" />
                            <span>My Bookings</span>
                        </Link>
                    </nav>
                </div>

                {/* Right Side: User Profile & Logout */}
                <div className="hidden sm:flex items-center gap-4">
                    <div className="flex items-center gap-2.5 px-3 py-1.5 bg-[#111318] border border-[#272B35] rounded-full text-xs text-[#9CA3AF]">
                        <UserIcon className="w-3.5 h-3.5 text-[#7C5CFF]" />
                        <span className="font-medium text-[#F5F7FA] max-w-[150px] truncate">{user?.email}</span>
                        <span className="px-1.5 py-0.5 bg-[#7C5CFF]/15 text-[#7C5CFF] font-semibold rounded text-[10px]">
                            {user?.role}
                        </span>
                    </div>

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
                        <UserIcon className="w-4 h-4 text-[#7C5CFF]" />
                        <span className="truncate">{user?.email}</span>
                        <span className="px-1.5 py-0.5 bg-[#7C5CFF]/15 text-[#7C5CFF] font-semibold rounded text-[10px]">
                            {user?.role}
                        </span>
                    </div>

                    <nav className="flex flex-col gap-1">
                        <Link
                            to="/"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <Home className="w-4 h-4 text-[#9CA3AF]" />
                            <span>All Events</span>
                        </Link>
                        <Link
                            to="/?type=MOVIE"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <Clapperboard className="w-4 h-4 text-[#7C5CFF]" />
                            <span>Movies</span>
                        </Link>
                        <Link
                            to="/?type=CONCERT"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <Music className="w-4 h-4 text-[#22D3EE]" />
                            <span>Concerts</span>
                        </Link>
                        <Link
                            to="/bookings"
                            onClick={() => setMobileMenuOpen(false)}
                            className="px-3 py-2 rounded-lg text-sm text-[#F5F7FA] hover:bg-[#171A21] flex items-center gap-2"
                        >
                            <Ticket className="w-4 h-4 text-[#7C5CFF]" />
                            <span>My Bookings</span>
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
