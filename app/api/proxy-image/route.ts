import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkIpRateLimit } from '@/lib/closy/rateLimiter';
import { isSafeExternalUrl, safeFetchExternal } from '@/lib/security/ssrf';

/**
 * Proxy endpoint to fetch images from external URLs safely.
 * This avoids CORS issues when trying to fetch images for client-side processing.
 * Returns the image as a base64 data URL that can be used directly by the client.
 */
export async function POST(request: NextRequest) {
    try {
        // 1. IP rate limiting
        const forwarded = request.headers.get('x-forwarded-for');
        const clientIp = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';
        if (!checkIpRateLimit(clientIp)) {
            return NextResponse.json(
                { success: false, error: 'Demasiadas peticiones. Espera un momento.' },
                { status: 429 }
            );
        }

        // 2. Authentication check
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json(
                { success: false, error: 'Debes iniciar sesión para usar el proxy de imágenes' },
                { status: 401 }
            );
        }

        const body = await request.json().catch(() => ({}));
        const { url } = body;

        if (!url || typeof url !== 'string') {
            return NextResponse.json(
                { success: false, error: 'URL is required' },
                { status: 400 }
            );
        }

        // Validate URL and prevent SSRF (DNS + IPv4/IPv6 + redirect validation)
        if (!(await isSafeExternalUrl(url))) {
            return NextResponse.json(
                { success: false, error: 'Invalid or restricted URL' },
                { status: 400 }
            );
        }

        // Fetch the image from the external URL with strict timeout and redirect validation
        const response = await safeFetchExternal(url, {
            timeoutMs: 6000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
                'Referer': new URL(url).origin + '/',
            },
        });

        if (!response.ok) {
            console.error(`[proxy-image] Failed to fetch ${url}: ${response.status} ${response.statusText}`);
            return NextResponse.json(
                { success: false, error: `Failed to fetch image: ${response.status}` },
                { status: response.status }
            );
        }

        const contentType = response.headers.get('content-type') || 'image/jpeg';

        // Verify it's actually an image
        if (!contentType.startsWith('image/')) {
            return NextResponse.json(
                { success: false, error: 'URL does not point to an image' },
                { status: 400 }
            );
        }

        // Limit size to max 15MB to prevent memory exhaustion
        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength > 15 * 1024 * 1024) {
            return NextResponse.json(
                { success: false, error: 'Image size exceeds 15MB limit' },
                { status: 400 }
            );
        }

        const base64 = Buffer.from(arrayBuffer).toString('base64');
        const dataUrl = `data:${contentType};base64,${base64}`;

        return NextResponse.json({
            success: true,
            dataUrl,
            contentType,
            size: arrayBuffer.byteLength,
        });

    } catch (error: any) {
        console.error('[proxy-image] Error:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Failed to proxy image' },
            { status: 500 }
        );
    }
}
