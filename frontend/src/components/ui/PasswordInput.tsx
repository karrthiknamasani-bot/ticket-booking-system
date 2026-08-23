import { useState, forwardRef } from 'react';
import { Input, InputProps } from './Input';
import { Eye, EyeOff, Lock } from 'lucide-react';

export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'rightElement' | 'type'>>(
    (props, ref) => {
        const [showPassword, setShowPassword] = useState(false);

        return (
            <Input
                ref={ref}
                type={showPassword ? 'text' : 'password'}
                leftIcon={<Lock className="w-4 h-4" />}
                rightElement={
                    <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors p-1 focus:outline-none"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        tabIndex={-1}
                    >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                }
                {...props}
            />
        );
    }
);

PasswordInput.displayName = 'PasswordInput';
