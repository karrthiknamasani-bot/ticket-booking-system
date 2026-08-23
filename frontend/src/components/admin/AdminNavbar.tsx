import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

export const AdminNavbar: React.FC = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const handleLogout = () => {
        logout();
        navigate('/admin/login');
    };

    const isActive = (path: string) => {
        if (path === '/admin') return location.pathname === '/admin';
        return location.pathname.startsWith(path);
    };

    return (
        <header className="sticky top-0 z-50 bg-[#0d0e12]/95 backdrop-blur-md border-b border-[#272b35]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                    {/* Brand & Workspace Title */}
                    <div className="flex items-center space-x-6">
                        <Link to="/admin" className="flex items-center space-x-3 group">
                            <span className="text-xl font-black tracking-tight text-white group-hover:opacity-90 transition-opacity">
                                Cine<span className="text-[#7c5cff]">Ticket</span>
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 tracking-wider">
                                ADMIN OPS
                            </span>
                        </Link>

                        {/* Navigation Links */}
                        <nav className="hidden md:flex items-center space-x-1">
                            <Link
                                to="/admin"
                                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                    isActive('/admin') && location.pathname === '/admin'
                                        ? 'bg-[#1f232d] text-white'
                                        : 'text-gray-400 hover:text-gray-200 hover:bg-[#171a21]'
                                }`}
                            >
                                Operations Dashboard
                            </Link>
                            <Link
                                to="/admin/venues"
                                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                    isActive('/admin/venues') && !location.pathname.includes('/new')
                                        ? 'bg-[#1f232d] text-white'
                                        : 'text-gray-400 hover:text-gray-200 hover:bg-[#171a21]'
                                }`}
                            >
                                Venues
                            </Link>
                            <Link
                                to="/admin/venues/new"
                                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                    location.pathname === '/admin/venues/new'
                                        ? 'bg-[#1f232d] text-white'
                                        : 'text-gray-400 hover:text-gray-200 hover:bg-[#171a21]'
                                }`}
                            >
                                + Create Venue
                            </Link>
                        </nav>
                    </div>

                    {/* Admin Identity & Actions */}
                    <div className="flex items-center space-x-4">
                        <div className="hidden sm:flex items-center space-x-2 text-xs text-gray-400 bg-[#171a21] px-3 py-1.5 rounded-lg border border-[#272b35]">
                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="font-medium text-gray-300">{user?.email || 'admin@cineticket'}</span>
                        </div>
                        <Link
                            to={user?.role === 'CUSTOMER' ? '/' : '/login'}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#171a21] text-gray-300 hover:text-white hover:bg-[#1f232d] border border-[#272b35] transition-colors"
                        >
                            Customer Portal
                        </Link>
                        <button
                            onClick={handleLogout}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-colors"
                        >
                            Sign Out
                        </button>
                    </div>
                </div>
            </div>
        </header>
    );
};
