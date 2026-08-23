import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Mail, ArrowRight, ShieldCheck } from 'lucide-react';

export const Register: React.FC = () => {
    const { registerCustomer } = useAuth();
    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!email.trim()) {
            setError('Please provide a valid email address');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
            setError('Invalid email format');
            return;
        }

        if (password.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setIsLoading(true);
        try {
            await registerCustomer(email.trim(), password);
            navigate('/');
        } catch (err: any) {
            if (err.status === 409 || err.message === 'Email already registered') {
                setError('This email address is already registered. Please sign in instead.');
            } else {
                setError(err.message || 'Registration failed. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout portalType="customer">
            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-7 sm:p-9 shadow-2xl shadow-black/60">
                <div className="text-left mb-6">
                    <h2 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">Create Customer Account</h2>
                    <p className="text-sm text-[#9CA3AF] mt-1">
                        Join CineTicket to explore cinema, reserve seats, and book tickets instantly.
                    </p>
                </div>

                {error && (
                    <div className="mb-5">
                        <Alert variant="error" message={error} onClose={() => setError(null)} />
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

                    <PasswordInput
                        label="Password"
                        placeholder="At least 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        disabled={isLoading}
                        helperText="Use 6+ characters"
                    />

                    <PasswordInput
                        label="Confirm Password"
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        disabled={isLoading}
                    />

                    <div className="p-3 bg-[#171A21] rounded-lg border border-[#272B35] flex items-center gap-2.5 text-xs text-[#9CA3AF]">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                        <span>Public registration provisions standard <strong>CUSTOMER</strong> access.</span>
                    </div>

                    <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        isLoading={isLoading}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                        Create Account
                    </Button>
                </form>

                <div className="mt-7 pt-6 border-t border-[#272B35] text-center text-xs text-[#9CA3AF]">
                    Already have an account?{' '}
                    <Link
                        to="/login"
                        className="font-semibold text-[#7C5CFF] hover:text-[#9A80FF] transition-colors"
                    >
                        Sign in
                    </Link>
                </div>
            </div>
        </AuthLayout>
    );
};
