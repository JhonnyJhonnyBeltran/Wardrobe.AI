import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { checkIpRateLimit, getMadridDayKey } from '@/lib/closy/rateLimiter';
import { getGeminiApiKey } from '@/lib/ai/geminiClient';
import { validateUserSubscription, syncExpiredProfileIfNecessary } from '@/lib/server/subscriptionValidator';

// Allow up to 60s on Vercel so cold starts + Gemini Vision never hit the 10s default timeout on garment #1
export const maxDuration = 60;

// In-memory hot cache for instant sub-millisecond responses on serverless instances
const memoryImageCache = new Map<string, { data: AnalyzeResponse; timestamp: number }>();
const MEMORY_CACHE_TTL = 1000 * 60 * 60 * 24; // 24 hours

export interface AnalyzeResponse {
  category: 'top' | 'shirt' | 'sweater' | 'hoodie' | 'jacket' | 'outerwear' | 'bottom' | 'shorts' | 'skirt' | 'dress' | 'shoes' | 'bag' | 'accessory' | 'other';
  name: string;
  brand: string | null;
  color: string;
  colorHex: string;
  fabric: string;
  season: 'spring' | 'summer' | 'autumn' | 'winter' | 'all-season';
  isInappropriate: boolean;
  inappropriateReason?: string;
  isWrinkled?: boolean;
  hasHanger?: boolean;
  needsEnhancement?: boolean;
  garmentBox?: [number, number, number, number] | null;
  rotationDeg?: number;
}

const INVALID_BRAND_VALUES = new Set([
  'null',
  'none',
  'n/a',
  'na',
  'ninguna',
  'sin marca',
  'desconocida',
  'unknown',
  'generic',
  'generica',
  'genérica',
  'closet',
  'klozet',
  'armario',
]);

const GENERIC_FALLBACK_NAMES = new Set([
  'prenda de armario',
  'nueva prenda',
  'prenda',
]);

function sanitizeBrandValue(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length < 2) return null;
  if (INVALID_BRAND_VALUES.has(cleaned.toLowerCase())) return null;
  return cleaned;
}

function isGenericFallbackAnalysis(data: Partial<AnalyzeResponse> | null | undefined): boolean {
  if (!data || !data.name) return true;
  const lower = String(data.name).trim().toLowerCase();
  return (
    GENERIC_FALLBACK_NAMES.has(lower) ||
    lower.includes('ilegible') ||
    lower.includes('oscura') ||
    lower.includes('oscuro') ||
    lower.includes('imagen negra') ||
    lower.includes('en blanco') ||
    lower.includes('unreadable') ||
    lower.includes('no visible')
  );
}

