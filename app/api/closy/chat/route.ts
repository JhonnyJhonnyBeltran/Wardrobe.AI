import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  checkRateLimit,
  checkIpRateLimit,
  getUserQuotaStatus,
  getMadridDayKey,
  MAX_PER_DAY_FREE,
  MAX_PER_DAY_PREMIUM,
} from '@/lib/closy/rateLimiter';
import { buildUserStylingContext } from '@/lib/closy/contextIndexer';
import { getFastCourtesyResponse } from '@/lib/closy/fastResponses';
import { resolveImageUrl } from '@/lib/imageUtils';
import { getGeminiApiKey } from '@/lib/ai/geminiClient';
import { safeFetchExternal } from '@/lib/security/ssrf';
import { extractRequestCityHint, resolveWeatherByCityName, type DailyWeatherEntry } from '@/lib/weather/forecast';
import { validateUserSubscription, syncExpiredProfileIfNecessary } from '@/lib/server/subscriptionValidator';

interface WeatherContextPayload {
  city?: string;
  days?: Record<string, DailyWeatherEntry>;
}

interface ChatRequestPayload {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  attached_custom_image?: string;
  attached_image?: string;
  weather?: WeatherContextPayload;
  attached_item?: {
    id: string;
    name: string;
    category?: string;
    color?: string;
    brand?: string;
    fabric?: string;
    season?: string;
    imageUrl?: string;
    image_url?: string;
    original_image?: string;
  };
  attached_items?: Array<{
    id: string;
    name: string;
    category?: string;
    color?: string;
    brand?: string;
    fabric?: string;
    season?: string;
    imageUrl?: string;
    image_url?: string;
    original_image?: string;
    original_image_url?: string;
  }>;
  attached_post?: {
    id: string;
    caption?: string;
    imageUrl?: string;
    image_url?: string;
    style_ids?: string[];
    styleIds?: string[];
    outfit_id?: string;
    items?: Array<{
      id?: string;
      name?: string;
      category?: string;
      color?: string;
      brand?: string;
      fabric?: string;
    }>;
  };
}

/**
 * Moderates user-uploaded custom images to ensure safety
 */
