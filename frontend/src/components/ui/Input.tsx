import React, { InputHTMLAttributes, forwardRef } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    helperText?: string;
    leftIcon?: React.ReactNode;
    rightElement?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
    ({ label, error, helperText, leftIcon, rightElement, className = '', id, ...props }, ref) => {
        const inputId = id || props.name || Math.random().toString(36).substring(7);

        return (
            <div className="w-full text-left">
                {label && (
                    <label htmlFor={inputId} className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                        {label}
                    </label>
                )}
                <div className="relative flex items-center">
                    {leftIcon && (
                        <div className="absolute left-3.5 text-[#9CA3AF] pointer-events-none flex items-center">
                            {leftIcon}
                        </div>
                    )}
                    <input
                        ref={ref}
                        id={inputId}
                        className={`w-full bg-[#111318] text-[#F5F7FA] placeholder-[#9CA3AF]/50 rounded-lg border text-sm transition-all duration-200 outline-none
                            ${leftIcon ? 'pl-10' : 'pl-3.5'}
                            ${rightElement ? 'pr-10' : 'pr-3.5'}
                            py-2.5
                            ${
                                error
                                    ? 'border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500/50'
                                    : 'border-[#272B35] focus:border-[#7C5CFF] focus:ring-1 focus:ring-[#7C5CFF]/50 hover:border-[#373C4A]'
                            }
                            ${className}`}
                        {...props}
                    />
                    {rightElement && (
                        <div className="absolute right-3 flex items-center">
                            {rightElement}
                        </div>
                    )}
                </div>
                {error ? (
                    <p className="mt-1.5 text-xs text-red-400 flex items-center gap-1">{error}</p>
                ) : helperText ? (
                    <p className="mt-1.5 text-xs text-[#9CA3AF]">{helperText}</p>
                ) : null}
            </div>
        );
    }
);

Input.displayName = 'Input';
