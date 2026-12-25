import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getGeminiApiKey } from '@/lib/ai/geminiClient';
import { checkIpRateLimit } from '@/lib/closy/rateLimiter';
import { resolveWeatherByCityName } from '@/lib/weather/forecast';

export const maxDuration = 60;

interface PlannedDayOutfit {
  date: string;
  name: string;
  itemIds: string[];
}

function defaultLayoutForCategory(category: string, index: number) {
  const cat = (category || '').toLowerCase();
  if (cat.includes('accessory') || cat.includes('hat') || cat.includes('bag')) {
    return { x: 74, y: 26, scale: 0.72, layer: 5 };
  }
  if (cat.includes('outerwear') || cat.includes('jacket')) {
    return { x: 30, y: 30, scale: 1.0, layer: 4 };
  }
  if (cat.includes('top') || cat.includes('shirt') || cat.includes('sweater') || cat.includes('hoodie')) {
    return { x: 50, y: 27, scale: 1.02, layer: 3 };
  }
  if (cat.includes('dress')) {
    return { x: 50, y: 46, scale: 1.15, layer: 3 };
  }
  if (cat.includes('bottom') || cat.includes('short') || cat.includes('skirt')) {
    return { x: 50, y: 59, scale: 1.05, layer: 2 };
  }
  if (cat.includes('shoe')) {
    return { x: 50, y: 84, scale: 0.88, layer: 1 };
  }
  return { x: 50, y: 35 + index * 14, scale: 0.95, layer: index + 1 };
}

