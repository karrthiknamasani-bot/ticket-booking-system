import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Mail, ArrowRight, ArrowLeft, Building2, Lock } from 'lucide-react';

export const OrganiserLogin: React.FC = () => {
    const { login, logout } = useAuth();
    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!email.trim() || !password) {
            setError('Please enter your partner email and password');
            return;
        }

        setIsLoading(true);
        try {
            const user = await login(email.trim(), password);
            if (user.role !== 'ORGANISER') {
                logout();
                setError("This account doesn't have organiser access.");
                return;
            }
            navigate('/organiser');
        } catch (err: any) {
            if (err.status === 401 || err.code === 'INVALID_CREDENTIALS') {
                setError('Invalid partner credentials. Please check your email and password.');
            } else {
                setError(err.message || 'Authentication failed. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout portalType="organiser" subtitle="CineTicket Partner Portal">
            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-7 sm:p-9 shadow-2xl shadow-black/60">
                <div className="text-left mb-6">
                    <div className="w-9 h-9 rounded-lg bg-[#22D3EE]/15 border border-[#22D3EE]/30 flex items-center justify-center mb-3">
                        <Building2 className="w-5 h-5 text-[#22D3EE]" />
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">Organiser Portal</h2>
                    <p className="text-sm text-[#9CA3AF] mt-1">
                        Sign in to manage your events, shows, pricing matrices, and real-time revenue.
                    </p>
                </div>

                {error && (
                    <div className="mb-5">
                        <Alert variant="error" message={error} onClose={() => setError(null)} />
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <Input
                        label="Partner Email"
                        type="email"
                        placeholder="organiser@partner.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        leftIcon={<Mail className="w-4 h-4" />}
                        autoComplete="email"
                        required
                        disabled={isLoading}
                    />

                    <PasswordInput
                        label="Password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                        disabled={isLoading}
                    />

                    <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        isLoading={isLoading}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                        className="bg-gradient-to-r from-[#22D3EE] to-[#7C5CFF] hover:from-[#1CBFD8] hover:to-[#6A48F5] text-black font-semibold shadow-lg shadow-[#22D3EE]/20"
                    >
                        Access Partner Workspace
                    </Button>
                </form>

                <div className="mt-7 pt-6 border-t border-[#272B35] flex flex-col items-center gap-3">
                    <div className="text-center text-xs text-[#9CA3AF] flex items-center justify-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#9CA3AF]" />
                        <span>Organiser access is restricted to verified event partners.</span>
                    </div>

                    <Link
                        to="/login"
                        className="inline-flex items-center gap-1.5 text-xs text-[#22D3EE] hover:text-[#7C5CFF] font-semibold transition-colors cursor-pointer"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Looking for customer booking? Go to Customer Login</span>
                    </Link>
                </div>
            </div>
        </AuthLayout>
    );
};