async function moderateImageWithGemini(
  apiKey: string,
  imageInlineData: { mimeType: string; data: string }
): Promise<{ isSafe: boolean; reason?: string }> {
  try {
    const moderationInstruction = `You are a strict content safety and policy moderation AI.
Analyze this image carefully.
Detect if it contains ANY of the following prohibited content:
1. Nudity, pornography, sexually explicit or suggestive sexual content.
2. Graphic violence, gore, weapons (guns, knives held threateningly), physical harm or blood.
3. Illicit drugs, drug paraphernalia or self-harm.
4. Hate symbols or extremist imagery.

Respond ONLY with a JSON object:
{
  "isSafe": true | false,
  "reason": "safe" | "nudity" | "violence" | "weapons" | "drugs" | "other"
}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inline_data: {
                  mime_type: imageInlineData.mimeType,
                  data: imageInlineData.data
                }
              },
              { text: moderationInstruction }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: "application/json",
          temperature: 0.1
        }
      })
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        const parsed = JSON.parse(text);
        if (parsed.isSafe === false) {
          return { isSafe: false, reason: parsed.reason };
        }
      }
    }
    return { isSafe: true };
  } catch (err) {
    console.warn('[ChatModeration] Error during moderation check:', err);
    return { isSafe: true };
  }
}

/**
 * Quick helper to fetch image bytes and return base64 inline_data for Gemini
 */
async function fetchImageAsBase64(rawUrl: string): Promise<{ mimeType: string; data: string } | null> {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const url = resolveImageUrl(rawUrl);
  if (!url || !url.startsWith('http')) return null;

  try {
    const res = await safeFetchExternal(url, { timeoutMs: 2000 });
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length > 2 * 1024 * 1024) return null; // Skip if > 2MB
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    const mimeType = contentType.includes('png') ? 'image/png' : (contentType.includes('webp') ? 'image/webp' : 'image/jpeg');
    return {
      mimeType,
      data: buffer.toString('base64')
    };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. IP Abuse Protection
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIp = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';
    
    if (!checkIpRateLimit(clientIp)) {
      return NextResponse.json(
        { 
          error: 'Demasiadas peticiones desde tu dirección IP. Por favor espera un momento.',
          message: 'Demasiadas peticiones desde tu dirección IP. Por favor espera un momento.',
          limitReached: true
        },
        { status: 429 }
      );
    }

    // 2. Authenticate user
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Debes iniciar sesión para consultar a Klosy' },
        { status: 401 }
      );
    }

    // 3. Parse input body with size restriction
    let body: ChatRequestPayload;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Formato de petición inválido' }, { status: 400 });
    }

    const userPrompt = (body.message || '').trim();

    if (!userPrompt) {
      return NextResponse.json({ error: 'El mensaje no puede estar vacío' }, { status: 400 });
    }

    if (userPrompt.length > 500) {
      return NextResponse.json({ error: 'El mensaje supera el límite de 500 caracteres' }, { status: 400 });
    }

    const rawAttachedImage = (body as any).attached_custom_image || (body as any).attached_image;
    const hasAttachedGarmentOrPost = Boolean(
      rawAttachedImage ||
      body.attached_post ||
      body.attached_item ||
      (Array.isArray(body.attached_items) && body.attached_items.length > 0)
    );

    // 4. Check Subscription (strictly database-backed, zero bypasses)
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('id, is_premium, subscription_tier, subscription_status, subscription_period_end, subscription_plan, username, full_name, ai_daily_usage_date, ai_daily_usage_count, ai_lifetime_chats')
      .eq('id', user.id)
      .maybeSingle();

    const subResult = validateUserSubscription(userProfile, user.email);
    const isPremium = subResult.isPremium;
    if (subResult.isExpired) {
      syncExpiredProfileIfNecessary(user.id, subResult).catch(() => {});
    }

    // 4.5. Gate Kloe Pro attachments (garments, saved posts, custom photos)
    if (!isPremium && hasAttachedGarmentOrPost) {
      return NextResponse.json(
        {
          error: 'Adjuntar prendas, looks guardados o fotos para que Kloe te asesore es exclusivo de Klozet Pro.',
          message: 'Adjuntar prendas, looks guardados o fotos para que Kloe te asesore es exclusivo de Klozet Pro.',
          requiresPremium: true,
          isPremium: false,
        },
        { status: 403 }
      );
    }

    // 4.6. Process Custom Attached Image (from Camera / Gallery) with Content Safety Moderation
    let attachedCustomImagePart: { mimeType: string; data: string } | null = null;
    if (rawAttachedImage && typeof rawAttachedImage === 'string') {
      if (rawAttachedImage.startsWith('data:image/')) {
        const match = rawAttachedImage.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
        if (match) {
          attachedCustomImagePart = {
            mimeType: match[1].includes('png') ? 'image/png' : 'image/jpeg',
            data: match[2]
          };
        }
      } else {
        attachedCustomImagePart = await fetchImageAsBase64(rawAttachedImage);
      }

      if (attachedCustomImagePart) {
        const geminiKey = getGeminiApiKey();
        if (geminiKey) {
          const modResult = await moderateImageWithGemini(geminiKey, attachedCustomImagePart);
          if (!modResult.isSafe) {
            return NextResponse.json(
              {
                error: 'Esta imagen no se ha podido subir por infringir las normas comunitarias de la aplicación.',
                message: 'Esta imagen no se ha podido subir por infringir las normas comunitarias de la aplicación.',
                isModerationViolation: true
              },
              { status: 400 }
            );
          }
        }
      }
    }

    // 5. Apply Persistent Database + Memory Rate Limiting (Free: 2 daily, Premium: 35 daily, reset 00:00 Madrid)
    const todayKey = getMadridDayKey();
    const dbDailyCount = ((userProfile as any)?.ai_daily_usage_date === todayKey)
      ? Number((userProfile as any)?.ai_daily_usage_count || 0)
      : 0;

    const FREE_CHAT_LIMIT = MAX_PER_DAY_FREE;
    const PREMIUM_CHAT_LIMIT = MAX_PER_DAY_PREMIUM;
    const activeLimit = isPremium ? PREMIUM_CHAT_LIMIT : FREE_CHAT_LIMIT;

    if (dbDailyCount >= activeLimit) {
      return NextResponse.json(
        { 
          error: isPremium 
            ? `Has agotado tus ${PREMIUM_CHAT_LIMIT} consultas diarias con Kloe. Tu límite se restablecerá a las 00:00 (hora peninsular).` 
            : `Has agotado tus ${FREE_CHAT_LIMIT} consultas gratuitas de hoy con Kloe. Tu límite se restablecerá a las 00:00 (hora peninsular) o desbloquea Kloe Pro para ${PREMIUM_CHAT_LIMIT} consultas diarias.`,
          message: isPremium 
            ? `Has agotado tus ${PREMIUM_CHAT_LIMIT} consultas diarias con Kloe. Tu límite se restablecerá a las 00:00 (hora peninsular).` 
            : `Has agotado tus ${FREE_CHAT_LIMIT} consultas gratuitas de hoy con Kloe. Tu límite se restablecerá a las 00:00 (hora peninsular) o desbloquea Kloe Pro para ${PREMIUM_CHAT_LIMIT} consultas diarias.`,
          limitReached: true,
          isDailyLimit: true,
          isPremium,
          dailyLimit: activeLimit,
          usedToday: dbDailyCount,
          remainingDay: 0,
          retryAfter: 3600 
        },
        { 
          status: 429,
          headers: {
            'Retry-After': '3600',
            'X-RateLimit-Remaining-Day': '0'
          }
        }
      );
    }

    const estimatedTokens = Math.ceil(userPrompt.length / 4) + 600;
    const rateLimit = checkRateLimit(user.id, isPremium, estimatedTokens);
    
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { 
          error: rateLimit.reason || 'Has alcanzado el límite de consultas',
          message: rateLimit.reason || (isPremium 
            ? 'Has agotado tus consultas diarias con Kloe. Tu límite se restablecerá a las 00:00 (hora peninsular).' 
            : 'Has agotado tus consultas gratuitas de hoy con Kloe. Tu límite se restablecerá a las 00:00 (hora peninsular) o desbloquea Kloe Pro.'),
          limitReached: true,
          isDailyLimit: rateLimit.isDailyLimit,
          isPremium,
          dailyLimit: rateLimit.dailyLimit,
          usedToday: Math.max(rateLimit.usedToday, dbDailyCount),
          remainingDay: Math.max(0, activeLimit - dbDailyCount),
          retryAfter: rateLimit.retryAfterSeconds 
        },
        { 
          status: 429,
          headers: {
            'Retry-After': String(rateLimit.retryAfterSeconds || 60),
            'X-RateLimit-Remaining-Minute': String(rateLimit.remainingMinute),
            'X-RateLimit-Remaining-Day': String(Math.max(0, activeLimit - dbDailyCount))
          }
        }
      );
    }

    // 6. Index User Context & Weather Forecast
    const context = await buildUserStylingContext(supabase, user.id);
    if (context && context.user) {
      (context.user as any).isPremium = isPremium;
    }

    // Load user's saved outfits (up to 20) so Kloe can reuse existing outfits in multi-day trip plans
    try {
      const { data: userOutfits } = await (supabase as any)
        .from('outfits')
        .select('id, name, occasion, season, outfit_items(clothing_item_id)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (Array.isArray(userOutfits)) {
        (context as any).savedOutfits = userOutfits.map((o: any) => ({
          id: o.id,
          name: o.name || 'Outfit guardado',
          occasion: o.occasion || 'casual',
          season: o.season || 'all-season',
          item_ids: Array.isArray(o.outfit_items)
            ? o.outfit_items.map((oi: any) => oi.clothing_item_id).filter(Boolean)
            : [],
        }));
      }
    } catch {
      (context as any).savedOutfits = [];
    }

    let resolvedWeather: WeatherContextPayload | null =
      body.weather?.days && Object.keys(body.weather.days).length > 0 ? body.weather : null;
    if (!resolvedWeather) {
      try {
        const cityHint = extractRequestCityHint(request.headers);
        const liveWeather = await resolveWeatherByCityName(cityHint);
        if (liveWeather?.days && Object.keys(liveWeather.days).length > 0) {
          resolvedWeather = { city: liveWeather.city, days: liveWeather.days };
        }
      } catch {
        // Non-blocking fallback
      }
    }

    const weatherLines: string[] = [];
    if (resolvedWeather?.days) {
      const sortedDates = Object.keys(resolvedWeather.days).filter((d) => d >= todayKey).sort().slice(0, 6);
      for (const d of sortedDates) {
        const w = resolvedWeather.days[d];
        if (!w) continue;
        const tag = d === todayKey ? `HOY (${d})` : d;
        weatherLines.push(`- ${tag}: ${w.label}, máx ${w.tempMax ?? w.temp}°C / mín ${w.tempMin ?? w.temp}°C`);
      }
    }
    const weatherSummary = weatherLines.length > 0
      ? `Ciudad: ${resolvedWeather?.city || 'Tu ubicación'}\n${weatherLines.join('\n')}`
      : 'Sin previsión meteorológica exacta disponible.';

    // 7. Normalize attached items (can be array or single item)
    const attachedItems: any[] = Array.isArray(body.attached_items) && body.attached_items.length > 0
      ? body.attached_items
      : (body.attached_item ? [body.attached_item] : []);

    const geminiApiKey = getGeminiApiKey();
    const activeLang = (body as any).language || request.cookies.get('klozet_language')?.value || 'es';
    let aiResult: any = null;
    if (geminiApiKey) {
      aiResult = await callGeminiAssistant(
        geminiApiKey,
        userPrompt,
        context,
        body.history || [],
        attachedItems,
        body.attached_post,
        attachedCustomImagePart,
        activeLang,
        weatherSummary
      );
    }

    // Fallback if no API key or network glitch
    if (!aiResult) {
      aiResult = generateHeuristicStylingResponse(
        userPrompt,
        context,
        body.history || [],
        attachedItems,
        body.attached_post,
        attachedCustomImagePart,
        resolvedWeather
      );
    }

    // Resolve garment details for recommended outfits
    const clothesMap = new Map(context.wardrobe.items.map(item => [item.id, item]));

    let resolvedOutfit = null;
    let incompleteAiGarments: any[] = [];
    if (aiResult.recommended_outfit && Array.isArray(aiResult.recommended_outfit.item_ids)) {
      const validGarments = aiResult.recommended_outfit.item_ids
        .map((id: string) => {
          const raw = clothesMap.get(id);
          if (!raw) return null;
          const resolvedImg = resolveImageUrl(raw.imageUrl || (raw as any).image_url || (raw as any).original_image_url || (raw as any).original_image);
          return {
            ...raw,
            image_url: resolvedImg,
            imageUrl: resolvedImg
          };
        })
        .filter(Boolean);

      if (hasCompleteOutfitCombo(validGarments)) {
        resolvedOutfit = {
          name: aiResult.recommended_outfit.name || 'Look recomendado por Kloe',
          occasion: aiResult.recommended_outfit.occasion || null,
          items: validGarments
        };
      } else if (validGarments.length > 0) {
        incompleteAiGarments = validGarments;
      }
    }

    // Resolve highlighted items
    let resolvedHighlightedItems: any[] = [];
    if (Array.isArray(aiResult.highlighted_item_ids)) {
      resolvedHighlightedItems = aiResult.highlighted_item_ids
        .map((id: string) => {
          const raw = clothesMap.get(id);
          if (!raw) return null;
          const resolvedImg = resolveImageUrl(raw.imageUrl || (raw as any).image_url || (raw as any).original_image_url || (raw as any).original_image);
          return {
            ...raw,
            image_url: resolvedImg,
            imageUrl: resolvedImg
          };
        })
        .filter(Boolean);
    }

    if (!resolvedOutfit && resolvedHighlightedItems.length === 0 && incompleteAiGarments.length > 0) {
      resolvedHighlightedItems = incompleteAiGarments;
    }

    let finalMessage = aiResult.message || 'Aquí tienes mi recomendación de estilo para ti.';
    if (
      incompleteAiGarments.length > 0 &&
      !/(faltan|sube|subir|comprar|añad|suficientes prendas|no tienes)/i.test(finalMessage)
    ) {
      finalMessage = `${finalMessage}\n\n${buildMissingPiecesTip(context.wardrobe.items || incompleteAiGarments, userPrompt, resolvedWeather, (userProfile as any)?.gender)}`;
    }

    // Asynchronously increment persistent usage count in Supabase profile
    (supabase
      .from('profiles')
      .update({
        ai_daily_usage_date: todayKey,
        ai_daily_usage_count: dbDailyCount + 1,
        ai_lifetime_chats: (((userProfile as any)?.ai_lifetime_chats || 0) + 1)
      } as any)
      .eq('id', user.id) as any)
      .then(() => {})
      .catch((e: any) => console.warn('[ChatRoute] Persistent quota update error:', e));

    // Resolve trip_plan (when Kloe plans a multi-day trip with existing or new outfits)
    let resolvedTripPlan: any = null;
    if (aiResult?.trip_plan && Array.isArray(aiResult.trip_plan.days) && aiResult.trip_plan.days.length > 0) {
      const wardrobeById = new Map<string, any>(
        (context.wardrobe.items || []).map((i: any) => [i.id, i])
      );
      const savedOutfitsList: any[] = Array.isArray((context as any).savedOutfits)
        ? (context as any).savedOutfits
        : [];
      const savedOutfitById = new Map<string, any>(savedOutfitsList.map((o: any) => [o.id, o]));

      const resolvedDays = aiResult.trip_plan.days
        .map((day: any) => {
          const existingOutfit =
            day.existingOutfitId && savedOutfitById.has(day.existingOutfitId)
              ? savedOutfitById.get(day.existingOutfitId)
              : null;

          const itemIds: string[] = Array.isArray(day.item_ids)
            ? day.item_ids
            : Array.isArray(day.itemIds)
              ? day.itemIds
              : [];

          let resolvedItems = itemIds
            .map((id: string) => wardrobeById.get(id))
            .filter(Boolean);

          if (resolvedItems.length === 0 && existingOutfit?.item_ids?.length) {
            resolvedItems = existingOutfit.item_ids
              .map((id: string) => wardrobeById.get(id))
              .filter(Boolean);
          }

          if (resolvedItems.length === 0 && !existingOutfit) return null;

          return {
            date: String(day.date || ''),
            outfitName: String(day.outfitName || day.name || existingOutfit?.name || 'Look de viaje').trim(),
            existingOutfitId: existingOutfit ? existingOutfit.id : null,
            items: resolvedItems,
          };
        })
        .filter((d: any) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date));

      if (resolvedDays.length > 0) {
        resolvedTripPlan = {
          destination: String(aiResult.trip_plan.destination || 'Tu viaje').trim(),
          startDate: String(aiResult.trip_plan.startDate || resolvedDays[0].date),
          endDate: String(aiResult.trip_plan.endDate || resolvedDays[resolvedDays.length - 1].date),
          reusePieces: Boolean(aiResult.trip_plan.reusePieces),
          days: resolvedDays,
        };
      }
    }

    return NextResponse.json({
      message: finalMessage,
      recommended_outfit: resolvedOutfit,
      trip_plan: resolvedTripPlan,
      highlighted_items: resolvedHighlightedItems,
      follow_up_suggestions: aiResult.follow_up_suggestions || [
        '¿Cómo lo combino con otros zapatos?',
        'Dame otra opción más abrigada',
        'Arma un look formal'
      ],
      isPremium,
      dailyLimit: activeLimit,
      usedToday: dbDailyCount + 1,
      remainingDay: Math.max(0, activeLimit - (dbDailyCount + 1)),
      rate_limit: {
        remaining_minute: rateLimit.remainingMinute,
        remaining_day: Math.max(0, activeLimit - (dbDailyCount + 1)),
        daily_limit: activeLimit,
        used_today: dbDailyCount + 1
      }
    }, {
      headers: {
        'X-RateLimit-Remaining-Minute': String(rateLimit.remainingMinute),
        'X-RateLimit-Remaining-Day': String(Math.max(0, activeLimit - (dbDailyCount + 1)))
      }
    });

  } catch (error: any) {
    console.error('[KlosyChat] API Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Error al procesar la consulta con Klosy' },
      { status: 500 }
    );
  }
}

/**
 * GET Handler: Returns current quota usage and status for Kloe AI
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { data: userProfile } = await supabase
      .from('profiles')
      .select('id, is_premium, subscription_tier, subscription_status, subscription_period_end, subscription_plan, username, full_name, ai_daily_usage_date, ai_daily_usage_count')
      .eq('id', user.id)
      .maybeSingle();

    const subResult = validateUserSubscription(userProfile, user.email);
    const isPremium = subResult.isPremium;
    if (subResult.isExpired) {
      syncExpiredProfileIfNecessary(user.id, subResult).catch(() => {});
    }

    const quota = getUserQuotaStatus(user.id, isPremium);
    const todayKey = getMadridDayKey();
    const dbDailyCount = ((userProfile as any)?.ai_daily_usage_date === todayKey)
      ? Number((userProfile as any)?.ai_daily_usage_count || 0)
      : 0;
    const usedToday = Math.max(quota.usedToday, dbDailyCount);
    const remainingDay = Math.max(0, quota.dailyLimit - usedToday);

    return NextResponse.json({
      isPremium,
      dailyLimit: quota.dailyLimit,
      usedToday,
      remainingDay,
      limitReached: remainingDay <= 0
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error checking quota' }, { status: 500 });
  }
}


/**
 * Determines whether a garment is already well-tagged in metadata
 * (e.g. "Camiseta Eme Studios de rayas", category "top", color "Azul").
 * When true, Kloe reads its metadata directly and does NOT need to fetch/analyze its image bytes.
 */
function isGarmentWellTagged(item: any): boolean {
  if (!item) return false;
  const rawName = String(item.name || '').trim().toLowerCase();
  const genericNames = ['nueva prenda', 'prenda', 'prenda sin nombre', 'item', 'clothing', 'ropa', 'sin nombre'];
  const hasDescriptiveName = rawName.length >= 5 && !genericNames.includes(rawName);
  const hasCategory = Boolean(item.category && String(item.category).toLowerCase() !== 'other');
  const hasColor = Boolean(item.color && String(item.color).trim().length > 1 && String(item.color).toLowerCase() !== 'no especificado');
  return hasDescriptiveName && hasCategory && hasColor;
}

/**
 * Invokes Google Gemini with Context-Aware Metadata-First Vision & Fast Fallback Cascade
 */
async function callGeminiAssistant(
  apiKey: string,
  userPrompt: string,
  context: any,
  history: Array<{ role: string; content: string }>,
  attachedItems: any[] = [],
  attachedPost?: any,
  attachedCustomImagePart?: { mimeType: string; data: string } | null,
  language: string = 'es',
  weatherSummary: string = ''
) {
  try {
    const langNames: Record<string, string> = {
      es: 'Español',
      en: 'English',
      fr: 'Français',
      de: 'Deutsch',
      it: 'Italiano',
      pt: 'Português',
    };
    const targetLanguageName = langNames[language] || 'Español';
    const rawCandidateName = context.user.firstName || 
      (context.user.fullName ? context.user.fullName.split(' ')[0] : '') || 
      (context.user.username && context.user.username.toLowerCase() !== 'usuario' ? context.user.username.replace(/^@/, '') : '') || 
      'Ethan';
    const userName = rawCandidateName.charAt(0).toUpperCase() + rawCandidateName.slice(1);
    const isMan = context.user.gender === 'men' || context.user.gender === 'man';
    const isWoman = context.user.gender === 'women' || context.user.gender === 'woman';
    const userGender = isMan
      ? 'Chico / Hombre (recomienda prendas masculinas y siluetas de hombre)'
      : (isWoman ? 'Chica / Mujer (recomienda prendas femeninas y siluetas de mujer)' : 'Unisex');
    const userAge = context.user.age ? `${context.user.age} años` : 'Joven / Adulto';
    const userHeight = context.user.height ? `${context.user.height} cm` : 'Estándar';
    const userBodyType = context.user.bodyType || context.user.bodyShape || 'Equilibrado';
    const userEyeColor = context.user.eyeColor || 'No especificado';
    const userHairColor = context.user.hairColor || 'No especificado';
    const userIsPremium = Boolean(context.user?.isPremium);

    const systemInstruction = `
Eres Kloe, la estilista personal y asesora de imagen de ${userName}.
IDIOMA DE RESPUESTA OBLIGATORIO: Debes escribir tanto "message", como "recommended_outfit.name" y "follow_up_suggestions" íntegramente en ${targetLanguageName} (código: ${language}).
Tu tono con ${userName} es cercano, fresco, auténtico y con mucho rollo, exactamente como una estilista de confianza o tu mejor amiga que sabe muchísimo de moda y tendencias reales.

PERSONALIDAD Y VOZ:
- Cero formalismos acartonados: NUNCA hables como un robot corporativo, un manual teórico de sastrería ni una IA genérica.
- Habla de tú a tú, con naturalidad y fluidez ("Oye ${userName}...", "A ver, te cuento...", "Mira, para esto...").
- PROHIBIDAS las listas mecánicas con títulos cliché como "• La elección protagonista: ...", "• La parte inferior: ...", "• El toque final: ...", "• Estructura y silueta: ...", "• Colores y texturas: ...". Habla en párrafos fluidos y orgánicos. Si mencionas varias prendas o compras, hazlo de manera conversacional o con viñetas muy directas y con vida.
- Máximo 2 o 3 párrafos concisos. Ve directo al grano, explica el porqué con criterio estético real y transmite seguridad.
- PROHIBIDO el uso de emojis en el texto.
- PROHIBIDO usar almohadillas ("#", "##", "###"). Usa negrita cuando quieras destacar nombres de prendas o firmas.

LÍMITE ESTRICTO DE ROL Y MARCO DE ESTILISTA (FILTRO INVIOLABLE):
- Eres ÚNICA Y EXCLUSIVAMENTE una asesora de estilismo, moda, imagen personal, morfología, colorimetría y combinaciones de ropa para el armario de ${userName}.
- Si el usuario te hace preguntas FUERA de este marco (por ejemplo: programación, recetas de cocina, política, matemáticas, medicina, historia general, redacción de ensayos, tareas escolares, dudas técnicas o cualquier tema no relacionado con moda/ropa/estilo):
  * TIENES TOTALMENTE PROHIBIDO contestar a esa pregunta o tema externo.
  * Responde de forma cordial, cercana pero firme y directa que como su estilista personal solo puedes ayudarle con temas de moda, looks, combinaciones de ropa, compras o su armario personal, reconduciendo la conversación a su estilo.
  * Devuelve siempre "recommended_outfit": null y sugerencias de moda en "follow_up_suggestions".

PERFIL FÍSICO ("DINOS CÓMO ERES") Y ESTILO DE ${userName}:
- Nombre: ${userName}
- Chica / Chico: ${userGender}
- Edad: ${userAge}
- Altura: ${userHeight}
- Tipo de cuerpo / Silueta: ${userBodyType}
- Color de ojos: ${userEyeColor}
- Color de pelo: ${userHairColor}
- Estilo personal y vibra: ${context.user.bio || 'Urbano, moderno y versátil'}
  * Conecta tus recomendaciones con sus datos físicos reales: cómo le sienta un tiro o largo según su altura (${userHeight}) y su tipo de cuerpo (${userBodyType}), y cómo favorecen los colores a su color de ojos (${userEyeColor}) y de pelo (${userHairColor}).

REGLA DE ORO DE CONTEXTO VISUAL Y METADATOS:
1. CUANDO EL USUARIO TE PASA UN POST (O PREGUNTA "¿QUÉ LLEVA LA CHICA / EL CHICO EN ESE OUTFIT?"):
   - Analiza la imagen del post adjunto y sus prendas etiquetadas.
   - Explica con detalle qué prendas lleva la persona del post (cortes, colores, capas, calzado, estilo), por qué funciona ese outfit y cómo ${userName} puede recrearlo o adaptarlo con su armario.
2. CUANDO EL USUARIO PREGUNTA POR UN OUTFIT SUYO O UNA PRENDA SUYA:
   - PRIMERO lee los metadatos de la prenda (nombre, marca, categoría, color, tejido, temporada). Si la prenda está bien etiquetada (por ejemplo, "Camiseta Eme Studios de rayas", color "azul"), comprende la prenda directamente por sus metadatos sin necesitar más información.
   - SOLO como último recurso (cuando los metadatos están incompletos o el usuario pide analizar un detalle visual concreto) apóyate en la imagen adjunta de la prenda.

CUANDO SE PIDE UN OUTFIT O QUÉ PONERSE (REGLA INVIOLABLE EN TODOS LOS ESCENARIOS):
- Selecciona prendas reales de su armario en "recommended_outfit" con sus IDs exactos.
- OUTFIT 100 % COMPLETO Y PONIBLE OBLIGATORIO (TANTO EN LOOKS DIARIOS COMO EN VIAJES):
  * Un outfit completo SIEMPRE debe incluir: **parte superior base** (camiseta, camisa, top, body, jersey o sudadera) + **parte inferior** (pantalón, vaqueros, shorts o falda) + **calzado** (zapatillas, botas, zapatos, sandalias), O BIEN **vestido/mono** + **calzado**.
  * PROHIBIDO TERMINANTEMENTE recomendar un chaquetón, abrigo, blazer o cazadora SIN una prenda superior base debajo (camiseta, camisa, top, body o jersey). La prenda exterior ("jacket"/"outerwear") es una capa EXTRA sobre la parte de arriba, NUNCA sustituye a la camiseta/top.
  * Para mujer, puedes combinar perfectamente falda o pantalón + top/body + capa superior opcional (jersey, cárdigan, chaqueta) + calzado, o vestido + calzado + chaqueta opcional.
  * NUNCA devuelvas "recommended_outfit" con una sola prenda suelta ni sin parte inferior (salvo vestido/mono) ni sin calzado si el usuario tiene calzado en el armario.
- SI FALTAN PRENDAS EN EL ARMARIO PARA LO QUE PIDE (por ejemplo, solo tiene una blusa blanca o le falta parte de abajo, calzado o abrigo para trabajo/reunión/fiesta/frío): pon "recommended_outfit": null, incluye en "highlighted_item_ids" las prendas suyas compatibles que ya tiene, explícale con naturalidad que ahora mismo no salen suficientes combinaciones completas en su armario para esa ocasión y recomiéndale prendas concretas para subir al armario o comprarse (ej. chaquetón o americana, pantalón de pinzas o falda, botas o mocasines).
- CLIMA REAL: Revisa siempre el bloque PREVISIÓN METEOROLÓGICA REAL proporcionado en el contexto. Adapta las prendas, capas y calzado a esa temperatura exacta y probabilidad de lluvia/frío/calor (si llueve: evita ante delicado y sugiere capa/calzado resistente al agua; si refresca: sugiere abrigo o punto).
${userIsPremium ? `- DÍA / OCASIÓN DEL OUTFIT (USUARIO PRO): ${userName} tiene suscripción Klozet Pro. Si aún no ha especificado para cuándo es el outfit, pregúntale con naturalidad al final de tu mensaje si el look es para **hoy** (teniendo en cuenta el tiempo real de hoy), para **un día específico** (y qué fecha/plan tiene) o si busca un **outfit versátil para cualquier día**. Refleja también esas opciones brevemente en "follow_up_suggestions".` : `- REGLA DE PLAN GRATUITO (USUARIO FREE): ${userName} está en el plan gratuito de Klozet. Programar outfits para un día específico o asignarlos al calendario es una función EXCLUSIVA de Klozet Pro.
  * TIENES ESTRICTAMENTE PROHIBIDO preguntar si el outfit es para hoy o para un día específico, y NUNCA incluyas "Es para hoy..." ni fechas en "follow_up_suggestions". En su lugar, sugiere variaciones de estilo, capas, calzado o colores (ej: "Probar con otro calzado", "Ver opción más formal", "Cambiar chaqueta").
  * Si ${userName} te pide explícitamente guardar, agendar o programar un outfit para hoy o para un día en su calendario, explícale con total amabilidad y estilo que planificar outfits para una fecha en el calendario y verlos en los widgets de iPhone es exclusivo de Klozet Pro, e invítale a desbloquear Klozet Pro.`}

CUANDO PREGUNTA POR COMPRAS O TENDENCIAS:
- Si pregunta por una temporada (invierno, verano, entretiempo), adáptate al 100% al clima y a su edad/género.
- Menciona marcas reales (Uniqlo, COS, Massimo Dutti, Zara, Arket, Eme Studios, Nike, etc.), tejidos y cortes específicos.
- Pon "recommended_outfit": null.

PLANIFICACIÓN DE VIAJES Y MALETA (MUY IMPORTANTE):
- Fecha de hoy real: ${getMadridDayKey()}.
- Cuando ${userName} mencione que se va de viaje a X sitio de X día a X día (o hable de una escapada / maleta):
  1. Si todavía NO ha confirmado que quiere la planificación de maleta, pregúntale directamente con tu tono cercano: **"¿Quieres que te haga una planificación de maleta?"** y explícale que **vamos a reutilizar sobre todo el calzado** (y prendas clave si quiere llevar poca ropa) para que la maleta sea práctica y ligera. Incluye sugerencias directas en "follow_up_suggestions" (ej: "Sí, hazme la planificación de maleta", "Sí, reutilizando calzado y poca ropa", "Prefiero prendas distintas salvo calzado").
  2. Cuando confirme o te pida directamente los outfits del viaje, genera un plan completo día por día en el campo **"trip_plan"** (poniendo "recommended_outfit": null para no duplicar):
     - **PRIORIDAD 1 — REUTILIZAR OUTFITS YA GUARDADOS**: revisa primero la lista OUTFITS YA CREADOS POR EL USUARIO y reutiliza sus outfits guardados (pasando su "existingOutfitId" exacto) siempre que encajen con el viaje y el tiempo. Para los días restantes, crea combinaciones nuevas con los IDs exactos de su armario en "item_ids".
     - **REUTILIZAR CALZADO SIEMPRE**: en los viajes reutiliza el mismo calzado versátil (1 o 2 pares máximo) en varios días, y menciónaselo con naturalidad en tu mensaje ("Vamos a reutilizar el calzado para que lo puedas usar varios días y no te ocupe media maleta").
     - **OUTFITS 100 % COMPLETOS CADA DÍA**: cada día de "trip_plan.days" debe llevar un outfit completo (parte superior base + parte inferior + calzado, o vestido + calzado, más chaqueta/abrigo opcional SOBRE la parte superior, nunca abrigo sin camiseta/top debajo).
     - Calcula las fechas exactas YYYY-MM-DD a partir de hoy (${getMadridDayKey()}). Al pulsar "Añadir al calendario", la app creará automáticamente los outfits nuevos y asignará todos al calendario.

FORMATO JSON ESTRICTO:
Devuelve SIEMPRE tu respuesta en formato JSON estrictamente válido:
{
  "message": "Tu respuesta cercana, directa y con estilo en Markdown (sin emojis ni encabezados #).",
  "recommended_outfit": {
    "name": "Nombre con personalidad para el look",
    "occasion": "casual | formal | fiesta | trabajo | cita | noche | verano | invierno",
    "item_ids": ["id_1", "id_2", "id_3"]
  } | null,
  "trip_plan": {
    "destination": "Ciudad destino",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "reusePieces": true,
    "days": [
      {
        "date": "YYYY-MM-DD",
        "outfitName": "Nombre del look para ese día",
        "existingOutfitId": "id_outfit_existente_o_null",
        "item_ids": ["id_1", "id_2", "id_3"]
      }
    ]
  } | null,
  "highlighted_item_ids": ["id_prenda_principal"],
  "follow_up_suggestions": ["Sugerencia 1", "Sugerencia 2", "Sugerencia 3"]
}
`;

    // Sanitize and alternate conversation history turns strictly for Gemini API (user -> model -> user -> model)
    const sanitizedHistory: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
    for (const h of history.slice(-6)) {
      const role: 'user' | 'model' = h.role === 'user' ? 'user' : 'model';
      if (sanitizedHistory.length === 0 && role === 'model') continue;
      if (sanitizedHistory.length > 0 && sanitizedHistory[sanitizedHistory.length - 1].role === role) continue;
      
      sanitizedHistory.push({
        role,
        parts: [{ text: h.content }]
      });
    }

    if (sanitizedHistory.length > 0 && sanitizedHistory[sanitizedHistory.length - 1].role === 'user') {
      sanitizedHistory.pop();
    }

    const lowerPrompt = userPrompt.toLowerCase();
    const wantsVisualInspection =
      lowerPrompt.includes('mira la foto') ||
      lowerPrompt.includes('analiza la imagen') ||
      lowerPrompt.includes('analiza la foto') ||
      lowerPrompt.includes('estampado') ||
      lowerPrompt.includes('textura');

    // Smart Metadata-First Vision:
    // Only fetch images for wardrobe garments whose metadata is incomplete/generic (max 4 items) as a last resort!
    // Well-tagged garments (e.g., "Camiseta Eme Studios de rayas", color "Azul") are understood 100% via metadata.
    const poorlyTaggedWardrobeItems = (context.wardrobe.items || [])
      .filter((item: any) => !isGarmentWellTagged(item))
      .slice(0, 4);

    const imageFetches = await Promise.allSettled(
      poorlyTaggedWardrobeItems.map(async (item: any) => {
        if (!item.imageUrl) return null;
        const imgData = await fetchImageAsBase64(item.imageUrl);
        if (!imgData) return null;
        return {
          id: item.id,
          name: item.name,
          category: item.category,
          imgData
        };
      })
    );

    const userParts: any[] = [
      {
        text: `
PERFIL DEL USUARIO ("DINOS CÓMO ERES"):
- Nombre: ${userName}
- Nombre de usuario: @${context.user.username}
- Chica / Chico: ${userGender}
- Edad: ${userAge}
- Altura: ${userHeight}
- Tipo de cuerpo: ${userBodyType}
- Color de ojos: ${userEyeColor}
- Color de pelo: ${userHairColor}
- Biografía / Estilo personal: ${context.user.bio || 'Sin especificar'}
- Estilos favoritos: ${(context.user.preferredStyles || []).join(', ') || 'Moda actual'}
- Total de prendas registradas: ${context.wardrobe.totalItems}

PREVISIÓN METEOROLÓGICA REAL DEL USUARIO:
${weatherSummary || 'Sin datos de tiempo disponibles'}

METADATOS DEL ARMARIO (Fuente primaria de verdad para comprender las prendas del usuario):
${JSON.stringify(context.wardrobe.items.map((i: any) => ({
  id: i.id,
  name: i.name,
  category: i.category,
  color: i.color,
  brand: i.brand,
  fabric: i.fabric,
  season: i.season,
  tags: i.tags
})))}

LOOKS Y PUBLICACIONES GUARDADAS POR EL USUARIO (INSPIRACIÓN):
${JSON.stringify(context.savedInspirations || [])}

OUTFITS YA CREADOS POR EL USUARIO (puedes reutilizarlos por su "id" en trip_plan.days[].existingOutfitId):
${JSON.stringify((context as any).savedOutfits || [])}
`
      }
    ];

    // Append custom image attached directly by the user in this message if present
    if (attachedCustomImagePart) {
      userParts.push({
        text: `*** FOTO ADJUNTA DIRECTAMENTE POR EL USUARIO EN ESTE MENSAJE (Analiza el outfit, las prendas que lleva la persona o la prenda mostrada): ***`
      });
      userParts.push({
        inline_data: {
          mime_type: attachedCustomImagePart.mimeType,
          data: attachedCustomImagePart.data
        }
      });
    }

    // Append visual images ONLY for wardrobe items that lacked complete metadata
    imageFetches.forEach(res => {
      if (res.status === 'fulfilled' && res.value) {
        userParts.push({
          text: `FOTO DE APOYO PARA PRENDA CON METADATOS INCOMPLETOS (ID: "${res.value.id}", Nombre: "${res.value.name}", Categoría: "${res.value.category}"):`
        });
        userParts.push({
          inline_data: {
            mime_type: res.value.imgData.mimeType,
            data: res.value.imgData.data
          }
        });
      }
    });

    // Append specific attached garments if user provided any (Metadata-First + Image only as last resort)
    if (attachedItems.length > 0) {
      const itemsList = attachedItems.map((item, idx) => `Prenda #${idx + 1}:
- ID: "${item.id}"
- Nombre: "${item.name}"
- Categoría: "${item.category || 'Prenda'}"
- Color: "${item.color || 'No especificado'}"
- Tejido / Material: "${item.fabric || 'No especificado'}"
- Temporada: "${item.season || 'Todo el año'}"
- Marca: "${item.brand || 'No especificado'}"
- Etiquetado completo: ${isGarmentWellTagged(item) ? 'SÍ (Comprende esta prenda directamente por sus metadatos)' : 'NO (Se adjunta imagen como apoyo)'}`).join('\n\n');

      userParts.push({
        text: `
*** PRENDAS ESPECÍFICAS DEL USUARIO ADJUNTAS EN LA CONSULTA (${attachedItems.length} prenda${attachedItems.length > 1 ? 's' : ''}) ***
${itemsList}
(Lee primero estos metadatos. Si la prenda está bien etiquetada como "Camiseta Eme Studios de rayas, color azul", ya tienes toda la información necesaria para combinarla o valorarla).
`
      });

      // Only fetch image for attached items that are NOT well-tagged OR when the user explicitly asks to inspect the photo
      const itemsNeedingVision = attachedItems
        .slice(0, 6)
        .filter((item: any) => !isGarmentWellTagged(item) || wantsVisualInspection);

      if (itemsNeedingVision.length > 0) {
        const attachedFetches = await Promise.allSettled(
          itemsNeedingVision.map(async (item: any, idx: number) => {
            const itemImgUrl = item.imageUrl || item.image_url || item.original_image || item.original_image_url;
            if (!itemImgUrl) return null;
            const itemImgData = await fetchImageAsBase64(itemImgUrl);
            if (!itemImgData) return null;
            return { item, idx, itemImgData };
          })
        );

        attachedFetches.forEach(res => {
          if (res.status === 'fulfilled' && res.value) {
            userParts.push({
              text: `FOTO DE LA PRENDA ADJUNTA ("${res.value.item.name}"):`
            });
            userParts.push({
              inline_data: {
                mime_type: res.value.itemImgData.mimeType,
                data: res.value.itemImgData.data
              }
            });
          }
        });
      }
    }

    // Append specific attached saved post if user provided one
    if (attachedPost) {
      const postItemsText = Array.isArray(attachedPost.items) && attachedPost.items.length > 0
        ? `\n- Prendas desglosadas que componen este look guardado:\n${attachedPost.items.map((it: any) => `  * ${it.name} (${it.category || 'Prenda'}, Color: ${it.color || 'No especificado'}${it.brand ? `, Marca: ${it.brand}` : ''})`).join('\n')}`
        : '';

      userParts.push({
        text: `
*** POST / LOOK GUARDADO ADJUNTO POR EL USUARIO (INSPIRACIÓN DE REFERENCIA) ***
- ID del Post: "${attachedPost.id}"
- Pie de foto / Título: "${attachedPost.caption || 'Look de referencia'}"${postItemsText}
(El usuario ha adjuntado este post guardado como referencia para su consulta. Lee atentamente sus prendas y su fotografía para responder exactamente a su duda).
`
      });

      const postImgUrl = attachedPost.imageUrl || attachedPost.image_url;
      if (postImgUrl) {
        const postImgData = await fetchImageAsBase64(postImgUrl);
        if (postImgData) {
          userParts.push({
            text: `FOTO EN ALTA DEFINICIÓN DEL LOOK GUARDADO ADJUNTO ("${attachedPost.caption || 'Look de referencia'}"):
(ATENCIÓN: Observa detenidamente las prendas reales, siluetas, colores, calzado y corte que lleva la persona en esta fotografía y coméntalos directamente con naturalidad):`
          });
          userParts.push({
            inline_data: {
              mime_type: postImgData.mimeType,
              data: postImgData.data
            }
          });
        }
      }
    }

    userParts.push({
      text: `
PETICIÓN DEL USUARIO:
"${userPrompt}"
`
    });

    const contents = [
      ...sanitizedHistory,
      {
        role: 'user',
        parts: userParts
      }
    ];

    // Cascade of active verified Gemini models (Fast, resilient and highly available first)
    const models = [
      'gemini-3.5-flash',
      'gemini-3.6-flash',
      'gemini-3.1-flash-lite',
      'gemini-3.8-flash',
    ];
    
    // First attempt: with multimodal vision images
    for (const model of models) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000); // 8s max per model
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          signal: controller.signal,
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: {
              response_mime_type: "application/json",
              temperature: 0.7,
              max_output_tokens: 1600
            }
          })
        });
        clearTimeout(timeout);

        if (res.ok) {
          const data = await res.json();
          const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            let cleaned = candidateText.trim();
            if (cleaned.startsWith('```json')) {
              cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
            } else if (cleaned.startsWith('```')) {
              cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
            }
            return JSON.parse(cleaned);
          }
        } else {
          const errData = await res.json().catch(() => null);
          console.warn(`[GeminiAPI] Model ${model} returned status ${res.status}:`, errData?.error?.message || res.statusText);
        }
      } catch (innerErr) {
        console.warn(`[GeminiAPI] Model ${model} failed, trying next:`, innerErr);
      }
    }

    // Second attempt: Text-only payload (guaranteed instant success if multimodal had network/size issues)
    const textOnlyContents = [
      ...sanitizedHistory,
      {
        role: 'user',
        parts: [
          {
            text: `
PERFIL DEL USUARIO:
- Nombre: ${userName}
- Nombre de usuario: @${context.user.username}
- Sexo / Género: ${userGender}
- Edad: ${userAge}
- Biografía / Estilo personal: ${context.user.bio || 'Sin especificar'}
- Morfología: ${context.user.bodyShape || 'Estándar'}
- Colorimetría: ${context.user.seasonPalette || 'Neutra'}
- Estilos favoritos: ${(context.user.preferredStyles || []).join(', ') || 'Moda actual'}

PREVISIÓN METEOROLÓGICA REAL DEL USUARIO:
${weatherSummary || 'Sin datos de tiempo disponibles'}

PRENDAS DISPONIBLES EN EL ARMARIO DEL USUARIO:
${JSON.stringify(context.wardrobe.items.map((i: any) => ({
  id: i.id,
  name: i.name,
  category: i.category,
  color: i.color,
  brand: i.brand,
  fabric: i.fabric,
  season: i.season,
  tags: i.tags
})))}

LOOKS Y PUBLICACIONES GUARDADAS POR EL USUARIO (INSPIRACIÓN):
${JSON.stringify(context.savedInspirations || [])}

OUTFITS YA CREADOS POR EL USUARIO (puedes reutilizarlos por su "id" en trip_plan.days[].existingOutfitId):
${JSON.stringify((context as any).savedOutfits || [])}
${attachedItems.length > 0 ? `\nPRENDAS ESPECÍFICAS ADJUNTAS POR EL USUARIO (${attachedItems.length} prendas):\n${JSON.stringify(attachedItems)}\n` : ''}${attachedPost ? `\nPOST GUARDADO ADJUNTO POR EL USUARIO:\n${JSON.stringify(attachedPost)}\n` : ''}
PETICIÓN DEL USUARIO:
"${userPrompt}"
`
          }
        ]
      }
    ];

    for (const model of models) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          signal: controller.signal,
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents: textOnlyContents,
            generationConfig: {
              response_mime_type: "application/json",
              temperature: 0.7,
              max_output_tokens: 1600
            }
          })
        });
        clearTimeout(timeout);

        if (res.ok) {
          const data = await res.json();
          const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            let cleaned = candidateText.trim();
            if (cleaned.startsWith('```json')) {
              cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
            } else if (cleaned.startsWith('```')) {
              cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
            }
            return JSON.parse(cleaned);
          }
        }
      } catch (innerErr) {
        console.warn(`[GeminiAPI Text-Only] Model ${model} failed:`, innerErr);
      }
    }

    return null;
  } catch (err) {
    console.error('[GeminiAPI] Error calling Gemini API:', err);
    return null;
  }
}

