import React, { ButtonHTMLAttributes } from 'react';
import { Spinner } from './Spinner';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    isLoading?: boolean;
    fullWidth?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
    children,
    variant = 'primary',
    size = 'md',
    isLoading = false,
    fullWidth = false,
    leftIcon,
    rightIcon,
    className = '',
    disabled,
    ...props
}) => {
    const baseStyles = 'inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#08090C] rounded-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none';

    const variants = {
        primary: 'bg-[#7C5CFF] hover:bg-[#6A48F5] text-white shadow-lg shadow-[#7C5CFF]/20 focus:ring-[#7C5CFF] active:scale-[0.99]',
        secondary: 'bg-[#171A21] hover:bg-[#20242E] text-[#F5F7FA] border border-[#272B35] focus:ring-[#272B35] active:scale-[0.99]',
        outline: 'bg-transparent hover:bg-[#111318] text-[#F5F7FA] border border-[#272B35] hover:border-[#7C5CFF]/50 focus:ring-[#7C5CFF]',
        ghost: 'bg-transparent hover:bg-[#171A21] text-[#9CA3AF] hover:text-[#F5F7FA] focus:ring-[#272B35]',
        danger: 'bg-red-600/90 hover:bg-red-600 text-white focus:ring-red-500 shadow-lg shadow-red-600/20 active:scale-[0.99]',
    };

    const sizes = {
        sm: 'px-3 py-1.5 text-xs gap-1.5',
        md: 'px-4 py-2.5 text-sm gap-2',
        lg: 'px-6 py-3.5 text-base gap-2.5',
    };

    return (
        <button
            className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
            disabled={disabled || isLoading}
            {...props}
        >
            {isLoading ? (
                <Spinner size="sm" className="border-white border-t-transparent" />
            ) : (
                leftIcon
            )}
            <span>{children}</span>
            {!isLoading && rightIcon}
        </button>
    );
};
