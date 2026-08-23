import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { authApi } from '../api/auth';
import { Mail, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';

export const ForgotPassword: React.FC = () => {
    const [email, setEmail] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!email.trim()) {
            setError('Please enter your email address');
            return;
        }

        setIsLoading(true);
        try {
            const res = await authApi.forgotPassword(email.trim());
            setSuccessMessage(res.message || 'If an account exists for this email, a password reset link has been sent.');
            setSubmitted(true);
        } catch (err: any) {
            // Even if network error occurs, show generic message or error
            setError(err.message || 'Failed to process request. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout portalType="customer">
            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-7 sm:p-9 shadow-2xl shadow-black/60">
                <div className="text-left mb-6">
                    <h2 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">Forgot Password</h2>
                    <p className="text-sm text-[#9CA3AF] mt-1">
                        Enter your registered email and we will send you a link to reset your password.
                    </p>
                </div>

                {error && (
                    <div className="mb-5">
                        <Alert
                            variant="error"
                            message={error}
                            onClose={() => setError(null)}
                        />
                    </div>
                )}

                {submitted ? (
                    <div className="space-y-6">
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-left space-y-2">
                            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                                <span>Reset link dispatched</span>
                            </div>
                            <p className="text-xs text-[#9CA3AF] leading-relaxed">
                                {successMessage}
                            </p>
                        </div>

                        <Link to="/login" className="block">
                            <Button
                                variant="secondary"
                                size="lg"
                                fullWidth
                                leftIcon={<ArrowLeft className="w-4 h-4" />}
                            >
                                Back to Login
                            </Button>
                        </Link>
                    </div>
                ) : (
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

                        <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            fullWidth
                            isLoading={isLoading}
                            rightIcon={<ArrowRight className="w-4 h-4" />}
                        >
                            Send Reset Link
                        </Button>

                        <div className="pt-3 text-center">
                            <Link
                                to="/login"
                                className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
                            >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                Back to Sign In
                            </Link>
                        </div>
                    </form>
                )}
            </div>
        </AuthLayout>
    );
};