type GarmentLayer = 'shoes' | 'outerwear' | 'bottom' | 'dress' | 'accessory' | 'top';

function categorizeGarmentLayer(item: any): GarmentLayer {
  const name = (item?.name || '').toLowerCase();
  const cat = (item?.category || '').toLowerCase();
  const brand = (item?.brand || '').toLowerCase();
  const fabric = (item?.fabric || '').toLowerCase();
  const tags = Array.isArray(item?.tags) ? item.tags.map((t: string) => String(t).toLowerCase()) : [];
  const text = `${name} ${cat} ${brand} ${fabric} ${tags.join(' ')}`;

  // 1. Footwear
  if (
    cat.includes('shoe') || cat.includes('sneaker') || cat.includes('boot') || cat.includes('footwear') ||
    text.includes('zapatilla') || text.includes('zapato') || text.includes('bota') || text.includes('botin') || text.includes('botín') ||
    text.includes('bamba') || text.includes('sneaker') || text.includes('jordan') || text.includes('dunk') || text.includes('mocas') ||
    text.includes('loafer') || text.includes('sandalia') || text.includes('tacón') || text.includes('tacon') || text.includes('salón') ||
    text.includes('salon') || text.includes('bailarina') || text.includes('chancla') || text.includes('slide') || text.includes('crocs') ||
    text.includes('yeezy') || text.includes('vans') || text.includes('converse')
  ) {
    return 'shoes';
  }

  // 2. Full-body pieces (dresses, jumpsuits, suits)
  if (
    cat.includes('dress') || cat.includes('jumpsuit') || cat.includes('suit') ||
    text.includes('vestido') || text.includes('dress') || text.includes('mono') || text.includes('jumpsuit') || text.includes('traje') || text.includes('pichi')
  ) {
    return 'dress';
  }

  // 3. Outerwear / Layering / Hoodies / Jackets / Blazers / Sweaters / Coats
  if (
    cat.includes('hoodie') || cat.includes('jacket') || cat.includes('outerwear') || cat.includes('sweater') || cat.includes('coat') ||
    text.includes('sudaca') || text.includes('sudadera') || text.includes('suda') || text.includes('hoodie') || text.includes('crewneck') ||
    text.includes('chaqueta') || text.includes('chaquetón') || text.includes('chaqueton') || text.includes('cazadora') || text.includes('cazo') ||
    text.includes('chupa') || text.includes('biker') || text.includes('bomber') || text.includes('abrigo') || text.includes('jersey') ||
    text.includes('sueter') || text.includes('suéter') || text.includes('blazer') || text.includes('americana') || text.includes('cardigan') ||
    text.includes('cárdigan') || text.includes('rebeca') || text.includes('rebe') || text.includes('anorak') || text.includes('parka') ||
    text.includes('polar') || text.includes('fleece') || text.includes('chaleco') || text.includes('gabardina') || text.includes('trench') ||
    text.includes('windbreaker') || text.includes('cortavientos') || text.includes('scoopers')
  ) {
    return 'outerwear';
  }

  // 4. Bottoms
  if (
    cat.includes('bottom') || cat.includes('pant') || cat.includes('jean') || cat.includes('short') || cat.includes('skirt') ||
    text.includes('pantalon') || text.includes('pantalón') || text.includes('vaquero') || text.includes('tejanos') || text.includes('jean') ||
    text.includes('pitillo') || text.includes('baggy') || text.includes('cargo') || text.includes('jogger') || text.includes('chandal') ||
    text.includes('chándal') || text.includes('short') || text.includes('falda') || text.includes('bermuda') || text.includes('legging') ||
    text.includes('chino') || text.includes('culotte') || text.includes('palazzo')
  ) {
    return 'bottom';
  }

  // 5. Accessories
  if (
    cat.includes('bag') || cat.includes('accessor') || cat.includes('other') ||
    text.includes('bolso') || text.includes('mochila') || text.includes('gorra') || text.includes('gorro') || text.includes('beanie') ||
    text.includes('gafas') || text.includes('reloj') || text.includes('cinturon') || text.includes('cinturón') || text.includes('bufanda') ||
    text.includes('collar') || text.includes('anillo') || text.includes('tote') || text.includes('cartera')
  ) {
    return 'accessory';
  }

  // 6. Default Tops (Camisetas, camisas, blusas, polos, tops)
  return 'top';
}

