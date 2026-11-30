'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, RefreshCw, AlertCircle } from 'lucide-react';
import { triggerHaptic } from '@/lib/haptic';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export default function CameraModal({ isOpen, onClose, onCapture }: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (mode: 'environment' | 'user') => {
    stopStream();
    setErrorMessage(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setHasPermission(false);
      setErrorMessage('La cámara no está disponible en este dispositivo o navegador.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setHasPermission(true);
    } catch (err: any) {
      console.warn('[CameraModal] Error starting camera:', err);
      // Fallback try without exact dimensions
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: mode },
        });
        streamRef.current = fallbackStream;
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          await videoRef.current.play();
        }
        setHasPermission(true);
      } catch (fallbackErr: any) {
        setHasPermission(false);
        setErrorMessage(
          fallbackErr.name === 'NotAllowedError' || fallbackErr.name === 'PermissionDeniedError'
            ? 'Permiso de cámara denegado. Permite el acceso a la cámara en los ajustes de tu dispositivo.'
            : 'No se pudo iniciar la cámara.'
        );
      }
    }
  }, [stopStream]);

  // Handle open/close lifecycle
  useEffect(() => {
    if (isOpen) {
      startCamera(facingMode);
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, startCamera, stopStream]);

  // Flip camera
  const handleFlip = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      triggerHaptic('light');
    } catch {}
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Capture photo
  const handleCapture = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCapturing || !videoRef.current || !streamRef.current) return;

    try {
      setIsCapturing(true);
      setIsFlashing(true);
      try {
        triggerHaptic('medium');
      } catch {}

      setTimeout(() => setIsFlashing(false), 120);

      const video = videoRef.current;
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (!ctx) throw new Error('Could not create canvas context');

      // If user camera, mirror horizontally for natural feel
      if (facingMode === 'user') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }

      ctx.drawImage(video, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            const fileName = `prenda_${Date.now()}.jpg`;
            const file = new File([blob], fileName, { type: 'image/jpeg' });
            stopStream();
            onCapture(file);
            onClose();
          }
          setIsCapturing(false);
        },
        'image/jpeg',
        0.92
      );
    } catch (err) {
      console.error('[CameraModal] Capture error:', err);
      setIsCapturing(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 select-none touch-none">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-black/75 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Floating Camera Viewfinder Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 24 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="relative w-full max-w-sm h-[75vh] max-h-[680px] rounded-[36px] overflow-hidden bg-black shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] border border-white/15 z-10 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Live Camera Video */}
            <video
              ref={videoRef}
              playsInline
              autoPlay
              muted
              className={`absolute inset-0 w-full h-full object-cover ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />

            {/* Shutter Flash Animation */}
            {isFlashing && (
              <div className="absolute inset-0 bg-white pointer-events-none z-30 transition-opacity duration-100" />
            )}

            {/* Error / Permission State */}
            {hasPermission === false && (
              <div className="absolute inset-0 bg-zinc-950 flex flex-col items-center justify-center p-6 text-center z-20 space-y-4">
                <div className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center text-amber-400">
                  <AlertCircle className="w-7 h-7" />
                </div>
                <h3 className="text-white text-base font-bold">Cámara no disponible</h3>
                <p className="text-zinc-400 text-xs leading-relaxed max-w-xs">
                  {errorMessage || 'Permite el acceso a la cámara para fotografiar tus prendas.'}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-full bg-white text-black font-semibold text-xs transition-all active:scale-95 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            )}

            {/* Top Subtle Vignette */}
            <div className="relative z-10 w-full p-4 flex justify-end bg-gradient-to-b from-black/40 to-transparent">
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md flex items-center justify-center transition-all cursor-pointer border border-white/15 active:scale-90"
                aria-label="Cerrar cámara"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom Controls Bar (Exactly as reference image) */}
            <div className="relative z-10 w-full bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-12 pb-8 px-6 flex items-center justify-around">
              {/* Close Button (Left) */}
              <button
                type="button"
                onClick={onClose}
                className="w-12 h-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-xl border border-white/20 flex items-center justify-center text-white transition-all active:scale-90 cursor-pointer shadow-md"
                aria-label="Cancelar"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Shutter Button (Center) */}
              <button
                type="button"
                onClick={handleCapture}
                disabled={isCapturing || hasPermission === false}
                className="w-20 h-20 rounded-full p-1 border-4 border-white/50 hover:border-white transition-all active:scale-90 flex items-center justify-center cursor-pointer shadow-xl disabled:opacity-50"
                aria-label="Tomar foto"
              >
                <div className="w-full h-full rounded-full bg-white shadow-inner active:bg-zinc-200 transition-colors" />
              </button>

              {/* Flip Camera Button (Right) */}
              <button
                type="button"
                onClick={handleFlip}
                disabled={hasPermission === false}
                className="w-12 h-12 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-xl border border-white/20 flex items-center justify-center text-white transition-all active:scale-90 cursor-pointer shadow-md"
                aria-label="Cambiar cámara"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
