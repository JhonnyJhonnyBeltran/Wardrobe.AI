import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkIpRateLimit } from '@/lib/closy/rateLimiter';
import { getGeminiApiKey } from '@/lib/ai/geminiClient';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    // 1. IP rate limit
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIp = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';
    if (!checkIpRateLimit(clientIp)) {
      return NextResponse.json(
        { error: 'Demasiadas peticiones. Espera un momento.' },
        { status: 429 }
      );
    }

    // 2. Authenticate user
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Debes iniciar sesión para mejorar prendas.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { imageBase64, hasHanger, garmentType, garmentName } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return NextResponse.json({ error: 'Se requiere una imagen.' }, { status: 400 });
    }

    if (imageBase64.length > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'La imagen supera el tamaño máximo permitido.' }, { status: 400 });
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Servicio de mejora no disponible en este momento.' },
        { status: 503 }
      );
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const mimeMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    const rawMime = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg';
    const mimeType = rawMime.includes('png')
      ? 'image/png'
      : rawMime.includes('webp')
        ? 'image/webp'
        : 'image/jpeg';

    const categoryKey = typeof garmentType === 'string' ? garmentType.toLowerCase().trim() : '';
    const garmentLabel = typeof garmentName === 'string' && garmentName.trim() ? garmentName.trim() : categoryKey || 'item';

    const stagingByCategory: Record<string, string> = {
      bottom: 'Trousers/jeans: lay completely flat, straight, symmetrical front-facing, both legs aligned and unbunched, level waistband, zero wrinkles.',
      shorts: 'Shorts: lay flat, straight, symmetrical front-facing, level waistband, zero wrinkles.',
      top: 'Top/t-shirt: lay flat, symmetrical front-facing, straight collar, sleeves angled neatly, freshly ironed.',
      shirt: 'Shirt/blouse: lay flat, symmetrical front-facing, crisp collar, aligned sleeves, freshly pressed.',
      sweater: 'Sweater/knit: lay flat, symmetrical front-facing, neat cuffs/hem, smooth unbunched knit.',
      hoodie: 'Hoodie/sweatshirt: lay flat, symmetrical front-facing, neat hood, aligned sleeves, zero wrinkles.',
      jacket: 'Jacket/blazer: lay flat, symmetrical front-facing, crisp shoulders/lapels, aligned sleeves, freshly steamed.',
      outerwear: 'Coat/outerwear: lay flat, symmetrical front-facing, crisp shoulders/lapels, aligned sleeves, freshly steamed.',
      skirt: 'Skirt: lay flat, straight, symmetrical front-facing, level waistband, zero wrinkles.',
      dress: 'Dress/jumpsuit: lay flat, straight, symmetrical front-facing, smooth drape, zero wrinkles.',
      shoes: 'Footwear (do NOT iron): center cleanly upright in crisp studio profile/three-quarter angle, tidy laces/shape, remove harsh glare/scuffs from lighting.',
      bag: 'Bag (do NOT iron): center upright, structured and symmetrical, straps/handles neatly arranged, remove harsh reflections.',
      accessory: 'Accessory/object (e.g. sunglasses, watch, hat, belt, jewelry — do NOT iron): center straight and symmetrical, fix tilt/angle, remove harsh lens/metal glare, reflections, or lighting defects cleanly.',
      other: 'Object (do NOT iron): center straight and symmetrical, fix tilt/angle, remove harsh reflections or lighting glare cleanly.',
    };
    const stagingGuide =
      stagingByCategory[categoryKey] ||
      'Lay flat, straight, symmetrical front-facing, freshly steamed and wrinkle-free.';

    const isHardObject = ['shoes', 'bag', 'accessory', 'other'].includes(categoryKey);
    const hangerRule = isHardObject
      ? 'Remove hands, stands, shadows, or background clutter.'
      : hasHanger
        ? 'COMPLETELY remove the visible hanger (hook, bar, clips) and reconstruct the natural collar/waistband behind it.'
        : 'Remove any visible hanger, hook, clips, or hands and reconstruct the collar/waistband behind it.';

    const prompt = `Studio catalog cleanup of this exact ${garmentLabel}.
STRICT FIDELITY (ZERO CHANGES TO THE ITEM):
- Keep 100% identical every graphic, drawing, print, text, logo, exact pocket/button/zipper/seam count, shape, color, and material. Never add, remove, or alter details.
- ${hangerRule}
- ${stagingGuide}
- Centered on pure solid #FFFFFF background with soft even studio lighting. Output ONLY the image.`;

    // Prioritize flash-lite-image first for minimum token/cost (~50% cheaper), fallback to flash-image
    const models = [
      'gemini-3.1-flash-lite-image',
      'gemini-3.1-flash-image',
      'gemini-2.5-flash-image',
    ];

    let sawQuotaLimit = false;
    for (const model of models) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 35000);
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

        const res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: cleanBase64,
                    },
                  },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ['IMAGE'],
              temperature: 0.1,
            },
          }),
        });
        clearTimeout(timeout);

        if (res.ok) {
          const data = await res.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            const inline = part?.inlineData || part?.inline_data;
            if (inline?.data) {
              const outMime = inline.mimeType || inline.mime_type || 'image/png';
              return NextResponse.json({
                success: true,
                imageBase64: `data:${outMime};base64,${inline.data}`,
                model,
              });
            }
          }
        } else {
          if (res.status === 429) sawQuotaLimit = true;
          console.warn(`[EnhanceGarment] Model ${model} returned ${res.status}`);
        }
      } catch (err) {
        console.warn(`[EnhanceGarment] Model ${model} failed:`, err);
      }
    }

    if (sawQuotaLimit) {
      return NextResponse.json(
        {
          error: 'Activa la facturación (Pay-as-you-go) en Google AI Studio para generar imágenes con Gemini.',
          code: 'GEMINI_IMAGE_BILLING_REQUIRED',
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: 'No se pudo mejorar la prenda. Inténtalo de nuevo.' },
      { status: 502 }
    );
  } catch (error) {
    console.error('[EnhanceGarment] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Error al procesar la imagen.' },
      { status: 500 }
    );
  }
}
