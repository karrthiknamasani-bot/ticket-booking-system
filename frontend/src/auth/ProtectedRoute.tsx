import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { Role } from '../types/auth';
import { Spinner } from '../components/ui/Spinner';

interface ProtectedRouteProps {
    children: React.ReactNode;
    allowedRole?: Role;
    redirectTo?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
    children,
    allowedRole,
    redirectTo,
}) => {
    const { isAuthenticated, isLoading, role } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#08090C] flex flex-col items-center justify-center text-[#F5F7FA]">
                <Spinner size="lg" />
                <p className="mt-4 text-sm text-[#9CA3AF]">Authenticating session...</p>
            </div>
        );
    }

    if (!isAuthenticated) {
        let fallbackLogin = '/login';
        if (allowedRole === 'ORGANISER') fallbackLogin = '/organiser/login';
        if (allowedRole === 'ADMIN') fallbackLogin = '/admin/login';
        return <Navigate to={redirectTo || fallbackLogin} state={{ from: location }} replace />;
    }

    if (allowedRole && role !== allowedRole) {
        let correctHome = '/';
        if (role === 'ORGANISER') correctHome = '/organiser';
        if (role === 'ADMIN') correctHome = '/admin';
        return <Navigate to={correctHome} replace />;
    }

    return <>{children}</>;
};