export async function POST(request: NextRequest) {
  try {
    // 1. IP Rate Limiting protection (anti-scraping)
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIp = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';
    
    if (!checkIpRateLimit(clientIp)) {
      return NextResponse.json(
        { error: 'Demasiadas peticiones. Por favor espera un momento.' },
        { status: 429 }
      );
    }

    // 2. Authenticate user session
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Debes iniciar sesión para analizar prendas con IA' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { imageBase64 } = body;
    const rawLang = String(body?.language || request.cookies.get('klozet_language')?.value || 'es')
      .toLowerCase()
      .slice(0, 2);
    const LANG_NAMES: Record<string, string> = {
      es: 'Español',
      en: 'English',
      fr: 'Français',
      de: 'Deutsch',
      it: 'Italiano',
      pt: 'Português',
    };
    const activeLang = LANG_NAMES[rawLang] ? rawLang : 'es';
    const targetLanguageName = LANG_NAMES[activeLang];

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return NextResponse.json({ error: 'Se requiere una imagen en base64' }, { status: 400 });
    }

    // Protect against massive payloads (max 4MB base64 string after client compression)
    if (imageBase64.length > 4 * 1024 * 1024) {
      return NextResponse.json({ error: 'La imagen supera el tamaño máximo permitido (4MB)' }, { status: 400 });
    }

    // Clean base64 data and normalize MIME type
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const mimeMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    let rawMime = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg';
    
    // Gemini inline_data only accepts jpeg, png, webp, gif
    let mimeType = 'image/jpeg';
    if (rawMime.includes('png')) mimeType = 'image/png';
    else if (rawMime.includes('webp')) mimeType = 'image/webp';
    else if (rawMime.includes('gif')) mimeType = 'image/gif';

    // 3. ZERO-COST CACHE: Calculate SHA-256 fingerprint scoped by active app language
    const imageHash = crypto.createHash('sha256').update(`${activeLang}:${cleanBase64}`).digest('hex');

    // A) Fast Memory Cache Check (skip stale generic fallback entries)
    const memoryCached = memoryImageCache.get(imageHash);
    if (
      memoryCached &&
      Date.now() - memoryCached.timestamp < MEMORY_CACHE_TTL &&
      !isGenericFallbackAnalysis(memoryCached.data)
    ) {
      return NextResponse.json(memoryCached.data, {
        headers: { 'X-Cache': 'HIT-MEMORY', 'X-Cache-Hash': imageHash }
      });
    }

    // B) Supabase Persistent Cache Check (across all users & sessions)
    try {
      const { data: dbCached } = await (supabase
        .from('ai_image_cache' as any)
        .select('*')
        .eq('image_hash', imageHash)
        .maybeSingle() as any);

      if (dbCached && dbCached.raw_analysis && !isGenericFallbackAnalysis(dbCached.raw_analysis)) {
        const sanitizedCached: AnalyzeResponse = {
          ...dbCached.raw_analysis,
          brand: sanitizeBrandValue(dbCached.raw_analysis.brand),
        };
        memoryImageCache.set(imageHash, { data: sanitizedCached, timestamp: Date.now() });
        
        // Asynchronously update hit count and last accessed timestamp
        (supabase
          .from('ai_image_cache' as any)
          .update({
            hits_count: (dbCached.hits_count || 1) + 1,
            last_accessed_at: new Date().toISOString()
          })
          .eq('image_hash', imageHash) as any)
          .then(() => {})
          .catch(() => {});

        return NextResponse.json(sanitizedCached, {
          headers: { 'X-Cache': 'HIT-DATABASE', 'X-Cache-Hash': imageHash }
        });
      }
    } catch (cacheErr) {
      // Non-fatal if table not yet created
      console.warn('[AnalyzeClothing] Cache lookup non-fatal error:', cacheErr);
    }

    // 4. CHECK USER SUBSCRIPTION & PERSISTENT DAILY QUOTA (Anti-Bleeding)
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, is_premium, subscription_tier, subscription_status, subscription_period_end, subscription_plan, username, full_name, ai_daily_usage_date, ai_daily_usage_count, ai_lifetime_items_analyzed')
      .eq('id', user.id)
      .maybeSingle();

    const subResult = validateUserSubscription(profile, user.email);
    const isPremium = subResult.isPremium;
    if (subResult.isExpired) {
      syncExpiredProfileIfNecessary(user.id, subResult).catch(() => {});
    }

    const todayKey = getMadridDayKey();
    const userUsageDate = (profile as any)?.ai_daily_usage_date;
    const userDailyCount = (userUsageDate === todayKey) ? ((profile as any)?.ai_daily_usage_count || 0) : 0;
    const FREE_DAILY_ITEM_LIMIT = 5;

    if (!isPremium && userDailyCount >= FREE_DAILY_ITEM_LIMIT) {
      return NextResponse.json(
        {
          error: 'Has alcanzado el límite gratuito diario de análisis de prendas (5 prendas/día). Tu cuota se reinicia a las 00:00 (hora peninsular) o desbloquea Klozet Pro para análisis ilimitados.',
          limitReached: true,
          dailyLimit: FREE_DAILY_ITEM_LIMIT,
          usedToday: userDailyCount,
          isPremium: false
        },
        { status: 429 }
      );
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return NextResponse.json({
        category: 'bottom',
        name: 'Prenda de armario',
        brand: null,
        color: 'Negro',
        colorHex: '#121212',
        fabric: 'Algodón',
        season: 'all-season',
        isInappropriate: false
      });
    }

    // Active Gemini vision models (verified 200 OK — 2.0/2.5 deprecated for new calls)
    const models = [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.8-flash',
      'gemini-flash-latest',
    ];

    const prompt = `Eres un experto clasificador visual de moda y prendas de vestir para la app Klozet.
Analiza detenidamente la fotografía real de la prenda u objeto subido por el usuario.

1. SEGURIDAD Y MODERACIÓN:
   - "isInappropriate": true si contiene desnudez explícita, partes íntimas, violencia, armas o drogas ilegales. De lo contrario, false.

2. CLASIFICACIÓN RIGUROSA DE LA PRENDA:
   Identifica la prenda y selecciona obligatoriamente una de las siguientes categorías exactas en el campo "category":
   - "bottom": CUALQUIER pantalón largo, vaqueros / jeans, pantalones cargo, joggers, chinos, pantalones de vestir/pinzas, leggings, pantalones de chándal. (Si ves perneras largas, tiro, cinturilla de pantalón o denim largo -> es "bottom").
   - "shorts": Pantalón corto, bermudas, shorts vaqueros, shorts deportivos, bañador de hombre.
   - "top": Camisetas básicas o gráficas, tops de tirantes, crop tops, polos, tank tops, camisetas de manga corta/larga.
   - "shirt": Camisas de botones (formales o casuales), blusas, sobrecamisas.
   - "sweater": Jerseys de punto, suéteres, cárdigans, chalecos de punto.
   - "hoodie": Sudaderas con o sin capucha, crewnecks, sudaderas deportivas.
   - "jacket": Chaquetas, cazadoras vaqueras/denim, bikers de cuero, blazers, americanas, bombers, cortavientos.
   - "outerwear": Abrigos largos, parkas, plumíferos, gabardinas, abrigos de lana, trench.
   - "skirt": Faldas (minifaldas, faldas midi, faldas largas, faldas plisadas).
   - "dress": Vestidos, monos enteros, petos, jumpsuits.
   - "shoes": Calzado, zapatillas / sneakers, botas, botines, mocasines, sandalias, tacones, zapatos de vestir.
   - "bag": Bolsos de mano, tote bags, mochilas, riñoneras, bandoleras, carteras.
   - "accessory": Gorras, gorros, sombreros, cinturones, gafas de sol, relojes, bufandas, corbatas, joyas.
   - "other": ÚNICAMENTE para objetos que NO sean prendas de vestir ni calzado (ej: libros, cómics, figuras, libretas). ESTÁ PROHIBIDO clasificar una prenda o ropa como "other".

3. DETECCIÓN DE MARCA, LOGOS Y ESTAMPADOS VISIBLES:
   - "brand": Si en la prenda se observa un logotipo reconocible, texto de marca, bordado o etiqueta visible (ej: "Nike", "Adidas", "Zara", "Stussy", "Ralph Lauren", "Carhartt", "Gucci", "Uniqlo", "Pull&Bear", "Bershka", "Mango", "Massimo Dutti", "Vans", "Converse", "New Balance", "Supreme", "Levi's", "The North Face", "Jordan", "Lacoste", "Tommy Hilfiger", "Calvin Klein", "Puma", "Balenciaga", "Corteiz", "Scuffers", "Nude Project", "Esenzia", etc.), extrae el nombre exacto de la marca.
   - Si NO hay ninguna marca visible o es una prenda genérica/básica sin logo evidente, pon null.
   - PROHIBIDO bajo ninguna circunstancia poner "closet", "klozet", "armario" o nombres de la app como marca.

4. DETECCIÓN CROMÁTICA Y DE DETALLES:
   - "color": Nombre en español del color predominante REAL de la prenda (ej: "Azul marino", "Azul denim", "Negro", "Blanco", "Gris", "Beige", "Verde militar", "Marrón", "Rojo", "Rosa", "Amarillo", "Naranja", "Morado", etc.).
   - "colorHex": Código hexadecimal representativo del color dominante (ej: Negro="#121212", Azul marino="#1E293B", Azul denim="#2563EB", Blanco="#FFFFFF", Beige="#D4C4B0", Gris="#6B7280", Verde oliva="#4D5D3B", etc.).
   - "name": OBLIGATORIO escribir el nombre descriptivo de catálogo en ${targetLanguageName} (idioma activo de la app: "${activeLang}"). Ejemplos según idioma — si es Español: "Vaqueros Baggy Azul Claro", "Mocasín de Ante Beige"; si es English: "Light Blue Baggy Jeans", "Beige Suede Loafer"; si es Français: "Jean Baggy Bleu Clair", "Mocassin en Daim Beige"; etc. Si detectas una marca clara, inclúyela en el nombre. NUNCA devuelvas "Imagen oscura", "ilegible" ni frases de error si hay una prenda, zapato, bolso o accesorio visible (incluso prendas negras o de fondo blanco).
   - "fabric": Algodón | Denim | Cuero | Lana | Lino | Poliéster | Punto | Seda | Pana | Sintético.
   - "season": "spring" | "summer" | "autumn" | "winter" | "all-season".

5. DETECCIÓN PRECISA DE LA PRENDA PARA RECORTE AUTOMÁTICO (MUY IMPORTANTE):
   - "hasHanger": true si en la foto aparece una percha visible (gancho superior, barra de madera/plástico/metal, pinzas de pantalón). Pon false si NO se ve percha.
   - "garmentBox": Array de 4 enteros [ymin, xmin, ymax, xmax] en escala normalizada 0 a 1000 que encuadra EXCLUSIVAMENTE la prenda principal (o calzado/bolso/accesorio):
     * EXCLUYE por completo el gancho/barra de la percha que sobresale por arriba, manos sujetando la prenda, brazos, persona, fondo, cama o muebles.
     * INCLUYE toda la prenda completa (cuello, mangas, perneras, bajo) sin cortar ningún borde de la prenda.
   - "rotationDeg": Grados enteros (-180 a 180) para enderezar la prenda en vertical derecha (0 si ya está recta; 90/-90/180 si la foto está girada; o ángulo pequeño ej. -12 a 12 si está inclinada).

Devuelve ÚNICAMENTE un JSON válido sin texto extra:
{
  "isInappropriate": false,
  "inappropriateReason": null,
  "category": "bottom",
  "brand": "Nombre de la marca o null",
  "name": "Nombre descriptivo de la prenda",
  "color": "Color principal",
  "colorHex": "#hex",
  "fabric": "Tejido",
  "season": "all-season",
  "hasHanger": false,
  "garmentBox": [100, 150, 920, 850],
  "rotationDeg": 0
}
`;

    for (const model of models) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 18000);

        const generationConfig: Record<string, any> = {
          response_mime_type: 'application/json',
          temperature: 0.1,
          max_output_tokens: 1024,
        };

        const response = await fetch(geminiUrl, {
          method: 'POST',
          signal: controller.signal,
          headers: { 
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: cleanBase64
                    }
                  },
                  { text: prompt }
                ]
              }
            ],
            generationConfig,
          })
        });
        clearTimeout(timeout);

        if (response.ok) {
          const data = await response.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const candidateText = parts
            .filter((p: any) => typeof p?.text === 'string' && !p?.thought)
            .map((p: any) => p.text)
            .join('')
            .trim();
          if (candidateText) {
            let cleaned = candidateText;
            if (cleaned.startsWith('```json')) {
              cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
            } else if (cleaned.startsWith('```')) {
              cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
            }
            const parsed: AnalyzeResponse = JSON.parse(cleaned);
            if (parsed && parsed.category) {
              parsed.brand = sanitizeBrandValue(parsed.brand);
              parsed.name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
              parsed.hasHanger = Boolean(parsed.hasHanger);
              // Validate garmentBox [ymin, xmin, ymax, xmax] in 0..1000
              if (
                Array.isArray(parsed.garmentBox) &&
                parsed.garmentBox.length === 4 &&
                parsed.garmentBox.every((n) => typeof n === 'number' && Number.isFinite(n))
              ) {
                const [y1, x1, y2, x2] = parsed.garmentBox.map((n) => Math.max(0, Math.min(1000, Math.round(n))));
                parsed.garmentBox = y2 > y1 + 40 && x2 > x1 + 40 ? [y1, x1, y2, x2] : null;
              } else {
                parsed.garmentBox = null;
              }
              const rawRot = Number(parsed.rotationDeg);
              parsed.rotationDeg = Number.isFinite(rawRot) ? Math.max(-180, Math.min(180, Math.round(rawRot))) : 0;

              // 5. CACHE WRITE & USER QUOTA INCREMENT (only cache real non-generic analyses)
              if (!isGenericFallbackAnalysis(parsed)) {
                memoryImageCache.set(imageHash, { data: parsed, timestamp: Date.now() });

                // Asynchronously persist to Supabase cache table
                (supabase
                  .from('ai_image_cache' as any)
                  .upsert({
                    image_hash: imageHash,
                    category: parsed.category,
                    name: parsed.name,
                    brand: parsed.brand,
                    color: parsed.color,
                    color_hex: parsed.colorHex,
                    fabric: parsed.fabric,
                    season: parsed.season,
                    is_inappropriate: parsed.isInappropriate,
                    raw_analysis: parsed,
                    hits_count: 1,
                    created_at: new Date().toISOString(),
                    last_accessed_at: new Date().toISOString()
                  }) as any)
                  .then(() => {})
                  .catch((e: any) => console.warn('[AnalyzeClothing] Cache upsert warning:', e));
              }

              // Update persistent daily quota count for user
              (supabase
                .from('profiles')
                .update({
                  ai_daily_usage_date: todayKey,
                  ai_daily_usage_count: userDailyCount + 1,
                  ai_lifetime_items_analyzed: (((profile as any)?.ai_lifetime_items_analyzed || 0) + 1)
                } as any)
                .eq('id', user.id) as any)
                .then(() => {})
                .catch((e: any) => console.warn('[AnalyzeClothing] Quota update warning:', e));

              return NextResponse.json(parsed, {
                headers: {
                  'X-Cache': 'MISS',
                  'X-Cache-Hash': imageHash,
                  'X-Daily-Used': String(userDailyCount + 1),
                  'X-Daily-Limit': isPremium ? 'unlimited' : String(FREE_DAILY_ITEM_LIMIT)
                }
              });
            }
          }
        } else {
          console.warn(`[AnalyzeClothing] Model ${model} returned status ${response.status}`);
        }
      } catch (innerErr) {
        console.warn(`[AnalyzeClothing] Model ${model} failed, trying next:`, innerErr);
      }
    }

    // Default graceful fallback if all models failed or network issue
    return NextResponse.json({
      category: 'bottom',
      name: 'Nueva prenda',
      color: 'Negro',
      colorHex: '#121212',
      fabric: 'Algodón',
      season: 'all-season',
      isInappropriate: false
    });

  } catch (error: any) {
    console.error('[AnalyzeClothing] Error processing request:', error);
    return NextResponse.json(
      { error: 'Error al analizar la imagen' },
      { status: 500 }
    );
  }
}
