'use client';

/**
 * useAddItemForm Hook
 * Manages all form state and logic for AddItemModal
 * Follows Single Responsibility Principle - only handles form logic
 */

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { processClothingImage, type ProcessingStage, STAGE_MESSAGES } from '@/lib/imageProcessing';
import { extractDominantColor, hexToRgb, rgbToColorName } from '@/lib/utils/colorUtils';
import { DEFAULT_FORM_DATA, COLOR_OPTIONS, matchColorToOption } from '../constants';
import { useUiStore } from '@/store/uiStore';
import { normalizeBrand } from '@/lib/utils/string';
import type { ItemFormData, FormMode, InputMethod, BatchItem, EnhancementCheck } from '../types';
import type { ClothingItem } from '@/types/clothing';

interface UseAddItemFormProps {
    isOpen: boolean;
    initialData?: ClothingItem;
    isEditing?: boolean;
}

interface UseAddItemFormReturn {
    // Form state
    mode: FormMode;
    setMode: (mode: FormMode) => void;
    formData: ItemFormData;
    setFormData: React.Dispatch<React.SetStateAction<ItemFormData>>;

    // Image state
    image: string | null;
    originalImage: string | null;
    processedImage: string | null;
    selectedFile: File | null;
    enhancementCheck: EnhancementCheck | null;

    // Batch state
    batchItems: BatchItem[];
    setBatchItems: React.Dispatch<React.SetStateAction<BatchItem[]>>;
    currentBatchIndex: number;
    setCurrentBatchIndex: React.Dispatch<React.SetStateAction<number>>;
    updateBatchItemFormData: (index: number, partialData: Partial<ItemFormData>) => void;
    removeBatchItem: (index: number) => void;
    buildBatchPayloads: () => Partial<ClothingItem>[];

    // Processing state
    isProcessing: boolean;
    processingStage: ProcessingStage;
    processingMessage: string;
    processingProgress: number;

    // Handlers
    handleImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
    appendFiles: (files: FileList | File[]) => Promise<void>;
    removeSingleImage: () => void;
    applyEnhancedImage: (enhancedUrl: string, batchIndex?: number) => void;
    handleManualProcess: () => Promise<void>;
    handleColorSelect: (colorOption: { name: string; hex: string }) => void;
    handleColorPickerChange: (hex: string) => void;

    // Submit
    buildPayload: () => Partial<ClothingItem>;
    resetForm: () => void;
    error: string | null;
    setError: (error: string | null) => void;
}

const INVALID_BRANDS = new Set([
    'null', 'none', 'n/a', 'na', 'ninguna', 'sin marca', 'desconocida',
    'unknown', 'generic', 'generica', 'genérica', 'closet', 'klozet', 'armario',
]);

function sanitizeBrand(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length < 2) return '';
    if (INVALID_BRANDS.has(trimmed.toLowerCase())) return '';
    return trimmed;
}

function isGenericName(name: string | undefined | null): boolean {
    if (!name) return true;
    const t = name.trim().toLowerCase();
    return t === '' || t === 'nueva prenda' || t === 'prenda de armario' || t.startsWith('prenda ');
}

function compactDataUrlOnWhite(src: string, maxDim = 768): Promise<string> {
    return new Promise((resolve) => {
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            let w = img.naturalWidth || img.width || maxDim;
            let h = img.naturalHeight || img.height || maxDim;
            if (w > maxDim || h > maxDim) {
                if (w >= h) {
                    h = Math.max(1, Math.round((h * maxDim) / w));
                    w = maxDim;
                } else {
                    w = Math.max(1, Math.round((w * maxDim) / h));
                    h = maxDim;
                }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(src);
                return;
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => resolve(src);
        img.src = src;
    });
}

function base64DataUrlToBlob(dataUrl: string): Blob {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0]?.match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(parts[1] || '');
    const u8arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
    return new Blob([u8arr], { type: mime });
}

/**
 * Automatically arranges/irons garments or centers/cleans accessories via Gemini Image
 * directly during upload (zero modals). Falls back silently to the clean cutout if unavailable.
 */
async function enhanceCutoutSilently(
    cutoutUrl: string,
    opts: { garmentType?: string; garmentName?: string; hasHanger?: boolean }
): Promise<string> {
    try {
        const compactBase64 = await compactDataUrlOnWhite(cutoutUrl, 768);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 28000);
        const res = await fetch('/api/enhance-garment', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                imageBase64: compactBase64,
                garmentType: opts.garmentType,
                garmentName: opts.garmentName,
                hasHanger: opts.hasHanger,
            }),
        });
        clearTimeout(timer);
        if (!res.ok) return cutoutUrl;
        const data = await res.json().catch(() => null);
        if (!data?.imageBase64) return cutoutUrl;

        // Cut out pure #FFFFFF studio background so final garment stays transparent & normalized
        const studioBlob = base64DataUrlToBlob(data.imageBase64);
        const recut = await processClothingImage(studioBlob, {
            normalize: true,
            canvasWidth: 1000,
            canvasHeight: 1250,
            quality: 'fast',
            transparentBackground: true,
        });
        return recut?.success && recut.imageUrl ? recut.imageUrl : cutoutUrl;
    } catch {
        return cutoutUrl;
    }
}

function mapStageToProgress(stage: ProcessingStage, stagePct: number): number {
    const p = Math.max(0, Math.min(100, Number.isFinite(stagePct) ? stagePct : 0));
    switch (stage) {
        case 'compressing':
            return Math.round(5 + p * 0.13);        // 5 - 18%
        case 'loading-model':
            return Math.round(18 + p * 0.27);       // 18 - 45%
        case 'removing-background':
            return Math.round(45 + p * 0.43);       // 45 - 88%
        case 'normalizing':
            return Math.round(88 + p * 0.1);        // 88 - 98%
        case 'complete':
            return 100;
        default:
            return Math.max(8, Math.round(p));
    }
}

