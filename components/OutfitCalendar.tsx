'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, CalendarDays, X, Plus, Trash2, Shirt, Search, Heart, Edit2, Sun, Cloud, CloudRain, CloudSnow, MapPin, ArrowLeftRight, Lock, Plane, Flame } from 'lucide-react';
import Link from 'next/link';
import type { DailyWeatherEntry, WeatherCondition } from '@/app/api/weather/route';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store';
import { useFocusRefetch } from '@/hooks/useFocusRefetch';
import { OutfitDetailModal } from '@/components/OutfitDetailModal';
import ProductModal from '@/components/ProductModal';
import OutfitCard from '@/components/OutfitCard';
import InteractiveOutfitViewer from '@/components/InteractiveOutfitViewer';
import type { Outfit } from '@/types/outfit';
import { Button } from '@/components';
import { useUiStore } from '@/store/uiStore';
import { useTourStore } from '@/store/tourStore';
import { syncNativeWidget, resolveToAbsoluteUrl } from '@/lib/widgets/syncWidget';
import { syncOfflineVaultSection } from '@/lib/offline/syncOfflineVault';
import { getGpsSettings, getDeviceGpsCoords } from '@/lib/location/locationSettings';
import { useTranslation } from '@/lib/i18n';
import {
  type UserTrip,
  getCachedUserTrips,
  loadUserTrips,
  saveUserTrips,
  findTripForDate,
  getTripDates,
} from '@/lib/trips/userTrips';
import TripPlannerModal from '@/components/TripPlannerModal';
import CalendarIntroModal from '@/components/CalendarIntroModal';
import { scheduleTripPlanningNotifications } from '@/lib/notifications/nativeSchedule';
import { recordDailyActivity } from '@/lib/notifications/dailyActivityTracker';
import { haptics } from '@/lib/haptic';

// Helper to format date as YYYY-MM-DD in exact local calendar timezone
const formatDateToSQL = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const WEATHER_CACHE_KEY = 'klozet_calendar_weather';

function WeatherIcon({
  condition,
  className = 'w-4 h-4',
  onPink = false,
}: {
  condition: WeatherCondition;
  className?: string;
  onPink?: boolean;
}) {
  switch (condition) {
    case 'snow':
      return <CloudSnow className={`${className} ${onPink ? 'text-white' : 'text-sky-400'}`} />;
    case 'rain':
      return <CloudRain className={`${className} ${onPink ? 'text-white' : 'text-[var(--brand-pink)]'}`} />;
    case 'cloudy':
      return <Cloud className={`${className} ${onPink ? 'text-white/95' : 'text-zinc-400'}`} />;
    case 'sunny':
    default:
      return <Sun className={`${className} ${onPink ? 'text-white' : 'text-amber-500'}`} />;
  }
}