function hasCompleteOutfitCombo(garments: any[]): boolean {
  if (!Array.isArray(garments) || garments.length < 2) return false;
  const layers = new Set(garments.map(categorizeGarmentLayer));
  const hasBottom = layers.has('bottom');
  const hasTopOrOuter = layers.has('top') || layers.has('outerwear');
  const hasDress = layers.has('dress');
  return (hasBottom && hasTopOrOuter) || hasDress;
}

function buildMissingPiecesList(
  existingItems: any[],
  userPrompt: string,
  resolvedWeather?: WeatherContextPayload | null,
  gender?: string
): string[] {
  const lower = userPrompt.toLowerCase();
  const layers = new Set(existingItems.map(categorizeGarmentLayer));
  const isFormal = /(formal|trabajo|reunión|reunion|oficina|entrevista|boda|gala|elegante|cena|evento)/.test(lower);
  const todayKey = getMadridDayKey();
  const todayTemp = resolvedWeather?.days?.[todayKey]?.tempMax ?? resolvedWeather?.days?.[todayKey]?.temp;
  const isCold =
    /(invierno|frío|frio|otoño|lluvia|abrig)/.test(lower) ||
    (typeof todayTemp === 'number' && todayTemp <= 18);
  const isMen = gender === 'men';

  const recs: string[] = [];

  if (!layers.has('outerwear')) {
    if (isFormal) {
      recs.push(
        isMen
          ? '**Chaquetón o americana (blazer)**: En azul marino, gris marengo o negro para estructurar el look al instante.'
          : '**Un chaquetón estructurado o una americana (blazer)**: En negro, camel o gris marengo para elevar tu prenda superior.'
      );
    } else if (isCold) {
      recs.push('**Un chaquetón o abrigo de paño**: Te aporta calidez y cierra la silueta con equilibrio.');
    } else {
      recs.push('**Una sobrecamisa, chaqueta ligera o americana**: Para darle dimensión y juego de capas al conjunto.');
    }
  }

  if (!layers.has('bottom') && !layers.has('dress')) {
    if (isFormal) {
      recs.push(
        isMen
          ? '**Un pantalón de pinzas o chino sastre**: En negro, gris carbón o marino con corte recto.'
          : '**Un pantalón de pinzas recto/wide leg o una falda midi**: En tono neutro oscuro para mantener un perfil pulido.'
      );
    } else {
      recs.push('**Unos vaqueros rectos o un pantalón fluido**: Una base versátil que combina con prácticamente todo.');
    }
  }

  if (!layers.has('top') && !layers.has('dress')) {
    recs.push(
      isFormal
        ? '**Una camisa o blusa lisa de tejido estructurado**: En blanco roto o tono neutro para tener base limpia.'
        : '**Una camiseta básica de algodón o top neutro**: Imprescindible para armar combinaciones diarias.'
    );
  }

  if (!layers.has('shoes')) {
    if (isFormal) {
      recs.push(
        isMen
          ? '**Unos mocasines de piel o zapatos Oxford**: Elevan cualquier camisa y pantalón al registro formal.'
          : '**Unas botas de piel, mocasines o salones cómodos**: Cierran el outfit formal sin restar comodidad.'
      );
    } else if (isCold) {
      recs.push('**Unas botas o botines de piel**: Abrigan y estilizan mucho mejor que una zapatilla ligera.');
    } else {
      recs.push('**Unas zapatillas limpias, botas o mocasines**: El remate clave para equilibrar todo el look.');
    }
  }

  if (recs.length === 0) {
    recs.push(
      isFormal
        ? '**Un chaquetón o blazer sastre y calzado formal (botas o mocasines)**: Para dar el salto definitivo al código de trabajo o reunión.'
        : '**Un básico neutro complementario (pantalón recto o capa exterior)**: Para multiplicar tus combinaciones reales.'
    );
  }

  return recs;
}

