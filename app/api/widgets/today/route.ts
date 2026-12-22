import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { getMadridDayKey } from '@/lib/closy/rateLimiter';
import {
  fetchOpenMeteoWithCurrent,
  resolveWeatherByCityName,
  extractRequestCityHint,
  extractRequestGeoCoords,
} from '@/lib/weather/forecast';
import { resolveImageUrl } from '@/lib/imageUtils';
import { calculateStreakFromDates } from '@/lib/streak';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zitsnkacbmkeqnkjasbr.supabase.co';
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_VRuWVE-qd-9QdweTy8GxXA_0rRGx72L';

const adminClient = createAdminClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface WidgetTodayRecord {
  date: string;
  hasOutfit: boolean;
  outfitId?: string | null;
  outfitName?: string | null;
  outfitImageUrl?: string | null;
  outfitItems?: Array<{
    name?: string | null;
    category?: string | null;
    image_url?: string | null;
    position_x?: number | null;
    position_y?: number | null;
    scale?: number | null;
    rotation?: number | null;
    layer_order?: number | null;
  }> | null;
  city?: string | null;
  lat?: number | null;
  lon?: number | null;
  tempC?: number | null;
  condition?: string | null;
  streak?: number | null;
  streakActiveToday?: boolean | null;
  streakLost?: boolean | null;
  daysSinceLastOutfit?: number | null;
  updatedAt: string;
}

// Fast in-memory cache backed by persistent Supabase profiles.notification_preferences.widget_today
const widgetMemoryCache = new Map<string, WidgetTodayRecord>();

function makeAbsoluteUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string' || url.trim() === '') return null;
  const trimmed = url.trim();
  if (trimmed === '/placeholder.png' || trimmed === 'placeholder.png') return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;

  const cleanSupabaseUrl = supabaseUrl.replace(/\/+$/, '');
  if (
    trimmed.startsWith('clothing/') ||
    trimmed.startsWith('outfits/') ||
    trimmed.startsWith('posts/') ||
    trimmed.startsWith('avatars/') ||
    trimmed.startsWith('user_avatars/')
  ) {
    return `${cleanSupabaseUrl}/storage/v1/object/public/${trimmed}`;
  }
  return `https://klozet.es${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * POST endpoint to persist the latest today's widget snapshot from the authenticated app.
 * Saves to both in-memory cache AND profiles.notification_preferences.widget_today
 * so the iOS WidgetKit extension always reads the exact newest outfit for today even across serverless cold starts.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    let authClient: any = null;
    let authUserId: string | null = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        authClient = supabase;
        authUserId = user.id;
      }
    } catch {}

    const targetUserId = authUserId;
    if (!targetUserId) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const nowIso = new Date().toISOString();
    const incomingDate = body.date || getMadridDayKey();
    const hasOutfitProvided = typeof body.hasOutfit === 'boolean';

    // Persist in profiles.notification_preferences.widget_today using authenticated client (or admin client)
    const dbClient = authClient && authUserId === targetUserId ? authClient : adminClient;
    let existingPrefs: Record<string, any> = {};
    let existingWidget: Partial<WidgetTodayRecord> = widgetMemoryCache.get(targetUserId) || {};

    try {
      const { data: currentProfile } = await dbClient
        .from('profiles')
        .select('notification_preferences')
        .eq('id', targetUserId)
        .maybeSingle();

      if (
        currentProfile?.notification_preferences &&
        typeof currentProfile.notification_preferences === 'object'
      ) {
        existingPrefs = currentProfile.notification_preferences;
        if (existingPrefs.widget_today && typeof existingPrefs.widget_today === 'object') {
          existingWidget = existingPrefs.widget_today;
        }
      }
    } catch {}

    const sameDayExisting = existingWidget.date === incomingDate ? existingWidget : {};
    const effectiveHasOutfit = hasOutfitProvided
      ? Boolean(body.hasOutfit)
      : Boolean(sameDayExisting.hasOutfit);

    const record: WidgetTodayRecord = {
      date: incomingDate,
      hasOutfit: effectiveHasOutfit,
      outfitId: hasOutfitProvided
        ? body.hasOutfit
          ? body.outfitId || null
          : null
        : sameDayExisting.outfitId || null,
      outfitName: hasOutfitProvided
        ? body.hasOutfit
          ? body.outfitName || 'Look de hoy'
          : null
        : sameDayExisting.outfitName || null,
      outfitImageUrl: hasOutfitProvided
        ? body.hasOutfit
          ? makeAbsoluteUrl(body.outfitImageUrl)
          : null
        : sameDayExisting.outfitImageUrl || null,
      outfitItems: hasOutfitProvided
        ? body.hasOutfit && Array.isArray(body.outfitItems)
          ? body.outfitItems
              .slice(0, 8)
              .map((it: any) => ({
                name: it?.name || null,
                category: it?.category || null,
                image_url: makeAbsoluteUrl(it?.image_url || it?.imageUrl),
                position_x: typeof it?.position_x === 'number' ? it.position_x : null,
                position_y: typeof it?.position_y === 'number' ? it.position_y : null,
                scale: typeof it?.scale === 'number' ? it.scale : null,
                rotation: typeof it?.rotation === 'number' ? it.rotation : null,
                layer_order: typeof it?.layer_order === 'number' ? it.layer_order : null,
              }))
              .filter((it: any) => Boolean(it.image_url))
          : null
        : sameDayExisting.outfitItems || null,
      city: body.city || sameDayExisting.city || existingWidget.city || null,
      lat:
        typeof body.lat === 'number' && Number.isFinite(body.lat)
          ? body.lat
          : typeof existingWidget.lat === 'number' && Number.isFinite(existingWidget.lat)
            ? existingWidget.lat
            : null,
      lon:
        typeof body.lon === 'number' && Number.isFinite(body.lon)
          ? body.lon
          : typeof existingWidget.lon === 'number' && Number.isFinite(existingWidget.lon)
            ? existingWidget.lon
            : null,
      tempC:
        typeof body.tempC === 'number'
          ? body.tempC
          : typeof sameDayExisting.tempC === 'number'
            ? sameDayExisting.tempC
            : null,
      condition: body.condition || sameDayExisting.condition || null,
      streak:
        typeof body.streak === 'number' && Number.isFinite(body.streak)
          ? Math.max(0, Math.floor(body.streak))
          : typeof sameDayExisting.streak === 'number'
            ? sameDayExisting.streak
            : typeof existingWidget.streak === 'number'
              ? existingWidget.streak
              : null,
      streakActiveToday:
        typeof body.streakActiveToday === 'boolean'
          ? body.streakActiveToday
          : hasOutfitProvided
            ? Boolean(body.hasOutfit)
            : typeof sameDayExisting.streakActiveToday === 'boolean'
              ? sameDayExisting.streakActiveToday
              : null,
      streakLost:
        typeof body.streakLost === 'boolean'
          ? body.streakLost
          : hasOutfitProvided && body.hasOutfit
            ? false
            : typeof sameDayExisting.streakLost === 'boolean'
              ? sameDayExisting.streakLost
              : null,
      daysSinceLastOutfit:
        typeof body.daysSinceLastOutfit === 'number' && Number.isFinite(body.daysSinceLastOutfit)
          ? Math.max(0, Math.floor(body.daysSinceLastOutfit))
          : hasOutfitProvided && body.hasOutfit
            ? 0
            : typeof sameDayExisting.daysSinceLastOutfit === 'number'
              ? sameDayExisting.daysSinceLastOutfit
              : typeof existingWidget.daysSinceLastOutfit === 'number'
                ? existingWidget.daysSinceLastOutfit
                : null,
      updatedAt: nowIso,
    };

    widgetMemoryCache.set(targetUserId, record);

    try {
      await dbClient
        .from('profiles')
        .update({
          notification_preferences: {
            ...existingPrefs,
            widget_today: record,
          },
          updated_at: nowIso,
        })
        .eq('id', targetUserId);
    } catch (persistErr) {
      console.warn('[WidgetTodayAPI] Could not persist widget_today in profile:', persistErr);
    }

    return NextResponse.json({ success: true, record });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 400 });
  }
}

async function resolveOutfitDetailsById(outfitId: string): Promise<{
  name: string;
  image_url: string | null;
  items: Array<{
    id?: string;
    name?: string;
    category?: string;
    image_url: string;
    position_x: number | null;
    position_y: number | null;
    scale: number | null;
    rotation: number | null;
    layer_order: number | null;
  }>;
} | null> {
  try {
    const { data: outfit } = await adminClient
      .from('outfits')
      .select(`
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
      `)
      .eq('id', outfitId)
      .maybeSingle();

    if (!outfit) return null;

    const mappedItems = ((outfit as any).outfit_items || [])
      .filter((oi: any) => oi?.clothing_item?.image_url)
      .map((oi: any) => ({
        id: oi.clothing_item.id,
        name: oi.clothing_item.name || '',
        category: oi.clothing_item.category || '',
        image_url: makeAbsoluteUrl(resolveImageUrl(oi.clothing_item.image_url)) || '',
        position_x: typeof oi.position_x === 'number' ? oi.position_x : null,
        position_y: typeof oi.position_y === 'number' ? oi.position_y : null,
        scale: typeof oi.scale === 'number' ? oi.scale : null,
        rotation: typeof oi.rotation === 'number' ? oi.rotation : null,
        layer_order: typeof oi.layer_order === 'number' ? oi.layer_order : null,
      }))
      .filter((m: any) => Boolean(m.image_url));

    const rawImg =
      (outfit as any).image_url || mappedItems[0]?.image_url || null;

    return {
      name: (outfit as any).name || 'Look de hoy',
      image_url: makeAbsoluteUrl(resolveImageUrl(rawImg)),
      items: mappedItems,
    };
  } catch {
    return null;
  }
}

/**
 * Widget Feed Endpoint for Apple WidgetKit Extension (Square & Medium) and Web Preview.
 * Returns today's temperature, weather condition, location, and today's newest planned outfit.
 */
export async function GET(req: NextRequest) {
  try {
    let authUserId: string | null = null;
    let authClient: any = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        authUserId = user.id;
        authClient = supabase;
      }
    } catch {}

    const todayMadrid = getMadridDayKey();
    const todayUTC = new Date().toISOString().split('T')[0];
    const requestedDate = req.nextUrl.searchParams.get('date')?.trim();
    const todayDate = requestedDate || todayMadrid;
    const candidateDates = Array.from(new Set([todayDate, todayMadrid, todayUTC]));

    const requestedCity = req.nextUrl.searchParams.get('city')?.trim();
    const requestedLatRaw = req.nextUrl.searchParams.get('lat');
    const requestedLonRaw = req.nextUrl.searchParams.get('lon');
    const requestedLat = requestedLatRaw !== null ? Number(requestedLatRaw) : NaN;
    const requestedLon = requestedLonRaw !== null ? Number(requestedLonRaw) : NaN;

    let todayOutfit: {
      id?: string;
      name: string;
      image_url: string | null;
      items?: any[];
      outfit_items?: any[];
    } | null = null;

    const targetUserId = req.nextUrl.searchParams.get('userId')?.trim() || authUserId;
    let resolvedUserIdForStreak: string | null = targetUserId;
    let savedLocationRecord: Partial<WidgetTodayRecord> | null = null;

    // Always read saved widget_today fresh from Supabase (never rely on stale per-lambda memory cache)
    if (targetUserId) {
      try {
        const { data: prof } = await adminClient
          .from('profiles')
          .select('notification_preferences')
          .eq('id', targetUserId)
          .maybeSingle();
        const wt = (prof as any)?.notification_preferences?.widget_today as WidgetTodayRecord | undefined;
        if (wt) {
          savedLocationRecord = wt;
          widgetMemoryCache.set(targetUserId, wt);
        }
      } catch {}
      if (!savedLocationRecord) {
        const mem = widgetMemoryCache.get(targetUserId);
        if (mem) savedLocationRecord = mem;
      }
    }

    // 1. Query calendar_outfits directly (newest assignment first)
    const dbClient = authClient && targetUserId === authUserId ? authClient : adminClient;
    try {
      let calendarQuery = dbClient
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

      const first = rows?.[0]?.outfits as any;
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

        const rawImageUrl =
          first.image_url || mappedItems.find((m: any) => m.image_url)?.image_url || null;

        todayOutfit = {
          id: first.id,
          name: first.name || 'Look de hoy',
          image_url: makeAbsoluteUrl(resolveImageUrl(rawImageUrl)),
          items: mappedItems,
          outfit_items: mappedItems,
        };
      }
    } catch (calErr) {
      console.warn('[WidgetTodayAPI] calendar_outfits query notice:', calErr);
    }

    // 2. Persistent profile snapshot fallback (works even without SUPABASE_SERVICE_ROLE_KEY or App Group)
    if (!todayOutfit) {
      let matchedRecord: WidgetTodayRecord | null = null;

      if (targetUserId) {
        if (savedLocationRecord && savedLocationRecord.date && candidateDates.includes(savedLocationRecord.date)) {
          matchedRecord = savedLocationRecord as WidgetTodayRecord;
        }
      }

      if (matchedRecord && matchedRecord.hasOutfit) {
        let imgUrl = makeAbsoluteUrl(matchedRecord.outfitImageUrl);
        let name = matchedRecord.outfitName || 'Look de hoy';
        let items: any[] = Array.isArray(matchedRecord.outfitItems)
          ? matchedRecord.outfitItems.filter((it) => Boolean(it?.image_url))
          : [];

        if (matchedRecord.outfitId && items.length === 0) {
          const enriched = await resolveOutfitDetailsById(matchedRecord.outfitId);
          if (enriched) {
            name = enriched.name || name;
            items = enriched.items;
            if (!imgUrl && enriched.image_url) {
              imgUrl = enriched.image_url;
            }
          }
        }

        todayOutfit = {
          id: matchedRecord.outfitId || undefined,
          name,
          image_url: imgUrl || items[0]?.image_url || null,
          items,
          outfit_items: items,
        };
      }
    }

    // 3. Resolve LIVE current weather (always fresh from Open-Meteo current=temperature_2m,weather_code,is_day)
    const ipCoords = extractRequestGeoCoords(req.headers);
    const hasReqCoords = Number.isFinite(requestedLat) && Number.isFinite(requestedLon);
    const hasSavedCoords =
      typeof savedLocationRecord?.lat === 'number' &&
      Number.isFinite(savedLocationRecord.lat) &&
      typeof savedLocationRecord?.lon === 'number' &&
      Number.isFinite(savedLocationRecord.lon);

    const cityLabel =
      requestedCity ||
      savedLocationRecord?.city ||
      extractRequestCityHint(req.headers);

    let liveTemp: number | null = null;
    let liveCondition: string = 'sunny';
    let liveLabel: string = 'Despejado';
    let liveIsDay = true;
    let resolvedCityName = cityLabel;

    try {
      if (hasReqCoords) {
        const res = await fetchOpenMeteoWithCurrent(requestedLat, requestedLon, { live: true });
        if (res?.current) {
          liveTemp = res.current.temp;
          liveCondition = res.current.condition;
          liveLabel = res.current.label;
          liveIsDay = res.current.isDay;
        }
      } else if (hasSavedCoords) {
        const res = await fetchOpenMeteoWithCurrent(
          savedLocationRecord!.lat!,
          savedLocationRecord!.lon!,
          { live: true }
        );
        if (res?.current) {
          liveTemp = res.current.temp;
          liveCondition = res.current.condition;
          liveLabel = res.current.label;
          liveIsDay = res.current.isDay;
        }
      } else if (requestedCity || savedLocationRecord?.city) {
        const res = await resolveWeatherByCityName(requestedCity || savedLocationRecord!.city!, {
          live: true,
        });
        if (res) {
          resolvedCityName = res.city || resolvedCityName;
          const fallbackEntry = res.days?.[todayDate] || Object.values(res.days || {})[0];
          liveTemp = res.current ? res.current.temp : typeof fallbackEntry?.temp === 'number' ? fallbackEntry.temp : null;
          liveCondition = res.current?.condition || fallbackEntry?.condition || 'sunny';
          liveLabel = res.current?.label || fallbackEntry?.label || 'Despejado';
          liveIsDay = res.current?.isDay ?? true;
        }
      } else if (ipCoords) {
        const res = await fetchOpenMeteoWithCurrent(ipCoords.lat, ipCoords.lon, { live: true });
        if (res?.current) {
          liveTemp = res.current.temp;
          liveCondition = res.current.condition;
          liveLabel = res.current.label;
          liveIsDay = res.current.isDay;
        }
      } else {
        const res = await resolveWeatherByCityName(cityLabel, { live: true });
        if (res) {
          resolvedCityName = res.city || resolvedCityName;
          const fallbackEntry = res.days?.[todayDate] || Object.values(res.days || {})[0];
          liveTemp = res.current ? res.current.temp : typeof fallbackEntry?.temp === 'number' ? fallbackEntry.temp : null;
          liveCondition = res.current?.condition || fallbackEntry?.condition || 'sunny';
          liveLabel = res.current?.label || fallbackEntry?.label || 'Despejado';
          liveIsDay = res.current?.isDay ?? true;
        }
      }
    } catch (weatherErr) {
      console.warn('[WidgetTodayAPI] Live weather fetch fallback:', weatherErr);
    }

    // 3b. Compute real calendar streak (including 1-day gap recovery dates) for the widget flame
    let streakCount = 0;
    let streakActiveToday = Boolean(todayOutfit);
    let streakLost = false;
    let daysSinceLastOutfit = todayOutfit ? 0 : 0;
    let activeTripOverride: { destination: string; lat?: number; lon?: number } | null = null;
    try {
      const streakUserId = resolvedUserIdForStreak || targetUserId;
      if (streakUserId) {
        const [{ data: streakRows }, { data: streakProf }] = await Promise.all([
          dbClient
            .from('calendar_outfits')
            .select('date')
            .eq('user_id', streakUserId)
            .order('date', { ascending: false })
            .limit(365),
          dbClient
            .from('profiles')
            .select('notification_preferences')
            .eq('id', streakUserId)
            .maybeSingle(),
        ]);

        const rawDates: string[] = Array.isArray(streakRows)
          ? streakRows.map((r: any) => r?.date).filter(Boolean)
          : [];
        if (todayOutfit && !rawDates.includes(todayDate)) {
          rawDates.push(todayDate);
        }
        const prefsObj =
          (streakProf as any)?.notification_preferences &&
          typeof (streakProf as any).notification_preferences === 'object'
            ? (streakProf as any).notification_preferences
            : {};

        // Check if today falls inside a planned trip to override widget weather/location
        const userTrips = Array.isArray(prefsObj.user_trips) ? prefsObj.user_trips : [];
        const matchedTrip = userTrips.find(
          (t: any) =>
            t &&
            typeof t.startDate === 'string' &&
            typeof t.endDate === 'string' &&
            todayDate >= t.startDate &&
            todayDate <= t.endDate &&
            typeof t.destination === 'string' &&
            t.destination.trim().length > 0
        );
        if (matchedTrip) {
          activeTripOverride = {
            destination: matchedTrip.destination.trim(),
            lat: typeof matchedTrip.lat === 'number' ? matchedTrip.lat : undefined,
            lon: typeof matchedTrip.lon === 'number' ? matchedTrip.lon : undefined,
          };
        }

        const recoveredDates: string[] = Array.isArray(prefsObj.streak_recovered_dates)
          ? prefsObj.streak_recovered_dates
          : [];

        const computed = calculateStreakFromDates(rawDates, todayDate, recoveredDates);
        if (rawDates.length > 0) {
          streakCount = computed.streak;
          streakActiveToday = computed.activeToday;
          streakLost =
            !todayOutfit &&
            !computed.activeToday &&
            (computed.canRecover || computed.streak === 0);

          if (!todayOutfit) {
            const pastDates = rawDates.filter((d) => d <= todayDate).sort();
            const latestPast = pastDates[pastDates.length - 1];
            if (latestPast) {
              const diffMs =
                new Date(`${todayDate}T00:00:00Z`).getTime() -
                new Date(`${latestPast}T00:00:00Z`).getTime();
              daysSinceLastOutfit = Math.max(0, Math.round(diffMs / 86400000));
            }
          }
        } else if (savedLocationRecord) {
          // When RLS returns 0 rows from calendar_outfits for anonymous WidgetKit requests,
          // honor the authenticated snapshot persisted in profiles.notification_preferences.widget_today
          streakCount =
            typeof savedLocationRecord.streak === 'number'
              ? savedLocationRecord.streak
              : todayOutfit
                ? 1
                : 0;
          streakActiveToday = Boolean(todayOutfit) || Boolean(savedLocationRecord.streakActiveToday);
          streakLost = !todayOutfit && Boolean(savedLocationRecord.streakLost);
          daysSinceLastOutfit = todayOutfit
            ? 0
            : typeof savedLocationRecord.daysSinceLastOutfit === 'number'
              ? savedLocationRecord.daysSinceLastOutfit
              : 0;
        }
      } else if (typeof savedLocationRecord?.streak === 'number') {
        streakCount = savedLocationRecord.streak;
        streakActiveToday = Boolean(todayOutfit) || Boolean(savedLocationRecord.streakActiveToday);
        streakLost = !todayOutfit && Boolean(savedLocationRecord.streakLost);
        daysSinceLastOutfit = todayOutfit ? 0 : (savedLocationRecord.daysSinceLastOutfit ?? 0);
      }
      // Fallback if DB query was blocked by RLS without service key: honor synced profile streak
      if (streakCount === 0 && typeof savedLocationRecord?.streak === 'number' && savedLocationRecord.streak > 0) {
        streakCount = savedLocationRecord.streak;
        if (todayOutfit) streakActiveToday = true;
      } else if (streakCount === 0 && todayOutfit) {
        streakCount = 1;
        streakActiveToday = true;
      }
    } catch (streakErr) {
      console.warn('[WidgetTodayAPI] Streak calc notice:', streakErr);
      if (typeof savedLocationRecord?.streak === 'number') {
        streakCount = savedLocationRecord.streak;
      } else if (todayOutfit) {
        streakCount = 1;
      }
    }

    // If user is currently on a planned trip, override city & live weather to trip destination
    if (activeTripOverride) {
      try {
        resolvedCityName = activeTripOverride.destination;
        if (
          typeof activeTripOverride.lat === 'number' &&
          typeof activeTripOverride.lon === 'number'
        ) {
          const tripRes = await fetchOpenMeteoWithCurrent(
            activeTripOverride.lat,
            activeTripOverride.lon,
            { live: true }
          );
          if (tripRes?.current) {
            liveTemp = tripRes.current.temp;
            liveCondition = tripRes.current.condition;
            liveLabel = tripRes.current.label;
            liveIsDay = tripRes.current.isDay;
          }
        } else {
          const tripRes = await resolveWeatherByCityName(activeTripOverride.destination, {
            live: true,
          });
          if (tripRes) {
            resolvedCityName = tripRes.city || activeTripOverride.destination;
            const fallbackEntry = tripRes.days?.[todayDate] || Object.values(tripRes.days || {})[0];
            liveTemp = tripRes.current
              ? tripRes.current.temp
              : typeof fallbackEntry?.temp === 'number'
                ? fallbackEntry.temp
                : liveTemp;
            liveCondition = tripRes.current?.condition || fallbackEntry?.condition || liveCondition;
            liveLabel = tripRes.current?.label || fallbackEntry?.label || liveLabel;
            liveIsDay = tripRes.current?.isDay ?? liveIsDay;
          }
        }
      } catch {}
    }

    return NextResponse.json(
      {
        isPremium: true,
        requiresPremium: false,
        locked: false,
        date: todayDate,
        city: resolvedCityName,
        temp: liveTemp,
        condition: liveCondition,
        isDay: liveIsDay,
        weatherLabel: liveLabel,
        hasOutfit: Boolean(todayOutfit),
        outfit: todayOutfit,
        streak: streakCount,
        streakActiveToday,
        streakLost,
        daysSinceLastOutfit,
        updatedAt: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  } catch (err: any) {
    console.error('[WidgetTodayAPI] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error al generar snapshot del widget' },
      { status: 500 }
    );
  }
}