export default function OutfitCalendar({
  hasOutfits = true,
  autoSelectToday = false,
  onTodayAutoSelected,
}: {
  hasOutfits?: boolean;
  autoSelectToday?: boolean;
  onTodayAutoSelected?: () => void;
}) {
  const { user, isPremium } = useUser();
  const { tr, localeTag } = useTranslation();
  const { showModal, openPremiumModal, setTabBarHidden } = useUiStore();
  const isPro = isPremium();
  const [outfitSearchQuery, setOutfitSearchQuery] = useState('');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendarData, setCalendarData] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);

  // Weather & city state
  const [weatherCity, setWeatherCity] = useState('');
  const [weatherDays, setWeatherDays] = useState<Record<string, DailyWeatherEntry>>({});
  const [showCityModal, setShowCityModal] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  
  // Modals state
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const dayDragControls = useDragControls();
  const pickerDragControls = useDragControls();
  
  // Details Modals state
  const [selectedOutfitDetail, setSelectedOutfitDetail] = useState<Outfit | null>(null);
  const [selectedItemDetail, setSelectedItemDetail] = useState<any | null>(null);
  
  // Data for picker
  const [userOutfits, setUserOutfits] = useState<Outfit[]>([]);
  const [outfitsLoading, setOutfitsLoading] = useState(false);
  const [outfitToSwap, setOutfitToSwap] = useState<string | null>(null);

  // Trips state ("¿Planeas un viaje?")
  const [userTrips, setUserTrips] = useState<UserTrip[]>([]);
  const [tripModalMode, setTripModalMode] = useState<'create' | 'detail' | null>(null);
  const [activeTripModal, setActiveTripModal] = useState<UserTrip | null>(null);
  const [pendingRemoveTodayId, setPendingRemoveTodayId] = useState<string | null>(null);

  // Derive calendar grid
  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
  // Adjust so Monday is 0, Sunday is 6
  const startOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  const fetchCalendarData = useCallback(async () => {
    if (!user) return;
    const monthCacheKey = `klozet_calendar_month_${user.id}_${currentDate.getFullYear()}_${currentDate.getMonth()}`;
    let hydratedCache = false;
    try {
      const rawCached = localStorage.getItem(monthCacheKey);
      if (rawCached) {
        const parsed = JSON.parse(rawCached);
        if (parsed && typeof parsed === 'object') {
          setCalendarData(parsed);
          setLoading(false);
          hydratedCache = true;
        }
      }
    } catch {}
    if (!hydratedCache) {
      setCalendarData({});
      setLoading(true);
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
      
      const { data, error } = await (supabase as any)
        .from('calendar_outfits')
        .select(`
          id,
          date,
          created_at,
          outfits (
            id,
            name,
            image_url,
            favorite,
            occasion,
            season,
            outfit_items (
              position_x,
              position_y,
              scale,
              rotation,
              layer_order,
              clothing_item:clothing_items (*)
            )
          )
        `)
        .eq('user_id', user.id)
        .gte('date', formatDateToSQL(startOfMonth))
        .lte('date', formatDateToSQL(endOfMonth))
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Group by date - newest calendar assignments first
      const grouped: Record<string, any[]> = {};
      data?.forEach((item: any) => {
        const d = item.date; // YYYY-MM-DD
        const o = item.outfits;
        if (!o) return;
        if (!grouped[d]) grouped[d] = [];
        const mappedItems = (o.outfit_items || [])
          .filter((oi: any) => oi.clothing_item)
          .map((oi: any) => ({
            ...oi.clothing_item,
            clothing_item: oi.clothing_item,
            clothing_items: oi.clothing_item,
            position_x: oi.position_x,
            position_y: oi.position_y,
            scale: oi.scale,
            rotation: oi.rotation,
            layer_order: oi.layer_order,
          }));
        grouped[d].push({
          calendar_id: item.id,
          ...o,
          items: mappedItems,
          outfit_items: mappedItems,
        });
      });
      setCalendarData(grouped);
      try {
        localStorage.setItem(monthCacheKey, JSON.stringify(grouped));
      } catch {}

      // Sync current month summary to native Offline Vault so offline.html renders the exact month grid
      const compactDays: Record<string, { count: number }> = {};
      Object.entries(grouped).forEach(([dateKey, list]) => {
        if (Array.isArray(list) && list.length > 0) {
          compactDays[dateKey] = { count: list.length };
        }
      });
      syncOfflineVaultSection('calendarMonth', {
        year: currentDate.getFullYear(),
        month: currentDate.getMonth(),
        days: compactDays,
      });
      const todayStr = formatDateToSQL(new Date());
      const monthStartStr = formatDateToSQL(startOfMonth);
      const monthEndStr = formatDateToSQL(endOfMonth);
      if (todayStr >= monthStartStr && todayStr <= monthEndStr) {
        const todayOutfits = grouped[todayStr] || [];
        const activeLook = todayOutfits[0];
        const activeImg =
          activeLook?.image_url ||
          activeLook?.items?.find((i: any) => i.image_url)?.image_url ||
          null;

        syncNativeWidget({
          userId: user.id,
          hasOutfit: Boolean(activeLook),
          outfitId: activeLook?.id || null,
          outfitName: activeLook?.name || null,
          outfitImageUrl: activeImg,
          outfitItems: activeLook?.items || null,
          date: todayStr,
        });
        const todayItemImgs = (activeLook?.items || [])
          .map((it: any) => resolveToAbsoluteUrl(it?.image_url || it?.imageUrl))
          .filter(Boolean)
          .slice(0, 4);
        syncOfflineVaultSection(
          'calendarToday',
          {
            date: todayStr,
            hasOutfit: Boolean(activeLook),
            name: activeLook?.name || null,
            itemImages: todayItemImgs,
          },
          todayItemImgs
        );
      }
    } catch (error) {
      console.error('Error fetching calendar data:', error);
    } finally {
      setLoading(false);
    }
  }, [user, currentDate]);

  useEffect(() => {
    fetchCalendarData();
  }, [fetchCalendarData]);

  const loadUserOutfits = useCallback(async () => {
    if (!user || userOutfits.length > 0) return;
    // Hydrate cached outfits immediately so offline picker still works seamlessly
    let hydrated = false;
    try {
      const cached = localStorage.getItem(`klozet_closet_outfits_${user.id}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setUserOutfits(
            parsed.map((o: any) => ({
              ...o,
              createdAt: o.createdAt ? new Date(o.createdAt) : new Date(),
            }))
          );
          hydrated = true;
        }
      }
    } catch {}
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOutfitsLoading(false);
      return;
    }
    if (!hydrated) setOutfitsLoading(true);
    try {
      const { data, error } = await supabase
        .from('outfits')
        .select(`
          *,
          outfit_items (
            position_x,
            position_y,
            scale,
            rotation,
            layer_order,
            clothing_item:clothing_items (*)
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      const formatted = (data || []).map((o: any) => {
        const mappedItems = (o.outfit_items || [])
          .filter((oi: any) => oi.clothing_item)
          .map((oi: any) => ({
            ...oi.clothing_item,
            clothing_item: oi.clothing_item,
            clothing_items: oi.clothing_item,
            position_x: oi.position_x,
            position_y: oi.position_y,
            scale: oi.scale,
            rotation: oi.rotation,
            layer_order: oi.layer_order,
          }));
        return {
          ...o,
          createdAt: new Date(o.created_at),
          items: mappedItems,
          outfit_items: mappedItems,
        };
      });
      setUserOutfits(formatted);
    } catch (err) {
      console.error('Error loading outfits for picker:', err);
    } finally {
      setOutfitsLoading(false);
    }
  }, [user, userOutfits.length]);

  const handleAddToday = useCallback(() => {
    if (!isPremium()) {
      openPremiumModal('yearly');
      return;
    }
    setSelectedDate(new Date());
    loadUserOutfits();
    setShowPicker(true);
  }, [loadUserOutfits, isPremium, openPremiumModal]);

  const handleAddTomorrow = useCallback(() => {
    if (!isPremium()) {
      openPremiumModal('yearly');
      return;
    }
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setCurrentDate(tomorrow);
    setSelectedDate(tomorrow);
    loadUserOutfits();
    setShowPicker(true);
  }, [loadUserOutfits, isPremium, openPremiumModal]);

  useEffect(() => {
    const onAddToday = () => {
      handleAddToday();
    };
    const onOpenToday = () => {
      const now = new Date();
      setCurrentDate(now);
      setSelectedDate(now);
      onTodayAutoSelected?.();
    };
    const onOpenTomorrow = () => {
      handleAddTomorrow();
    };
    window.addEventListener('klozet:calendar_add_today', onAddToday);
    window.addEventListener('klozet:open_calendar_today', onOpenToday);
    window.addEventListener('klozet:open_calendar_tomorrow', onOpenTomorrow);
    return () => {
      window.removeEventListener('klozet:calendar_add_today', onAddToday);
      window.removeEventListener('klozet:open_calendar_today', onOpenToday);
      window.removeEventListener('klozet:open_calendar_tomorrow', onOpenTomorrow);
    };
  }, [handleAddToday, handleAddTomorrow, onTodayAutoSelected]);

  useEffect(() => {
    if (!autoSelectToday) return;
    const now = new Date();
    setCurrentDate(now);
    setSelectedDate(now);
    onTodayAutoSelected?.();
  }, [autoSelectToday, onTodayAutoSelected]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const filteredPickerOutfits = useMemo(() => {
    let filtered = userOutfits;
    if (showFavoritesOnly) {
        filtered = filtered.filter(o => o.favorite);
    }
    if (outfitSearchQuery.trim()) {
        const q = outfitSearchQuery.toLowerCase();
        filtered = filtered.filter(o => o.name?.toLowerCase().includes(q));
    }
    return filtered;
  }, [userOutfits, outfitSearchQuery, showFavoritesOnly]);

  const toggleOutfitFavorite = async (outfit: Outfit, currentFav: boolean) => {
    const newFav = !currentFav;
    setUserOutfits(prev => prev.map(o => o.id === outfit.id ? { ...o, favorite: newFav } : o));
    
    try {
        const { error } = await (supabase as any)
            .from('outfits')
            .update({ favorite: newFav })
            .eq('id', outfit.id);
            
        if (error) throw error;
    } catch (err) {
        console.error('Error toggling favorite:', err);
        // Revert on error
        setUserOutfits(prev => prev.map(o => o.id === outfit.id ? { ...o, favorite: currentFav } : o));
    }
  };

  const fetchWeatherUrl = useCallback(
    async (
      url: string,
      fallbackLabel?: string,
      mode: 'auto' | 'manual' = 'auto',
      coords?: { lat: number; lon: number }
    ) => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok || !data?.days || Object.keys(data.days).length === 0) {
          if (fallbackLabel !== undefined) {
            setWeatherError(data?.error || 'No encontramos esa ciudad.');
          }
          return false;
        }
        const resolvedCity = data.city || fallbackLabel || 'Madrid';
        const resolvedDays = data.days || {};
        setWeatherCity(resolvedCity);
        setWeatherDays(resolvedDays);
        try {
          localStorage.setItem(
            WEATHER_CACHE_KEY,
            JSON.stringify({
              city: resolvedCity,
              days: resolvedDays,
              mode,
              updatedAt: Date.now(),
            })
          );
          if (coords) {
            localStorage.setItem('klozet_weather_coords_cache', JSON.stringify(coords));
          }
        } catch {}

        // Also sync resolved live city, GPS coords & current temperature to native iOS widget
        const todayKey = formatDateToSQL(new Date());
        const todayEntry = resolvedDays[todayKey];
        const liveCurrent = data.current;
        if (user?.id && (liveCurrent || todayEntry)) {
          syncNativeWidget({
            userId: user.id,
            city: resolvedCity,
            lat: coords?.lat ?? data.latitude ?? undefined,
            lon: coords?.lon ?? data.longitude ?? undefined,
            tempC:
              typeof liveCurrent?.temp === 'number'
                ? Math.round(liveCurrent.temp)
                : typeof todayEntry?.temp === 'number'
                  ? Math.round(todayEntry.temp)
                  : undefined,
            condition: liveCurrent?.condition || todayEntry?.condition || 'sunny',
            isDay: typeof liveCurrent?.isDay === 'boolean' ? liveCurrent.isDay : undefined,
            date: todayKey,
          });
        }

        return true;
      } catch {
        if (fallbackLabel !== undefined) {
          setWeatherError('Error de conexión al consultar el tiempo.');
        }
        return false;
      } finally {
        setWeatherLoading(false);
      }
    },
    [user?.id]
  );

  const fetchWeather = useCallback(async (cityName: string, mode: 'auto' | 'manual' = 'manual') => {
    const clean = cityName.trim();
    if (!clean) return false;
    return fetchWeatherUrl(`/api/weather?city=${encodeURIComponent(clean)}`, clean, mode);
  }, [fetchWeatherUrl]);

  const requestDeviceLocationWeather = useCallback(
    async (interactive = false) => {
      if (!interactive) {
        const gpsCfg = getGpsSettings();
        if (!gpsCfg.gpsEnabled || !gpsCfg.autoWeatherSync) {
          fetchWeatherUrl('/api/weather?auto=1', undefined, 'auto');
          return;
        }
      }
      if (interactive) {
        setWeatherLoading(true);
        setWeatherError(null);
      }
      // Uses native iOS CoreLocation (never triggers WKWebView repeat alerts on app open)
      const gps = await getDeviceGpsCoords({ requestPermission: interactive });
      if (gps.ok && typeof gps.lat === 'number' && typeof gps.lon === 'number') {
        const ok = await fetchWeatherUrl(
          `/api/weather?lat=${gps.lat}&lon=${gps.lon}`,
          interactive ? 'Tu ubicación' : undefined,
          'auto',
          { lat: gps.lat, lon: gps.lon }
        );
        if (ok && interactive) setShowCityModal(false);
      } else if (interactive) {
        setWeatherLoading(false);
        setWeatherError('Permiso de ubicación denegado. Escribe tu ciudad manualmente.');
      } else {
        // Silent fallback to server IP city when GPS permission is not granted yet
        fetchWeatherUrl('/api/weather?auto=1', undefined, 'auto');
      }
    },
    [fetchWeatherUrl]
  );

  const fetchWeatherByLocation = useCallback(() => {
    requestDeviceLocationWeather(true);
  }, [requestDeviceLocationWeather]);

  // Load user trips & schedule trip-planning reminders if any upcoming trip day lacks an outfit
  useEffect(() => {
    if (!user?.id) return;
    let mounted = true;
    // Synchronous cache hydration first so trips appear immediately offline
    const cachedTrips = getCachedUserTrips(user.id);
    if (cachedTrips.length > 0) {
      setUserTrips(cachedTrips);
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    loadUserTrips(user.id).then((loaded) => {
      if (mounted) {
        tripsLoadedRef.current = true;
        setUserTrips(loaded);
        syncOfflineVaultSection('trips', loaded);
      }
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  // Silent auto-recovery when network reconnects or app wakes up
  useFocusRefetch(() => {
    if (!user?.id) return;
    fetchCalendarData();
    loadUserTrips(user.id).then((loaded) => {
      setUserTrips(loaded);
      syncOfflineVaultSection('trips', loaded);
    }).catch(() => {});
    if (userOutfits.length === 0) {
      loadUserOutfits();
    }
  }, [user?.id, fetchCalendarData, loadUserOutfits, userOutfits.length]);

  // Override location & weather automatically whenever today falls inside an active trip
  const activeTodayTrip = useMemo(() => {
    return findTripForDate(userTrips, formatDateToSQL(new Date()));
  }, [userTrips]);

  useEffect(() => {
    if (!activeTodayTrip) return;
    setWeatherCity(activeTodayTrip.destination);
    if (typeof activeTodayTrip.lat === 'number' && typeof activeTodayTrip.lon === 'number') {
      fetchWeatherUrl(
        `/api/weather?lat=${activeTodayTrip.lat}&lon=${activeTodayTrip.lon}`,
        activeTodayTrip.destination,
        'auto',
        { lat: activeTodayTrip.lat, lon: activeTodayTrip.lon }
      );
    } else {
      fetchWeather(activeTodayTrip.destination, 'auto');
    }
  }, [activeTodayTrip, fetchWeather, fetchWeatherUrl]);

  const tripsLoadedRef = useRef(false);
  const [showCalendarIntro, setShowCalendarIntro] = useState(false);

  // Show first-time Calendar intro modal (Streak explanation + animated iOS Widget guide)
  useEffect(() => {
    if (!user?.id || typeof window === 'undefined') return;
    const key = `klozet_calendar_intro_seen_${user.id}`;
    try {
      if (localStorage.getItem(key) !== '1') {
        const t = setTimeout(() => setShowCalendarIntro(true), 450);
        return () => clearTimeout(t);
      }
    } catch {}
  }, [user?.id]);

  useEffect(() => {
    if (!tripsLoadedRef.current) return;
    const todayKey = formatDateToSQL(new Date());
    const upcomingWithMissing = userTrips
      .filter((t) => t.endDate >= todayKey)
      .map((t) => {
        const dates = getTripDates(t);
        const missingDays = dates.filter((d) => (calendarData[d]?.length || 0) === 0).length;
        return {
          id: t.id,
          destination: t.destination,
          startDate: t.startDate,
          endDate: t.endDate,
          missingDays,
        };
      });
    scheduleTripPlanningNotifications(upcomingWithMissing);
  }, [userTrips, calendarData]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeTodayTrip) return;
    const todayKey = formatDateToSQL(new Date());
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.city) {
          setWeatherCity(parsed.city);
          if (parsed.days && Object.keys(parsed.days).length > 0) {
            setWeatherDays(parsed.days);
          }
          const age = Date.now() - (parsed.updatedAt || 0);
          const hasToday = Boolean(parsed.days && parsed.days[todayKey]);

          // If user explicitly chose a manual city, respect it and refresh when stale
          if (parsed.mode === 'manual') {
            if (!hasToday || age > 30 * 60 * 1000) {
              fetchWeather(parsed.city, 'manual');
            }
            return;
          }

          // Auto mode: refresh from device GPS when stale or missing today's forecast
          if (!hasToday || age > 15 * 60 * 1000) {
            requestDeviceLocationWeather(false);
          }
          return;
        }
      }
    } catch {}
    // Default: detect exact device GPS location automatically (with IP fallback)
    requestDeviceLocationWeather(false);
  }, [fetchWeather, requestDeviceLocationWeather]);

  useEffect(() => {
    if (window.innerWidth < 768) {
      const hasModalOpen =
        !!selectedOutfitDetail ||
        !!selectedItemDetail ||
        showPicker ||
        !!selectedDate ||
        showCityModal ||
        !!tripModalMode;
      setTabBarHidden(hasModalOpen);
    }
    return () => {
      setTabBarHidden(false);
    };
  }, [selectedOutfitDetail, selectedItemDetail, showPicker, selectedDate, showCityModal, tripModalMode, setTabBarHidden]);

  const handleAssignOutfit = async (outfitId: string) => {
    if (!user || !selectedDate) return;
    if (!isPremium()) {
      openPremiumModal('yearly');
      showModal({
        title: 'Klozet Pro',
        message: 'Programar outfits en el calendario es una función exclusiva de Klozet Pro.',
        type: 'info',
      });
      return;
    }
    const dateStr = formatDateToSQL(selectedDate);
    const todaySql = formatDateToSQL(new Date());

    // Anti-cheat: block assigning/backfilling outfits on past dates (yesterday or earlier)
    if (dateStr < todaySql) {
      setShowPicker(false);
      setOutfitToSwap(null);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      haptics.error();
      toast.error('Sin conexión. Reconecta para asignar el outfit.');
      return;
    }
    
    try {
      // Check if already assigned on this date
      const alreadyAssigned = (calendarData[dateStr] || []).some(
        (item: any) => item.id === outfitId || item.calendar_id === outfitId
      );

      if (outfitToSwap) {
        // Swap flow
        if (alreadyAssigned) {
          // If the target outfit is already in this date, simply remove the old one being swapped
          await (supabase as any)
            .from('calendar_outfits')
            .delete()
            .eq('id', outfitToSwap);
        } else {
          const { error } = await (supabase as any)
            .from('calendar_outfits')
            .update({ outfit_id: outfitId })
            .eq('id', outfitToSwap);
          
          if (error && error.code !== '23505') throw error;
        }
        setOutfitToSwap(null);
      } else {
        if (alreadyAssigned) {
          setShowPicker(false);
          return;
        }

        // Upsert flow with ignoreDuplicates to avoid HTTP 409 Conflict
        const { error } = await (supabase as any)
          .from('calendar_outfits')
          .upsert(
            {
              user_id: user.id,
              outfit_id: outfitId,
              date: dateStr
            },
            {
              onConflict: 'user_id,date,outfit_id',
              ignoreDuplicates: true
            }
          );
          
        if (error && error.code !== '23505') {
          throw error;
        }
      }
      
      // Guided tour real-time trigger
      try {
        useTourStore.getState().markStepComplete('schedule_outfit', '¡Has planificado tu outfit en el calendario!', true);
      } catch (tourErr) {
        console.warn('[OutfitCalendar] Error updating tour step:', tourErr);
      }

      // Refresh calendar & notify Streak Flame (with celebration + bounce when activating today's streak)
      const todayKeyNow = formatDateToSQL(new Date());
      const isAssigningToday = dateStr === todayKeyNow;
      const hadTodayOutfitBefore = (calendarData[todayKeyNow] || []).length > 0;
      if (isAssigningToday) {
        try {
          recordDailyActivity('addedToCalendar');
          sessionStorage.setItem('klozet_streak_bounce', '1');
        } catch {}
        const pickedOutfit: any = userOutfits.find((o: any) => o.id === outfitId);
        const pickedImg =
          pickedOutfit?.image_url ||
          pickedOutfit?.imageUrl ||
          pickedOutfit?.items?.find((it: any) => it?.image_url || it?.imageUrl)?.image_url ||
          pickedOutfit?.items?.find((it: any) => it?.imageUrl)?.imageUrl ||
          null;
        syncNativeWidget({
          userId: user.id,
          hasOutfit: true,
          outfitId,
          outfitName: pickedOutfit?.name || 'Look de hoy',
          outfitImageUrl: pickedImg,
          outfitItems: pickedOutfit?.items || null,
          streakActiveToday: true,
          streakLost: false,
          daysSinceLastOutfit: 0,
          date: todayKeyNow,
        });
      }
      window.dispatchEvent(
        new CustomEvent('klozet:streak_updated', {
          detail: {
            addedToday: isAssigningToday,
            wasInactiveToday: isAssigningToday && !hadTodayOutfitBefore,
          },
        })
      );
      fetchCalendarData();
      setShowPicker(false);
    } catch (err) {
      console.error('Error assigning outfit:', err);
      // Use toast or SystemModal instead of native alert
      showModal({
        title: 'Error',
        message: 'No se pudo asignar el outfit.',
        type: 'error',
      });
    }
  };

  const removingIdsRef = useRef<Set<string>>(new Set());

  const executeRemoveAssignment = async (calendarId: string, isRemovingLastToday: boolean) => {
    if (removingIdsRef.current.has(calendarId)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      haptics.error();
      toast.error('Sin conexión. Reconecta para quitar el outfit.');
      return;
    }
    removingIdsRef.current.add(calendarId);
    try {
      const { error } = await (supabase as any).from('calendar_outfits').delete().eq('id', calendarId);
      if (error) throw error;
      if (isRemovingLastToday && user?.id) {
        haptics.warning();
        syncNativeWidget({
          userId: user.id,
          hasOutfit: false,
          streakActiveToday: false,
          date: formatDateToSQL(new Date()),
        });
      } else {
        haptics.tap();
      }
      window.dispatchEvent(
        new CustomEvent('klozet:streak_updated', { detail: { addedToday: false } })
      );
      fetchCalendarData();
    } catch (err) {
      console.error('Error removing assignment:', err);
      haptics.error();
      showModal({
        title: 'Error',
        message: 'No se pudo quitar el outfit.',
        type: 'error',
      });
    } finally {
      removingIdsRef.current.delete(calendarId);
    }
  };

  const handleRemoveAssignment = async (calendarId: string) => {
    const todayKeyNow = formatDateToSQL(new Date());
    const todayList = calendarData[todayKeyNow] || [];
    const isTodayAssignment = todayList.some((o: any) => o.calendar_id === calendarId);

    // If removing the ONLY outfit on today (which holds today's active streak), ask for confirmation first
    if (isTodayAssignment && todayList.length === 1) {
      haptics.warning();
      setPendingRemoveTodayId(calendarId);
      return;
    }

    await executeRemoveAssignment(calendarId, false);
  };

  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const dayNames = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

  const getDayOutfits = (date: Date) => {
    const dateStr = formatDateToSQL(date);
    return calendarData[dateStr] || [];
  };

  // Day Modal Content
  const todayStr = formatDateToSQL(new Date());
  const todayWeather = weatherDays[todayStr];
  const selectedDateStr = selectedDate ? formatDateToSQL(selectedDate) : '';
  const selectedDayOutfits = selectedDate ? getDayOutfits(selectedDate) : [];
  const selectedDayWeather = selectedDateStr ? weatherDays[selectedDateStr] : undefined;

  const todayOutfits = getDayOutfits(new Date());

  const renderAssignedOutfitCard = (outfit: any, singleInModal = false) => (
    <div
      key={`${singleInModal ? 'modal' : 'cal'}-${outfit.calendar_id}`}
      onClick={() => setSelectedOutfitDetail(outfit)}
      className={`group relative overflow-hidden rounded-[20px] kz-surface-card hover:shadow-[var(--shadow-card-hover)] transition-all duration-300 select-none cursor-pointer ${
        singleInModal ? 'w-full max-w-[320px] mx-auto' : 'w-full'
      }`}
    >
      <div className="relative w-full aspect-[4/5] bg-white overflow-hidden">
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!isPro) {
                openPremiumModal('yearly');
                return;
              }
              setOutfitToSwap(outfit.calendar_id);
              loadUserOutfits();
              setShowPicker(true);
            }}
            className="w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm border border-black/[0.06] text-zinc-700 hover:text-[var(--brand-pink)] flex items-center justify-center shadow-xs transition-colors cursor-pointer"
            title={isPro ? "Cambiar outfit" : "Cambiar outfit (Klozet Pro)"}
            aria-label="Cambiar outfit"
          >
            {isPro ? <ArrowLeftRight className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-zinc-400" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleRemoveAssignment(outfit.calendar_id);
            }}
            className="w-8 h-8 rounded-full bg-red-50/95 backdrop-blur-sm border border-red-200/70 text-red-500 hover:bg-red-500 hover:text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer"
            title="Quitar de este día"
            aria-label="Quitar de este día"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <InteractiveOutfitViewer
          outfit={outfit}
          disableInteraction={true}
          className="w-full h-full"
        />

        {/* Hover-only black outfit name anchored bottom-left with subtle bottom shadow */}
        <div className="absolute inset-x-0 bottom-0 pt-7 pb-3 px-3.5 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-gradient-to-t from-black/[0.09] via-black/[0.03] to-transparent flex items-end justify-start">
          <p
            data-no-translate={outfit.name ? 'true' : undefined}
            className="text-xs font-semibold text-zinc-900 truncate text-left [text-shadow:0_1px_2px_rgba(255,255,255,0.85)]"
          >
            {outfit.name || 'Look sin título'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full flex flex-col pt-2 pb-12">
      <div className="px-3 sm:px-4 max-w-7xl mx-auto w-full">
        <div className={`w-full ${
          todayOutfits.length > 0
            ? 'grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)] gap-6 lg:gap-8 items-start'
            : 'max-w-4xl mx-auto flex flex-col'
        }`}>
          {/* Today's Outfit Highlight */}
          {todayOutfits.length > 0 && (
            <div className="w-full flex flex-col mb-6 lg:mb-0">
              {/* Desktop City & Weather Card above Outfit de Hoy (same style as Month header) */}
              <button
                type="button"
                onClick={() => {
                  setCityInput(weatherCity);
                  setWeatherError(null);
                  setShowCityModal(true);
                }}
                className="hidden lg:flex w-full items-center justify-between mb-6 bg-[var(--card-bg)] p-4 rounded-3xl shadow-sm border border-[var(--border-color)] hover:border-[var(--brand-pink)]/45 transition-all cursor-pointer active:scale-[0.99] text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="p-2 rounded-full bg-[var(--background-secondary)] text-[var(--brand-pink)] shrink-0">
                    <MapPin className="w-5 h-5" />
                  </span>
                  <span className="text-lg font-bold text-[var(--foreground)] truncate">
                    {weatherCity || tr('Añadir ciudad')}
                  </span>
                </div>
                {weatherCity && todayWeather ? (
                  <div className="flex items-center gap-2 shrink-0 pl-2">
                    <WeatherIcon condition={todayWeather.condition} className="w-7 h-7 shrink-0" />
                    <span className="text-lg font-bold tabular-nums text-[var(--foreground)]">
                      {todayWeather.temp}°
                    </span>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-[var(--foreground-secondary)] shrink-0 pl-2">
                    Cambiar
                  </span>
                )}
              </button>

              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-[var(--foreground)] text-xl">
                  {tr('Outfit de Hoy')}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                {todayOutfits.map((outfit) => renderAssignedOutfitCard(outfit))}
              </div>
            </div>
          )}

          {/* Calendar Section */}
          <div className="flex-1 min-w-0 w-full flex flex-col">
            {/* Header */}
            <div className={`flex items-center justify-between ${todayOutfits.length > 0 ? 'mb-3 lg:mb-6' : 'mb-3'} bg-[var(--card-bg)] p-4 rounded-3xl shadow-sm border border-[var(--border-color)]`}>
              <button onClick={() => { haptics.selection(); handlePrevMonth(); }} className="p-2 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground)] transition-colors cursor-pointer">
                <ChevronLeft className="w-6 h-6" />
              </button>
              <h2 className="text-xl font-bold text-[var(--foreground)] capitalize flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-[var(--brand-pink)]" />
                {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
                {loading && (
                  <span className="inline-block w-2 h-2 rounded-full bg-[var(--brand-pink)] animate-pulse ml-1" />
                )}
              </h2>
              <button onClick={() => { haptics.selection(); handleNextMonth(); }} className="p-2 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground)] transition-colors cursor-pointer">
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

          {/* City Weather Trigger below Month (mobile, and desktop when no Today Outfit card) */}
          <div className={`flex items-center justify-center gap-2 mb-4 ${todayOutfits.length > 0 ? 'lg:hidden' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setCityInput(weatherCity);
                setWeatherError(null);
                setShowCityModal(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] hover:border-[var(--brand-pink)]/45 text-xs font-semibold text-[var(--foreground)] shadow-xs transition-all cursor-pointer active:scale-95"
            >
              <MapPin className="w-4 h-4 text-[var(--brand-pink)] shrink-0" />
              {weatherCity ? (
                <>
                  <span>{weatherCity}</span>
                  {todayWeather && (
                    <>
                      <span className="text-[var(--foreground-tertiary)]">·</span>
                      <WeatherIcon condition={todayWeather.condition} className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">{todayWeather.temp}°</span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-[var(--foreground-secondary)]">{tr('Añadir ciudad')}</span>
              )}
            </button>
          </div>

          {/* Calendar Grid */}
          <div className="bg-[var(--card-bg)] rounded-3xl p-3 sm:p-6 shadow-sm border border-[var(--border-color)]">
          {/* Days Header */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-3 sm:mb-4">
            {dayNames.map((day, i) => (
              <div key={i} className="text-center text-xs sm:text-sm font-semibold text-[var(--foreground-tertiary)] uppercase">
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {/* Empty Offset Days */}
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="w-full min-h-[72px] sm:min-h-[88px] lg:min-h-[94px] rounded-xl opacity-0 pointer-events-none" />
            ))}
            
            {/* Actual Days */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), i + 1);
              const dayDateStr = formatDateToSQL(dayDate);
              const isToday = dayDateStr === todayStr;
              const dayOutfits = getDayOutfits(dayDate);
              const hasOutfits = dayOutfits.length > 0;
              const dayWeather = weatherDays[dayDateStr];
              const dayTrip = findTripForDate(userTrips, dayDateStr);
              const colIdx = (startOffset + i) % 7;
              const isTripStart = Boolean(dayTrip && dayDateStr === dayTrip.startDate);
              const isTripEnd = Boolean(dayTrip && dayDateStr === dayTrip.endDate);
              const isTripRowStart = Boolean(dayTrip && (isTripStart || colIdx === 0));
              const isTripRowEnd = Boolean(dayTrip && (isTripEnd || colIdx === 6));
              
              return (
                <button
                  key={`day-${i}`}
                  onClick={() => {
                    haptics.selection();
                    if (dayTrip) {
                      setActiveTripModal(dayTrip);
                      setTripModalMode('detail');
                    } else {
                      setSelectedDate(dayDate);
                    }
                  }}
                  className={`relative w-full min-h-[82px] sm:min-h-[96px] lg:min-h-[102px] min-w-0 flex flex-col items-center justify-start gap-0.5 sm:gap-1 py-2 px-0.5 sm:p-2 transition-colors cursor-pointer ${
                    dayTrip
                      ? 'text-[var(--foreground)] pt-3 sm:pt-3.5'
                      : `rounded-xl sm:rounded-2xl ${
                          isToday
                            ? 'bg-[var(--brand-pink)] text-white shadow-md'
                            : 'hover:bg-[var(--background-secondary)] text-[var(--foreground)]'
                        } ${hasOutfits && !isToday ? 'border-2 border-[var(--brand-pink)]/30' : 'border border-transparent'}`
                  }`}
                >
                  {/* Seamless full-height continuous trip block bridging grid gaps with zero seam */}
                  {dayTrip && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 bg-sky-500/15 dark:bg-sky-500/22 border-y-2 border-sky-500/70 ${
                        isTripRowStart
                          ? 'left-0 rounded-l-2xl border-l-2'
                          : '-left-[3px] sm:-left-[5px] border-l-0'
                      } ${
                        isTripRowEnd
                          ? 'right-0 rounded-r-2xl border-r-2'
                          : '-right-[3px] sm:-right-[5px] border-r-0'
                      }`}
                    />
                  )}

                  {/* Full unclipped destination pill spanning across top of unified blue block */}
                  {dayTrip && isTripRowStart && (
                    <span className="pointer-events-none absolute -top-2.5 left-1.5 z-30 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500 text-white shadow-xs whitespace-nowrap">
                      <Plane className="w-2.5 h-2.5 shrink-0" />
                      <span className="text-[10px] sm:text-[11px] font-bold leading-none">
                        {dayTrip.destination}
                      </span>
                    </span>
                  )}

                  <span
                    className={`relative z-10 text-sm sm:text-base font-medium leading-none flex items-center justify-center ${
                      dayTrip && isToday
                        ? 'w-6 h-6 rounded-full bg-[var(--brand-pink)] text-white font-bold shadow-xs'
                        : isToday
                          ? 'font-bold'
                          : ''
                    }`}
                  >
                    {i + 1}
                  </span>

                  {/* Weather Icon + Temperature below number */}
                  {dayWeather && (
                    <div className="relative z-10 flex items-center justify-center gap-0.5 sm:gap-1 leading-none mt-0.5 max-w-full">
                      <WeatherIcon
                        condition={dayWeather.condition}
                        className="w-4 h-4 sm:w-5 sm:h-5 shrink-0"
                        onPink={isToday && !dayTrip}
                      />
                      <span className={`text-[10px] sm:text-xs font-medium tabular-nums ${isToday && !dayTrip ? 'text-white/95' : 'text-[var(--foreground-secondary)]'}`}>
                        {dayWeather.temp}°
                      </span>
                    </div>
                  )}
                  
                  {/* Outfit Indicator */}
                  {hasOutfits && (
                    <div className="relative z-10 flex items-center justify-center mt-0.5">
                      <div className={`rounded-full shadow-sm p-1 sm:p-1.5 z-10 ${isToday && !dayTrip ? 'bg-white text-[var(--brand-pink)]' : 'bg-[var(--brand-pink)] text-white'}`}>
                         <Shirt className={`w-3 h-3 sm:w-4 sm:h-4 ${isToday && !dayTrip ? 'fill-current' : ''}`} />
                      </div>
                      {dayOutfits.length > 1 && (
                        <div className={`absolute -top-1.5 -right-1.5 sm:-top-2 sm:-right-2 w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center text-[9px] sm:text-[11px] font-bold z-20 shadow-sm border border-white dark:border-[#111] ${isToday && !dayTrip ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-[var(--foreground)] text-[var(--background)]'}`}>
                          {dayOutfits.length}
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {/* Plan a Trip Button below Calendar */}
          <div className="mt-4">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                haptics.tap();
                setActiveTripModal(null);
                setTripModalMode('create');
              }}
              className="w-full py-3 px-4 rounded-2xl bg-sky-500/12 hover:bg-sky-500/18 border border-sky-500/25 text-sky-600 dark:text-sky-400 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plane className="w-4 h-4 shrink-0" />
              <span>{tr('¿Planeas un viaje?')}</span>
            </motion.button>
          </div>

          {/* Mobile Button below Calendar (hidden until user has outfits) */}
          {hasOutfits && (
            <div className="mt-4 sm:hidden">
              {isPro ? (
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setSelectedDate(new Date());
                    loadUserOutfits();
                    setShowPicker(true);
                  }}
                  className="w-full py-3.5 px-4 rounded-2xl bg-[var(--brand-pink)] text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-lg shadow-[var(--brand-pink)]/35 hover:shadow-[0_0_22px_rgba(255,102,196,0.5)] active:opacity-90 transition-all cursor-pointer"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                  {tr('Añadir outfit para hoy')}
                </motion.button>
              ) : (
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => openPremiumModal('yearly')}
                  className="w-full py-3.5 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/60 text-zinc-400 dark:text-zinc-500 font-bold text-sm flex items-center justify-center gap-2 hover:border-[var(--brand-pink)]/50 hover:text-[var(--brand-pink)] transition-all cursor-pointer shadow-xs"
                >
                  <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                  {tr('Añadir outfit para hoy')} (Klozet Pro)
                </motion.button>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>


      {/* Day Details Modal */}
      <AnimatePresence>
        {selectedDate && !showPicker && !tripModalMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[6000] bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedDate(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%', transition: { duration: 0.16, ease: [0.4, 0, 1, 1] } }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              drag="y"
              dragControls={dayDragControls}
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 420) {
                  setSelectedDate(null);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className={`bg-[var(--background)] w-full ${selectedDayOutfits.length > 1 ? 'max-w-xl md:max-w-2xl' : 'max-w-md'} rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden`}
            >
              {/* Drag Zone: Top Edge Handle + Header */}
              <div
                onPointerDown={(e) => dayDragControls.start(e)}
                className="touch-none cursor-grab active:cursor-grabbing sticky top-0 bg-[var(--background)] z-10 border-b border-[var(--border-color)]"
              >
                <div className="w-full flex justify-center pt-3 pb-1 sm:hidden">
                  <div className="w-12 h-1.5 bg-[var(--border-color)] rounded-full" />
                </div>

                <div className="px-6 py-3.5 sm:py-4 flex items-center justify-between">
                  <h3 className="text-xl font-bold text-[var(--foreground)] capitalize">
                    {selectedDate.toLocaleDateString(localeTag, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </h3>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setSelectedDate(null)}
                    aria-label="Cerrar"
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto scroll-rubber-band flex-1">
                {selectedDayOutfits.length === 0 ? (
                  <div className="text-center py-10">
                    <div className="w-16 h-16 bg-[var(--background-secondary)] rounded-full flex items-center justify-center mx-auto mb-4">
                      <CalendarDays className="w-8 h-8 text-[var(--foreground-tertiary)]" />
                    </div>
                    <p className="text-[var(--foreground-secondary)]">No hay outfits planeados para este día.</p>
                  </div>
                ) : (
                  <div className={`grid ${selectedDayOutfits.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-4`}>
                    {selectedDayOutfits.map((outfit) => renderAssignedOutfitCard(outfit, selectedDayOutfits.length === 1))}
                  </div>
                )}

                {/* Weather Forecast + City below */}
                <div className="mt-5 pt-4 border-t border-[var(--border-color)]/60 flex flex-col items-center justify-center text-center gap-1">
                  {selectedDayWeather ? (
                    <>
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
                        <WeatherIcon condition={selectedDayWeather.condition} className="w-5 h-5" />
                        <span className="tabular-nums">{selectedDayWeather.temp}°</span>
                        <span className="text-[var(--foreground-secondary)] font-normal">· {selectedDayWeather.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCityInput(weatherCity);
                          setWeatherError(null);
                          setShowCityModal(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[var(--foreground-tertiary)] hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{weatherCity}</span>
                      </button>
                    </>
                  ) : weatherCity ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCityInput(weatherCity);
                        setWeatherError(null);
                        setShowCityModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--foreground-tertiary)] hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{weatherCity} · Previsión no disponible para esta fecha</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCityInput('');
                        setWeatherError(null);
                        setShowCityModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--foreground-secondary)] hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[var(--brand-pink)]" />
                      <span>{tr('Añadir ciudad para ver el tiempo')}</span>
                    </button>
                  )}
                </div>
              </div>

              {selectedDate && formatDateToSQL(selectedDate) >= formatDateToSQL(new Date()) && (
                <div className="p-6 border-t border-[var(--border-color)] bg-[var(--background)]">
                  {isPro ? (
                    <Button 
                      onClick={() => {
                        loadUserOutfits();
                        setShowPicker(true);
                      }} 
                      className="w-full py-4 text-lg rounded-2xl flex items-center justify-center gap-2 shadow-[var(--brand-pink)]/35 hover:shadow-[0_0_22px_rgba(255,102,196,0.5)]"
                    >
                      {selectedDayOutfits.length > 0 ? (
                        <>
                          <Plus className="w-5 h-5" />
                          {tr('Añadir otro Outfit')}
                        </>
                      ) : (
                        <>
                          <Plus className="w-5 h-5" />
                          {tr('Asignar un Outfit')}
                        </>
                      )}
                    </Button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openPremiumModal('yearly')}
                      className="w-full py-4 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/60 text-zinc-400 dark:text-zinc-500 font-bold text-sm flex items-center justify-center gap-2 hover:border-[var(--brand-pink)]/50 hover:text-[var(--brand-pink)] transition-all cursor-pointer shadow-xs"
                    >
                      <Lock className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                      <span>{tr('Asignar Outfit')} (Klozet Pro)</span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Outfit Picker Modal - Taller + Drag-down from top edge */}
      <AnimatePresence>
        {showPicker && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[6100] bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => { setShowPicker(false); setOutfitToSwap(null); }}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%', transition: { duration: 0.16, ease: [0.4, 0, 1, 1] } }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              drag="y"
              dragControls={pickerDragControls}
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 420) {
                  setShowPicker(false);
                  setOutfitToSwap(null);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--background)] w-full max-w-lg md:max-w-4xl rounded-t-3xl sm:rounded-3xl h-[88dvh] sm:h-[84vh] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Drag Zone: Top Edge Handle + Picker Header */}
              <div
                onPointerDown={(e) => pickerDragControls.start(e)}
                className="touch-none cursor-grab active:cursor-grabbing bg-[var(--background)]/95 backdrop-blur-md sticky top-0 z-10 border-b border-[var(--border-color)]"
              >
                <div className="w-full flex justify-center pt-3 pb-1 sm:hidden">
                  <div className="w-12 h-1.5 bg-[var(--border-color)] rounded-full" />
                </div>

                <div className="px-6 py-3.5 sm:py-4 flex items-center gap-4">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => { setShowPicker(false); setOutfitToSwap(null); }}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--background-secondary)] text-[var(--foreground)] transition-colors cursor-pointer"
                    aria-label="Volver"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <div>
                    <h3 className="text-xl font-bold text-[var(--foreground)]">{outfitToSwap ? tr('Cambiar Outfit') : tr('Selecciona un Outfit')}</h3>
                    <p className="text-sm text-[var(--foreground-secondary)]">{selectedDate?.toLocaleDateString(localeTag)}</p>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto scroll-rubber-band p-4">
              <div className="mb-6 flex items-center gap-3 relative">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--foreground-tertiary)]" />
                  <input
                    type="text"
                    placeholder={tr('Buscar outfit...')}
                    value={outfitSearchQuery}
                    onChange={(e) => setOutfitSearchQuery(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-[var(--background-secondary)] rounded-2xl text-[var(--foreground)] outline-none border border-transparent focus:border-[var(--brand-pink)]/70 transition-colors placeholder-[var(--foreground-tertiary)] font-medium"
                  />
                </div>
                <button 
                    onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                    className={`p-3 rounded-2xl flex-shrink-0 transition-colors border ${showFavoritesOnly ? 'bg-[var(--brand-pink)]/10 border-[var(--brand-pink)]/30' : 'bg-[var(--background-secondary)] border-transparent'}`}
                >
                    <Heart className={`w-5 h-5 transition-colors ${showFavoritesOnly ? 'fill-[var(--brand-pink)] text-[var(--brand-pink)]' : 'text-[var(--foreground-secondary)]'}`} />
                </button>
              </div>

              {outfitsLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="aspect-[4/5] rounded-[20px] kz-surface-card skeleton-wave"
                    />
                  ))}
                </div>
              ) : userOutfits.length === 0 ? (
                <div className="text-center py-12 px-4">
                    <p className="text-[var(--foreground-secondary)] text-lg mb-4">Aún no tienes outfits guardados.</p>
                    <p className="text-[var(--foreground-tertiary)] mb-6">Crea uno en la pestaña de Outfits primero.</p>
                </div>
              ) : filteredPickerOutfits.length === 0 ? (
                <div className="text-center py-12 px-4">
                    <p className="text-[var(--foreground-secondary)] text-lg mb-4">No se encontraron outfits.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {filteredPickerOutfits.map((outfit, idx) => (
                    <OutfitCard
                      key={outfit.id}
                      outfit={outfit}
                      index={Math.min(idx, 8)}
                      onClick={() => handleAssignOutfit(outfit.id)}
                      onEdit={() => {}}
                      onShare={() => {}}
                      onDelete={() => {}}
                      onToggleFavorite={toggleOutfitFavorite}
                    />
                  ))}
                </div>
              )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Small City Weather Modal */}
      <AnimatePresence>
        {showCityModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[6060] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowCityModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-[var(--background)] border border-[var(--border-color)] rounded-3xl p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--brand-pink)]" />
                  <h3 className="text-base font-bold text-[var(--foreground)]">{tr('Tu ciudad')}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCityModal(false)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!cityInput.trim() || weatherLoading) return;
                  const ok = await fetchWeather(cityInput);
                  if (ok) setShowCityModal(false);
                }}
                className="space-y-3"
              >
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--foreground-tertiary)]" />
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => {
                      setCityInput(e.target.value);
                      if (weatherError) setWeatherError(null);
                    }}
                    placeholder="Ej. Madrid, Barcelona, París..."
                    autoFocus
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] focus:border-[var(--brand-pink)] text-base sm:text-sm text-[var(--foreground)] placeholder:text-[var(--foreground-tertiary)] outline-none transition-colors"
                  />
                </div>

                {weatherError && (
                  <p className="text-xs text-red-500 font-medium px-1">{weatherError}</p>
                )}

                <button
                  type="submit"
                  disabled={!cityInput.trim() || weatherLoading}
                  className="w-full py-2.5 rounded-full bg-[var(--brand-pink)] text-white text-sm font-bold shadow-md shadow-[var(--brand-pink)]/20 disabled:opacity-50 cursor-pointer transition-opacity flex items-center justify-center gap-2"
                >
                  {weatherLoading ? 'Consultando...' : 'Ver previsión'}
                </button>

                <button
                  type="button"
                  disabled={weatherLoading}
                  onClick={fetchWeatherByLocation}
                  className="w-full py-2 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--background-tertiary)] text-[var(--foreground-secondary)] hover:text-[var(--foreground)] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--brand-pink)]" />
                  <span>Usar mi ubicación actual</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    {/* Modals for details */}
    {selectedOutfitDetail && (
        <OutfitDetailModal
            isOpen={!!selectedOutfitDetail}
            onClose={() => setSelectedOutfitDetail(null)}
            outfit={selectedOutfitDetail}
            onToggleFavorite={() => {}} // Could be wired up later if needed
            onDelete={() => {}} // Same
            onItemClick={(item) => setSelectedItemDetail(item)}
        />
    )}

    {selectedItemDetail && (
        <ProductModal
            isOpen={!!selectedItemDetail}
            onClose={() => setSelectedItemDetail(null)}
            item={selectedItemDetail}
            onFavoriteToggle={() => {}}
            onEdit={() => {}}
            onDelete={() => {}}
        />
    )}

    {/* Confirm Remove Today's Outfit (Streak Loss Warning) */}
    <AnimatePresence>
      {pendingRemoveTodayId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-[6200] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            haptics.selection();
            setPendingRemoveTodayId(null);
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
            transition={{ type: 'spring', stiffness: 440, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] bg-[var(--card-bg)] rounded-3xl p-6 border border-[var(--border-color)] shadow-2xl text-center space-y-4"
          >
            <div className="w-14 h-14 rounded-full bg-red-500/12 flex items-center justify-center mx-auto">
              <span
                aria-hidden="true"
                className="block w-7 h-8"
                style={{
                  backgroundColor: '#FF3B30',
                  WebkitMaskImage: "url('/streak-flame.png')",
                  maskImage: "url('/streak-flame.png')",
                  WebkitMaskRepeat: 'no-repeat',
                  maskRepeat: 'no-repeat',
                  WebkitMaskPosition: 'center',
                  maskPosition: 'center',
                  WebkitMaskSize: 'contain',
                  maskSize: 'contain',
                }}
              />
            </div>
            <div className="space-y-1.5">
              <h4 className="text-base font-bold text-[var(--foreground)]">
                ¿Quitar el outfit de hoy?
              </h4>
              <p className="text-xs text-[var(--foreground-secondary)] leading-relaxed">
                Si quitas esto, perderás la racha del día de hoy.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <motion.button
                type="button"
                whileTap={{ scaleX: 1.04, scaleY: 0.94 }}
                transition={{ duration: 0.08 }}
                onClick={() => {
                  const idToRemove = pendingRemoveTodayId;
                  setPendingRemoveTodayId(null);
                  if (idToRemove) {
                    executeRemoveAssignment(idToRemove, true);
                  }
                }}
                className="w-full py-3 rounded-full bg-[#FF3B30] hover:bg-[#E03127] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Sí, quitar y perder racha
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.08 }}
                onClick={() => {
                  haptics.selection();
                  setPendingRemoveTodayId(null);
                }}
                className="w-full py-2.5 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--border-color)] text-[var(--foreground)] text-xs font-semibold cursor-pointer transition-colors"
              >
                Mantener mi racha
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    <TripPlannerModal
      mode={tripModalMode}
      trip={activeTripModal}
      calendarData={calendarData}
      weatherDays={weatherDays}
      localeTag={localeTag}
      onClose={() => {
        setTripModalMode(null);
        setActiveTripModal(null);
      }}
      onSaveTrip={async (newTrip) => {
        if (!user?.id) return;
        const nextTrips = [...userTrips, newTrip];
        setUserTrips(nextTrips);
        await saveUserTrips(user.id, nextTrips);
        setActiveTripModal(newTrip);
        setTripModalMode('detail');
      }}
      onDeleteTrip={async (tripId) => {
        if (!user?.id) return;
        const targetTrip = userTrips.find((t) => t.id === tripId);
        const tripDatesToClear = targetTrip ? getTripDates(targetTrip) : [];

        const nextTrips = userTrips.filter((t) => t.id !== tripId);
        setUserTrips(nextTrips);
        await saveUserTrips(user.id, nextTrips);
        syncOfflineVaultSection('trips', nextTrips);

        // Immediately cancel or recalculate trip notifications so deleted trips NEVER fire reminders
        const todayKeyForNotif = formatDateToSQL(new Date());
        const remainingUpcoming = nextTrips
          .filter((t) => t.endDate >= todayKeyForNotif)
          .map((t) => {
            const dates = getTripDates(t);
            const missingDays = dates.filter((d) => (calendarData[d]?.length || 0) === 0).length;
            return {
              id: t.id,
              destination: t.destination,
              startDate: t.startDate,
              endDate: t.endDate,
              missingDays,
            };
          });
        scheduleTripPlanningNotifications(remainingUpcoming);

        // Also remove scheduled outfits on the cancelled trip's dates so no orphaned trip outfits remain
        if (tripDatesToClear.length > 0) {
          try {
            await (supabase as any)
              .from('calendar_outfits')
              .delete()
              .eq('user_id', user.id)
              .in('date', tripDatesToClear);
          } catch (err) {
            console.warn('[OutfitCalendar] Error clearing cancelled trip outfits:', err);
          }

          setCalendarData((prev) => {
            const updated = { ...prev };
            for (const d of tripDatesToClear) {
              delete updated[d];
            }
            try {
              const monthCacheKey = `klozet_calendar_month_${user.id}_${currentDate.getFullYear()}_${currentDate.getMonth()}`;
              localStorage.setItem(monthCacheKey, JSON.stringify(updated));
            } catch {}
            return updated;
          });

          const todayKeyNow = formatDateToSQL(new Date());
          if (tripDatesToClear.includes(todayKeyNow)) {
            syncNativeWidget({
              userId: user.id,
              hasOutfit: false,
              outfitId: null,
              outfitName: null,
              outfitImageUrl: null,
              outfitItems: null,
              streakActiveToday: false,
              date: todayKeyNow,
            });
            window.dispatchEvent(new CustomEvent('klozet:streak_updated', { detail: { addedToday: false } }));
          }
        }

        setTripModalMode(null);
        setActiveTripModal(null);
      }}
      onAddOutfitForDate={(dateStr) => {
        setSelectedDate(new Date(`${dateStr}T12:00:00`));
        loadUserOutfits();
        setShowPicker(true);
      }}
      onRemoveAssignment={handleRemoveAssignment}
      onSelectOutfitDetail={(outfit) => setSelectedOutfitDetail(outfit)}
      onTripOutfitsGenerated={async () => {
        await fetchCalendarData();
      }}
    />

    <CalendarIntroModal
      isOpen={showCalendarIntro}
      streak={0}
      onClose={() => {
        setShowCalendarIntro(false);
        if (user?.id) {
          try {
            localStorage.setItem(`klozet_calendar_intro_seen_${user.id}`, '1');
          } catch {}
        }
      }}
    />
    </div>
  );
}
