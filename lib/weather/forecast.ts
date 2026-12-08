export type WeatherCondition = 'sunny' | 'cloudy' | 'rain' | 'snow';
export type LiveWeatherCondition =
  | 'sunny'
  | 'clear_night'
  | 'partly_cloudy'
  | 'cloudy'
  | 'rain'
  | 'storm'
  | 'snow';

export interface DailyWeatherEntry {
  temp: number;
  tempMax: number;
  tempMin: number;
  condition: WeatherCondition;
  label: string;
}

export interface CurrentWeatherEntry {
  temp: number;
  condition: LiveWeatherCondition;
  label: string;
  isDay: boolean;
  weatherCode?: number;
}

export interface CityWeatherResult {
  city: string;
  country: string;
  latitude?: number;
  longitude?: number;
  current?: CurrentWeatherEntry;
  days: Record<string, DailyWeatherEntry>;
}

function mapWmoToCondition(code: number): { condition: WeatherCondition; label: string } {
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { condition: 'snow', label: 'Nieve' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) {
    return { condition: 'rain', label: 'Lluvia' };
  }
  if ([2, 3, 45, 48].includes(code)) {
    return { condition: 'cloudy', label: 'Nublado' };
  }
  return { condition: 'sunny', label: 'Soleado' };
}

export function mapWmoToLiveCondition(
  code: number,
  isDay: boolean
): { condition: LiveWeatherCondition; label: string } {
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { condition: 'snow', label: 'Nieve' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'storm', label: 'Tormenta' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', label: 'Lluvia' };
  }
  if ([3, 45, 48].includes(code)) {
    return { condition: 'cloudy', label: 'Nublado' };
  }
  if (code === 1 || code === 2) {
    return { condition: 'partly_cloudy', label: 'Parcialmente nublado' };
  }
  return isDay
    ? { condition: 'sunny', label: 'Despejado' }
    : { condition: 'clear_night', label: 'Despejado' };
}

function mapWttrDescToCondition(desc: string): { condition: WeatherCondition; label: string } {
  const lower = desc.toLowerCase();
  if (/(snow|sleet|blizzard|ice|nieve|aguanieve)/.test(lower)) {
    return { condition: 'snow', label: 'Nieve' };
  }
  if (/(rain|drizzle|shower|thunder|storm|lluvia|llovizna|chubasco|tormenta)/.test(lower)) {
    return { condition: 'rain', label: 'Lluvia' };
  }
  if (/(cloud|overcast|mist|fog|nub|niebla|bruma)/.test(lower)) {
    return { condition: 'cloudy', label: 'Nublado' };
  }
  return { condition: 'sunny', label: 'Soleado' };
}

