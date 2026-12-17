'use client';

/**
 * ImageUploader Component
 * Handles image upload with preview and basic processing overlay
 * 
 * Features:
 * - Click-to-upload support
 * - Processing overlay with animated message
 * - Optimized for mobile view
 */

import React, { memo, useRef, useState } from 'react';
import Image from 'next/image';
import { Upload, Trash2 } from 'lucide-react';
import CameraModal from '@/components/CameraModal';
import { useTranslation } from '@/lib/i18n';
import { pickNativeGarmentPhotos } from '@/lib/nativePhotoPicker';
import { CircularProgressRing } from './CircularProgressRing';
import type { ImageUploaderProps } from '../types';

/**
 * ProcessingOverlay - Shown while image is being processed (circular progress ring)
 */
const ProcessingOverlay = memo(function ProcessingOverlay({
    progress = 15,
}: {
    message: string;
    progress?: number;
}) {
    return (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px] z-10 transition-all duration-300 rounded-3xl p-4">
            <CircularProgressRing progress={progress} size={58} strokeWidth={5} showLabel />
        </div>
    );
});

/**
 * EmptyState - Shown when no image is selected
 */
const EmptyState = memo(function EmptyState({
    isProcessing,
    processingProgress = 15,
}: {
    isProcessing: boolean;
    processingMessage: string;
    processingProgress?: number;
}) {
    if (isProcessing) {
        return (
            <div className="flex flex-col items-center justify-center gap-3 p-6">
                <div className="w-16 h-16 rounded-full bg-black/50 flex items-center justify-center">
                    <CircularProgressRing progress={processingProgress} size={56} strokeWidth={5} showLabel />
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center justify-center gap-3 p-5 w-full h-full select-none">
            <div className="w-14 h-14 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] flex items-center justify-center group-hover:scale-105 group-hover:border-[var(--brand-pink)]/40 group-hover:bg-[var(--brand-pink)]/5 transition-all duration-300 shadow-sm">
                <Upload className="w-6 h-6 text-[var(--foreground-secondary)] group-hover:text-[var(--brand-pink)] transition-colors" />
            </div>
            <div className="text-center space-y-0.5">
                <span className="block text-sm font-bold text-[var(--foreground)] group-hover:text-[var(--brand-pink)] transition-colors">
                    Subir prendas
                </span>
                <span className="block text-xs text-[var(--foreground-secondary)]">
                    Selecciona 1 o hasta 20 fotos
                </span>
                <span className="hidden md:block text-[11px] text-[var(--foreground-tertiary)] pt-0.5">
                    o pega una imagen (Ctrl+V / ⌘V)
                </span>
            </div>
        </div>
    );
});

/**
 * Main Component
 */
export const ImageUploader = memo(function ImageUploader({
    image,
    isProcessing,
    processingMessage,
    processingProgress = 15,
    onImageUpload,
    onCameraCapture,
    onRemoveImage,
}: Omit<ImageUploaderProps, 'onRotate' | 'onScale'>) {

    const galleryInputRef = useRef<HTMLInputElement>(null);
    const [showCamera, setShowCamera] = useState(false);
    const { language } = useTranslation();

    const triggerFileInput = () => {
        if (galleryInputRef.current) {
            galleryInputRef.current.value = '';
            galleryInputRef.current.click();
        }
    };

    const openNativePicker = async () => {
        if (isProcessing) return;

        const result = await pickNativeGarmentPhotos({ limit: 20, language });
        if (result.choice === 'camera') {
            setShowCamera(true);
            return;
        }
        if (result.choice === 'files' && result.files.length > 0) {
            const dt = new DataTransfer();
            result.files.forEach((f) => dt.items.add(f));
            if (dt.files.length > 0 && galleryInputRef.current) {
                galleryInputRef.current.files = dt.files;
                onImageUpload({ target: galleryInputRef.current } as any);
            }
            return;
        }
        if (result.choice === 'cancel') {
            return;
        }

        triggerFileInput();
    };

    const handleCameraCapture = (file: File) => {
        if (onCameraCapture) {
            onCameraCapture(file);
        } else {
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(file);
            if (galleryInputRef.current) {
                galleryInputRef.current.files = dataTransfer.files;
                const event = new Event('change', { bubbles: true }) as any;
                onImageUpload(event);
            }
        }
    };

    return (
        <div className="w-full">
            <label className="block text-xs font-bold text-[var(--foreground-secondary)] mb-2.5 uppercase tracking-wider">
                Foto de la prenda
            </label>
            
            {/* Native File Input — opens Apple's native Photo Library / Take Photo / Choose File sheet on iOS */}
            <input
                type="file"
                accept="image/*"
                multiple
                onChange={onImageUpload}
                ref={galleryInputRef}
                className="hidden"
                aria-label="Subir foto de la prenda"
            />
            
            {/* Image Upload Area */}
            <div 
                className="w-full max-w-[240px] mx-auto aspect-square rounded-3xl overflow-hidden bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--brand-pink)]/50 hover:bg-[var(--background-secondary)]/60 relative flex items-center justify-center transition-all duration-300 shadow-sm hover:shadow-lg active:scale-[0.98] cursor-pointer group"
                onClick={openNativePicker}
            >
                {image ? (
                    <>
                        <div className={`relative w-full h-full transition-all duration-500 ease-out p-3 bg-white dark:bg-[#151518] ${isProcessing ? 'scale-90 opacity-50 blur-sm' : 'scale-100 opacity-100'}`}>
                            <Image
                                src={image}
                                alt="Vista previa"
                                fill
                                className="object-contain p-3"
                                unoptimized
                                priority
                            />
                            
                            {/* Overlay hint to change image */}
                            <div className="absolute inset-x-0 bottom-3 flex justify-center opacity-0 md:group-hover:opacity-100 transition-opacity">
                                <div className="bg-black/70 backdrop-blur-md text-white text-[10px] font-bold py-1 px-3.5 rounded-full border border-white/10 shadow-sm">
                                    CAMBIAR FOTO
                                </div>
                            </div>
                        </div>

                        {/* Corner Delete Button */}
                        {onRemoveImage && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveImage();
                                }}
                                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 hover:bg-red-500 text-white backdrop-blur-md flex items-center justify-center transition-all cursor-pointer z-20 shadow-md hover:scale-110 active:scale-95 border border-white/10"
                                title="Eliminar foto"
                                aria-label="Eliminar foto"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                        )}
                        
                        {isProcessing && (
                            <ProcessingOverlay
                                message={processingMessage}
                                progress={processingProgress}
                            />
                        )}
                    </>
                ) : (
                    <EmptyState
                        isProcessing={isProcessing}
                        processingMessage={processingMessage}
                        processingProgress={processingProgress}
                    />
                )}
            </div>

            <CameraModal
                isOpen={showCamera}
                onClose={() => setShowCamera(false)}
                onCapture={handleCameraCapture}
            />
        </div>
    );
});