export async function POST(req: NextRequest) {
  try {
    const forwarded = req.headers.get('x-forwarded-for');
    const clientIp = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';
    if (!checkIpRateLimit(clientIp)) {
      return NextResponse.json({ error: 'Demasiadas peticiones. Espera un momento.' }, { status: 429 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const destination = typeof body.destination === 'string' ? body.destination.trim() : '';
    const dates: string[] = Array.isArray(body.dates)
      ? body.dates.filter((d: any) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 14)
      : [];
    const reusePieces = Boolean(body.reusePieces);
    const weatherSummary = typeof body.weatherSummary === 'string' ? body.weatherSummary : '';
    const rawLang = String(body?.language || req.cookies.get('klozet_language')?.value || 'es')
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

    if (!destination || dates.length === 0) {
      return NextResponse.json({ error: 'Falta destino o fechas del viaje.' }, { status: 400 });
    }

    const { data: wardrobe, error: wardrobeErr } = await supabase
      .from('clothing_items')
      .select('id, name, category, color, season, image_url')
      .eq('user_id', user.id)
      .limit(120);

    if (wardrobeErr || !wardrobe || wardrobe.length < 2) {
      return NextResponse.json(
        { error: 'Necesitas al menos 2 prendas en tu armario para que Kloe cree los outfits del viaje.' },
        { status: 400 }
      );
    }

    const validIds = new Set(wardrobe.map((w: any) => w.id));
    const catalogStr = wardrobe
      .map((w: any) => `- id:"${w.id}" | ${w.category} | ${w.name || 'Prenda'} | ${w.color || ''} | ${w.season || ''}`)
      .join('\n');

    // 1. ALWAYS fetch real destination forecast FIRST so outfits strictly match destination temperature & weather
    const dayWeatherMap: Record<string, { temp: number; condition: string }> = {};
    let resolvedWeatherLines: string[] = [];
    try {
      const forecast = await resolveWeatherByCityName(destination);
      if (forecast?.days) {
        for (const d of dates) {
          const entry = forecast.days[d];
          if (entry && typeof entry.temp === 'number') {
            dayWeatherMap[d] = { temp: entry.temp, condition: entry.condition || 'cloudy' };
            resolvedWeatherLines.push(`${d}: ${entry.temp}°C (${entry.condition})`);
          }
        }
        // If trip dates are beyond 16-day forecast window, use average known temp of destination as seasonal reference
        if (resolvedWeatherLines.length === 0) {
          const vals = Object.values(forecast.days).filter((v: any) => typeof v?.temp === 'number');
          if (vals.length > 0) {
            const avgTemp = Math.round(vals.reduce((acc: number, v: any) => acc + v.temp, 0) / vals.length);
            resolvedWeatherLines.push(`Temperatura típica actual en ${destination}: ~${avgTemp}°C`);
            for (const d of dates) {
              dayWeatherMap[d] = { temp: avgTemp, condition: 'cloudy' };
            }
          }
        }
      }
    } catch (wErr) {
      console.warn('[PlanTrip] Could not fetch destination forecast:', wErr);
    }

    const effectiveWeatherSummary =
      resolvedWeatherLines.length > 0
        ? resolvedWeatherLines.join(' | ')
        : weatherSummary;

    const minTripTemp = Object.values(dayWeatherMap).reduce(
      (min, w) => Math.min(min, w.temp),
      Infinity
    );
    const hasColdDays = Number.isFinite(minTripTemp) && minTripTemp <= 15;

    const apiKey = getGeminiApiKey();
    let plannedDays: PlannedDayOutfit[] = [];

    if (apiKey) {
      const prompt = `Eres Kloe, estilista personal de Klozet. Crea 1 outfit 100% COMPLETO, COHERENTE CON EL CLIMA y ponible para CADA día de un viaje a "${destination}".
Fechas del viaje: ${dates.join(', ')}.
CLIMA REAL DEL DESTINO (PRIORIDAD #1 PARA HACER LA MALETA): ${effectiveWeatherSummary || 'Templado'}.
Regla de maleta: ${
        reusePieces
          ? 'SÍ REUTILIZAR PRENDAS (maleta cápsula inteligente): reutiliza SIEMPRE el calzado (1-2 pares máximo) y capas clave (abrigos/chaquetas/pantalones) cambiando las partes de arriba para una maleta ligera.'
          : 'REUTILIZA SOBRE TODO EL CALZADO (1-2 pares) y abrigos/chaquetas para que la maleta sea práctica, variando las demás prendas siempre que el armario tenga suficientes piezas.'
      }

Armario real del usuario (USA ÚNICAMENTE ESTOS IDs EXACTOS):
${catalogStr}

REGLAS INVIOLABLES DE CLIMA Y OUTFIT COMPLETO:
- PRIORIDAD #1 TEMPERATURA:
  * Si un día hace <= 14°C (FRÍO, ej. 5–12°C): OBLIGATORIO incluir capa de abrigo (sudadera/hoodie/jersey/sweater Y/O abrigo/chaqueta/outerwear/jacket si existen en el armario) ADEMÁS de camiseta/base + pantalón largo + calzado cerrado. PROHIBIDO mandar solo camiseta y pantalón con frío.
  * Si un día hace 15–20°C (FRESCO): incluye prenda base + sobrecamisa/chaqueta/sudadera ligera si hay en el armario.
  * Si hay lluvia ("rain"/"storm"): prioriza calzado cerrado y chaqueta/abrigo.
- Cada outfit DEBE incluir: parte superior base (camiseta/camisa/top/body/jersey/sudadera) + parte inferior (pantalón/vaqueros/shorts/falda) + calzado, O BIEN vestido/mono + calzado.
- PROHIBIDO poner un abrigo/chaqueta ("jacket"/"outerwear") SIN una prenda superior base debajo (camiseta/top/body/camisa/jersey).
- Para mujer se puede usar falda o pantalón + top/body + capa superior según temperatura + calzado, o vestido + abrigo/chaqueta + calzado.
- Pon nombres cortos y naturales OBLIGATORIAMENTE en ${targetLanguageName} (idioma activo: "${activeLang}").
- Devuelve SOLO un JSON válido con esta estructura exacta:
{
  "days": [
    { "date": "YYYY-MM-DD", "name": "Nombre del look", "itemIds": ["id1", "id2", "id3", "id4"] }
  ]
}`;

      const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
      for (const model of models) {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 20000);
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              signal: controller.signal,
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  response_mime_type: 'application/json',
                  temperature: 0.35,
                  max_output_tokens: 2048,
                },
              }),
            }
          );
          clearTimeout(timeout);
          if (res.ok) {
            const data = await res.json();
            const text = (data?.candidates?.[0]?.content?.parts || [])
              .filter((p: any) => typeof p?.text === 'string' && !p?.thought)
              .map((p: any) => p.text)
              .join('')
              .trim();
            if (text) {
              const cleaned = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '');
              const parsed = JSON.parse(cleaned);
              if (Array.isArray(parsed?.days) && parsed.days.length > 0) {
                plannedDays = parsed.days
                  .map((d: any) => ({
                    date: String(d.date || ''),
                    name: String(d.name || `Look ${destination}`).trim(),
                    itemIds: Array.isArray(d.itemIds)
                      ? d.itemIds.filter((id: any) => typeof id === 'string' && validIds.has(id))
                      : [],
                  }))
                  .filter((d: PlannedDayOutfit) => dates.includes(d.date) && d.itemIds.length > 0);
                if (plannedDays.length > 0) break;
              }
            }
          }
        } catch (err) {
          console.warn(`[PlanTrip] Model ${model} notice:`, err);
        }
      }
    }

    // Deterministic fallback & cold-weather layering guard
    const byId = new Map(wardrobe.map((w: any) => [w.id, w]));
    const isWarmLayer = (w: any) => {
      const txt = `${w?.category || ''} ${w?.name || ''}`.toLowerCase();
      return (
        ['outerwear', 'jacket', 'sweater', 'hoodie'].includes((w?.category || '').toLowerCase()) ||
        /sudadera|hoodie|jersey|sweater|abrigo|chaqueta|cazadora|coat|jacket|parka|plumifero|trench|cardigan|blazer/.test(txt)
      );
    };
    const warmLayers = wardrobe.filter(isWarmLayer);
    const tops = wardrobe.filter((w: any) => ['top', 'shirt', 'sweater', 'hoodie'].includes(w.category));
    const bottoms = wardrobe.filter((w: any) => ['bottom', 'shorts', 'skirt'].includes(w.category));
    const longBottoms = wardrobe.filter((w: any) => w.category === 'bottom');
    const shoes = wardrobe.filter((w: any) => w.category === 'shoes');

    // Enforce warm layer on any cold day (<= 14°C) even if AI forgot one
    if (warmLayers.length > 0) {
      for (let i = 0; i < plannedDays.length; i++) {
        const dp = plannedDays[i];
        const dayTemp = dayWeatherMap[dp.date]?.temp;
        const isColdDay = typeof dayTemp === 'number' ? dayTemp <= 14 : hasColdDays;
        if (isColdDay) {
          const alreadyHasWarm = dp.itemIds.some((id) => isWarmLayer(byId.get(id)));
          if (!alreadyHasWarm) {
            const warmPick = warmLayers[(reusePieces ? 0 : i) % warmLayers.length];
            if (warmPick && !dp.itemIds.includes(warmPick.id)) {
              dp.itemIds.push(warmPick.id);
            }
          }
        }
      }
    }

    for (let idx = 0; idx < dates.length; idx++) {
      const dateStr = dates[idx];
      if (!plannedDays.some((p) => p.date === dateStr)) {
        const picked: string[] = [];
        const dayTemp = dayWeatherMap[dateStr]?.temp;
        const isColdDay = typeof dayTemp === 'number' ? dayTemp <= 14 : hasColdDays;
        if (tops.length > 0) picked.push(tops[idx % tops.length].id);
        if (isColdDay && warmLayers.length > 0) {
          const warmPick = warmLayers[(reusePieces ? 0 : idx) % warmLayers.length];
          if (warmPick && !picked.includes(warmPick.id)) picked.push(warmPick.id);
        }
        const preferredBottoms = isColdDay && longBottoms.length > 0 ? longBottoms : bottoms;
        if (preferredBottoms.length > 0) picked.push(preferredBottoms[(reusePieces ? 0 : idx) % preferredBottoms.length].id);
        if (shoes.length > 0) picked.push(shoes[(reusePieces ? 0 : idx) % shoes.length].id);
        if (picked.length < 2) {
          for (const w of wardrobe) {
            if (!picked.includes(w.id)) picked.push(w.id);
            if (picked.length >= 2) break;
          }
        }
        const fallbackDayName =
          activeLang === 'en'
            ? `Day ${idx + 1} in ${destination}`
            : activeLang === 'fr'
              ? `Jour ${idx + 1} à ${destination}`
              : activeLang === 'de'
                ? `Tag ${idx + 1} in ${destination}`
                : activeLang === 'it'
                  ? `Giorno ${idx + 1} a ${destination}`
                  : activeLang === 'pt'
                    ? `Dia ${idx + 1} em ${destination}`
                    : `Día ${idx + 1} en ${destination}`;
        plannedDays.push({
          date: dateStr,
          name: fallbackDayName,
          itemIds: picked,
        });
      }
    }

    let createdCount = 0;
    for (const dayPlan of plannedDays) {
      const firstItem = byId.get(dayPlan.itemIds[0]);
      const { data: createdOutfit, error: outfitErr } = await (supabase as any)
        .from('outfits')
        .insert({
          user_id: user.id,
          name: dayPlan.name,
          occasion: 'travel',
          season: 'all-season',
          image_url: firstItem?.image_url || null,
          is_public: false,
        })
        .select('id')
        .single();

      if (outfitErr || !createdOutfit?.id) continue;

      const outfitItemsPayload = dayPlan.itemIds.map((itemId, idx) => {
        const item = byId.get(itemId);
        const layout = defaultLayoutForCategory(item?.category || '', idx);
        return {
          outfit_id: createdOutfit.id,
          clothing_item_id: itemId,
          position_x: layout.x,
          position_y: layout.y,
          scale: layout.scale,
          rotation: 0,
          layer_order: layout.layer,
        };
      });

      await (supabase as any).from('outfit_items').insert(outfitItemsPayload);
      await (supabase as any).from('calendar_outfits').insert({
        user_id: user.id,
        outfit_id: createdOutfit.id,
        date: dayPlan.date,
      });
      createdCount++;
    }

    return NextResponse.json({
      success: true,
      createdCount,
      reusePieces,
    });
  } catch (err: any) {
    console.error('[PlanTrip] Unexpected error:', err);
    return NextResponse.json(
      { error: err?.message || 'No se pudieron crear los outfits del viaje.' },
      { status: 500 }
    );
  }
}
