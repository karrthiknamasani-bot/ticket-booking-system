import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { PasswordInput } from '../components/ui/PasswordInput';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { authApi } from '../api/auth';
import { ArrowRight, ArrowLeft, CheckCircle2, Lock } from 'lucide-react';

export const ResetPassword: React.FC = () => {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSuccess, setIsSuccess] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!token) {
            setError('Missing password reset token. Please request a new link.');
            return;
        }

        if (!password || password.length < 6) {
            setError('Password must be at least 6 characters long');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setIsLoading(true);
        try {
            await authApi.resetPassword(token, password, confirmPassword);
            setIsSuccess(true);
        } catch (err: any) {
            setError(err.message || 'Failed to reset password. The link may have expired or already been used.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout portalType="customer">
            <div className="bg-[#111318] border border-[#272B35] rounded-2xl p-7 sm:p-9 shadow-2xl shadow-black/60">
                <div className="text-left mb-6">
                    <h2 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">Set New Password</h2>
                    <p className="text-sm text-[#9CA3AF] mt-1">
                        Enter your new secure password below to regain access to your CineTicket account.
                    </p>
                </div>

                {!token && (
                    <div className="mb-5">
                        <Alert
                            variant="error"
                            message="Invalid password reset link. Please request a new one from the forgot password page."
                        />
                    </div>
                )}

                {error && (
                    <div className="mb-5">
                        <Alert
                            variant="error"
                            message={error}
                            onClose={() => setError(null)}
                        />
                    </div>
                )}

                {isSuccess ? (
                    <div className="space-y-6">
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-left space-y-2">
                            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                                <span>Password reset successful</span>
                            </div>
                            <p className="text-xs text-[#9CA3AF] leading-relaxed">
                                Password reset successful. You can now log in.
                            </p>
                        </div>

                        <Link to="/login" className="block">
                            <Button
                                variant="primary"
                                size="lg"
                                fullWidth
                                rightIcon={<ArrowRight className="w-4 h-4" />}
                            >
                                Continue to Sign In
                            </Button>
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <PasswordInput
                            label="New Password"
                            placeholder="At least 6 characters"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                            required
                            disabled={isLoading || !token}
                        />

                        <PasswordInput
                            label="Confirm New Password"
                            placeholder="Repeat new password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            autoComplete="new-password"
                            required
                            disabled={isLoading || !token}
                        />

                        <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            fullWidth
                            isLoading={isLoading}
                            disabled={!token}
                            rightIcon={<Lock className="w-4 h-4" />}
                        >
                            Reset Password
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
