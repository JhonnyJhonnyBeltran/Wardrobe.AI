'use client';

/**
 * AddItemModal - Refactored Version
 *
 * A modular, scalable modal for adding/editing clothing items.
 *
 * Architecture:
 * - constants.ts: All predefined options and configuration
 * - types.ts: TypeScript interfaces and types
 * - hooks/useAddItemForm.ts: All form logic and state management
 * - components/: Reusable UI components (dropdowns, image handlers, etc.)
 *
 * This file is the orchestrator that composes all pieces together.
 */

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, Check, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { pickNativeGarmentPhotos } from '@/lib/nativePhotoPicker';
import { Button, AdvisorModal } from '@/components';
import { useBodyScrollLock } from '@/lib/hooks';
import { useUiStore } from '@/store/uiStore';
import { launchGarmentConfetti } from '@/lib/confetti';
import { normalizeBrand, generateSlug } from '@/lib/utils/string';
import { showDatabaseError } from '@/lib/errorModal';

// Local imports
import { useAddItemForm } from './hooks/useAddItemForm';
import { useCategoriesAndBrands } from '@/lib/hooks/useCategoriesAndBrands';
import {
    DropdownWithCustom,
    CustomSelect,
    ImageUploader,
    BatchCarousel,
    GarmentEnhanceModal,
} from './components';
import {
    SIZE_OPTIONS,
    FABRIC_OPTIONS,
    SEASON_OPTIONS,
    COLOR_OPTIONS,
} from './constants';
import type { AddItemModalProps } from './types';

