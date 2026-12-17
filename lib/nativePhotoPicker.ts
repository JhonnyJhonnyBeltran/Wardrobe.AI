'use client';

import { Capacitor } from '@capacitor/core';

export interface NativePhotoPickResult {
    choice: 'camera' | 'files' | 'cancel' | 'fallback';
    files: File[];
}

function getSheetLabels(language?: string) {
    switch (language) {
        case 'en':
            return { libraryLabel: 'Photo Library', cameraLabel: 'Take Photo', cancelLabel: 'Cancel' };
        case 'fr':
            return { libraryLabel: 'Photothèque', cameraLabel: 'Prendre une photo', cancelLabel: 'Annuler' };
        case 'de':
            return { libraryLabel: 'Fotomediathek', cameraLabel: 'Foto aufnehmen', cancelLabel: 'Abbrechen' };
        case 'it':
            return { libraryLabel: 'Libreria foto', cameraLabel: 'Scatta foto', cancelLabel: 'Annulla' };
        case 'pt':
            return { libraryLabel: 'Fototeca', cameraLabel: 'Tirar foto', cancelLabel: 'Cancelar' };
        default:
            return { libraryLabel: 'Fototeca', cameraLabel: 'Hacer foto', cancelLabel: 'Cancelar' };
    }
}

/**
 * On native iOS, shows Apple's real UIAlertController(.actionSheet):
 * - "Fototeca" -> opens official @capacitor/camera multi-select PHPicker (up to `limit` photos)
 * - "Hacer foto" -> returns choice='camera' so caller opens Klozet's custom floating CameraModal
 */
export async function pickNativeGarmentPhotos(options: {
    limit?: number;
    language?: string;
} = {}): Promise<NativePhotoPickResult> {
    if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) {
        return { choice: 'fallback', files: [] };
    }

    const limit = Math.max(1, Math.min(20, options.limit ?? 20));
    const labels = getSheetLabels(options.language);
    const bridge = (window as any)?.Capacitor?.Plugins?.KlozetWidgetBridge;

    if (!bridge || typeof bridge.presentPhotoSourceSheet !== 'function') {
        return { choice: 'fallback', files: [] };
    }

    try {
        const res = await bridge.presentPhotoSourceSheet({ ...labels, limit });

        if (res?.choice === 'camera') {
            return { choice: 'camera', files: [] };
        }

        if (res?.choice === 'cancel') {
            return { choice: 'cancel', files: [] };
        }

        if (res?.choice === 'library') {
            try {
                const { Camera } = await import('@capacitor/camera');
                const picked = await Camera.pickImages({
                    quality: 88,
                    limit,
                });

                const files: File[] = [];
                const photos = picked?.photos || [];

                for (let idx = 0; idx < photos.length; idx++) {
                    const photo = photos[idx];
                    const src = photo.webPath || photo.path;
                    if (!src) continue;
                    try {
                        const response = await fetch(src);
                        const blob = await response.blob();
                        const ext = photo.format || 'jpeg';
                        const mime = blob.type && blob.type.startsWith('image/') ? blob.type : `image/${ext}`;
                        files.push(new File([blob], `photo-${Date.now()}-${idx}.${ext}`, { type: mime }));
                    } catch (err) {
                        console.warn('[pickNativeGarmentPhotos] Failed to read photo blob:', err);
                    }
                }

                return files.length > 0
                    ? { choice: 'files', files }
                    : { choice: 'cancel', files: [] };
            } catch (pickErr: any) {
                const msg = String(pickErr?.message || pickErr || '').toLowerCase();
                if (msg.includes('cancel')) {
                    return { choice: 'cancel', files: [] };
                }
                console.warn('[pickNativeGarmentPhotos] Camera.pickImages fallback:', pickErr);
                return { choice: 'fallback', files: [] };
            }
        }

        return { choice: 'cancel', files: [] };
    } catch {
        return { choice: 'fallback', files: [] };
    }
}