export function useAddItemForm({
    isOpen,
    initialData,
    isEditing = false,
}: UseAddItemFormProps): UseAddItemFormReturn {
    // Form mode state
    const [mode, setMode] = useState<FormMode>('quick');

    // Form data state
    const [formData, setFormData] = useState<ItemFormData>(DEFAULT_FORM_DATA);

    // Image state
    const [image, setImage] = useState<string | null>(null);
    const [originalImage, setOriginalImage] = useState<string | null>(null);
    const [processedImage, setProcessedImage] = useState<string | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [enhancementCheck, setEnhancementCheck] = useState<EnhancementCheck | null>(null);

    // Batch items state
    const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
    const [currentBatchIndex, setCurrentBatchIndex] = useState(0);

    // Error state
    const [error, setError] = useState<string | null>(null);

    // Processing state - now with stage-based & percentage tracking
    const [isProcessing, setIsProcessing] = useState(false);
    const [processingStage, setProcessingStage] = useState<ProcessingStage>('idle');
    const [processingProgress, setProcessingProgress] = useState(0);

    // Progress callback for real-time updates
    const handleProgress = useCallback((stage: ProcessingStage, progress: number, _message?: string) => {
        setProcessingStage(stage);
        setProcessingProgress((prev) => Math.max(prev, mapStageToProgress(stage, progress)));
    }, []);

    // Reset form to initial state
    const resetForm = useCallback(() => {
        setMode('quick');
        setImage(null);
        setOriginalImage(null);
        setProcessedImage(null);
        setSelectedFile(null);
        setEnhancementCheck(null);
        setFormData(DEFAULT_FORM_DATA);
        setBatchItems([]);
        setCurrentBatchIndex(0);
        setError(null);
    }, []);

    // Helper to update individual batch item
    const updateBatchItemFormData = useCallback((index: number, partialData: Partial<ItemFormData>) => {
        setBatchItems(prev => {
            const updated = [...prev];
            if (updated[index]) {
                updated[index] = {
                    ...updated[index],
                    formData: {
                        ...updated[index].formData,
                        ...partialData,
                    }
                };
            }
            return updated;
        });
    }, []);

    // Helper to remove item from batch (also clears or updates pendingUploadItem so deleted items never reappear)
    const removeBatchItem = useCallback((index: number) => {
        setBatchItems(prev => {
            const next = prev.filter((_, idx) => idx !== index);
            if (next.length === 0) {
                useUiStore.getState().clearPendingUploadItem();
                resetForm();
            } else {
                if (currentBatchIndex >= next.length) {
                    setCurrentBatchIndex(Math.max(0, next.length - 1));
                }
                useUiStore.getState().setPendingUploadItem({
                    batchItems: next,
                    formData: next[0]?.formData || DEFAULT_FORM_DATA,
                    image: next[0]?.image || '',
                    originalImage: next[0]?.originalImage || '',
                    name: next[0]?.formData?.name || '',
                });
            }
            return next;
        });
    }, [currentBatchIndex, resetForm]);

    // Downscale raw file to crisp JPEG (max 1024px) immediately to prevent memory freezes while keeping brand logos sharp
    const createOptimizedPreview = useCallback((file: File, maxDim = 1024): Promise<string> => {
        return new Promise((resolve) => {
            const objUrl = URL.createObjectURL(file);
            const img = new window.Image();
            img.onload = () => {
                let w = img.naturalWidth || img.width;
                let h = img.naturalHeight || img.height;
                if (w > maxDim || h > maxDim) {
                    if (w > h) {
                        h = Math.round((h * maxDim) / w);
                        w = maxDim;
                    } else {
                        w = Math.round((w * maxDim) / h);
                        h = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, w, h);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
                    URL.revokeObjectURL(objUrl);
                    resolve(dataUrl);
                } else {
                    URL.revokeObjectURL(objUrl);
                    resolve(objUrl);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(objUrl);
                const reader = new FileReader();
                reader.onloadend = () => resolve((reader.result as string) || '');
                reader.readAsDataURL(file);
            };
            img.src = objUrl;
        });
    }, []);

    // Downscale image to crisp JPEG (max 896px, ~75KB) for fast upload + accurate Gemini Vision logo reading
    const optimizeImageForVision = useCallback((dataUrl: string): Promise<string> => {
        return new Promise((resolve) => {
            const img = new window.Image();
            img.onload = () => {
                let w = img.width;
                let h = img.height;
                const maxDim = 896;
                if (w > maxDim || h > maxDim) {
                    if (w > h) {
                        h = Math.round((h * maxDim) / w);
                        w = maxDim;
                    } else {
                        w = Math.round((w * maxDim) / h);
                        h = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.84));
                } else {
                    resolve(dataUrl);
                }
            };
            img.onerror = () => resolve(dataUrl);
            img.src = dataUrl;
        });
    }, []);

    // Resilient AI classification with automatic retry (handles Vercel cold start / transient 504 on garment #1)
    const analyzeClothingWithRetry = useCallback(async (visionBase64: string, maxAttempts = 3): Promise<any | null> => {
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 25000);
            try {
                const res = await fetch('/api/analyze-clothing', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ imageBase64: visionBase64 }),
                    signal: controller.signal,
                });
                clearTimeout(timer);
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.category && !isGenericName(data.name)) {
                        return data;
                    }
                    // If server returned generic fallback, retry once more in case of transient model hiccup
                    if (attempt === maxAttempts) return data;
                } else if (res.status === 401 || res.status === 429) {
                    return null;
                }
            } catch (err) {
                clearTimeout(timer);
                console.warn(`[AddItemForm] AI classification attempt ${attempt}/${maxAttempts} failed:`, err);
            }
            if (attempt < maxAttempts) {
                await new Promise((r) => setTimeout(r, 600 * attempt));
            }
        }
        return null;
    }, []);

    // Clear single active image and reset
    const removeSingleImage = useCallback(() => {
        setImage(null);
        setOriginalImage(null);
        setProcessedImage(null);
        setSelectedFile(null);
        setEnhancementCheck(null);
        setFormData(DEFAULT_FORM_DATA);
        useUiStore.getState().clearPendingUploadItem();
    }, []);

    // Apply AI-ironed/enhanced image to either single item or a specific batch slide
    const applyEnhancedImage = useCallback((enhancedUrl: string, batchIndex?: number) => {
        if (typeof batchIndex === 'number') {
            setBatchItems((prev) => {
                const updated = [...prev];
                if (updated[batchIndex]) {
                    updated[batchIndex] = {
                        ...updated[batchIndex],
                        image: enhancedUrl,
                        processedImage: enhancedUrl,
                        enhancementCheck: { isWrinkled: false, hasHanger: false, needsEnhancement: false },
                    };
                }
                useUiStore.getState().setPendingUploadItem({
                    batchItems: updated,
                    formData: updated[0]?.formData || DEFAULT_FORM_DATA,
                    image: updated[0]?.image || '',
                    originalImage: updated[0]?.originalImage || '',
                    name: updated[0]?.formData?.name || '',
                });
                return updated;
            });
            return;
        }

        setProcessedImage(enhancedUrl);
        setImage(enhancedUrl);
        setEnhancementCheck({ isWrinkled: false, hasHanger: false, needsEnhancement: false });
        useUiStore.getState().setPendingUploadItem({
            formData,
            image: enhancedUrl,
            originalImage,
            processedImage: enhancedUrl,
            name: formData.name || 'Nueva prenda',
        });
    }, [formData, originalImage]);

    // Initialize form when modal opens
    useEffect(() => {
        if (!isOpen) return;
        // Keep live background processing state intact if user minimized and reopened the modal
        if (isProcessing && !isEditing) return;

        if (isEditing && initialData) {
            // ── Edit mode: always load the item's stored data ──
            setMode('complete');

            // Image state
            setImage(initialData.imageUrl || null);
            if (initialData.isAiProcessed) {
                setProcessedImage(initialData.imageUrl || null);
                setOriginalImage(initialData.originalImageUrl || initialData.imageUrl || null);
            } else {
                setProcessedImage(null);
                setOriginalImage(initialData.imageUrl || initialData.originalImageUrl || null);
            }

            // Form data – always from initialData in edit mode
            setFormData({
                name: initialData.name || '',
                brand: initialData.brand || '',
                type: (initialData.category as any) || 'top',
                color: initialData.color || '',
                colorHex: (initialData as any).colorHex || '#000000',
                size: (initialData as any).size || '',
                reference: (initialData as any).reference || '',
                fabric: (initialData as any).fabric || '',
                season: (initialData.season?.[0] as any) || 'spring',
                sourceUrl: (initialData as any).sourceUrl || '',
            });
            setBatchItems([]);
            setCurrentBatchIndex(0);
        } else {
            // ── Create mode: restore from pending store or start fresh ──
            const pendingItem = useUiStore.getState().pendingUploadItem;
            if (pendingItem) {
                if (pendingItem.batchItems && pendingItem.batchItems.length > 0) {
                    setBatchItems(pendingItem.batchItems);
                    setCurrentBatchIndex(0);
                    const first = pendingItem.batchItems[0];
                    setFormData(first?.formData || DEFAULT_FORM_DATA);
                    setImage(first?.image || first?.originalImage || null);
                    setOriginalImage(first?.originalImage || null);
                    setProcessedImage(first?.processedImage || null);
                } else {
                    setFormData(pendingItem.formData || DEFAULT_FORM_DATA);
                    setImage(pendingItem.image || null);
                    setOriginalImage(pendingItem.originalImage || null);
                    setProcessedImage(pendingItem.processedImage || null);
                    setBatchItems([]);
                    setCurrentBatchIndex(0);
                }
            } else {
                resetForm();
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, isEditing, initialData]);

    // Process a single file with background removal + Gemini vision with automatic retry
    const processSingleFile = useCallback(async (
        file: File,
        initialDataUrl: string,
        onItemProgress?: (pct: number) => void
    ) => {
        onItemProgress?.(8);
        const visionBase64 = await optimizeImageForVision(initialDataUrl);
        onItemProgress?.(14);

        // Start AI classification with retry in background
        const analyzePromise = analyzeClothingWithRetry(visionBase64, 2);

        // Background removal with retry mechanism (up to 2 attempts)
        let processResult: any = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                processResult = await processClothingImage(
                    file,
                    {
                        normalize: true,
                        canvasWidth: 1000,
                        canvasHeight: 1250,
                        quality: 'fast',
                        transparentBackground: true,
                    },
                    (stage, pct) => {
                        onItemProgress?.(mapStageToProgress(stage, pct));
                    }
                );
                if (processResult && processResult.success && processResult.imageUrl) {
                    break;
                }
            } catch (err) {
                console.warn(`[AddItemForm] Background removal attempt ${attempt} failed:`, err);
                if (attempt < 2) {
                    await new Promise(r => setTimeout(r, 200));
                }
            }
        }

        try {
            let aiAnalysis = await analyzePromise;
            // If first garment's AI call failed while ONNX model was downloading, retry once now that network is free
            if (!aiAnalysis || isGenericName(aiAnalysis?.name)) {
                const retryAnalysis = await analyzeClothingWithRetry(visionBase64, 1);
                if (retryAnalysis && !isGenericName(retryAnalysis?.name)) {
                    aiAnalysis = retryAnalysis;
                }
            }

            let detectedColor = aiAnalysis?.color;
            let detectedColorHex = aiAnalysis?.colorHex;

            if (!detectedColor || !detectedColorHex) {
                try {
                    const dom = await extractDominantColor(processResult?.imageUrl || initialDataUrl);
                    if (dom && dom.name) {
                        detectedColor = detectedColor || dom.name;
                        detectedColorHex = detectedColorHex || dom.hex;
                    }
                } catch (e) {
                    console.warn('Dominant color fallback error:', e);
                }
            }

            const matchedColor = matchColorToOption(detectedColor, detectedColorHex);
            const detectedType = aiAnalysis?.category || 'top';
            let detectedName = aiAnalysis?.name;
            if (isGenericName(detectedName)) {
                const categoryLabels: Record<string, string> = {
                    top: 'Camiseta',
                    shirt: 'Camisa',
                    sweater: 'Jersey',
                    hoodie: 'Sudadera',
                    jacket: 'Chaqueta',
                    outerwear: 'Abrigo',
                    bottom: 'Pantalón',
                    shorts: 'Shorts',
                    skirt: 'Falda',
                    dress: 'Vestido',
                    shoes: 'Calzado',
                    bag: 'Bolso',
                    accessory: 'Accesorio',
                    other: 'Prenda',
                };
                const catName = categoryLabels[detectedType] || 'Prenda';
                detectedName = `${catName} ${matchedColor.name}`;
            }

            const cleanedBrand = sanitizeBrand(aiAnalysis?.brand);
            let finalProcessedUrl: string | null =
                processResult && processResult.success && processResult.imageUrl
                    ? processResult.imageUrl
                    : null;

            if (finalProcessedUrl && !aiAnalysis?.isInappropriate) {
                onItemProgress?.(92);
                finalProcessedUrl = await enhanceCutoutSilently(finalProcessedUrl, {
                    garmentType: detectedType,
                    garmentName: detectedName,
                    hasHanger: Boolean(aiAnalysis?.hasHanger),
                });
            }

            return {
                processedImage: finalProcessedUrl,
                aiAnalysis: {
                    ...aiAnalysis,
                    name: detectedName,
                    brand: cleanedBrand || null,
                    category: detectedType,
                    color: matchedColor.name,
                    colorHex: matchedColor.hex,
                },
                detectedName,
                detectedType,
                detectedColor: matchedColor.name,
                detectedColorHex: matchedColor.hex,
                isInappropriate: !!aiAnalysis?.isInappropriate,
                inappropriateReason: aiAnalysis?.inappropriateReason,
            };
        } catch (err) {
            console.error('[AddItemForm] AI / Image analysis failed:', err);
            const fallbackColor = matchColorToOption('Negro', '#121212');
            return {
                processedImage: processResult && processResult.success && processResult.imageUrl ? processResult.imageUrl : null,
                aiAnalysis: null,
                detectedName: 'Nueva prenda',
                detectedType: 'top',
                detectedColor: fallbackColor.name,
                detectedColorHex: fallbackColor.hex,
                isInappropriate: false,
            };
        }
    }, [optimizeImageForVision]);

    // Handle image file upload (supports single or up to 20 files)
    const handleImageUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const rawFiles = e.target.files;
        if (!rawFiles || rawFiles.length === 0) return;

        const validMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif', 'image/gif'];
        const files: File[] = [];

        for (let i = 0; i < rawFiles.length; i++) {
            const file = rawFiles[i];
            const isImg = file.type ? validMimeTypes.includes(file.type.toLowerCase()) : file.name.match(/\.(jpe?g|png|webp|heic|heif|avif|gif)$/i);
            if (isImg) {
                files.push(file);
            }
        }

        if (files.length === 0) {
            setError('El formato de foto que has subido es incorrecto. Por favor, sube imágenes en formato JPG, PNG, WEBP o HEIC.');
            e.target.value = '';
            return;
        }

        // ── Case A: Multiple Files (Batch Upload up to 20) ──
        if (files.length > 1) {
            const selectedBatch = files.slice(0, 20);
            setIsProcessing(true);
            setProcessingStage('compressing');
            setError(null);

            // Create lightweight preview data URLs
            const initialItems: BatchItem[] = await Promise.all(
                selectedBatch.map(async (file, idx) => {
                    const dataUrl = await createOptimizedPreview(file);
                    return {
                        id: `batch-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
                        originalImage: dataUrl,
                        image: dataUrl,
                        selectedFile: file,
                        isProcessing: true,
                        processingMessage: 'Analizando con IA...',
                        progress: 6,
                        formData: {
                            ...DEFAULT_FORM_DATA,
                            name: `Prenda ${idx + 1}`,
                        },
                    };
                })
            );

            setBatchItems(initialItems);
            setCurrentBatchIndex(0);

            // Sync initial state to pending store immediately so background navigation works
            useUiStore.getState().setPendingUploadItem({
                batchItems: initialItems,
                formData: initialItems[0]?.formData || DEFAULT_FORM_DATA,
                image: initialItems[0]?.image || '',
                originalImage: initialItems[0]?.originalImage || '',
                name: initialItems[0]?.formData?.name || ''
            });

            // Process items smoothly sequentially to prevent CPU/memory freezes
            for (let i = 0; i < initialItems.length; i++) {
                const batchItem = initialItems[i];
                const file = batchItem.selectedFile;
                if (!file) continue;

                // Yield to browser event loop
                await new Promise(r => setTimeout(r, 40));

                const result = await processSingleFile(file, batchItem.originalImage, (pct) => {
                    setBatchItems((prev) => {
                        const target = prev[i];
                        if (!target || !target.isProcessing) return prev;
                        const nextPct = Math.max(target.progress ?? 0, pct);
                        if (nextPct === target.progress) return prev;
                        const updated = [...prev];
                        updated[i] = { ...target, progress: nextPct };
                        return updated;
                    });
                });

                setBatchItems(prev => {
                    const updated = [...prev];
                    if (updated[i]) {
                        const currentItem = updated[i];
                        const hasCustomName = currentItem.formData.name && 
                            currentItem.formData.name !== DEFAULT_FORM_DATA.name && 
                            !currentItem.formData.name.startsWith('Prenda ');

                        const detectedBrand = sanitizeBrand(result.aiAnalysis?.brand);

                        updated[i] = {
                            ...currentItem,
                            image: result.processedImage || currentItem.originalImage,
                            processedImage: result.processedImage,
                            isProcessing: false,
                            processingMessage: '',
                            progress: 100,
                            formData: {
                                ...currentItem.formData,
                                name: hasCustomName 
                                ? currentItem.formData.name 
                                : (result.detectedName || `Prenda ${i + 1}`),
                                brand: detectedBrand || currentItem.formData.brand || '',
                                type: result.detectedType || currentItem.formData.type || 'top',
                                color: result.detectedColor || currentItem.formData.color || 'Negro',
                                colorHex: result.detectedColorHex || currentItem.formData.colorHex || '#121212',
                                fabric: result.aiAnalysis?.fabric || currentItem.formData.fabric || 'Algodón',
                                season: result.aiAnalysis?.season || currentItem.formData.season || 'all-season',
                            },
                            enhancementCheck: result.aiAnalysis
                                ? {
                                      isWrinkled: Boolean(result.aiAnalysis.isWrinkled),
                                      hasHanger: Boolean(result.aiAnalysis.hasHanger),
                                      needsEnhancement: Boolean(
                                          result.aiAnalysis.needsEnhancement ||
                                              result.aiAnalysis.isWrinkled ||
                                              result.aiAnalysis.hasHanger
                                      ),
                                  }
                                : null,
                            error: result.isInappropriate 
                                ? (result.inappropriateReason || 'Contenido inapropiado detectado.') 
                                : null,
                        };
                    }

                    // Keep pending store updated in background only if items still remain
                    if (updated.length === 0) {
                        useUiStore.getState().clearPendingUploadItem();
                    } else {
                        useUiStore.getState().setPendingUploadItem({
                            batchItems: updated,
                            formData: updated[0]?.formData || DEFAULT_FORM_DATA,
                            image: updated[0]?.image || '',
                            originalImage: updated[0]?.originalImage || '',
                            name: updated[0]?.formData?.name || '',
                        });
                    }

                    return updated;
                });
            }

            setIsProcessing(false);
            setProcessingStage('complete');
            e.target.value = '';
            return;
        }

        // ── Case B: Single File (Normal View) ──
        const file = files[0];
        setSelectedFile(file);
        setBatchItems([]);
        setCurrentBatchIndex(0);

        let originalDataUrl: string;
        try {
            originalDataUrl = await createOptimizedPreview(file);
        } catch {
            setError('El formato de foto que has subido es incorrecto o no se pudo leer el archivo.');
            e.target.value = '';
            return;
        }

        setOriginalImage(originalDataUrl);
        setImage(originalDataUrl);
        setEnhancementCheck(null);

        setIsProcessing(true);
        setProcessingStage('compressing');
        setProcessingProgress(8);
        setError(null);

        // 1. Kick off AI Classification immediately with retry (handles cold start on garment #1)
        const visionBase64 = await optimizeImageForVision(originalDataUrl);
        const analyzePromise = analyzeClothingWithRetry(visionBase64, 3);

        // 2. Real-time form update: As soon as AI responds (~1s), populate name, type, and color immediately in UI!
        analyzePromise.then(async (aiAnalysis) => {
            let detectedColor = aiAnalysis?.color;
            let detectedColorHex = aiAnalysis?.colorHex;

            if (!detectedColor || !detectedColorHex) {
                try {
                    const dom = await extractDominantColor(originalDataUrl);
                    if (dom && dom.name) {
                        detectedColor = detectedColor || dom.name;
                        detectedColorHex = detectedColorHex || dom.hex;
                    }
                } catch (e) {
                    console.warn('Dominant color fallback error:', e);
                }
            }

            const matchedColor = matchColorToOption(detectedColor, detectedColorHex);
            const detectedType = aiAnalysis?.category || 'top';
            let detectedName = aiAnalysis?.name;
            if (!detectedName || detectedName.trim() === '' || detectedName === 'Nueva prenda') {
                const categoryLabels: Record<string, string> = {
                    top: 'Camiseta',
                    shirt: 'Camisa',
                    sweater: 'Jersey',
                    hoodie: 'Sudadera',
                    jacket: 'Chaqueta',
                    outerwear: 'Abrigo',
                    bottom: 'Pantalón',
                    shorts: 'Shorts',
                    skirt: 'Falda',
                    dress: 'Vestido',
                    shoes: 'Calzado',
                    bag: 'Bolso',
                    accessory: 'Accesorio',
                    other: 'Prenda',
                };
                const catName = categoryLabels[detectedType] || 'Prenda';
                detectedName = `${catName} ${matchedColor.name}`;
            }

            const detectedBrand = sanitizeBrand(aiAnalysis?.brand);

            setEnhancementCheck({
                isWrinkled: Boolean(aiAnalysis?.isWrinkled),
                hasHanger: Boolean(aiAnalysis?.hasHanger),
                needsEnhancement: Boolean(
                    aiAnalysis?.needsEnhancement || aiAnalysis?.isWrinkled || aiAnalysis?.hasHanger
                ),
            });

            setFormData(prev => ({
                ...prev,
                name: !isGenericName(prev.name) ? prev.name : detectedName,
                brand: detectedBrand || prev.brand || '',
                type: detectedType,
                color: matchedColor.name,
                colorHex: matchedColor.hex,
                fabric: aiAnalysis?.fabric || prev.fabric || 'Algodón',
                season: aiAnalysis?.season || prev.season || 'all-season',
            }));

            // Sync with pending upload store in real-time
            useUiStore.getState().setPendingUploadItem({
                formData: {
                    ...DEFAULT_FORM_DATA,
                    name: detectedName,
                    brand: detectedBrand || '',
                    type: detectedType,
                    color: matchedColor.name,
                    colorHex: matchedColor.hex,
                },
                image: originalDataUrl,
                originalImage: originalDataUrl,
                name: detectedName,
            });
        });

        // 3. In parallel, run background removal with retry mechanism
        let processResult: any = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                processResult = await processClothingImage(
                    file,
                    {
                        normalize: true,
                        canvasWidth: 1000,
                        canvasHeight: 1250,
                        quality: 'fast',
                        transparentBackground: true,
                    },
                    handleProgress
                );
                if (processResult && processResult.success && processResult.imageUrl) {
                    break;
                }
            } catch (err) {
                console.warn(`[AddItemForm] Background removal attempt ${attempt} failed:`, err);
                if (attempt < 2) {
                    await new Promise(r => setTimeout(r, 200));
                }
            }
        }

        // 4. Await AI analysis completion to finalize
        const aiAnalysis = await analyzePromise;

        if (aiAnalysis?.isInappropriate) {
            setImage(null);
            setOriginalImage(null);
            setProcessedImage(null);
            setSelectedFile(null);
            setProcessingStage('error');
            setError(
                aiAnalysis.inappropriateReason || 
                'Imagen no permitida por las normas de la comunidad.'
            );
            setIsProcessing(false);
            return;
        }

        let finalProcessedImage = processResult && processResult.success && processResult.imageUrl ? processResult.imageUrl : null;
        if (finalProcessedImage) {
            setProcessingProgress(92);
            finalProcessedImage = await enhanceCutoutSilently(finalProcessedImage, {
                garmentType: aiAnalysis?.category,
                garmentName: aiAnalysis?.name,
                hasHanger: Boolean(aiAnalysis?.hasHanger),
            });
            setProcessedImage(finalProcessedImage);
            setImage(finalProcessedImage);
        }

        if (aiAnalysis) {
            setEnhancementCheck({
                isWrinkled: Boolean(aiAnalysis.isWrinkled),
                hasHanger: Boolean(aiAnalysis.hasHanger),
                needsEnhancement: Boolean(
                    aiAnalysis.needsEnhancement || aiAnalysis.isWrinkled || aiAnalysis.hasHanger
                ),
            });
        }

        let detectedColor = aiAnalysis?.color;
        let detectedColorHex = aiAnalysis?.colorHex;
        if (!detectedColor || !detectedColorHex) {
            try {
                const dom = await extractDominantColor(finalProcessedImage || originalDataUrl);
                if (dom && dom.name) {
                    detectedColor = detectedColor || dom.name;
                    detectedColorHex = detectedColorHex || dom.hex;
                }
            } catch (e) {
                console.warn('Dominant color fallback error:', e);
            }
        }

        const matchedColor = matchColorToOption(detectedColor, detectedColorHex);
        const detectedType = aiAnalysis?.category || 'top';
        const finalDetectedBrand = sanitizeBrand(aiAnalysis?.brand);
        let detectedName = aiAnalysis?.name;
        if (isGenericName(detectedName)) {
            const categoryLabels: Record<string, string> = {
                top: 'Camiseta',
                shirt: 'Camisa',
                sweater: 'Jersey',
                hoodie: 'Sudadera',
                jacket: 'Chaqueta',
                outerwear: 'Abrigo',
                bottom: 'Pantalón',
                shorts: 'Shorts',
                skirt: 'Falda',
                dress: 'Vestido',
                shoes: 'Calzado',
                bag: 'Bolso',
                accessory: 'Accesorio',
                other: 'Prenda',
            };
            const catName = categoryLabels[detectedType] || 'Prenda';
            detectedName = `${catName} ${matchedColor.name}`;
        }

        setFormData(prev => {
            const finalFormData: ItemFormData = {
                ...prev,
                name: !isGenericName(prev.name) ? prev.name : detectedName,
                brand: prev.brand || finalDetectedBrand || '',
                type: detectedType || prev.type || 'top',
                color: matchedColor.name,
                colorHex: matchedColor.hex,
                fabric: aiAnalysis?.fabric || prev.fabric || 'Algodón',
                season: aiAnalysis?.season || prev.season || 'all-season',
            };

            useUiStore.getState().setPendingUploadItem({
                formData: finalFormData,
                image: finalProcessedImage || originalDataUrl,
                originalImage: originalDataUrl,
                processedImage: finalProcessedImage,
                name: finalFormData.name || 'Nueva prenda'
            });

            return finalFormData;
        });

        setProcessingStage('complete');
        setProcessingProgress(100);
        setIsProcessing(false);
        e.target.value = '';
    }, [createOptimizedPreview, handleProgress]);

    // Append additional files to the upload (promotes single upload to batch if needed)
    const appendFiles = useCallback(async (newRawFiles: FileList | File[]) => {
        if (!newRawFiles || newRawFiles.length === 0) return;

        const validMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif', 'image/gif'];
        const validFiles: File[] = [];

        for (let i = 0; i < newRawFiles.length; i++) {
            const file = newRawFiles[i];
            const isImg = file.type ? validMimeTypes.includes(file.type.toLowerCase()) : file.name.match(/\.(jpe?g|png|webp|heic|heif|avif|gif)$/i);
            if (isImg) {
                validFiles.push(file);
            }
        }

        if (validFiles.length === 0) {
            setError('El formato de foto que has subido es incorrecto. Por favor, sube imágenes en formato JPG, PNG, WEBP o HEIC.');
            return;
        }

        // 1. Determine existing items
        let baseItems: BatchItem[] = [];

        if (batchItems.length > 0) {
            baseItems = [...batchItems];
        } else if (image || originalImage) {
            // Convert single active item into first batch item
            baseItems = [{
                id: `batch-${Date.now()}-0-${Math.random().toString(36).substring(2, 7)}`,
                originalImage: originalImage || image || '',
                image: image || originalImage || '',
                processedImage: processedImage,
                selectedFile: selectedFile,
                isProcessing: false,
                processingMessage: '',
                formData: { ...formData },
                enhancementCheck,
            }];
        }

        const maxAllowed = 20;
        const remainingSlots = maxAllowed - baseItems.length;

        if (remainingSlots <= 0) {
            setError('Has alcanzado el límite máximo de 20 prendas por subida.');
            return;
        }

        const filesToAdd = validFiles.slice(0, remainingSlots);

        setIsProcessing(true);
        setProcessingStage('compressing');
        setProcessingProgress(8);
        setError(null);

        // Read all new files as optimized Data URLs in parallel
        const newBatchItems: BatchItem[] = await Promise.all(
            filesToAdd.map(async (file, idx) => {
                const dataUrl = await createOptimizedPreview(file);
                const itemIndex = baseItems.length + idx;
                return {
                    id: `batch-${Date.now()}-${itemIndex}-${Math.random().toString(36).substring(2, 7)}`,
                    originalImage: dataUrl,
                    image: dataUrl,
                    selectedFile: file,
                    isProcessing: true,
                    processingMessage: 'Analizando con IA...',
                    progress: 6,
                    formData: {
                        ...DEFAULT_FORM_DATA,
                        name: `Prenda ${itemIndex + 1}`,
                    },
                };
            })
        );

        const startIndex = baseItems.length;
        const combined = [...baseItems, ...newBatchItems];
        setBatchItems(combined);
        setCurrentBatchIndex(startIndex);

        // Save to pending store immediately
        useUiStore.getState().setPendingUploadItem({
            batchItems: combined,
            formData: combined[0]?.formData || DEFAULT_FORM_DATA,
            image: combined[0]?.image || '',
            originalImage: combined[0]?.originalImage || '',
            name: `Subida múltiple (${combined.length} prendas)`
        });

        // Process newly added items sequentially
        for (let i = 0; i < newBatchItems.length; i++) {
            const batchItem = newBatchItems[i];
            const itemIndex = startIndex + i;
            const file = batchItem.selectedFile;
            if (!file) continue;

            await new Promise(r => setTimeout(r, 40));

            const result = await processSingleFile(file, batchItem.originalImage, (pct) => {
                setBatchItems((prev) => {
                    const target = prev[itemIndex];
                    if (!target || !target.isProcessing) return prev;
                    const nextPct = Math.max(target.progress ?? 0, pct);
                    if (nextPct === target.progress) return prev;
                    const updated = [...prev];
                    updated[itemIndex] = { ...target, progress: nextPct };
                    return updated;
                });
            });

            setBatchItems(prev => {
                const updated = [...prev];
                if (updated[itemIndex]) {
                    const currentItem = updated[itemIndex];
                    const hasCustomName = currentItem.formData.name && 
                        currentItem.formData.name !== DEFAULT_FORM_DATA.name && 
                        !currentItem.formData.name.startsWith('Prenda ');
                    const detectedBrand = sanitizeBrand(result.aiAnalysis?.brand);

                    updated[itemIndex] = {
                        ...currentItem,
                        image: result.processedImage || currentItem.originalImage,
                        processedImage: result.processedImage,
                        isProcessing: false,
                        processingMessage: '',
                        progress: 100,
                        formData: {
                            ...currentItem.formData,
                            name: hasCustomName 
                                ? currentItem.formData.name 
                                : (result.detectedName || `Prenda ${itemIndex + 1}`),
                            brand: detectedBrand || currentItem.formData.brand || '',
                            type: result.detectedType || currentItem.formData.type || 'top',
                            color: result.detectedColor || currentItem.formData.color || 'Negro',
                            colorHex: result.detectedColorHex || currentItem.formData.colorHex || '#121212',
                            fabric: result.aiAnalysis?.fabric || currentItem.formData.fabric || 'Algodón',
                            season: result.aiAnalysis?.season || currentItem.formData.season || 'all-season',
                        },
                        error: result.isInappropriate 
                            ? (result.inappropriateReason || 'Contenido inapropiado detectado.') 
                            : null,
                    };
                }

                useUiStore.getState().setPendingUploadItem({
                    batchItems: updated,
                    formData: updated[0]?.formData || DEFAULT_FORM_DATA,
                    image: updated[0]?.image || '',
                    originalImage: updated[0]?.originalImage || '',
                    name: `Subida múltiple (${updated.length} prendas)`
                });

                return updated;
            });
        }

        setIsProcessing(false);
        setProcessingStage('complete');
    }, [batchItems, image, originalImage, processedImage, selectedFile, formData, createOptimizedPreview, processSingleFile]);

    // Handle manual AI processing toggle
    const handleManualProcess = useCallback(async () => {
        if (processedImage && image === processedImage) {
            if (originalImage) setImage(originalImage);
            return;
        }

        if (processedImage && image === originalImage) {
            setImage(processedImage);
            return;
        }

        if (!selectedFile && !image) return;

        setIsProcessing(true);
        setProcessingStage('compressing');

        try {
            const source = selectedFile || image;

            if (!source) {
                setIsProcessing(false);
                return;
            }

            const result = await processClothingImage(
                source,
                {
                    normalize: true,
                    canvasWidth: 1200,
                    canvasHeight: 1500,
                    quality: 'quality',
                    transparentBackground: true,
                },
                handleProgress
            );

            if (result.success && result.imageUrl) {
                setProcessedImage(result.imageUrl);
                setImage(result.imageUrl);
                setProcessingStage('complete');
            } else {
                setProcessingStage('error');
            }
        } catch (error) {
            console.error('Manual processing failed:', error);
            setProcessingStage('error');
        } finally {
            setIsProcessing(false);
        }
    }, [processedImage, image, originalImage, selectedFile, handleProgress]);

    // Handle color selection from swatches
    const handleColorSelect = useCallback((colorOption: { name: string; hex: string }) => {
        setFormData(prev => ({ ...prev, color: colorOption.name, colorHex: colorOption.hex }));
    }, []);

    // Handle custom color picker change
    const handleColorPickerChange = useCallback((hex: string) => {
        const rgb = hexToRgb(hex);
        if (rgb) {
            const colorName = rgbToColorName(rgb.r, rgb.g, rgb.b);
            setFormData(prev => ({ ...prev, colorHex: hex, color: colorName }));
        } else {
            setFormData(prev => ({ ...prev, colorHex: hex }));
        }
    }, []);

    // Build single payload for submission
    const buildPayload = useCallback((): Partial<ClothingItem> => {
        const shouldUpdateImage = !initialData || image !== initialData.imageUrl;
        const shouldUpdateOriginalImage = !initialData || originalImage !== initialData.originalImageUrl;

        const payload: Partial<ClothingItem> = {
            id: initialData?.id,
            name: formData.name || 'Nueva prenda',
            category: (formData.type as any) || 'top',
            color: formData.color || 'Por definir',
            brand: formData.brand ? normalizeBrand(formData.brand) : undefined,
            season: formData.season ? [formData.season as any] : [],
            isAiProcessed: !!processedImage && image === processedImage,
            ...({
                colorHex: formData.colorHex || '#808080',
                size: formData.size,
                reference: formData.reference,
                fabric: formData.fabric,
                sourceUrl: formData.sourceUrl || undefined,
            } as any)
        };

        if (shouldUpdateImage && image) {
            payload.imageUrl = image;
        }
        if (shouldUpdateOriginalImage && originalImage) {
            payload.originalImageUrl = originalImage;
        }

        return payload;
    }, [initialData, image, originalImage, processedImage, formData]);

    // Build payload list for batch items
    const buildBatchPayloads = useCallback((): Partial<ClothingItem>[] => {
        return batchItems
            .filter(item => !item.error && (item.image || item.originalImage))
            .map((item, idx) => ({
                name: item.formData.name?.trim() || `Prenda ${idx + 1}`,
                category: (item.formData.type as any) || 'top',
                color: item.formData.color || 'Por definir',
                brand: item.formData.brand ? normalizeBrand(item.formData.brand) : undefined,
                season: item.formData.season ? [item.formData.season as any] : [],
                isAiProcessed: !!item.processedImage && item.image === item.processedImage,
                imageUrl: item.image || item.originalImage,
                originalImageUrl: item.originalImage,
                ...({
                    colorHex: item.formData.colorHex || '#808080',
                    size: item.formData.size,
                    reference: item.formData.reference,
                    fabric: item.formData.fabric,
                    sourceUrl: item.formData.sourceUrl || undefined,
                } as any)
            }));
    }, [batchItems]);

    return {
        // Form state
        mode,
        setMode,
        formData,
        setFormData,

        // Image state
        image,
        originalImage,
        processedImage,
        selectedFile,
        enhancementCheck,

        // Batch state
        batchItems,
        setBatchItems,
        currentBatchIndex,
        setCurrentBatchIndex,
        updateBatchItemFormData,
        removeBatchItem,
        buildBatchPayloads,

        // Processing state
        isProcessing,
        processingStage,
        processingMessage: STAGE_MESSAGES[processingStage] || '',
        processingProgress,

        // Handlers
        handleImageUpload,
        appendFiles,
        removeSingleImage,
        applyEnhancedImage,
        handleManualProcess,
        handleColorSelect,
        handleColorPickerChange,

        // Submit
        buildPayload,
        resetForm,
        error,
        setError,
    };
}

