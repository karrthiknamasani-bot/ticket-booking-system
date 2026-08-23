import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Mail, ArrowRight } from 'lucide-react';

export const Login: React.FC = () => {
    const { login, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showBusinessLinks, setShowBusinessLinks] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setShowBusinessLinks(false);

        if (!email.trim()) {
            setError('Please enter your email address');
            return;
        }
        if (!password) {
            setError('Please enter your password');
            return;
        }

        setIsLoading(true);
        try {
            const user = await login(email.trim(), password);
            if (user.role !== 'CUSTOMER') {
                logout();
                setShowBusinessLinks(true);
                setError("This account doesn't have customer access. Please use the appropriate business login portal.");
                return;
            }
            const destination = (location.state as any)?.from?.pathname || '/';
            navigate(destination);
        } catch (err: any) {
            if (err.status === 401 || err.code === 'INVALID_CREDENTIALS') {
                setError('Invalid email or password. Please check your credentials.');
            } else {
                setError(err.message || 'Authentication failed. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout portalType="customer">
            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-7 sm:p-9 shadow-2xl shadow-black/60">
                <div className="text-left mb-6">
                    <h2 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">Welcome back</h2>
                    <p className="text-sm text-[#9CA3AF] mt-1">
                        Sign in to discover events, reserve seats, and access your tickets.
                    </p>
                </div>

                {error && (
                    <div className="mb-5 space-y-2">
                        <Alert
                            variant="error"
                            message={error}
                            onClose={() => {
                                setError(null);
                                setShowBusinessLinks(false);
                            }}
                        />
                        {showBusinessLinks && (
                            <div className="p-3 rounded-xl bg-[#171A21]/70 border border-[#272B35] text-left text-xs space-y-1.5">
                                <p className="font-semibold text-[#F5F7FA]">Business Login Portals:</p>
                                <div className="flex items-center gap-3">
                                    <Link
                                        to="/organiser/login"
                                        className="text-[#22D3EE] hover:underline font-medium"
                                    >
                                        Partner Portal →
                                    </Link>
                                    <span className="text-[#4B5563]" aria-hidden="true">·</span>
                                    <Link
                                        to="/admin/login"
                                        className="text-red-400 hover:underline font-medium"
                                    >
                                        Admin Console →
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <Input
                        label="Email address"
                        type="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        leftIcon={<Mail className="w-4 h-4" />}
                        autoComplete="email"
                        required
                        disabled={isLoading}
                    />

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label htmlFor="customer-login-password" className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                                Password
                            </label>
                            <Link
                                to="/forgot-password"
                                className="text-xs text-[#7C5CFF] hover:text-[#9A80FF] transition-colors font-medium"
                            >
                                Forgot Password?
                            </Link>
                        </div>
                        <PasswordInput
                            id="customer-login-password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            required
                            disabled={isLoading}
                        />
                    </div>

                    <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        isLoading={isLoading}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                        Sign In
                    </Button>
                </form>

                <div className="mt-7 pt-6 border-t border-[#272B35] text-center text-xs text-[#9CA3AF]">
                    Don't have an account?{' '}
                    <Link
                        to="/register"
                        className="font-semibold text-[#7C5CFF] hover:text-[#9A80FF] transition-colors"
                    >
                        Create an account
                    </Link>
                </div>

                <div className="mt-6 pt-5 border-t border-[#272B35]/60 text-center text-xs text-[#6B7280]">
                    <p className="mb-2 font-medium text-[#9CA3AF]/90">Looking for business access?</p>
                    <div className="flex items-center justify-center gap-2 flex-wrap text-xs">
                        <Link
                            to="/organiser/login"
                            className="text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors underline-offset-4 hover:underline focus:outline-none focus:ring-1 focus:ring-[#7C5CFF] rounded px-1.5 py-0.5"
                        >
                            Partner Portal
                        </Link>
                        <span className="text-[#4B5563]" aria-hidden="true">·</span>
                        <Link
                            to="/admin/login"
                            className="text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors underline-offset-4 hover:underline focus:outline-none focus:ring-1 focus:ring-[#7C5CFF] rounded px-1.5 py-0.5"
                        >
                            Admin Console
                        </Link>
                    </div>
                </div>
            </div>
        </AuthLayout>
    );
};
