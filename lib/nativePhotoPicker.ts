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

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function dataUrlToFile(dataUrl: string, idx: number): File {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0]?.match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bstr = atob(parts[1] || '');
    const u8arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) {
        u8arr[i] = bstr.charCodeAt(i);
    }
    return new File([u8arr], `photo-${Date.now()}-${idx}.jpg`, { type: mime });
}

/**
 * On native iOS (Build #85+ with @capacitor/camera + KlozetWidgetBridge.readLocalImages):
 * - Shows Apple's real UIAlertController(.actionSheet)
 * - "Fototeca" -> opens official multi-select PHPicker (up to 20 photos) and reads local files
 *   directly from iOS disk via KlozetWidgetBridge.readLocalImages (avoiding remote server.url 404/CORS).
 * - "Hacer foto" -> returns choice='camera' so caller opens Klozet's custom floating CameraModal.
 *
 * On older iOS binaries without readLocalImages, falls back cleanly to <input type="file" multiple>
 * so selecting & loading up to 20 photos always works immediately.
 */
export async function pickNativeGarmentPhotos(options: {
    limit?: number;
    language?: string;
} = {}): Promise<NativePhotoPickResult> {
    if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) {
        return { choice: 'fallback', files: [] };
    }

    const bridge = (window as any)?.Capacitor?.Plugins?.KlozetWidgetBridge;
    if (
        !Capacitor.isPluginAvailable('Camera') ||
        !bridge ||
        typeof bridge.presentPhotoSourceSheet !== 'function'
    ) {
        return { choice: 'fallback', files: [] };
    }

    // Probe native readLocalImages support (Build #85+); on Build #84 or older, fall back immediately
    // to <input type="file" multiple> before showing any sheet so 20-photo selection loads on first try.
    try {
        await bridge.readLocalImages({ paths: [] });
    } catch {
        return { choice: 'fallback', files: [] };
    }

    const limit = Math.max(1, Math.min(20, options.limit ?? 20));
    const labels = getSheetLabels(options.language);

    try {
        const res = await bridge.presentPhotoSourceSheet({ ...labels, limit });

        if (res?.choice === 'camera') {
            return { choice: 'camera', files: [] };
        }

        if (res?.choice === 'cancel') {
            return { choice: 'cancel', files: [] };
        }

        if (res?.choice === 'library') {
            // Wait for UIAlertController dismiss animation (~300ms) so iOS never drops PHPicker presentation
            await wait(350);

            try {
                const { Camera } = await import('@capacitor/camera');
                const picked = await Camera.pickImages({
                    quality: 88,
                    limit,
                });

                const paths = (picked?.photos || [])
                    .map((p) => p.path)
                    .filter((p): p is string => typeof p === 'string' && p.length > 0);

                if (paths.length === 0) {
                    return { choice: 'cancel', files: [] };
                }

                // Read local temp files directly from disk via native bridge (bypasses server.url CORS/404)
                const readRes = await bridge.readLocalImages({ paths });
                const dataUrls: string[] = Array.isArray(readRes?.images) ? readRes.images : [];
                const files = dataUrls
                    .filter((u) => typeof u === 'string' && u.startsWith('data:image/'))
                    .map((u, idx) => dataUrlToFile(u, idx));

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
