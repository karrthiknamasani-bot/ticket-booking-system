import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Film, Home } from 'lucide-react';

export const NotFound: React.FC = () => {
    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mb-4">
                <Film className="w-6 h-6 text-[#7C5CFF]" />
            </div>
            <h1 className="text-5xl font-black text-[#F5F7FA] mb-2">404</h1>
            <h2 className="text-lg font-semibold text-[#9CA3AF] mb-6">Page Not Found</h2>
            <p className="text-sm text-[#9CA3AF] max-w-sm mb-8">
                The page you are looking for does not exist or has been moved.
            </p>
            <Link to="/">
                <Button variant="primary" leftIcon={<Home className="w-4 h-4" />}>
                    Back to Home
                </Button>
            </Link>
        </div>
    );
};
