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
import { useLanguageStore } from '@/store/languageStore';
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
    return (
        t === '' ||
        t === 'nueva prenda' ||
        t === 'prenda de armario' ||
        t.startsWith('prenda ') ||
        t.includes('ilegible') ||
        t.includes('oscura') ||
        t.includes('oscuro') ||
        t.includes('imagen negra') ||
        t.includes('en blanco') ||
        t.includes('unreadable') ||
        t.includes('no visible')
    );
}

/**
 * Checks whether a canvas ended up completely black or blank (a known iOS WKWebView race
 * when drawing the very first decoded image from Photo Library onto a fresh canvas).
 */
function isCanvasAllBlackOrBlank(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    try {
        const sampleW = Math.min(w, 32);
        const sampleH = Math.min(h, 32);
        const stepX = Math.max(1, Math.floor(w / sampleW));
        const stepY = Math.max(1, Math.floor(h / sampleH));
        let nonBlackCount = 0;
        let total = 0;
        for (let y = 0; y < h; y += stepY) {
            for (let x = 0; x < w; x += stepX) {
                const px = ctx.getImageData(x, y, 1, 1).data;
                total++;
                if (px[3] > 10 && (px[0] > 12 || px[1] > 12 || px[2] > 12)) {
                    nonBlackCount++;
                }
            }
        }
        return total > 0 && nonBlackCount / total < 0.01;
    } catch {
        return false;
    }
}

/**
 * Pre-crops the garment using Gemini Vision's detected bounding box [ymin, xmin, ymax, xmax] (0..1000)
 * — excluding hangers, hands, and room clutter — and straightens tilt/rotation BEFORE ISNet background removal.
 * 100% local Canvas, zero extra API cost.
 */
