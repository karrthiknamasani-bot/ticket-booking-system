import { getAssetUrl } from '../../utils/assets';
import React, { useState, useRef } from 'react';
import { Upload, X, Image as ImageIcon, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';

interface PosterUploadProps {
    currentPosterUrl?: string | null;
    onFileSelected: (file: File | null) => void;
    disabled?: boolean;
}

export const PosterUpload: React.FC<PosterUploadProps> = ({
    currentPosterUrl,
    onFileSelected,
    disabled = false
}) => {
    const [previewUrl, setPreviewUrl] = useState<string | null>(currentPosterUrl || null);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const maxSizeBytes = 5 * 1024 * 1024; // 5 MB

    const handleFileChange = (file: File | null) => {
        setError(null);
        if (!file) {
            setPreviewUrl(currentPosterUrl || null);
            onFileSelected(null);
            return;
        }

        if (!allowedTypes.includes(file.type.toLowerCase())) {
            setError('Unsupported format. Please upload a JPG, PNG, or WebP image.');
            return;
        }

        if (file.size > maxSizeBytes) {
            setError('Image file is too large. Maximum allowed size is 5 MB.');
            return;
        }

        const objectUrl = URL.createObjectURL(file);
        setPreviewUrl(objectUrl);
        onFileSelected(file);
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        if (disabled) return;
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFileChange(e.dataTransfer.files[0]);
        }
    };

    const handleRemove = () => {
        setPreviewUrl(null);
        setError(null);
        onFileSelected(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    return (
        <div className="space-y-3">
            <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                Event Poster (Max 5MB)
            </label>

            {previewUrl ? (
                <div className="relative rounded-2xl overflow-hidden border border-[#272B35] bg-[#111318] p-3 flex items-center gap-4">
                    <img
                        src={getAssetUrl(previewUrl)}
                        alt="Poster Preview"
                        className="w-24 h-36 object-cover rounded-xl border border-[#272B35] shadow-md"
                    />
                    <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                            <ImageIcon className="w-4 h-4" />
                            Poster selected / uploaded
                        </div>
                        <p className="text-xs text-[#9CA3AF]">
                            This poster will be displayed across customer discovery, event details, and ticket receipts.
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={disabled}
                                onClick={() => fileInputRef.current?.click()}
                                className="text-xs"
                            >
                                Replace
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={disabled}
                                onClick={handleRemove}
                                leftIcon={<X className="w-3.5 h-3.5" />}
                                className="text-xs text-red-400 hover:text-red-300"
                            >
                                Remove
                            </Button>
                        </div>
                    </div>
                </div>
            ) : (
                <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 ${
                        error
                            ? 'border-red-500/50 bg-red-500/5'
                            : 'border-[#272B35] bg-[#111318] hover:border-[#22D3EE]/50 hover:bg-[#171A21]'
                    }`}
                >
                    <div className="w-12 h-12 rounded-xl bg-[#171A21] border border-[#272B35] flex items-center justify-center text-[#22D3EE]">
                        <Upload className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-semibold text-white">
                        Click to browse or drag & drop poster
                    </div>
                    <p className="text-xs text-[#9CA3AF]">
                        Supports JPG, PNG, WebP (up to 5 MB)
                    </p>
                </div>
            )}

            <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                disabled={disabled}
            />

            {error && (
                <div className="flex items-center gap-1.5 text-xs text-red-400">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                </div>
            )}
        </div>
    );
};