export async function fetchOpenMeteoWithCurrent(
  latitude: number,
  longitude: number,
  options?: { live?: boolean }
): Promise<{ days: Record<string, DailyWeatherEntry>; current?: CurrentWeatherEntry } | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&past_days=2&forecast_days=16`;
  const fetchInit: RequestInit & { next?: { revalidate?: number } } = options?.live
    ? { cache: 'no-store' }
    : { next: { revalidate: 600 } };

  const forecastRes = await fetch(url, fetchInit);
  if (!forecastRes.ok) return null;

  const forecast = await forecastRes.json();
  const times: string[] = forecast?.daily?.time || [];
  const codes: number[] = forecast?.daily?.weather_code || [];
  const maxTemps: number[] = forecast?.daily?.temperature_2m_max || [];
  const minTemps: number[] = forecast?.daily?.temperature_2m_min || [];

  let current: CurrentWeatherEntry | undefined;
  let currentDateKey: string | null = null;
  if (forecast?.current && typeof forecast.current.temperature_2m === 'number') {
    const isDay = forecast.current.is_day !== 0;
    const code = Number(forecast.current.weather_code ?? 0);
    const { condition, label } = mapWmoToLiveCondition(code, isDay);
    current = {
      temp: Math.round(Number(forecast.current.temperature_2m)),
      condition,
      label,
      isDay,
      weatherCode: code,
    };
    if (typeof forecast.current.time === 'string' && forecast.current.time.length >= 10) {
      currentDateKey = forecast.current.time.slice(0, 10);
    }
  }

  const days: Record<string, DailyWeatherEntry> = {};
  times.forEach((date, idx) => {
    const tempMax = Math.round(Number(maxTemps[idx] ?? 0));
    const tempMin = Math.round(Number(minTemps[idx] ?? tempMax));
    const code = Number(codes[idx] ?? 0);
    const { condition, label } = mapWmoToCondition(code);
    const isCurrentDay = Boolean(current && currentDateKey && date === currentDateKey);
    days[date] = {
      temp: isCurrentDay && current ? current.temp : tempMax,
      tempMax,
      tempMin,
      condition: isCurrentDay && current
        ? (current.condition === 'snow'
            ? 'snow'
            : current.condition === 'rain' || current.condition === 'storm'
              ? 'rain'
              : current.condition === 'cloudy' || current.condition === 'partly_cloudy'
                ? 'cloudy'
                : 'sunny')
        : condition,
      label: isCurrentDay && current ? current.label : label,
    };
  });

  return { days, current };
}

export async function fetchOpenMeteoForecast(latitude: number, longitude: number) {
  const result = await fetchOpenMeteoWithCurrent(latitude, longitude);
  return result?.days || null;
}

export async function fetchWttrFallback(
  city: string,
  options?: { live?: boolean }
): Promise<CityWeatherResult | null> {
  const fetchInit: RequestInit & { next?: { revalidate?: number } } = options?.live
    ? { headers: { 'User-Agent': 'KlozetCalendar/1.0' }, cache: 'no-store' }
    : { headers: { 'User-Agent': 'KlozetCalendar/1.0' }, next: { revalidate: 600 } };

  const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, fetchInit);
  if (!res.ok) return null;

  const json = await res.json();
  const weatherList = Array.isArray(json?.weather) ? json.weather : [];
  if (weatherList.length === 0) return null;

  let current: CurrentWeatherEntry | undefined;
  const curObj = Array.isArray(json?.current_condition) ? json.current_condition[0] : null;
  if (curObj && curObj.temp_C !== undefined) {
    const curDesc = curObj?.weatherDesc?.[0]?.value || '';
    const mapped = mapWttrDescToCondition(curDesc);
    current = {
      temp: Math.round(Number(curObj.temp_C)),
      condition: mapped.condition,
      label: mapped.label,
      isDay: true,
    };
  }

  const days: Record<string, DailyWeatherEntry> = {};
  for (const w of weatherList) {
    const date = w?.date;
    if (!date) continue;
    const tempMax = Math.round(Number(w.maxtempC ?? w.avgtempC ?? 0));
    const tempMin = Math.round(Number(w.mintempC ?? tempMax));
    const midHourly = Array.isArray(w.hourly) ? w.hourly[Math.floor(w.hourly.length / 2)] : null;
    const desc = midHourly?.weatherDesc?.[0]?.value || '';
    const { condition, label } = mapWttrDescToCondition(desc);
    days[date] = { temp: tempMax, tempMax, tempMin, condition, label };
  }

  const area = json?.nearest_area?.[0];
  const resolvedCity = area?.areaName?.[0]?.value || city;
  const resolvedCountry = area?.country?.[0]?.value || '';

  return { city: resolvedCity, country: resolvedCountry, current, days };
}

export async function resolveWeatherByCityName(
  rawCity: string,
  options?: { live?: boolean }
): Promise<CityWeatherResult | null> {
  const cleanCity = rawCity.trim();
  if (!cleanCity || cleanCity.length < 2 || cleanCity.length > 80) return null;

  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=es&format=json`,
    { next: { revalidate: 86400 } }
  );

  if (geoRes.ok) {
    const geoData = await geoRes.json();
    const place = geoData?.results?.[0];

    if (place && typeof place.latitude === 'number' && typeof place.longitude === 'number') {
      const liveData = await fetchOpenMeteoWithCurrent(place.latitude, place.longitude, options);
      if (liveData && Object.keys(liveData.days).length > 0) {
        return {
          city: place.name || cleanCity,
          country: place.country || '',
          latitude: place.latitude,
          longitude: place.longitude,
          current: liveData.current,
          days: liveData.days,
        };
      }
    }
  }

  const fallback = await fetchWttrFallback(cleanCity, options);
  if (fallback && Object.keys(fallback.days).length > 0) {
    return fallback;
  }

  return null;
}

export function extractRequestGeoCoords(headers: Headers): { lat: number; lon: number } | null {
  const latStr = headers.get('x-vercel-ip-latitude');
  const lonStr = headers.get('x-vercel-ip-longitude');
  if (!latStr || !lonStr) return null;
  const lat = Number(latStr);
  const lon = Number(lonStr);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

export function extractRequestCityHint(headers: Headers): string {
  const headerCity = headers.get('x-vercel-ip-city') || '';
  if (headerCity) {
    try {
      const decoded = decodeURIComponent(headerCity).trim();
      if (decoded.length >= 2) return decoded;
    } catch {
      if (headerCity.trim().length >= 2) return headerCity.trim();
    }
  }
  return 'Madrid';
}