async function preCropAndStraightenGarment(
    sourceFile: File,
    garmentBox?: [number, number, number, number] | null,
    rotationDeg = 0,
    hasHanger = false
): Promise<Blob> {
    const hasValidBox =
        Array.isArray(garmentBox) &&
        garmentBox.length === 4 &&
        garmentBox[2] > garmentBox[0] + 60 &&
        garmentBox[3] > garmentBox[1] + 60;
    const needsRotation = Number.isFinite(rotationDeg) && Math.abs(rotationDeg) >= 3;

    // Skip if garment already fills >= 92% of the frame and is straight
    const boxCoversAlmostAll =
        hasValidBox &&
        garmentBox![0] <= 25 &&
        garmentBox![1] <= 25 &&
        garmentBox![2] >= 975 &&
        garmentBox![3] >= 975;

    if ((!hasValidBox || boxCoversAlmostAll) && !needsRotation) {
        return sourceFile;
    }

    return new Promise<Blob>((resolve) => {
        const objUrl = URL.createObjectURL(sourceFile);
        const img = new window.Image();
        img.onload = async () => {
            try {
                if (typeof img.decode === 'function') {
                    await img.decode().catch(() => {});
                }
                const natW = img.naturalWidth || img.width;
                const natH = img.naturalHeight || img.height;
                if (natW < 32 || natH < 32) {
                    URL.revokeObjectURL(objUrl);
                    resolve(sourceFile);
                    return;
                }

                // 1. Compute tight crop rectangle with safe margin (0% extra top margin when hanger detected so hook is cropped off)
                let sx = 0;
                let sy = 0;
                let sw = natW;
                let sh = natH;

                if (hasValidBox && !boxCoversAlmostAll) {
                    const [ymin, xmin, ymax, xmax] = garmentBox!;
                    const boxW = ((xmax - xmin) / 1000) * natW;
                    const boxH = ((ymax - ymin) / 1000) * natH;
                    const padX = boxW * 0.04;
                    const padBottom = boxH * 0.04;
                    const padTop = hasHanger ? 0 : boxH * 0.04;

                    sx = Math.max(0, Math.floor((xmin / 1000) * natW - padX));
                    sy = Math.max(0, Math.floor((ymin / 1000) * natH - padTop));
                    const ex = Math.min(natW, Math.ceil((xmax / 1000) * natW + padX));
                    const ey = Math.min(natH, Math.ceil((ymax / 1000) * natH + padBottom));
                    sw = Math.max(32, ex - sx);
                    sh = Math.max(32, ey - sy);
                }

                // 2. Cap working resolution at 1400px for crisp ISNet segmentation
                const maxSide = 1400;
                const scale = Math.max(sw, sh) > maxSide ? maxSide / Math.max(sw, sh) : 1;
                const drawW = Math.max(32, Math.round(sw * scale));
                const drawH = Math.max(32, Math.round(sh * scale));

                const rad = needsRotation ? (rotationDeg * Math.PI) / 180 : 0;
                const absCos = Math.abs(Math.cos(rad));
                const absSin = Math.abs(Math.sin(rad));
                const outW = needsRotation ? Math.ceil(drawW * absCos + drawH * absSin) : drawW;
                const outH = needsRotation ? Math.ceil(drawW * absSin + drawH * absCos) : drawH;

                const canvas = document.createElement('canvas');
                canvas.width = outW;
                canvas.height = outH;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    URL.revokeObjectURL(objUrl);
                    resolve(sourceFile);
                    return;
                }

                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';

                if (needsRotation) {
                    ctx.translate(outW / 2, outH / 2);
                    ctx.rotate(rad);
                    ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
                } else {
                    // Always fill white background before JPEG export so transparent PNG/WebP never turns pitch black
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, outW, outH);
                    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, drawW, drawH);
                }

                canvas.toBlob(
                    (blob) => {
                        URL.revokeObjectURL(objUrl);
                        resolve(blob && blob.size > 256 ? blob : sourceFile);
                    },
                    needsRotation ? 'image/png' : 'image/jpeg',
                    0.94
                );
            } catch {
                URL.revokeObjectURL(objUrl);
                resolve(sourceFile);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve(sourceFile);
        };
        img.src = objUrl;
    });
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

    // Downscale raw file to crisp JPEG (max 1024px) on a pure white backdrop so transparent PNG/WebP
    // never turn pitch black and iOS WKWebView finishes decoding before drawing the first image.
    const createOptimizedPreview = useCallback((file: File, maxDim = 1024): Promise<string> => {
        const readAsRawDataUrl = () =>
            new Promise<string>((res) => {
                const reader = new FileReader();
                reader.onloadend = () => res((reader.result as string) || '');
                reader.onerror = () => res('');
                reader.readAsDataURL(file);
            });

        return new Promise((resolve) => {
            const objUrl = URL.createObjectURL(file);
            const img = new window.Image();
            img.onload = async () => {
                try {
                    if (typeof img.decode === 'function') {
                        await img.decode().catch(() => {});
                    }
                    let w = img.naturalWidth || img.width;
                    let h = img.naturalHeight || img.height;
                    if (w < 4 || h < 4) {
                        URL.revokeObjectURL(objUrl);
                        resolve(await readAsRawDataUrl());
                        return;
                    }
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
                        ctx.fillStyle = '#FFFFFF';
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.drawImage(img, 0, 0, w, h);

                        // Guard against iOS WKWebView first-draw blank/black frame
                        if (isCanvasAllBlackOrBlank(ctx, canvas.width, canvas.height)) {
                            await new Promise((r) => setTimeout(r, 80));
                            ctx.fillStyle = '#FFFFFF';
                            ctx.fillRect(0, 0, canvas.width, canvas.height);
                            ctx.drawImage(img, 0, 0, w, h);
                        }

                        if (isCanvasAllBlackOrBlank(ctx, canvas.width, canvas.height)) {
                            URL.revokeObjectURL(objUrl);
                            resolve(await readAsRawDataUrl());
                            return;
                        }

                        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
                        URL.revokeObjectURL(objUrl);
                        resolve(dataUrl);
                    } else {
                        URL.revokeObjectURL(objUrl);
                        resolve(await readAsRawDataUrl());
                    }
                } catch {
                    URL.revokeObjectURL(objUrl);
                    resolve(await readAsRawDataUrl());
                }
            };
            img.onerror = async () => {
                URL.revokeObjectURL(objUrl);
                resolve(await readAsRawDataUrl());
            };
            img.src = objUrl;
        });
    }, []);

    // Downscale image to crisp JPEG (max 896px, ~75KB) on a white background for accurate Gemini Vision reading
    const optimizeImageForVision = useCallback((dataUrl: string): Promise<string> => {
        return new Promise((resolve) => {
            const img = new window.Image();
            img.onload = async () => {
                try {
                    if (typeof img.decode === 'function') {
                        await img.decode().catch(() => {});
                    }
                    let w = img.naturalWidth || img.width;
                    let h = img.naturalHeight || img.height;
                    if (w < 4 || h < 4) {
                        resolve(dataUrl);
                        return;
                    }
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
                        ctx.fillStyle = '#FFFFFF';
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.drawImage(img, 0, 0, w, h);
                        if (isCanvasAllBlackOrBlank(ctx, canvas.width, canvas.height)) {
                            await new Promise((r) => setTimeout(r, 80));
                            ctx.fillStyle = '#FFFFFF';
                            ctx.fillRect(0, 0, canvas.width, canvas.height);
                            ctx.drawImage(img, 0, 0, w, h);
                        }
                        if (isCanvasAllBlackOrBlank(ctx, canvas.width, canvas.height)) {
                            resolve(dataUrl);
                            return;
                        }
                        resolve(canvas.toDataURL('image/jpeg', 0.86));
                    } else {
                        resolve(dataUrl);
                    }
                } catch {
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
                const activeLang = useLanguageStore.getState().language || 'es';
                const res = await fetch('/api/analyze-clothing', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ imageBase64: visionBase64, language: activeLang }),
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

    // Process a single file: 1) AI detection + garment bounding box -> 2) Smart pre-crop & straighten -> 3) ISNet background removal
    const processSingleFile = useCallback(async (
        file: File,
        initialDataUrl: string,
        onItemProgress?: (pct: number) => void
    ) => {
        onItemProgress?.(8);
        const visionBase64 = await optimizeImageForVision(initialDataUrl);
        onItemProgress?.(16);

        // 1. Run FREE Gemini Vision first to detect garment bounding box (excluding hangers/hands) + tilt + metadata
        let aiAnalysis = await analyzeClothingWithRetry(visionBase64, 2);
        if (!aiAnalysis || isGenericName(aiAnalysis?.name)) {
            const retryAnalysis = await analyzeClothingWithRetry(visionBase64, 1);
            if (retryAnalysis && !isGenericName(retryAnalysis?.name)) {
                aiAnalysis = retryAnalysis;
            }
        }
        onItemProgress?.(28);

        if (aiAnalysis?.isInappropriate) {
            return {
                processedImage: null,
                aiAnalysis,
                detectedName: aiAnalysis.name || 'Prenda',
                detectedType: aiAnalysis.category || 'top',
                detectedColor: aiAnalysis.color || 'Negro',
                detectedColorHex: aiAnalysis.colorHex || '#121212',
                isInappropriate: true,
                inappropriateReason: aiAnalysis.inappropriateReason,
            };
        }

        // 2. Smart pre-crop & straighten around the detected garment (physically removes hanger hook, hands & background clutter)
        const croppedInput = await preCropAndStraightenGarment(
            file,
            aiAnalysis?.garmentBox,
            aiAnalysis?.rotationDeg || 0,
            Boolean(aiAnalysis?.hasHanger)
        );
        onItemProgress?.(36);

        // 3. Run ISNet background removal on the tightly cropped, upright garment
        let processResult: any = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                processResult = await processClothingImage(
                    croppedInput,
                    {
                        normalize: true,
                        canvasWidth: 1000,
                        canvasHeight: 1250,
                        quality: 'fast',
                        transparentBackground: true,
                    },
                    (stage, pct) => {
                        const mapped = mapStageToProgress(stage, pct);
                        onItemProgress?.(Math.max(36, Math.round(36 + (mapped / 100) * 62)));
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
            const finalProcessedUrl: string | null =
                processResult && processResult.success && processResult.imageUrl
                    ? processResult.imageUrl
                    : null;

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

        // 3. Wait for AI detection first so we can smart pre-crop & straighten the garment BEFORE ISNet background removal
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

        const croppedInput = await preCropAndStraightenGarment(
            file,
            aiAnalysis?.garmentBox,
            aiAnalysis?.rotationDeg || 0,
            Boolean(aiAnalysis?.hasHanger)
        );

        let processResult: any = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                processResult = await processClothingImage(
                    croppedInput,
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

        const finalProcessedImage = processResult && processResult.success && processResult.imageUrl ? processResult.imageUrl : null;
        if (finalProcessedImage) {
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

