import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Mail, ArrowRight, ArrowLeft, ShieldAlert, KeyRound } from 'lucide-react';

export const AdminLogin: React.FC = () => {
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
            setError('Please enter administrator credentials');
            return;
        }

        setIsLoading(true);
        try {
            const user = await login(email.trim(), password);
            if (user.role !== 'ADMIN') {
                logout();
                setError("This account doesn't have administrator access.");
                return;
            }
            navigate('/admin');
        } catch (err: any) {
            if (err.status === 401 || err.code === 'INVALID_CREDENTIALS') {
                setError('Invalid administrator credentials.');
            } else {
                setError(err.message || 'Authentication failed.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout portalType="admin" subtitle="CineTicket Internal Console">
            <div className="bg-[#111318] border border-red-500/20 rounded-2xl p-7 sm:p-9 shadow-2xl shadow-black/70">
                <div className="text-left mb-6">
                    <div className="w-9 h-9 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center mb-3">
                        <ShieldAlert className="w-5 h-5 text-red-400" />
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">CineTicket Admin Console</h2>
                    <p className="text-sm text-[#9CA3AF] mt-1">
                        Restricted administrative console for venue topology, seating, and system operations.
                    </p>
                </div>

                {error && (
                    <div className="mb-5">
                        <Alert variant="error" message={error} onClose={() => setError(null)} />
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <Input
                        label="Admin Account"
                        type="email"
                        placeholder="admin@cineticket.internal"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        leftIcon={<Mail className="w-4 h-4" />}
                        autoComplete="email"
                        required
                        disabled={isLoading}
                    />

                    <PasswordInput
                        label="Security Key / Password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                        disabled={isLoading}
                    />

                    <Button
                        type="submit"
                        variant="danger"
                        size="lg"
                        fullWidth
                        isLoading={isLoading}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                        Authenticate to Console
                    </Button>
                </form>

                <div className="mt-7 pt-6 border-t border-[#272B35] flex flex-col items-center gap-3">
                    <div className="text-center text-xs text-[#9CA3AF] flex items-center justify-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-red-400" />
                        <span>All administrative access attempts are cryptographically audited.</span>
                    </div>

                    <Link
                        to="/login"
                        className="inline-flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 font-semibold transition-colors cursor-pointer"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Looking for customer booking? Go to Customer Login</span>
                    </Link>
                </div>
            </div>
        </AuthLayout>
    );
};
