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
    const garmentLabel = typeof garmentName === 'string' && garmentName.trim() ? garmentName.trim() : categoryKey || 'clothing garment';

    const stagingByCategory: Record<string, string> = {
      bottom: 'This garment is a pair of trousers/jeans. Lay them completely flat, straight, and symmetrical front-facing, with both legs neatly aligned, straight, and unbunched, flat level waistband, and all creases/wrinkles smoothed out.',
      shorts: 'This garment is a pair of shorts. Lay them flat, straight, and symmetrical front-facing with neat leg openings, flat waistband, and smooth wrinkle-free fabric.',
      top: 'This garment is a top/t-shirt. Lay it completely flat and symmetrical front-facing, straight collar, sleeves neatly angled downward at the sides, completely ironed and wrinkle-free.',
      shirt: 'This garment is a shirt/blouse. Lay it completely flat and symmetrical front-facing, crisp aligned collar, straight hem, sleeves neatly arranged at the sides, freshly pressed and wrinkle-free.',
      sweater: 'This garment is a sweater/knit. Lay it flat and symmetrical front-facing with neat ribbed cuffs/hem, aligned sleeves, and smooth unbunched knit.',
      hoodie: 'This garment is a hoodie/sweatshirt. Lay it flat and symmetrical front-facing, hood neatly shaped behind the collar, sleeves aligned at the sides, completely smooth and wrinkle-free.',
      jacket: 'This garment is a jacket/blazer. Lay it flat and symmetrical front-facing with structured shoulders, neat collar/lapels, sleeves smoothly angled at the sides, freshly steamed and wrinkle-free.',
      outerwear: 'This garment is a coat/outerwear piece. Lay it flat and symmetrical front-facing with structured shoulders, neat collar/lapels, aligned sleeves, freshly steamed and wrinkle-free.',
      skirt: 'This garment is a skirt. Lay it flat, straight, and symmetrical front-facing with level waistband, smooth natural drape, and zero wrinkles.',
      dress: 'This garment is a dress/jumpsuit. Lay it flat, straight, and symmetrical front-facing with neat neckline/straps, smooth drape, and zero wrinkles.',
      shoes: 'This item is footwear. Present it cleanly upright in studio e-commerce angle with neat laces/shape and zero clutter.',
      bag: 'This item is a bag. Present it upright, structured, symmetrical, with straps/handles neatly arranged.',
    };
    const stagingGuide =
      stagingByCategory[categoryKey] ||
      'Lay the garment completely flat, straight, and symmetrical front-facing, freshly steamed, ironed, and completely wrinkle-free.';

    const hangerClause = hasHanger
      ? `MANDATORY HANGER REMOVAL: A clothes hanger is visible in this photo. COMPLETELY remove 100% of the hanger (hook, neck, shoulders, wooden/plastic/metal bar, trouser clips, and rack) and seamlessly reconstruct the natural garment collar, neckline, inner neck, shoulders, or waistband that was behind the hanger.`
      : `HANGER REMOVAL: If any clothes hanger, hook, bar, or trouser clips are visible anywhere on or above the garment, COMPLETELY remove 100% of the hanger and cleanly reconstruct the natural collar, neckline, or waistband behind it.`;

    const prompt = `Edit ONLY the presentation of this exact ${garmentLabel} for a crisp studio catalog photo.
ABSOLUTE FIDELITY RULES (NON-NEGOTIABLE — DO NOT CHANGE ANYTHING ABOUT THE GARMENT):
1. ZERO alterations to the garment itself: keep 100% identical every single graphic, drawing, illustration, text, print, pattern, logo, patch, and embroidery in the exact same position, size, and colors.
2. Exact structural preservation: keep the EXACT same number, shape, and placement of pockets (e.g. if it has 3 pockets, output must have those exact 3 pockets), buttons, zippers, seams, stitching, collar, cuffs, sleeves, straps, hems, labels, and cut. Never add, remove, merge, or simplify any detail.
3. Exact material & color fidelity: preserve the exact shade, wash, distressing, and fabric texture of the original photo.
4. ${hangerClause}
5. GARMENT STAGING: ${stagingGuide} Place it centered on a pure, solid #FFFFFF white background with soft, even studio lighting and zero hands, pins, hangers, or clutter.
6. Output ONLY the edited garment image.`;

    const models = [
      'gemini-3.1-flash-image',
      'gemini-3.1-flash-lite-image',
      'gemini-2.5-flash-image',
    ];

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
          console.warn(`[EnhanceGarment] Model ${model} returned ${res.status}`);
        }
      } catch (err) {
        console.warn(`[EnhanceGarment] Model ${model} failed:`, err);
      }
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