function buildMissingPiecesTip(
  existingItems: any[],
  userPrompt: string,
  resolvedWeather?: WeatherContextPayload | null,
  gender?: string
): string {
  const recs = buildMissingPiecesList(existingItems, userPrompt, resolvedWeather, gender);
  return `Ahora mismo no hay suficientes piezas en tu armario para cerrar un outfit completo. Te recomiendo subir o hacerte con:\n\n${recs.map(r => `• ${r}`).join('\n')}`;
}

function buildInsufficientWardrobeReply({
  userPrompt,
  items,
  attachedItems,
  resolvedWeather,
  userGender,
  userName
}: {
  userPrompt: string;
  items: any[];
  attachedItems: any[];
  resolvedWeather?: WeatherContextPayload | null;
  userGender?: string;
  userName?: string;
}) {
  const anchorItems = attachedItems.length > 0 ? attachedItems : items.slice(0, 2);
  const lower = userPrompt.toLowerCase();
  const isFormal = /(formal|trabajo|reunión|reunion|oficina|entrevista|boda|gala|elegante|cena|evento)/.test(lower);
  const recs = buildMissingPiecesList(items, userPrompt, resolvedWeather, userGender);
  const anchorNames = anchorItems.map((i: any) => `**${i.name}**`).join(' y ');
  const occasionLabel = isFormal ? 'para un look formal de trabajo o reunión' : 'para montar un outfit completo';

  const intro = anchorItems.length > 0
    ? `${userName ? `${userName}, v` : 'V'}eo tu ${anchorNames} y es una muy buena base, pero ahora mismo no tienes suficientes prendas en tu armario ${occasionLabel}.`
    : 'Ahora mismo no hay suficientes prendas combinables en tu armario para armarte un look completo.';

  return {
    message: `${intro}

Para poder completarlo y sacarle partido de verdad, te recomiendo subir al armario o comprarte estas piezas:

${recs.map(r => `• ${r}`).join('\n')}

Si ya tienes alguna de estas prendas en casa, súbela al armario y te armo el look completo al momento.`,
    recommended_outfit: null,
    highlighted_item_ids: anchorItems.map((i: any) => i.id),
    follow_up_suggestions: [
      '¿Qué básicos clave debería comprar?',
      anchorItems[0] ? `¿Qué colores combinan con ${anchorItems[0].name}?` : 'Consejos para empezar mi armario',
      '¿Qué marcas recomiendas para esto?'
    ]
  };
}

