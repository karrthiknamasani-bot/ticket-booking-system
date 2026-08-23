import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { CustomerNavbar } from '../components/customer/CustomerNavbar';
import { Button } from '../components/ui/Button';
import { ArrowLeft, CreditCard, Sparkles } from 'lucide-react';

export const CheckoutPlaceholder: React.FC = () => {
    const { showId } = useParams<{ showId: string }>();

    return (
        <div className="min-h-screen bg-[#08090C] text-[#F5F7FA] flex flex-col">
            <CustomerNavbar />

            <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-[#171A21] border border-[#272B35] flex items-center justify-center mb-6 shadow-xl">
                    <CreditCard className="w-8 h-8 text-emerald-400" />
                </div>

                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171A21] border border-[#272B35] text-xs font-medium text-emerald-400 mb-4">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Task F4 Complete: Real-Time Seat Holding & WebSocket Sync Locked</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F5F7FA] mb-3">
                    Checkout & Payment Gateway
                </h1>

                <p className="text-sm text-[#9CA3AF] max-w-md mx-auto mb-8 leading-relaxed">
                    You have reached the checkout gate for Show <code className="text-[#7C5CFF] font-mono text-xs">{showId}</code>. Idempotent booking confirmation, mock payment processing, and digital ticket emission will unlock in <strong>Task F5</strong>.
                </p>

                <Link to={`/shows/${showId}/seats`}>
                    <Button variant="secondary" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                        Back to Seat Map
                    </Button>
                </Link>
            </main>
        </div>
    );
};
