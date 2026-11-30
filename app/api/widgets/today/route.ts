import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { getMadridDayKey } from '@/lib/closy/rateLimiter';
import {
  resolveWeatherByCityName,
  extractRequestCityHint,
} from '@/lib/weather/forecast';
import { resolveImageUrl } from '@/lib/imageUtils';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zitsnkacbmkeqnkjasbr.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 
                   process.env.SUPABASE_SERVICE_KEY || 
                   process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_VRuWVE-qd-9QdweTy8GxXA_0rRGx72L';

const adminClient = createAdminClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function makeAbsoluteUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `https://klozet.es${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Widget Feed Endpoint for Apple WidgetKit Extension (Square & Medium) and Web Preview.
 * Returns today's temperature, weather condition, location, and today's planned outfit.
 */
export async function GET(req: NextRequest) {
  try {
    let authUserId: string | null = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      authUserId = user?.id || null;
    } catch {}

    const todayMadrid = getMadridDayKey();
    const todayUTC = new Date().toISOString().split('T')[0];
    const requestedDate = req.nextUrl.searchParams.get('date')?.trim();
    const todayDate = requestedDate || todayMadrid;
    const candidateDates = Array.from(new Set([todayDate, todayMadrid, todayUTC]));

    const requestedCity = req.nextUrl.searchParams.get('city')?.trim();
    const cityToFetch = requestedCity || extractRequestCityHint(req.headers);

    const weatherPromise = resolveWeatherByCityName(cityToFetch).catch(() => null);

    let todayOutfit: any = null;

    // Resolve target user: authenticated user cookie, query param userId, or latest active entry
    let targetUserId = req.nextUrl.searchParams.get('userId')?.trim() || authUserId;

    // Query calendar_outfits with adminClient to bypass RLS
    let calendarQuery = adminClient
      .from('calendar_outfits')
      .select(`
        id,
        date,
        user_id,
        created_at,
        outfits (
          id,
          name,
          image_url,
          outfit_items (
            position_x,
            position_y,
            scale,
            rotation,
            layer_order,
            clothing_item:clothing_items (
              id,
              name,
              category,
              color,
              image_url
            )
          )
        )
      `)
      .in('date', candidateDates);

    if (targetUserId) {
      calendarQuery = calendarQuery.eq('user_id', targetUserId);
    }

    const { data: rows } = await calendarQuery
      .order('created_at', { ascending: false })
      .limit(1);

    let chosenRow = rows?.[0];

    // If no outfit found for candidate dates and we don't have a specific user, fallback to the latest scheduled look
    if (!chosenRow && !targetUserId) {
      const { data: latestRows } = await adminClient
        .from('calendar_outfits')
        .select(`
          id,
          date,
          user_id,
          created_at,
          outfits (
            id,
            name,
            image_url,
            outfit_items (
              position_x,
              position_y,
              scale,
              rotation,
              layer_order,
              clothing_item:clothing_items (
                id,
                name,
                category,
                color,
                image_url
              )
            )
          )
        `)
        .order('created_at', { ascending: false })
        .limit(1);

      if (latestRows && latestRows.length > 0) {
        chosenRow = latestRows[0];
      }
    }

    const first = chosenRow?.outfits as any;
    if (first) {
      const mappedItems = (first.outfit_items || [])
        .filter((oi: any) => oi.clothing_item)
        .map((oi: any) => ({
          ...oi.clothing_item,
          clothing_item: oi.clothing_item,
          image_url: makeAbsoluteUrl(resolveImageUrl(oi.clothing_item.image_url)),
          position_x: oi.position_x,
          position_y: oi.position_y,
          scale: oi.scale,
          rotation: oi.rotation,
          layer_order: oi.layer_order,
        }));

      const rawImageUrl = first.image_url || mappedItems[0]?.image_url || null;
      const bestImageUrl = rawImageUrl ? makeAbsoluteUrl(resolveImageUrl(rawImageUrl)) : null;

      todayOutfit = {
        id: first.id,
        name: first.name || 'Look del día',
        image_url: bestImageUrl,
        items: mappedItems,
        outfit_items: mappedItems,
      };
    }

    const weatherResult = await weatherPromise;
    const todayWeatherEntry =
      weatherResult?.days?.[todayDate] ||
      (weatherResult?.days ? Object.values(weatherResult.days)[0] : undefined);

    return NextResponse.json({
      isPremium: true,
      requiresPremium: false,
      locked: false,
      date: todayDate,
      city: weatherResult?.city || cityToFetch,
      temp: typeof todayWeatherEntry?.temp === 'number' ? todayWeatherEntry.temp : null,
      condition: todayWeatherEntry?.condition || 'sunny',
      weatherLabel: todayWeatherEntry?.label || 'Despejado',
      hasOutfit: Boolean(todayOutfit),
      outfit: todayOutfit,
      updatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[WidgetTodayAPI] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error al generar snapshot del widget' },
      { status: 500 }
    );
  }
}