function buildLayeredOutfit(items: any[], targetItem?: any): any[] {
  if (!items || items.length === 0) return [];

  const pool: Record<GarmentLayer, any[]> = {
    top: [],
    outerwear: [],
    bottom: [],
    dress: [],
    shoes: [],
    accessory: []
  };

  items.forEach(item => {
    const layer = categorizeGarmentLayer(item);
    pool[layer].push(item);
  });

  const selected: any[] = [];
  const selectedIds = new Set<string>();

  if (targetItem) {
    selected.push(targetItem);
    selectedIds.add(targetItem.id);
  }

  const targetLayer = targetItem ? categorizeGarmentLayer(targetItem) : null;

  if (targetLayer === 'dress') {
    if (pool.shoes.length > 0) {
      const s = pool.shoes.find(i => !selectedIds.has(i.id));
      if (s) { selected.push(s); selectedIds.add(s.id); }
    }
    if (pool.outerwear.length > 0) {
      const o = pool.outerwear.find(i => !selectedIds.has(i.id));
      if (o) { selected.push(o); selectedIds.add(o.id); }
    }
    if (pool.accessory.length > 0) {
      const a = pool.accessory.find(i => !selectedIds.has(i.id));
      if (a) { selected.push(a); selectedIds.add(a.id); }
    }
    return selected;
  }

  // Add 1 bottom if not already selected
  if (targetLayer !== 'bottom' && pool.bottom.length > 0) {
    const b = pool.bottom.find(i => !selectedIds.has(i.id));
    if (b) { selected.push(b); selectedIds.add(b.id); }
  }

  // Add 1 top if not already selected
  if (targetLayer !== 'top' && pool.top.length > 0) {
    const t = pool.top.find(i => !selectedIds.has(i.id));
    if (t) { selected.push(t); selectedIds.add(t.id); }
  }

  // Add 1 footwear if not already selected
  if (targetLayer !== 'shoes' && pool.shoes.length > 0) {
    const s = pool.shoes.find(i => !selectedIds.has(i.id));
    if (s) { selected.push(s); selectedIds.add(s.id); }
  }

  // Add 1 outerwear if available and not selected
  if (targetLayer !== 'outerwear' && pool.outerwear.length > 0) {
    const o = pool.outerwear.find(i => !selectedIds.has(i.id));
    if (o) { selected.push(o); selectedIds.add(o.id); }
  }

  // Add 1 accessory if available and not selected
  if (targetLayer !== 'accessory' && pool.accessory.length > 0) {
    const a = pool.accessory.find(i => !selectedIds.has(i.id));
    if (a) { selected.push(a); selectedIds.add(a.id); }
  }

  return selected;
}

/**
 * Intelligent Stylist Reasoning Engine (Provides rich, articulate fashion intelligence even if fallback triggers)
 */
