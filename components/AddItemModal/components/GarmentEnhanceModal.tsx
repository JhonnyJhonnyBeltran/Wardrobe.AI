'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { processClothingImage } from '@/lib/imageProcessing';
import { CircularProgressRing } from './CircularProgressRing';

interface GarmentEnhanceModalProps {
  isOpen: boolean;
  originalImage: string | null;
  garmentType?: string;
  garmentName?: string;
  hasHanger?: boolean;
  isWrinkled?: boolean;
  autoStart?: boolean;
  onKeepOriginal: () => void;
  onAcceptEnhanced: (enhancedDataUrl: string) => void;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const bstr = atob(parts[1] || '');
  const u8arr = new Uint8Array(bstr.length);
  for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
  return new Blob([u8arr], { type: mime });
}

/** Downscales image to <= 768px JPEG on white bg before sending to Gemini to minimize input tokens & latency */
function compactImageForEnhance(src: string, maxDim = 768): Promise<string> {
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

export function GarmentEnhanceModal({
  isOpen,
  originalImage,
  garmentType,
  garmentName,
  hasHanger = false,
  isWrinkled = true,
  autoStart = false,
  onKeepOriginal,
  onAcceptEnhanced,
}: GarmentEnhanceModalProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [enhancedImage, setEnhancedImage] = useState<string | null>(null);
  const autoStartedForRef = useRef<string | null>(null);

  const titleBefore = isGenerating
    ? 'Arreglando tu prenda...'
    : hasHanger
      ? '¿Quitamos la percha y la arreglamos?'
      : '¿Arreglamos tu prenda?';

  const subtitleBefore = isGenerating
    ? 'La estamos dejando lisa y lista de catálogo sin cambiar ningún detalle.'
    : 'Alisamos arrugas y quitamos la percha sin cambiar dibujos, bolsillos ni detalles.';

  const ctaLabel = 'Sí, arreglar prenda';
  const loadingLabel = 'Arreglando prenda...';
  const resultLabel = 'Arreglada';

  const handleGenerate = useCallback(async () => {
    if (!originalImage || isGenerating) return;
    setIsGenerating(true);
    setProgress(12);

    // Smooth simulated progress while Gemini generates the ironed flat-lay (~5-9s)
    const tick = setInterval(() => {
      setProgress((prev) => (prev < 68 ? prev + 4 : prev));
    }, 350);

    try {
      const compactBase64 = await compactImageForEnhance(originalImage, 768);
      const res = await fetch('/api/enhance-garment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compactBase64,
          garmentType,
          garmentName,
          hasHanger,
          isWrinkled,
        }),
      });

      clearInterval(tick);

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'No se pudo arreglar la prenda.');
      }

      const data = await res.json();
      if (!data?.imageBase64) {
        throw new Error('No se recibió la imagen mejorada.');
      }

      setProgress(74);

      // Cut out the pure #FFFFFF studio background so the garment stays transparent & crisp
      let finalImageUrl: string = data.imageBase64;
      try {
        const studioBlob = dataUrlToBlob(data.imageBase64);
        const cutout = await processClothingImage(
          studioBlob,
          {
            normalize: true,
            canvasWidth: 1000,
            canvasHeight: 1250,
            quality: 'fast',
            transparentBackground: true,
          },
          (_stage, pct) => {
            setProgress((prev) => Math.max(prev, Math.min(98, Math.round(74 + pct * 0.24))));
          }
        );
        if (cutout?.success && cutout.imageUrl) {
          finalImageUrl = cutout.imageUrl;
        }
      } catch (cutoutErr) {
        console.warn('[GarmentEnhanceModal] Cutout fallback to studio image:', cutoutErr);
      }

      setProgress(100);
      setEnhancedImage(finalImageUrl);
    } catch (err: any) {
      clearInterval(tick);
      toast.error(err?.message || 'No se pudo arreglar la prenda.');
    } finally {
      setIsGenerating(false);
    }
  }, [originalImage, isGenerating, garmentType, garmentName, hasHanger, isWrinkled]);

  useEffect(() => {
    if (!isOpen) {
      setIsGenerating(false);
      setProgress(0);
      setEnhancedImage(null);
      autoStartedForRef.current = null;
      return;
    }
    if (autoStart && originalImage && autoStartedForRef.current !== originalImage) {
      autoStartedForRef.current = originalImage;
      handleGenerate();
    }
  }, [isOpen, originalImage, autoStart, handleGenerate]);

  return (
    <AnimatePresence>
      {isOpen && originalImage && (
        <div className="fixed inset-0 z-[10008] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => {
              if (!isGenerating) onKeepOriginal();
            }}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[360px] bg-[var(--card-bg)] rounded-3xl p-5 border border-[var(--border-color)] shadow-2xl z-10 space-y-4"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[var(--foreground)] leading-snug">
                  {enhancedImage ? '¿Te quedas con esta?' : titleBefore}
                </h4>
                <p className="text-xs text-[var(--foreground-secondary)] mt-0.5 leading-relaxed">
                  {enhancedImage
                    ? 'Mismos detalles, acabado limpio de catálogo.'
                    : subtitleBefore}
                </p>
              </div>
              {!isGenerating && (
                <button
                  type="button"
                  onClick={onKeepOriginal}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] flex items-center justify-center text-[var(--foreground-secondary)] shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Side-by-side comparison: [Original] -> [Enhanced] */}
            <div className="flex items-center justify-center gap-2.5 py-1">
              {/* Original */}
              <div className="flex-1 flex flex-col items-center gap-1.5">
                <div className="w-full aspect-[3/4] rounded-2xl bg-white dark:bg-[#151518] border border-[var(--border-color)] overflow-hidden flex items-center justify-center p-2">
                  <img
                    src={originalImage}
                    alt="Original"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="text-[11px] font-semibold text-[var(--foreground-tertiary)]">
                  Original
                </span>
              </div>

              {/* Right Arrow */}
              <div className="w-7 h-7 rounded-full bg-[var(--brand-pink)]/12 text-[var(--brand-pink)] flex items-center justify-center shrink-0 -mt-5">
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </div>

              {/* Enhanced */}
              <div className="flex-1 flex flex-col items-center gap-1.5">
                <div className="relative w-full aspect-[3/4] rounded-2xl bg-white dark:bg-[#151518] border border-[var(--brand-pink)]/40 overflow-hidden flex items-center justify-center p-2">
                  {enhancedImage ? (
                    <motion.img
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.25 }}
                      src={enhancedImage}
                      alt="Planchada"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <>
                      <img
                        src={originalImage}
                        alt="Vista previa"
                        className={`w-full h-full object-contain transition-all duration-300 ${
                          isGenerating ? 'opacity-40 blur-[2px] scale-95' : 'opacity-35 grayscale-[20%]'
                        }`}
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[1px]">
                        {isGenerating ? (
                          <CircularProgressRing progress={progress} size={48} strokeWidth={4.5} showLabel />
                        ) : (
                          <span className="text-[11px] font-bold text-white drop-shadow-sm text-center px-2">
                            {resultLabel}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-[var(--brand-pink)]">
                  {resultLabel}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-1">
              {enhancedImage ? (
                <button
                  type="button"
                  onClick={() => onAcceptEnhanced(enhancedImage)}
                  className="w-full py-3 rounded-full kz-pink-surface text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Quedarme con la mejorada</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="w-full py-3 rounded-full kz-pink-surface text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  <span>{isGenerating ? loadingLabel : ctaLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onKeepOriginal}
                disabled={isGenerating}
                className="w-full py-2.5 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
              >
                Seguir con la original
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