export default function AddItemModal({
    isOpen,
    onClose,
    onAdd,
    initialData,
    isEditing = false,
}: AddItemModalProps) {
    // Lock body scroll while modal is open
    useBodyScrollLock(isOpen);

    // All form logic is encapsulated in the hook
    const {
        mode,
        setMode,
        formData,
        setFormData,
        image,
        originalImage,
        processedImage,
        enhancementCheck,
        batchItems,
        currentBatchIndex,
        setCurrentBatchIndex,
        updateBatchItemFormData,
        removeBatchItem,
        buildBatchPayloads,
        isProcessing,
        processingMessage,
        processingProgress,
        handleImageUpload,
        appendFiles,
        removeSingleImage,
        applyEnhancedImage,
        handleColorSelect,
        handleColorPickerChange,
        buildPayload,
        resetForm,
        error,
        setError,
    } = useAddItemForm({ isOpen, initialData, isEditing });

    // Fetch categories and brands from database
    const { categories, brands, refetch: refetchBrands } = useCategoriesAndBrands();

    // Prevent duplicate submissions
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [savingProgress, setSavingProgress] = React.useState<{ current: number; total: number } | null>(null);

    // Advisor modal state (kept here as it's UI-specific)
    const [showAdvisor, setShowAdvisor] = React.useState(false);

    const isBatch = batchItems.length > 0;

    // Extra step: AI garment ironing / hanger removal modal
    const [enhanceTarget, setEnhanceTarget] = React.useState<{
        image: string;
        batchIndex?: number;
        garmentType?: string;
        garmentName?: string;
        hasHanger?: boolean;
        autoStart?: boolean;
    } | null>(null);
    const promptedEnhanceKeysRef = React.useRef<Set<string>>(new Set());

    // Always arrange/iron every newly uploaded garment automatically (works in BOTH single & iOS batch mode)
    useEffect(() => {
        if (!isOpen || isEditing) return;

        if (isBatch) {
            const activeItem = batchItems[currentBatchIndex];
            if (
                activeItem &&
                !activeItem.isProcessing &&
                activeItem.image &&
                !activeItem.error &&
                !enhanceTarget &&
                !promptedEnhanceKeysRef.current.has(activeItem.id)
            ) {
                promptedEnhanceKeysRef.current.add(activeItem.id);
                setEnhanceTarget({
                    image: activeItem.image,
                    batchIndex: currentBatchIndex,
                    garmentType: activeItem.formData?.type,
                    garmentName: activeItem.formData?.name,
                    hasHanger: activeItem.enhancementCheck?.hasHanger,
                    autoStart: true,
                });
            }
            return;
        }

        if (
            !isProcessing &&
            processedImage &&
            !enhanceTarget &&
            !promptedEnhanceKeysRef.current.has(processedImage)
        ) {
            promptedEnhanceKeysRef.current.add(processedImage);
            setEnhanceTarget({
                image: processedImage,
                garmentType: formData.type,
                garmentName: formData.name,
                hasHanger: enhancementCheck?.hasHanger,
                autoStart: true,
            });
        }
        if (!image) {
            promptedEnhanceKeysRef.current.clear();
        }
    }, [
        isOpen,
        isEditing,
        isBatch,
        batchItems,
        currentBatchIndex,
        isProcessing,
        processedImage,
        image,
        enhanceTarget,
        formData.type,
        formData.name,
        enhancementCheck,
    ]);

    // Native hidden input for adding more photos
    const addMoreInputRef = React.useRef<HTMLInputElement>(null);


    // ─── Background Upload Runner (never blocks the modal) ───────────────────

    const runBackgroundUpload = (payloads: Partial<import('@/types/clothing').ClothingItem>[]) => {
        const total = payloads.length;
        const toastId = toast.loading(
            total > 1 ? `Subiendo 1 de ${total} prendas...` : 'Subiendo prenda...'
        );

        void (async () => {
            let addedCount = 0;
            try {
                for (let i = 0; i < total; i++) {
                    if (total > 1) {
                        toast.loading(`Subiendo ${i + 1} de ${total} prendas...`, { id: toastId });
                    }
                    const payload = payloads[i];

                    if (payload.brand) {
                        const normalizedBrand = normalizeBrand(payload.brand);
                        const brandExists = brands.some(
                            (b) => normalizeBrand(b).toLowerCase() === normalizedBrand.toLowerCase()
                        );
                        if (!brandExists) {
                            try {
                                const response = await fetch('/api/brands', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        name: normalizedBrand,
                                        slug: generateSlug(normalizedBrand),
                                    }),
                                });
                                if (response.ok) refetchBrands();
                            } catch (brandErr) {
                                console.warn('[AddItemModal] Failed to add new brand:', brandErr);
                            }
                        }
                    }

                    const success = await onAdd(payload);
                    if (success !== false) {
                        addedCount++;
                    }
                }

                if (addedCount > 0) {
                    toast.success(
                        addedCount > 1
                            ? `${addedCount} prendas añadidas a tu armario`
                            : 'Prenda añadida a tu armario',
                        { id: toastId }
                    );
                    launchGarmentConfetti();
                } else {
                    toast.error('No se pudo guardar la prenda. Inténtalo de nuevo.', { id: toastId });
                }
            } catch (err) {
                console.error('[AddItemModal] Background upload error:', err);
                toast.error('No se pudo guardar la prenda. Inténtalo de nuevo.', { id: toastId });
            }
        })();
    };

    const handleAddMorePhotos = async () => {
        if (isSubmitting || (isBatch && batchItems.length >= 20)) return;
        const remaining = Math.max(1, 20 - (isBatch ? batchItems.length : (image ? 1 : 0)));

        const result = await pickNativeGarmentPhotos({ limit: remaining });
        if (result.choice === 'files' && result.files.length > 0) {
            appendFiles(result.files);
            return;
        }
        if (result.choice === 'cancel') {
            return;
        }

        addMoreInputRef.current?.click();
    };

    // ─── Handlers ────────────────────────────────────────────────────────────

    const handleSubmit = async () => {
        if (isProcessing || isSubmitting) return;

        // ── Batch Submission Path (Non-blocking background upload) ──
        if (isBatch) {
            const batchPayloads = buildBatchPayloads();
            if (batchPayloads.length === 0) {
                setError('No hay prendas válidas para añadir.');
                return;
            }

            useUiStore.getState().clearPendingUploadItem();
            resetForm();
            onClose();
            runBackgroundUpload(batchPayloads);
            return;
        }

        // ── Single Item Submission Path ──
        const payload = buildPayload();

        // Validate source URL if present
        if (payload.sourceUrl) {
            let url = payload.sourceUrl.trim();
            const blockedDomains = ['pornhub', 'xvideos', 'xnxx', 'xhamster', 'redtube', 'onlyfans', 'chaturbate'];
            const urlLower = url.toLowerCase();

            if (blockedDomains.some(d => urlLower.includes(d))) {
                useUiStore.getState().showModal({
                    title: 'Enlace no permitido',
                    message: 'Solo se permiten enlaces a tiendas de ropa y sitios legítimos.',
                    type: 'error',
                    confirmText: 'Entendido'
                });
                return;
            }

            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                url = 'https://' + url;
                payload.sourceUrl = url;
            }
        }

        // New single garment -> close immediately and upload in background
        if (!isEditing) {
            useUiStore.getState().clearPendingUploadItem();
            resetForm();
            onClose();
            runBackgroundUpload([payload]);
            return;
        }

        // Edit existing garment -> quick inline update
        setIsSubmitting(true);
        try {
            if (payload.brand) {
                const normalizedBrand = normalizeBrand(payload.brand);
                const brandExists = brands.some(b => normalizeBrand(b).toLowerCase() === normalizedBrand.toLowerCase());
                if (!brandExists) {
                    try {
                        const response = await fetch('/api/brands', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                name: normalizedBrand,
                                slug: generateSlug(normalizedBrand),
                            }),
                        });
                        if (response.ok) refetchBrands();
                    } catch (brandErr) {
                        console.warn('[AddItemModal] Failed to add new brand:', brandErr);
                    }
                }
            }

            const success = await onAdd(payload);
            if (success === false) return;
            onClose();
        } catch (err) {
            console.error('[AddItemModal] Error in handleSubmit:', err);
            showDatabaseError(err, 'No se pudo guardar la prenda. Inténtalo de nuevo.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const saveToPending = () => {
        if (!isEditing) {
            if (batchItems && batchItems.length > 0) {
                useUiStore.getState().setPendingUploadItem({
                    batchItems,
                    formData: batchItems[currentBatchIndex]?.formData || formData,
                    image: batchItems[currentBatchIndex]?.image || image,
                    originalImage: batchItems[currentBatchIndex]?.originalImage || originalImage,
                    processedImage: batchItems[currentBatchIndex]?.processedImage || processedImage,
                    name: `Subida múltiple (${batchItems.length} prendas)`
                });
            } else if (image || (formData.name && formData.name.trim() !== '' && formData.name !== 'Nueva prenda')) {
                useUiStore.getState().setPendingUploadItem({
                    formData,
                    image,
                    originalImage,
                    processedImage,
                    name: formData.name || 'Nueva prenda'
                });
            }
        }
    };

    const handleBackdropClick = () => {
        if (!isEditing && (isBatch || image || formData.name.trim() !== '')) {
            saveToPending();
        }
        onClose();
    };

    const handleHeaderCloseClick = () => {
        if (!isEditing && (isBatch || image || formData.name.trim() !== '')) {
            saveToPending();
        }
        onClose();
    };

    // Desktop Clipboard Paste (Ctrl+V / Cmd+V): paste copied images or image URLs directly without downloading
    useEffect(() => {
        if (!isOpen || isEditing) return;

        const dataUrlToFile = (dataUrl: string, namePrefix = 'pasted'): File => {
            const parts = dataUrl.split(',');
            const mimeMatch = parts[0]?.match(/:(.*?);/);
            const mime = mimeMatch ? mimeMatch[1] : 'image/png';
            const ext = mime.split('/')[1]?.split('+')[0] || 'png';
            const bstr = atob(parts[1] || '');
            const u8arr = new Uint8Array(bstr.length);
            for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
            return new File([u8arr], `${namePrefix}-${Date.now()}.${ext}`, { type: mime });
        };

        const deliverPastedFiles = (files: File[]) => {
            if (files.length === 0) return;
            if (isBatch || image) {
                appendFiles(files);
            } else {
                const dt = new DataTransfer();
                files.forEach((f) => dt.items.add(f));
                handleImageUpload({ target: { files: dt.files, value: '' } } as unknown as React.ChangeEvent<HTMLInputElement>);
            }
            toast.success(files.length > 1 ? `${files.length} imágenes pegadas` : 'Imagen pegada');
        };

        const fetchRemoteImageAsFile = async (imgUrl: string): Promise<File | null> => {
            try {
                const res = await fetch('/api/proxy-image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: imgUrl }),
                });
                if (!res.ok) return null;
                const data = await res.json();
                if (data?.success && typeof data.dataUrl === 'string') {
                    return dataUrlToFile(data.dataUrl, 'pasted-url');
                }
            } catch {
                // Ignore proxy fetch failure
            }
            return null;
        };

        const handlePaste = async (e: ClipboardEvent) => {
            const cd = e.clipboardData;
            if (!cd) return;

            // 1. Direct image bitmap / file from clipboard (Right-click "Copy image" or Screenshot)
            const pastedFiles: File[] = [];
            for (let i = 0; i < cd.items.length; i++) {
                const item = cd.items[i];
                if (item.kind === 'file' && item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) pastedFiles.push(file);
                }
            }
            if (pastedFiles.length > 0) {
                e.preventDefault();
                deliverPastedFiles(pastedFiles);
                return;
            }

            // Skip HTML/text URL extraction if user is typing/pasting text inside an input field
            const activeTag = (document.activeElement?.tagName || '').toLowerCase();
            const isTypingField = activeTag === 'input' || activeTag === 'textarea' || (document.activeElement as HTMLElement)?.isContentEditable;
            if (isTypingField) return;

            // 2. HTML clipboard containing <img src="https://...">
            const html = cd.getData('text/html');
            if (html) {
                const imgMatch = html.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
                if (imgMatch?.[1]) {
                    e.preventDefault();
                    const loadingId = toast.loading('Importando imagen pegada...');
                    const file = await fetchRemoteImageAsFile(imgMatch[1].replace(/&amp;/g, '&'));
                    toast.dismiss(loadingId);
                    if (file) {
                        deliverPastedFiles([file]);
                    } else {
                        toast.error('No se pudo leer la imagen del portapapeles');
                    }
                    return;
                }
            }

            // 3. Plain text direct image URL
            const text = cd.getData('text/plain')?.trim();
            if (text && /^https?:\/\/.+\.(jpe?g|png|webp|avif|gif)(\?.*)?$/i.test(text)) {
                e.preventDefault();
                const loadingId = toast.loading('Importando imagen pegada...');
                const file = await fetchRemoteImageAsFile(text);
                toast.dismiss(loadingId);
                if (file) {
                    deliverPastedFiles([file]);
                } else {
                    toast.error('No se pudo descargar la imagen del enlace');
                }
            }
        };

        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [isOpen, isEditing, isBatch, image, appendFiles, handleImageUpload]);

    const handleAdvisorConfirm = () => {
        setShowAdvisor(false);
    };

    // Keep global UI store synced so Pending Upload bar never overlaps this modal
    useEffect(() => {
        useUiStore.getState().setAddItemModalOpen(isOpen);
        return () => {
            useUiStore.getState().setAddItemModalOpen(false);
        };
    }, [isOpen]);

    // ─── Derived flags ────────────────────────────────────────────────────────

    // In edit mode the image is always pre-filled; allow submit as long as there is one
    const canSubmit = isBatch
        ? batchItems.some(item => !item.error && (item.image || item.originalImage)) && !isProcessing && !isSubmitting
        : !!image && !isProcessing && !isSubmitting;

    // Show all form fields when in "complete" mode OR when editing an existing item
    const showAllFields = mode === 'complete' || isEditing;

    // ─── Render ───────────────────────────────────────────────────────────────

    return (
        <>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        key="add-item-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center px-3 pt-[max(calc(env(safe-area-inset-top,0px)+16px),20px)] pb-[max(calc(env(safe-area-inset-bottom,0px)+16px),20px)] sm:p-4"
                        onClick={handleBackdropClick}
                    >
                        <motion.div
                            key="add-item-content"
                            initial={{ y: 20, opacity: 0, scale: 0.95 }}
                            animate={{ y: 0, opacity: 1, scale: 1 }}
                            exit={{ y: 20, opacity: 0, scale: 0.95 }}
                            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
                            onClick={(e) => e.stopPropagation()}
                            className={`w-full bg-[var(--background)] rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-[var(--border-color)] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-40px)] ${
                                isBatch
                                    ? 'max-w-md md:max-w-lg'
                                    : mode === 'quick' && !isEditing
                                    ? 'max-w-md'
                                    : 'max-w-2xl'
                            }`}
                        >
                            {/* ── Header with Title and Close Button ── */}
                            <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-3 bg-[var(--background)] border-b border-[var(--border-color)]/40">
                                <h3 className="text-base font-bold text-[var(--foreground)]">
                                    {isEditing ? 'Editar prenda' : isBatch ? 'Subir prendas' : 'Subir nueva prenda'}
                                </h3>
                                <button
                                    type="button"
                                    onClick={handleHeaderCloseClick}
                                    className="w-9 h-9 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] border border-[var(--border-color)] flex items-center justify-center text-[var(--foreground-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer shrink-0"
                                    aria-label="Cerrar"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* ── Scrollable Content ── */}
                            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 md:px-6 py-4 custom-scrollbar space-y-4">

                                {/* Mode Toggle — only relevant when CREATING a new item and not in multi-batch */}
                                {!isEditing && !isBatch && (
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => setMode('quick')}
                                            className={`flex-1 py-2 px-4 rounded-full text-sm font-semibold transition-all ${
                                                mode === 'quick'
                                                    ? 'bg-[var(--brand-pink)] text-white'
                                                    : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)]'
                                            }`}
                                        >
                                            Rápido
                                        </button>
                                        <button
                                            onClick={() => setMode('complete')}
                                            className={`flex-1 py-2 px-4 rounded-full text-sm font-semibold transition-all ${
                                                mode === 'complete'
                                                    ? 'bg-[var(--brand-pink)] text-white'
                                                    : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)]'
                                            }`}
                                        >
                                            Completo
                                        </button>
                                    </div>
                                )}

                                {/* Error Message */}
                                {error && (
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-4 flex gap-3 text-red-600 dark:text-red-300"
                                    >
                                        <div className="shrink-0">
                                            <svg
                                                xmlns="http://www.w3.org/2000/svg"
                                                viewBox="0 0 24 24"
                                                fill="currentColor"
                                                className="w-5 h-5"
                                            >
                                                <path
                                                    fillRule="evenodd"
                                                    d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z"
                                                    clipRule="evenodd"
                                                />
                                            </svg>
                                        </div>
                                        <div className="text-sm font-medium">{error}</div>
                                    </motion.div>
                                )}

                                {/* ── Batch Carousel View (Multi-photo) ── */}
                                {isBatch ? (
                                    <div className="space-y-3">
                                        <BatchCarousel
                                            batchItems={batchItems}
                                            currentIndex={currentBatchIndex}
                                            onSelectIndex={setCurrentBatchIndex}
                                            onUpdateFormData={updateBatchItemFormData}
                                            onRemoveItem={removeBatchItem}
                                            categories={categories}
                                            brands={brands}
                                            mode={mode}
                                        />
                                        {batchItems[currentBatchIndex] && !batchItems[currentBatchIndex].isProcessing && batchItems[currentBatchIndex].image && (
                                            <div className="flex justify-center">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setEnhanceTarget({
                                                            image: batchItems[currentBatchIndex].image,
                                                            batchIndex: currentBatchIndex,
                                                            garmentType: batchItems[currentBatchIndex].formData?.type,
                                                            garmentName: batchItems[currentBatchIndex].formData?.name,
                                                            hasHanger: batchItems[currentBatchIndex].enhancementCheck?.hasHanger,
                                                            autoStart: true,
                                                        })
                                                    }
                                                    className="px-4 py-2 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-xs font-semibold text-[var(--foreground)] transition-colors cursor-pointer active:scale-95"
                                                >
                                                    Arreglar esta prenda
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    /* ── Single Item View ── */
                                    <div className="space-y-4">
                                        {/* Image Area with corner delete button in ImageUploader */}
                                        <div className="relative w-full max-w-[240px] mx-auto min-h-[150px]">
                                            <ImageUploader
                                                image={image}
                                                isProcessing={isProcessing}
                                                processingMessage={processingMessage}
                                                processingProgress={processingProgress}
                                                onImageUpload={handleImageUpload}
                                                onCameraCapture={(file) => appendFiles([file])}
                                                onRemoveImage={image ? removeSingleImage : undefined}
                                            />
                                        </div>

                                        {image && !isProcessing && !isEditing && (
                                            <div className="flex justify-center -mt-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setEnhanceTarget({
                                                            image,
                                                            garmentType: formData.type,
                                                            garmentName: formData.name,
                                                            hasHanger: enhancementCheck?.hasHanger,
                                                            autoStart: true,
                                                        })
                                                    }
                                                    className="px-4 py-2 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] border border-[var(--border-color)] text-xs font-semibold text-[var(--foreground)] transition-colors cursor-pointer active:scale-95"
                                                >
                                                    Arreglar prenda
                                                </button>
                                            </div>
                                        )}

                                        {/* Nombre de la prenda (auto-detected, always visible) */}
                                        <div>
                                            <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                                                Nombre de la prenda
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.name}
                                                onChange={(e) =>
                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        name: e.target.value,
                                                    }))
                                                }
                                                placeholder="ej: Camiseta Polo Ralph Lauren"
                                                className="w-full px-4 py-2.5 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] text-[var(--foreground)] placeholder:text-[var(--foreground-tertiary)] focus:outline-none focus:border-[var(--foreground-tertiary)] text-sm font-medium"
                                            />
                                        </div>

                                        {/* Tipo de prenda — always visible */}
                                        <CustomSelect
                                            label="Tipo de prenda"
                                            value={formData.type}
                                            onChange={(value) =>
                                                setFormData((prev) => ({ ...prev, type: value }))
                                            }
                                            options={categories}
                                        />

                                        {/* Marca — always visible in quick mode & complete mode */}
                                        <DropdownWithCustom
                                            label="Marca"
                                            value={formData.brand}
                                            onChange={(value) =>
                                                setFormData((prev) => ({
                                                    ...prev,
                                                    brand: value,
                                                }))
                                            }
                                            options={brands}
                                            placeholder="Seleccionar o escribir marca..."
                                        />

                                        {/* Color — always visible */}
                                        <div>
                                            <label className="block text-xs font-bold text-[var(--foreground)] mb-1.5">
                                                Color
                                            </label>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {COLOR_OPTIONS.map((colorOption) => (
                                                    <button
                                                        key={colorOption.name}
                                                        type="button"
                                                        onClick={() => handleColorSelect(colorOption)}
                                                        className={`w-7 h-7 rounded-full border transition-all cursor-pointer ${
                                                            formData.color === colorOption.name
                                                                ? 'border-[var(--brand-pink)] scale-110 ring-2 ring-[var(--brand-pink)]/30'
                                                                : 'border-[var(--border-color)] hover:scale-105'
                                                        }`}
                                                        style={{ backgroundColor: colorOption.hex }}
                                                        title={colorOption.name}
                                                    />
                                                ))}
                                            </div>
                                        </div>

                                        {/* Extended fields (complete mode or edit mode) */}
                                        {showAllFields && (
                                            <motion.div
                                                initial={{ opacity: 0, height: 0 }}
                                                animate={{ opacity: 1, height: 'auto' }}
                                                exit={{ opacity: 0, height: 0 }}
                                                className="space-y-4 pt-2"
                                            >
                                                {/* Size + Reference */}
                                                <div className="grid grid-cols-2 gap-3">
                                                    <DropdownWithCustom
                                                        label="Talla"
                                                        value={formData.size}
                                                        onChange={(value) =>
                                                            setFormData((prev) => ({
                                                                ...prev,
                                                                size: value,
                                                            }))
                                                        }
                                                        options={SIZE_OPTIONS}
                                                        placeholder="Seleccionar..."
                                                    />

                                                    <div>
                                                        <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                                                            Referencia
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={formData.reference}
                                                            onChange={(e) =>
                                                                setFormData((prev) => ({
                                                                    ...prev,
                                                                    reference: e.target.value,
                                                                }))
                                                            }
                                                            placeholder="Opcional"
                                                            className="w-full px-4 py-2.5 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] text-[var(--foreground)] placeholder:text-[var(--foreground-tertiary)] focus:outline-none focus:border-[var(--foreground-tertiary)]"
                                                        />
                                                    </div>
                                                </div>

                                                {/* Source URL */}
                                                <div>
                                                    <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                                                        Enlace a la prenda
                                                    </label>
                                                    <input
                                                        type="url"
                                                        value={formData.sourceUrl}
                                                        onChange={(e) =>
                                                            setFormData((prev) => ({
                                                                ...prev,
                                                                sourceUrl: e.target.value,
                                                            }))
                                                        }
                                                        placeholder="ej: https://zara.com/... (Opcional)"
                                                        className="w-full px-4 py-2.5 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] text-[var(--foreground)] placeholder:text-[var(--foreground-tertiary)] focus:outline-none focus:border-[var(--foreground-tertiary)]"
                                                    />
                                                </div>

                                                {/* Fabric */}
                                                <DropdownWithCustom
                                                    label="Tejido"
                                                    value={formData.fabric}
                                                    onChange={(value) =>
                                                        setFormData((prev) => ({
                                                            ...prev,
                                                            fabric: value,
                                                        }))
                                                    }
                                                    options={FABRIC_OPTIONS}
                                                    placeholder="Seleccionar tejido..."
                                                />

                                                {/* Season */}
                                                <CustomSelect
                                                    label="Temporada"
                                                    value={formData.season}
                                                    onChange={(value) =>
                                                        setFormData((prev) => ({
                                                            ...prev,
                                                            season: value,
                                                        }))
                                                    }
                                                    options={SEASON_OPTIONS}
                                                />
                                            </motion.div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* ── Bottom Action Buttons (Zero duplicate Cancel button; X header handles dismiss) ── */}
                            <div className="flex-shrink-0 p-4 pt-3 pb-6 md:pb-4 bg-[var(--background)] border-t border-[var(--border-color)] safe-bottom space-y-2.5">
                                {!isEditing && (
                                    <>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            onChange={(e) => {
                                                if (e.target.files && e.target.files.length > 0) {
                                                    appendFiles(e.target.files);
                                                }
                                                e.target.value = '';
                                            }}
                                            ref={addMoreInputRef}
                                            className="hidden"
                                            aria-label="Añadir más fotos de prendas"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddMorePhotos}
                                            disabled={isSubmitting || (isBatch && batchItems.length >= 20)}
                                            className="w-full py-2.5 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] text-[var(--foreground)] font-semibold text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 border border-[var(--border-color)] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                                            title="Añadir más fotos de prendas"
                                        >
                                            <Plus className="w-4 h-4 text-[var(--brand-pink)] stroke-[2.5]" />
                                            <span>Añadir más prendas</span>
                                        </button>
                                    </>
                                )}

                                {/* Primary Save CTA */}
                                <Button
                                    onClick={handleSubmit}
                                    disabled={!canSubmit}
                                    className="w-full py-3.5 rounded-full text-xs sm:text-sm font-semibold kz-pink-surface border-0 text-white"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin shrink-0" />
                                            <span>
                                                {isBatch 
                                                    ? (savingProgress ? `Guardando ${savingProgress.current} de ${savingProgress.total}...` : 'Guardando...') 
                                                    : 'Guardando...'
                                                }
                                            </span>
                                        </>
                                    ) : isProcessing ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin shrink-0" />
                                            <span>
                                                {isBatch
                                                    ? `Procesando ${batchItems.filter(i => !i.isProcessing).length}/${batchItems.length}...`
                                                    : (processingMessage || 'Procesando...')
                                                }
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-4 h-4 mr-2 shrink-0" />
                                            <span>
                                                {isBatch
                                                    ? 'Guardar prendas'
                                                    : (isEditing ? 'Guardar cambios' : 'Guardar prenda')
                                                }
                                            </span>
                                        </>
                                    )}
                                </Button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Photo Format / AI Error Modal */}
            <AnimatePresence>
                {error && (
                    <div className="fixed inset-0 z-[10006] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                            onClick={() => setError(null)}
                        />
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 10 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 10 }}
                            className="relative w-full max-w-sm bg-[var(--card-bg)] rounded-3xl p-6 border border-[var(--border-color)] shadow-2xl z-10 text-center space-y-4"
                        >
                            <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
                                <X className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="text-base font-bold text-[var(--foreground)]">Formato de foto no válido</h4>
                                <p className="text-xs text-[var(--foreground-secondary)] mt-1.5 leading-relaxed">
                                    {error}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setError(null)}
                                className="w-full py-3 rounded-xl bg-[var(--brand-pink)] hover:bg-[#ff3377] text-white font-semibold text-xs transition-all cursor-pointer shadow-sm"
                            >
                                Entendido
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <GarmentEnhanceModal
                isOpen={Boolean(enhanceTarget)}
                originalImage={enhanceTarget?.image || null}
                garmentType={enhanceTarget?.garmentType}
                garmentName={enhanceTarget?.garmentName}
                hasHanger={enhanceTarget?.hasHanger}
                autoStart={enhanceTarget?.autoStart}
                onKeepOriginal={() => setEnhanceTarget(null)}
                onAcceptEnhanced={(enhancedUrl) => {
                    if (enhanceTarget) {
                        promptedEnhanceKeysRef.current.add(enhancedUrl);
                        if (typeof enhanceTarget.batchIndex === 'number' && batchItems[enhanceTarget.batchIndex]?.id) {
                            promptedEnhanceKeysRef.current.add(batchItems[enhanceTarget.batchIndex].id);
                        }
                        applyEnhancedImage(enhancedUrl, enhanceTarget.batchIndex);
                    }
                    setEnhanceTarget(null);
                    toast.success('Prenda arreglada aplicada');
                }}
            />

            <AdvisorModal
                key="advisor-modal"
                isOpen={showAdvisor}
                onClose={() => setShowAdvisor(false)}
                onConfirm={handleAdvisorConfirm}
            />
        </>
    );
}