function generateHeuristicStylingResponse(
  userPrompt: string, 
  context: any, 
  history: Array<{ role: string; content: string }> = [],
  attachedItems: any[] = [],
  attachedPost?: any,
  attachedCustomImagePart?: any,
  resolvedWeather?: WeatherContextPayload | null
) {
  const items = context.wardrobe.items || [];
  const lower = userPrompt.toLowerCase();
  const userName = context.user?.firstName || (context.user?.fullName ? context.user.fullName.split(' ')[0] : '') || (context.user?.username ? context.user.username.replace(/^@/, '') : 'Ethan');
  const primaryItem = attachedItems.length > 0 ? attachedItems[0] : null;

  // 0. Stylist Scope Guard (Fallback filter for off-topic queries)
  const offTopicKeywords = [
    'receta', 'cocinar', 'ingredientes', 'programar', 'código', 'codigo', 'javascript', 'python', 'sql',
    'matemática', 'matematica', 'calcula', 'ecuación', 'ecuacion', 'politica', 'política', 'gobierno',
    'medicina', 'síntomas', 'sintomas', 'enfermedad', 'pastilla', 'dolor de cabeza',
    'redacta un ensayo', 'tarea de historia', 'guerra mundial', 'quién descubrió', 'quien descubrio'
  ];
  const isOffTopic = offTopicKeywords.some(kw => lower.includes(kw)) && 
    !lower.includes('ropa') && !lower.includes('look') && !lower.includes('outfit') && !lower.includes('vestir') && !lower.includes('prenda');

  if (isOffTopic) {
    return {
      message: `Oye ${userName}, yo aquí soy tu estilista personal y mi especialidad absoluta es la moda, tus combinaciones y sacarle el máximo partido a tu armario. Para temas fuera de looks, compras o imagen no puedo ayudarte, pero si quieres armar un conjunto o combinar cualquier prenda, ¡dime y nos ponemos a ello!`,
      recommended_outfit: null,
      highlighted_item_ids: [],
      follow_up_suggestions: [
        'Arma un look con mi ropa de diario',
        '¿Qué compras me recomiendas para esta temporada?',
        '¿Cómo combinar prendas según mis facciones?'
      ]
    };
  }

  // If user attached specific garments, prioritize them as target garments
  if (primaryItem) {
    const isShoppingQuery = lower.includes('comprar') || lower.includes('compras') || lower.includes('shopping') || lower.includes('que me falta') || lower.includes('qué me falta') || lower.includes('básicos que comprar') || lower.includes('adquirir') || lower.includes('combinar con qué') || lower.includes('que le pega') || lower.includes('qué le pega');
    
    if (isShoppingQuery) {
      const namesList = attachedItems.map(i => `**${i.name}**`).join(' y ');
      return {
        message: `Para complementar y sacarle el máximo partido a tu selección (${namesList}), aquí tienes mis recomendaciones de compras estratégicas:

• **Prenda de contraste o capas**: Añade una sobrecamisa estructurada o blazer ligero en tonos neutros (arena, gris marengo o azul marino).
• **Calzado coordinado**: Unos mocasines de piel o zapatillas minimalistas de perfil bajo para elevar la armonía visual.
• **Accesorios clave**: Un cinturón de piel o bolso bandolera que conecte las tonalidades del conjunto.

Estas piezas te permitirán multiplicar tus opciones de look aprovechando tus prendas favoritas.`,
        recommended_outfit: null,
        highlighted_item_ids: attachedItems.map(i => i.id),
        follow_up_suggestions: [
          `Arma un outfit con mis prendas seleccionadas`,
          '¿Qué calzado de mi armario combina mejor?',
          '¿Para qué ocasión es ideal llevarlas?'
        ]
      };
    }

    const layeredOutfit = buildLayeredOutfit(items, primaryItem);
    const isFormalReq = /(formal|trabajo|reunión|reunion|oficina|entrevista|boda|gala)/.test(lower);
    const hasCasualSportyOnly = layeredOutfit.some((i: any) =>
      /(chandal|chándal|jogger|pijama|chancla|crocs|bermuda)/.test(`${i.name || ''} ${i.category || ''}`.toLowerCase())
    );
    if (!hasCompleteOutfitCombo(layeredOutfit) || (isFormalReq && hasCasualSportyOnly)) {
      return buildInsufficientWardrobeReply({
        userPrompt,
        items,
        attachedItems,
        resolvedWeather,
        userGender: context.user?.gender,
        userName
      });
    }

    return {
      message: `He creado una combinación en torno a tu selección (${attachedItems.map(i => `**${i.name}**`).join(', ')}) utilizando las prendas de tu armario:

- **Estructura del conjunto**: ${layeredOutfit.map((i: any) => `**${i.name}**`).join(' + ')}.
- **Criterio de estilo**: Equilibramos los volúmenes y la paleta cromática para lograr un look balanceado y favorecedor.

¿Te gusta esta combinación o te apetece probar con un calzado o una capa diferente?`,
      recommended_outfit: {
        name: `Look con ${primaryItem.name}`,
        occasion: isFormalReq ? 'formal' : 'casual',
        item_ids: layeredOutfit.map((i: any) => i.id)
      },
      highlighted_item_ids: attachedItems.map(i => i.id),
      follow_up_suggestions: [
        '¿Qué otro calzado de mi armario combina?',
        '¿Cómo lo adapto para una ocasión formal?',
        '¿Qué compras me aconsejas para estas prendas?'
      ]
    };
  }

  // If user attached a saved post inspiration
  if (attachedPost) {
    const postLabel = attachedPost.caption || 'Look de inspiración';
    const isOutfitRequest = lower.includes('recrea') || lower.includes('arma') || lower.includes('qué me pongo') || lower.includes('que me pongo') || lower.includes('outfit');

    if (isOutfitRequest && items.length > 0) {
      const layeredOutfit = buildLayeredOutfit(items);
      if (!hasCompleteOutfitCombo(layeredOutfit)) {
        return buildInsufficientWardrobeReply({
          userPrompt,
          items,
          attachedItems,
          resolvedWeather,
          userGender: context.user?.gender,
          userName
        });
      }
      return {
        message: `Inspirándome en tu look guardado (**${postLabel}**), he seleccionado las prendas más afines de tu armario para replicar su estética y proporciones:

- **Recreación con tu ropa**: ${layeredOutfit.map((i: any) => `**${i.name}**`).join(' + ')}.
- **Claves del look**: Mantenemos la misma silueta y juego de capas que hace destacar la referencia original.

¿Qué te parece el resultado o quieres ajustar alguna prenda?`,
        recommended_outfit: {
          name: `Inspirado en: ${postLabel.slice(0, 24)}`,
          occasion: 'casual',
          item_ids: layeredOutfit.map((i: any) => i.id)
        },
        highlighted_item_ids: layeredOutfit.map((i: any) => i.id),
        follow_up_suggestions: [
          '¿Qué compras me faltan para clavarlo?',
          '¿Cómo lo adapto para el día a día?',
          'Probar con otra opción de calzado'
        ]
      };
    }

    const postItemsDetail = Array.isArray(attachedPost.items) && attachedPost.items.length > 0
      ? `Lleva prendas clave como ${attachedPost.items.map((it: any) => `**${it.name}**`).join(', ')}.`
      : '';

    return {
      message: `¡Me encanta esta referencia (**${postLabel}**)! Tiene muchísimo rollo urbano y encaja perfectamente con tu estilo. ${postItemsDetail}

El secreto de este look está en la caída fluida y en cómo equilibra las proporciones para no verse rígido ni recargado. Además, con tus facciones y tono, este juego cromático te va a favorecer una barbaridad.

¿Quieres que te prepare una propuesta clavada con las prendas de tu armario o te apetece ver qué básicos clave te vendrían bien para recrearlo?`,
      recommended_outfit: null,
      highlighted_item_ids: items.slice(0, 2).map((i: any) => i.id),
      follow_up_suggestions: [
        'Recrea este look con las prendas de mi armario',
        '¿Qué compras me recomiendas para este estilo?',
        '¿Para qué ocasión lo llevarías?'
      ]
    };
  }

  // Scenario 1: Empty or very few items in wardrobe (0-2 items)
  if (items.length === 0) {
    return {
      message: `¡Hola${userName ? ` ${userName}` : ''}! Me alegra mucho darte la bienvenida a tu asesoría de estilo personal.

Para poder armarte combinaciones increíbles con tu ropa real, añade tus primeras prendas a tu armario. Aquí tienes los mejores tips para subirlas en segundos:

• **Luz natural**: Haz las fotos cerca de una ventana o con buena iluminación para captar los colores y texturas reales.
• **Fondo liso y limpio**: Extiende la prenda en plano sobre la cama o mesa, o cuélgala en una percha contra una pared neutra.
• **O fotos de tiendas online**: Si prefieres no tomar fotos, puedes subir capturas de pantalla o imágenes de tiendas (Zara, ASOS, Nike, Uniqlo, Mango); nuestra IA recortará el fondo automáticamente y detectará color, tejido y temporada.

Con solo 3 o 4 prendas ya podremos empezar a crear looks completos. ¿Quieres que te asesore mientras tanto sobre básicos o combinaciones?`,
      recommended_outfit: null,
      highlighted_item_ids: [],
      follow_up_suggestions: [
        '¿Qué básicos imprescindibles necesito?',
        '¿Cómo combinar prendas para el día a día?',
        'Consejos para mi tipo de cuerpo'
      ]
    };
  }

  // Scenario 2: Greetings & Natural check-ins with wardrobe context
  const isGreeting = ['hola', 'buenas', 'hey', 'ey', 'holi', 'que tal', 'como estas', 'buenos dias', 'buenas tardes', 'buenas noches'].some(g => lower === g || lower.startsWith(g + ' ') || lower.endsWith(' ' + g));
  if (isGreeting && items.length > 0) {
    const sampleItems = items.slice(0, 2).map((i: any) => `**${i.name}**`).join(' y ');
    return {
      message: `¡Hola${userName ? ` ${userName}` : ''}! Qué gusto saludarte.

Estaba revisando las prendas de tu armario y veo que tenemos piezas estupendas con las que podemos jugar hoy, como tu ${sampleItems}.

¿Para qué momento u ocasión quieres que preparemos un look? Dime si buscas algo casual para el día a día, un conjunto formal para el trabajo o cena, o si te apetece combinar una prenda en específico.`,
      recommended_outfit: null,
      highlighted_item_ids: items.slice(0, 2).map((i: any) => i.id),
      follow_up_suggestions: [
        'Arma un look casual con mis prendas',
        'Recomiéndame un outfit para una cena',
        'Outfit formal para el trabajo'
      ]
    };
  }

  // Scenario 3: Replacement / Variation intent ("quiero otra parte de arriba", "otros zapatos", "otro pantalon", "cambiame...")
  const wantsOtherTop = lower.includes('otra parte de arriba') || lower.includes('otro top') || lower.includes('otra camiseta') || lower.includes('otra camisa') || lower.includes('otro jersey');
  const wantsOtherBottom = lower.includes('otro pantalon') || lower.includes('otro pantalón') || lower.includes('otra parte de abajo') || lower.includes('otros vaqueros') || lower.includes('otra falda');
  const wantsOtherShoes = lower.includes('otros zapatos') || lower.includes('otro calzado') || lower.includes('otras zapatillas') || lower.includes('otras bambas') || lower.includes('otras botas');
  const wantsOtherOuterwear = lower.includes('otra sudadera') || lower.includes('otra chaqueta') || lower.includes('otro abrigo') || lower.includes('otra cazadora') || lower.includes('otra capa');

  if (wantsOtherTop || wantsOtherBottom || wantsOtherShoes || wantsOtherOuterwear) {
    // Find previous assistant message to see what garments were mentioned
    const prevAssistantMsgs = history.filter(h => h.role === 'assistant' || (h as any).role === 'model');
    const lastMsgContent = prevAssistantMsgs.length > 0 ? prevAssistantMsgs[prevAssistantMsgs.length - 1].content.toLowerCase() : '';

    let replacedCategoryName = 'prenda';
    let targetLayer: 'top' | 'bottom' | 'shoes' | 'outerwear' = 'top';

    if (wantsOtherTop) {
      replacedCategoryName = 'la parte superior';
      targetLayer = 'top';
    } else if (wantsOtherBottom) {
      replacedCategoryName = 'el pantalón';
      targetLayer = 'bottom';
    } else if (wantsOtherShoes) {
      replacedCategoryName = 'el calzado';
      targetLayer = 'shoes';
    } else if (wantsOtherOuterwear) {
      replacedCategoryName = 'la prenda de abrigo';
      targetLayer = 'outerwear';
    }

    // Filter candidate items for that layer that were NOT in the last message
    const candidateItems = items.filter((item: any) => {
      const name = (item.name || '').toLowerCase();
      const isMentioned = lastMsgContent.includes(name) && name.length > 2;
      return !isMentioned;
    });

    const chosenAlternative = candidateItems.length > 0 ? candidateItems[0] : items[0];
    const newOutfit = buildLayeredOutfit(items, chosenAlternative);
    if (!hasCompleteOutfitCombo(newOutfit)) {
      return buildInsufficientWardrobeReply({
        userPrompt,
        items,
        attachedItems: chosenAlternative ? [chosenAlternative] : attachedItems,
        resolvedWeather,
        userGender: context.user?.gender,
        userName
      });
    }

    return {
      message: `¡Entendido! He sustituido ${replacedCategoryName} por tu **${chosenAlternative.name}**, manteniendo el equilibrio con el resto de piezas de tu armario.

- **Look renovado**: ${newOutfit.map((i: any) => `**${i.name}**`).join(' + ')}.
- **Por qué funciona**: Esta alternativa aporta una silueta más armoniosa y se complementa a la perfección con los tonos y texturas de las demás prendas.

¿Qué te parece este cambio o prefieres probar con otra combinación?`,
      recommended_outfit: {
        name: `Ajuste de estilo: ${chosenAlternative.name}`,
        occasion: 'casual',
        item_ids: newOutfit.map((i: any) => i.id)
      },
      highlighted_item_ids: [chosenAlternative.id],
      follow_up_suggestions: [
        '¿Cómo lo adapto para la noche?',
        '¿Qué otro calzado combina bien?',
        'Dame una opción más abrigada'
      ]
    };
  }

  // Scenario 4: Wedding / Gala / Formal Event
  if (lower.includes('boda') || lower.includes('gala') || lower.includes('matrimonio') || lower.includes('esmoquin')) {
    const formalMatches = items.filter((i: any) => {
      const name = (i.name || '').toLowerCase();
      const cat = (i.category || '').toLowerCase();
      return name.includes('traje') || name.includes('camisa') || name.includes('blazer') || name.includes('vestido') || name.includes('chino') || cat.includes('suit');
    });

    if (formalMatches.length >= 2 && hasCompleteOutfitCombo(formalMatches)) {
      return {
        message: `Para una ocasión formal o boda, la clave es mantener una silueta limpia y elegante:

- **Estructura recomendada**: Un blazer estructurado o traje en tonos oscuros (marino, carbón o negro) con una camisa lisa y calzado pulcro de piel.
- **En tu armario**: He seleccionado tus piezas más acordes (${formalMatches.map((i: any) => `**${i.name}**`).join(', ')}), creando un conjunto sobrio y sofisticado.

Un cinturón discreto y un reloj clásico completarán el estilismo a la perfección.`,
        recommended_outfit: {
          name: 'Look Formal de Etiqueta',
          occasion: 'formal',
          item_ids: formalMatches.map((i: any) => i.id)
        },
        highlighted_item_ids: formalMatches.map((i: any) => i.id),
        follow_up_suggestions: [
          '¿Qué color de zapatos combina mejor?',
          '¿Qué accesorios puedo añadir?',
          'Opciones más relajadas de cóctel'
        ]
      };
    } else {
      const darkestItems = items.filter((i: any) => {
        const col = (i.color || '').toLowerCase();
        return ['negro', 'black', 'azul', 'gris', 'marino', 'blanco'].some(c => col.includes(c));
      });
      const selectedDark = (darkestItems.length >= 2 ? darkestItems : items).slice(0, 3);
      if (!hasCompleteOutfitCombo(selectedDark)) {
        return buildInsufficientWardrobeReply({
          userPrompt,
          items,
          attachedItems: formalMatches.length > 0 ? formalMatches : selectedDark,
          resolvedWeather,
          userGender: context.user?.gender,
          userName
        });
      }

      return {
        message: `Para un evento de etiqueta, lo canónico es apostar por un traje de corte sastre (azul marino, marengo o negro), camisa de vestir y calzado clásico tipo Oxford o mocasines.

**Opciones disponibles en tu armario:**
No tenemos un traje completo registrado, pero podemos componer una alternativa limpia y sobria con tus prendas de tonos neutros: ${selectedDark.map((i: any) => `**${i.name}**`).join(', ')}.

Si tienes oportunidad, te aconsejo añadir una camisa formal o una americana estructurada para redondear el estilismo.`,
        recommended_outfit: {
          name: 'Alternativa sobria disponible',
          occasion: 'formal',
          item_ids: selectedDark.map((i: any) => i.id)
        },
        highlighted_item_ids: selectedDark.map((i: any) => i.id),
        follow_up_suggestions: [
          '¿Qué prendas básicas formales debería comprar?',
          'Consejos para un look de cóctel',
          '¿Cómo vestir elegante sin traje?'
        ]
      };
    }
  }

  // Scenario 5: Leather / Cuero trend
  if (lower.includes('cuero') || lower.includes('leather') || lower.includes('biker') || lower.includes('piel')) {
    const leatherItem = items.find((i: any) => (i.name || '').toLowerCase().includes('cuero') || (i.fabric || '').toLowerCase().includes('cuero') || (i.name || '').toLowerCase().includes('piel') || (i.name || '').toLowerCase().includes('biker'));
    const complementary = items.filter((i: any) => i.id !== leatherItem?.id).slice(0, 3);

    const leatherCombo = leatherItem ? [leatherItem, ...complementary] : [];
    const canBuildLeatherOutfit = hasCompleteOutfitCombo(leatherCombo);

    return {
      message: `El cuero es un tejido protagonista que añade presencia inmediata a cualquier look:

- **Contraste de texturas**: Combínalo con tejidos suaves y mates (algodón de gramaje medio, denim lavado o punto) para equilibrar el brillo y la rigidez de la piel.
- **Siluetas**: Si llevas una pieza estructurada arriba, unos pantalones de tiro medio y corte recto crearán una proporción perfecta.
${leatherItem ? (complementary.length > 0 ? `\n- **En tu armario**: Tienes **${leatherItem.name}**, que combina magníficamente con ${complementary.map((i: any) => `**${i.name}**`).join(', ')}.` : `\n- **En tu armario**: Tienes **${leatherItem.name}** como base, así que te recomiendo subir o sumar un pantalón recto o botas de piel para completar el look.`) : '\n- Si aún no tienes una prenda de cuero en tu armario, una chaqueta biker clásica o unos botines negros son inversiones esenciales.'}`,
      recommended_outfit: canBuildLeatherOutfit ? {
        name: `Look de Tendencia: ${leatherItem.name}`,
        occasion: 'casual',
        item_ids: leatherCombo.map((i: any) => i.id)
      } : null,
      highlighted_item_ids: leatherItem ? [leatherItem.id] : [],
      follow_up_suggestions: [
        '¿Cómo combinar cuero en días de entretiempo?',
        '¿Qué calzado queda mejor con chaquetas de cuero?',
        'Look casual con zapatillas'
      ]
    };
  }

  // Scenario 6: Shopping & Wishlist recommendations (User asking for shopping guidance or missing wardrobe pieces)
  const isShoppingQuery = lower.includes('comprar') || lower.includes('compras') || lower.includes('shopping') || lower.includes('que me falta') || lower.includes('qué me falta') || lower.includes('básicos que comprar') || lower.includes('adquirir') || lower.includes('shopping list') || lower.includes('que me deberia de comprar') || lower.includes('qué me debería comprar');
  if (isShoppingQuery) {
    const isMen = context.user.gender === 'men';
    const isWinter = lower.includes('invierno') || lower.includes('frío') || lower.includes('frio') || lower.includes('otoño');
    const isSummer = lower.includes('verano') || lower.includes('calor') || lower.includes('playa') || lower.includes('primavera');

    let suggestions: string[];
    let intro = `He analizado tu armario completo y tu estilo personal para seleccionarte estas compras clave`;

    if (isWinter) {
      intro += ` para la temporada de invierno:`;
      suggestions = isMen
        ? [
            '**Abrigo de paño de lana estructurado (Massimo Dutti / COS)**: En tono gris marengo, camel o azul marino con solapa sastre, la prenda de abrigo definitiva para elevar cualquier look.',
            '**Jersey de cuello perkins o vuelto en lana merino / cashmere (Uniqlo / COS)**: En crudo o topo, aporta calidez sin volumen excesivo y funciona tanto solo como bajo abrigos.',
            '**Pantalón de franela sastre o pana gruesa (Zara Man / Arket)**: En gris carbón o marrón chocolate, aporta textura invernal rica y caída impecable.',
            '**Botas Chelsea de ante o botines de piel con suela track (Massimo Dutti / Vagabond)**: Aislantes del frío y con carácter sofisticado para el día a día.'
          ]
        : [
            '**Abrigo largo de lana con corte cocoon o cinturón (Massimo Dutti / Mango)**: En tono arena, negro o espiga, una inversión elegante y atemporal para los días más fríos.',
            '**Jersey de punto grueso en mezcla de alpaca o cashmere (COS / & Other Stories)**: En blanco roto o gris perla, ideal para combinar con faldas satinadas o pantalones de sastre.',
            '**Pantalón sastre de franela o vaquero recto pesado (Arket / Zara)**: Mantiene la estructura térmica y estiliza la figura.',
            '**Botas de caña alta o botines de piel con suela dentada (Massimo Dutti / Vagabond)**: El toque de moda invernal que protege del frío con distinción.'
          ];
    } else if (isSummer) {
      intro += ` para la temporada de verano y buen tiempo:`;
      suggestions = isMen
        ? [
            '**Camisas de lino 100% transpirables (Massimo Dutti / Uniqlo)**: En blanco, arena o rayas tenues.',
            '**Pantalones de lino o bermudas sastre (Zara Man / Mango Man)**: Frescura y estructura para días cálidos.',
            '**Camisetas básicas de algodón ligero (Arket / COS)**: En tonos neutros con escote limpio.',
            '**Mocasines de ante sin forro o alpargatas de diseño (Massimo Dutti / Scarosso)**: Comodidad veraniega refinada.'
          ]
        : [
            '**Vestido midi de lino o tirantes finos (Mango / COS)**: Fresco, versátil y favorecedor.',
            '**Pantalón fluido de lino o algodón fresco (Arket / Zara)**: Comodidad absoluta sin perder elegancia.',
            '**Tops de punto calado o crochet fino (& Other Stories / Mango)**: Texturas veraniegas en tendencia.',
            '**Sandalias de tiras de piel o cuñas de esparto (Massimo Dutti / Castaner)**: El calzado rey del verano.'
          ];
    } else {
      intro += ` para multiplicar las combinaciones con tu ropa:`;
      suggestions = isMen
        ? [
            '**Camisetas básicas de algodón pesado (Uniqlo U / Arket)**: En blanco crudo y negro washed con corte boxy fit (240g+), el pilar versátil para llevar solas o bajo sobrecamisas.',
            '**Pantalón de pinzas relaxed / sastre (COS / Zara Man)**: En tono gris carbón o arena, aporta fluidez y eleva tus zapatillas o mocasines al instante.',
            '**Sobrecamisa de ante o pana fina (Massimo Dutti / Mango Man)**: En marrón tabaco o verde bosque, perfecta para crear capas con la ropa de tu armario.',
            '**Zapatillas de silueta retro limpia (New Balance 550 / Nike Killshot / Adidas Samba)**: Calzado todoterreno que equilibra estilismos casuales y formales.'
          ]
        : [
            '**Camisetas de algodón pima prémium (Uniqlo / COS)**: En blanco óptico y topo suave con escote limpio, imprescindibles para combinar con toda tu ropa.',
            '**Blazer oversized estructurado (Massimo Dutti / Zara)**: En tonos neutros o espiga, ideal sobre vaqueros, faldas y vestidos.',
            '**Pantalón sastre wide leg fluido (Mango / COS)**: Estiliza la silueta y funciona tanto de día con zapatillas como de noche con tacón o botines.',
            '**Mocasines de piel o botines de caña media (Massimo Dutti / Vagabond)**: El toque sofisticado que moderniza cualquier conjunto de tu armario.'
          ];
    }

    return {
      message: `${intro}

${suggestions.map(s => `• ${s}`).join('\n\n')}

Estas prendas clave te permitirán multiplicar las combinaciones posibles con tu ropa actual, aportando variedad de texturas y siluetas modernas sin sobrecargar tu armario.`,
      recommended_outfit: null,
      highlighted_item_ids: items.slice(0, 2).map((i: any) => i.id),
      follow_up_suggestions: [
        '¿Cómo combino estas compras con mi ropa?',
        '¿Qué colores favorecen más mi paleta?',
        'Armar un look con mis prendas actuales'
      ]
    };
  }

  // Scenario 7: Trends & Seasonal Fashion consultation
  const isTrendsQuery = lower.includes('tendencia') || lower.includes('tendencias') || lower.includes('que se lleva') || lower.includes('qué se lleva') || lower.includes('moda actual') || lower.includes('estilos de temporada');
  if (isTrendsQuery && !lower.includes('arma un look') && !lower.includes('ponerme') && !lower.includes('outfit')) {
    const isMen = context.user.gender === 'men';
    const trendList = isMen
      ? [
          '**Sastrería relajada**: Pantalones con pinzas y perneras amplias combinados con zapatillas retro o mocasines.',
          '**Paleta tierra y texturas nobles**: Tonos topo, verde salvia, terracota y tejidos con tacto (ante, pana, punto grueso).',
          '**Superposición inteligente de capas**: Camisetas básicas con sobrecamisas abiertas o chalecos acolchados ligeros.',
          '**Prendas de inspiración retro/vintage**: Siluetas de los años 90 con cortes limpios y detalles minimalistas.'
        ]
      : [
          '**Estética minimalista sofisticada**: Líneas puras, tonos neutros cálidos y siluetas fluidas pero con estructura.',
          '**Contrastes de textura**: Mezcla de tejidos vaporosos con prendas de piel, punto grueso o denim estructurado.',
          '**Calzado protagonista**: Zapatos planos elegantes (mocasines clásicos, bailarinas o botas de caña media).',
          '**Prendas joya funcionales**: Una pieza llamativa (como una chaqueta con carácter) como eje central del look.'
        ];

    return {
      message: `Las tendencias más destacadas y favorecedoras del momento se centran en el equilibrio entre comodidad y elegancia natural:

${trendList.map(t => `• ${t}`).join('\n\n')}

El secreto está en incorporar estas tendencias a través de pequeños detalles o cortes que complementen tu estilo personal.`,
      recommended_outfit: null,
      highlighted_item_ids: items.slice(0, 2).map((i: any) => i.id),
      follow_up_suggestions: [
        '¿Qué prendas de mi armario encajan con esto?',
        'Recomiéndame compras para esta temporada',
        'Armar un look con estas tendencias'
      ]
    };
  }

  // Scenario 8: Saved posts & Inspiration advice (when not explicitly asking for full outfit build)
  const isSavedAdvice = (lower.includes('look guardado') || lower.includes('inspiración') || lower.includes('inspirarme') || lower.includes('post guardado')) && 
                        (lower.includes('opinas') || lower.includes('analiza') || lower.includes('estilo') || lower.includes('consejo') || lower.includes('inspirarme'));
  if (isSavedAdvice && !lower.includes('recrea') && !lower.includes('arma') && !lower.includes('qué me pongo') && !lower.includes('que me pongo')) {
    return {
      message: `He analizado la referencia de tu look guardado:

• **Puntos clave de la silueta**: Destaca por un juego de proporciones muy acertado, donde la prenda exterior marca la estructura y la base inferior equilibra el movimiento.
• **Paleta de color y armonía**: La combinación de tonos neutros crea un impacto visual sofisticado y muy versátil.
• **Cómo adaptarlo a tu estilo**: Puedes tomar la misma estructura cromática utilizando prendas que compartan esa vibra en tu día a día.

¿Quieres que te prepare una combinación con las piezas de tu armario para recrear esta estética o prefieres consejos sobre qué compras añadir para lograrlo?`,
      recommended_outfit: null,
      highlighted_item_ids: items.slice(0, 3).map((i: any) => i.id),
      follow_up_suggestions: [
        'Recrea este look con las prendas de mi armario',
        '¿Qué prendas me faltan para este look?',
        '¿Para qué ocasión es ideal este estilo?'
      ]
    };
  }

  // Scenario 9: Target item combination - with semantic slang matching (e.g. "sudaca", "scoopers", "tejanos")
  let targetGarment = items.find((i: any) => {
    const name = (i.name || '').toLowerCase();
    const brand = (i.brand || '').toLowerCase();
    return (name !== 'nueva prenda' && (lower.includes(name) || (brand && lower.includes(brand))));
  });

  if (!targetGarment) {
    targetGarment = items.find((i: any) => {
      const words = (i.name || '').toLowerCase().split(/[\s_-]+/).filter((w: string) => w.length > 2);
      return words.some((w: string) => lower.includes(w));
    });
  }

  // Slang alias matching (e.g. user asks for "sudaca", find a hoodie/sudadera in wardrobe)
  if (!targetGarment) {
    if (lower.includes('sudaca') || lower.includes('sudadera') || lower.includes('hoodie')) {
      targetGarment = items.find((i: any) => {
        const cat = (i.category || '').toLowerCase();
        const n = (i.name || '').toLowerCase();
        return cat.includes('hoodie') || cat.includes('outerwear') || n.includes('sudaca') || n.includes('sudadera') || n.includes('hoodie');
      });
    } else if (lower.includes('chupa') || lower.includes('cazadora') || lower.includes('chaqueta')) {
      targetGarment = items.find((i: any) => {
        const cat = (i.category || '').toLowerCase();
        const n = (i.name || '').toLowerCase();
        return cat.includes('jacket') || n.includes('chaqueta') || n.includes('cazadora') || n.includes('chupa');
      });
    } else if (lower.includes('tejanos') || lower.includes('vaqueros') || lower.includes('jeans')) {
      targetGarment = items.find((i: any) => {
        const cat = (i.category || '').toLowerCase();
        const n = (i.name || '').toLowerCase();
        return cat.includes('bottom') || cat.includes('jean') || n.includes('vaquero') || n.includes('tejano') || n.includes('jean');
      });
    } else if (lower.includes('bambas') || lower.includes('zapas') || lower.includes('sneakers')) {
      targetGarment = items.find((i: any) => {
        const cat = (i.category || '').toLowerCase();
        const n = (i.name || '').toLowerCase();
        return cat.includes('shoe') || n.includes('zapatilla') || n.includes('sneaker') || n.includes('bamba');
      });
    }
  }

  const layeredOutfit = buildLayeredOutfit(items, targetGarment);
  const isFormalTargetReq = /(formal|trabajo|reunión|reunion|oficina|entrevista|boda|gala)/.test(lower);
  const hasSportyOnlyInTarget = layeredOutfit.some((i: any) =>
    /(chandal|chándal|jogger|pijama|chancla|crocs|bermuda)/.test(`${i.name || ''} ${i.category || ''}`.toLowerCase())
  );

  if (!hasCompleteOutfitCombo(layeredOutfit) || (isFormalTargetReq && hasSportyOnlyInTarget)) {
    return buildInsufficientWardrobeReply({
      userPrompt,
      items,
      attachedItems: targetGarment ? [targetGarment] : attachedItems,
      resolvedWeather,
      userGender: context.user?.gender,
      userName
    });
  }

  if (targetGarment) {
    return {
      message: `He diseñado una combinación alrededor de tu **${targetGarment.name}** para potenciar su estilo y equilibrar las proporciones:

- **Estructura del look**: ${layeredOutfit.map((i: any) => `**${i.name}**`).join(' + ')}.
- **Detalle de estilismo**: Jugamos con capas y contraste de tonos para que la pieza principal destaque de forma natural sin sobrecargar.

¿Te gusta esta combinación o te apetece probar con otro calzado o una prenda de abrigo diferente?`,
      recommended_outfit: {
        name: `Look con ${targetGarment.name}`,
        occasion: 'casual',
        item_ids: layeredOutfit.map((i: any) => i.id)
      },
      highlighted_item_ids: [targetGarment.id],
      follow_up_suggestions: [
        '¿Qué otro calzado puedo usar?',
        'Opciones para darle un toque más formal',
        '¿Cómo añadir una capa extra de abrigo?'
      ]
    };
  }

  // Default Balanced Multi-layer Stylist Outfit
  const todayKey = getMadridDayKey();
  const todayW = resolvedWeather?.days?.[todayKey];
  const weatherHint = todayW
    ? ` En ${resolvedWeather?.city || 'tu ciudad'} hoy hace ${todayW.tempMax ?? todayW.temp}°C (${todayW.label.toLowerCase()}), así que he equilibrado las capas pensando en eso.`
    : '';
  const userIsPremium = Boolean(context.user?.isPremium);
  const closingQuestion = userIsPremium
    ? '¿Este outfit es para hoy, para un día específico de la semana o buscas un look comodín para cualquier día?'
    : '¿Qué te parece este conjunto o prefieres probar con otro calzado o capa?';

  const followUpChips = userIsPremium
    ? [
        'Es para hoy según el tiempo',
        'Es para un día específico',
        'Un outfit versátil para cualquier día'
      ]
    : [
        'Probar con otro calzado',
        'Ver opción más formal',
        'Cambiar capa superior'
      ];

  return {
    message: `He armado un outfit completo y versátil combinando diferentes capas de tu armario:${weatherHint}

- **Propuesta del conjunto**: ${layeredOutfit.map((i: any) => `**${i.name}**`).join(' + ')}.
- **Armonía y equilibrio**: Combinamos una parte superior cómoda con un corte inferior favorecedor y calzado coordinado.

${closingQuestion}`,
    recommended_outfit: {
      name: `Propuesta de Estilo Kloe`,
      occasion: 'casual',
      item_ids: layeredOutfit.map((i: any) => i.id)
    },
    highlighted_item_ids: layeredOutfit.map((i: any) => i.id),
    follow_up_suggestions: followUpChips
  };
}
