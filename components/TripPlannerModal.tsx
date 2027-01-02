'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plane, X, Plus, Trash2, Check, Loader2, MapPin, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { haptics } from '@/lib/haptic';
import InteractiveOutfitViewer from '@/components/InteractiveOutfitViewer';
import { getTripDates, type UserTrip } from '@/lib/trips/userTrips';
import { useLanguageStore } from '@/store/languageStore';
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock';
import type { DailyWeatherEntry } from '@/app/api/weather/route';

interface TripPlannerModalProps {
  mode: 'create' | 'detail' | null;
  trip: UserTrip | null;
  calendarData: Record<string, any[]>;
  weatherDays: Record<string, DailyWeatherEntry>;
  localeTag?: string;
  onClose: () => void;
  onSaveTrip: (trip: UserTrip) => Promise<void>;
  onDeleteTrip: (tripId: string) => Promise<void>;
  onAddOutfitForDate: (dateStr: string) => void;
  onRemoveAssignment: (calendarId: string) => void;
  onSelectOutfitDetail: (outfit: any) => void;
  onTripOutfitsGenerated: () => Promise<void>;
}

function formatDayHeading(dateStr: string, localeTag = 'es-ES'): string {
  const d = new Date(`${dateStr}T12:00:00`);
  const weekday = d.toLocaleDateString(localeTag, { weekday: 'long' });
  const dayNum = d.getDate();
  const monthShort = d.toLocaleDateString(localeTag, { month: 'short' });
  return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)} ${dayNum} ${monthShort}`;
}

function formatRangeShort(startStr: string, endStr: string, localeTag = 'es-ES'): string {
  const s = new Date(`${startStr}T12:00:00`);
  const e = new Date(`${endStr}T12:00:00`);
  const sFmt = s.toLocaleDateString(localeTag, { day: 'numeric', month: 'short' });
  const eFmt = e.toLocaleDateString(localeTag, { day: 'numeric', month: 'short' });
  return startStr === endStr ? sFmt : `${sFmt} – ${eFmt}`;
}

function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function TripPlannerModal({
  mode,
  trip,
  calendarData,
  weatherDays,
  localeTag = 'es-ES',
  onClose,
  onSaveTrip,
  onDeleteTrip,
  onAddOutfitForDate,
  onRemoveAssignment,
  onSelectOutfitDetail,
  onTripOutfitsGenerated,
}: TripPlannerModalProps) {
  // Create form state
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState(getTodayStr());
  const [saving, setSaving] = useState(false);

  // Kloe AI packing flow state
  const [showKloeQuestion, setShowKloeQuestion] = useState(false);
  const [reusePieces, setReusePieces] = useState<boolean>(true);
  const [generatingTrip, setGeneratingTrip] = useState(false);

  useEffect(() => {
    if (mode === 'create') {
      const today = getTodayStr();
      const tomorrowDate = new Date();
      tomorrowDate.setDate(tomorrowDate.getDate() + 2);
      const defaultEnd = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
      setDestination('');
      setStartDate(today);
      setEndDate(defaultEnd);
    }
    setShowKloeQuestion(false);
  }, [mode, trip?.id]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDest = destination.trim();
    if (!cleanDest) {
      haptics.error();
      toast.error('Escribe el destino de tu viaje.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      haptics.error();
      toast.error('Revisa las fechas del viaje.');
      return;
    }

    setSaving(true);
    try {
      let resolvedCity = cleanDest;
      let lat: number | undefined;
      let lon: number | undefined;

      // Resolve exact city name & coordinates with 3s timeout so poor/offline WiFi never hangs
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const geoRes = await fetch(`/api/weather?city=${encodeURIComponent(cleanDest)}`, {
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (geoRes.ok) {
          const geoData = await geoRes.json();
          if (geoData?.city) resolvedCity = geoData.city;
          if (typeof geoData?.lat === 'number') lat = geoData.lat;
          if (typeof geoData?.lon === 'number') lon = geoData.lon;
        }
      } catch {}

      const newTrip: UserTrip = {
        id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        destination: resolvedCity,
        lat,
        lon,
        startDate,
        endDate,
        createdAt: new Date().toISOString(),
      };

      await onSaveTrip(newTrip);
      haptics.success();
    } catch {
      haptics.error();
      toast.error('No se pudo guardar el viaje.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateWithKloe = async () => {
    if (!trip || generatingTrip) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      haptics.error();
      toast.error('Sin conexión. Reconecta para que Kloe prepare tu maleta.');
      return;
    }
    const dates = getTripDates(trip);
    if (dates.length === 0) return;

    setGeneratingTrip(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35_000);
    try {
      const res = await fetch('/api/closy/plan-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          destination: trip.destination,
          dates,
          reusePieces,
          language: useLanguageStore.getState().language,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Kloe no pudo generar los outfits.');
      }
      await onTripOutfitsGenerated();
      setShowKloeQuestion(false);
      haptics.success();
    } catch (err: any) {
      haptics.error();
      if (err?.name === 'AbortError') {
        toast.error('La conexión tardó demasiado. Inténtalo de nuevo.');
      } else {
        toast.error(err?.message || 'Error al generar looks del viaje.');
      }
    } finally {
      clearTimeout(timer);
      setGeneratingTrip(false);
    }
  };

  const tripDates = trip ? getTripDates(trip) : [];
  const missingDaysCount = tripDates.filter((d) => (calendarData[d]?.length || 0) === 0).length;

  useBodyScrollLock(Boolean(mode));

  return (
    <AnimatePresence>
      {mode && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[6050] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%', opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.9, transition: { duration: 0.15, ease: [0.4, 0, 1, 1] } }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-[var(--card-bg)] rounded-t-3xl sm:rounded-3xl border border-[var(--border-color)] shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden"
          >
            {mode === 'create' ? (
              <form onSubmit={handleCreateSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto scroll-rubber-band">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center">
                      <Plane className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[var(--foreground)]">¿Planeas un viaje?</h3>
                      <p className="text-xs text-[var(--foreground-secondary)]">
                        Cambiaremos tu tiempo y ubicación durante esos días.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar"
                    className="w-8 h-8 rounded-full bg-[var(--background-secondary)] flex items-center justify-center text-[var(--foreground-secondary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[var(--foreground)] mb-1.5">
                      Destino
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-sky-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        placeholder="Ej. París, Tokio, Londres..."
                        className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] text-base sm:text-sm text-[var(--foreground)] focus:outline-none focus:border-sky-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 w-full">
                    <div className="min-w-0">
                      <label className="block text-xs font-bold text-[var(--foreground)] mb-1.5">
                        Ida
                      </label>
                      <div className="relative w-full h-[46px] px-3.5 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] focus-within:border-sky-500 flex items-center justify-between gap-2 overflow-hidden">
                        <span className="text-sm font-medium text-[var(--foreground)] truncate">
                          {startDate
                            ? new Date(`${startDate}T12:00:00`).toLocaleDateString(localeTag, {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Elegir fecha'}
                        </span>
                        <CalendarDays className="w-4 h-4 text-[var(--foreground-secondary)] shrink-0 pointer-events-none" />
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => {
                            setStartDate(e.target.value);
                            if (endDate < e.target.value) setEndDate(e.target.value);
                          }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          required
                        />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-bold text-[var(--foreground)] mb-1.5">
                        Vuelta
                      </label>
                      <div className="relative w-full h-[46px] px-3.5 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] focus-within:border-sky-500 flex items-center justify-between gap-2 overflow-hidden">
                        <span className="text-sm font-medium text-[var(--foreground)] truncate">
                          {endDate
                            ? new Date(`${endDate}T12:00:00`).toLocaleDateString(localeTag, {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Elegir fecha'}
                        </span>
                        <CalendarDays className="w-4 h-4 text-[var(--foreground-secondary)] shrink-0 pointer-events-none" />
                        <input
                          type="date"
                          value={endDate}
                          min={startDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          required
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3.5 rounded-full bg-sky-500 hover:bg-sky-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plane className="w-4 h-4" />}
                  <span>{saving ? 'Guardando viaje...' : 'Guardar viaje'}</span>
                </button>
              </form>
            ) : (
              trip && (
                <>
                  {/* Detail Header */}
                  <div className="p-5 pb-4 border-b border-[var(--border-color)] flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Plane className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-[var(--foreground)] truncate">
                          Tu viaje a {trip.destination}
                        </h3>
                        <p className="text-xs text-[var(--foreground-secondary)] flex items-center gap-1.5 mt-0.5">
                          <CalendarDays className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span>{formatRangeShort(trip.startDate, trip.endDate, localeTag)}</span>
                          <span>·</span>
                          <span>
                            {tripDates.length} {tripDates.length === 1 ? 'día' : 'días'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.warning();
                          onDeleteTrip(trip.id);
                        }}
                        aria-label="Eliminar viaje"
                        className="w-8 h-8 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar"
                        className="w-8 h-8 rounded-full bg-[var(--background-secondary)] text-[var(--foreground-secondary)] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 space-y-4 overflow-y-auto flex-1">
                    {/* Kloe AI Packing Card */}
                    <div className="rounded-2xl bg-[var(--background-secondary)] border border-[var(--border-color)] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src="/kloe-blink-open.png"
                            alt="Kloe"
                            className="w-8 h-8 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--foreground)]">
                              Que Kloe te haga la maleta
                            </p>
                            <p className="text-xs text-[var(--foreground-secondary)]">
                              {missingDaysCount > 0
                                ? `Te ${missingDaysCount === 1 ? 'falta 1 día' : `faltan ${missingDaysCount} días`} por planificar`
                                : 'Todos los días tienen outfit'}
                            </p>
                          </div>
                        </div>

                        {!showKloeQuestion && (
                          <button
                            type="button"
                            onClick={() => setShowKloeQuestion(true)}
                            className="px-3.5 py-2 rounded-full kz-pink-surface text-white text-xs font-bold shrink-0 cursor-pointer active:scale-95 transition-transform"
                          >
                            Crear looks
                          </button>
                        )}
                      </div>

                      {showKloeQuestion && (
                        <div className="pt-2 border-t border-[var(--border-color)] space-y-3">
                          <p className="text-xs font-semibold text-[var(--foreground)] leading-relaxed">
                            ¿Quieres que reutilice prendas de los outfits para hacerte la maleta?
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setReusePieces(true)}
                              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                                reusePieces
                                  ? 'border-[var(--brand-pink)] bg-[var(--brand-pink)]/10'
                                  : 'border-[var(--border-color)] bg-[var(--card-bg)]'
                              }`}
                            >
                              <p className="text-xs font-bold text-[var(--foreground)]">Sí, reutilizar</p>
                              <p className="text-[11px] text-[var(--foreground-secondary)] mt-0.5">
                                Maleta ligera cápsula
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setReusePieces(false)}
                              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                                !reusePieces
                                  ? 'border-[var(--brand-pink)] bg-[var(--brand-pink)]/10'
                                  : 'border-[var(--border-color)] bg-[var(--card-bg)]'
                              }`}
                            >
                              <p className="text-xs font-bold text-[var(--foreground)]">No, distintas</p>
                              <p className="text-[11px] text-[var(--foreground-secondary)] mt-0.5">
                                Look distinto cada día
                              </p>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={generatingTrip}
                              onClick={handleGenerateWithKloe}
                              className="flex-1 py-2.5 rounded-full kz-pink-surface text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              {generatingTrip ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Preparando outfits...</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                  <span>Generar outfits del viaje</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={generatingTrip}
                              onClick={() => setShowKloeQuestion(false)}
                              className="px-3.5 py-2.5 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-semibold text-[var(--foreground-secondary)] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Day-by-day list */}
                    <div className="space-y-3">
                      {tripDates.map((dateStr) => {
                        const dayOutfits = calendarData[dateStr] || [];
                        const w = weatherDays[dateStr];
                        return (
                          <div
                            key={dateStr}
                            className="rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-bold text-[var(--foreground)] truncate">
                                  {formatDayHeading(dateStr, localeTag)}
                                </span>
                                {w && (
                                  <span className="text-xs font-semibold text-[var(--foreground-secondary)] tabular-nums">
                                    {w.temp}°
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => onAddOutfitForDate(dateStr)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-xs font-bold cursor-pointer transition-colors shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span>Añadir</span>
                              </button>
                            </div>

                            {dayOutfits.length > 0 ? (
                              <div className="grid grid-cols-2 gap-2.5">
                                {dayOutfits.map((outfit: any) => (
                                  <div
                                    key={outfit.calendar_id}
                                    onClick={() => onSelectOutfitDetail(outfit)}
                                    className="relative rounded-xl bg-white border border-[var(--border-color)] overflow-hidden aspect-[4/5] cursor-pointer group"
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRemoveAssignment(outfit.calendar_id);
                                      }}
                                      aria-label="Quitar outfit"
                                      className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-red-50/95 text-red-500 flex items-center justify-center shadow-xs cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                    <InteractiveOutfitViewer
                                      outfit={outfit}
                                      disableInteraction={true}
                                      className="w-full h-full"
                                    />
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-[var(--foreground-tertiary)]">
                                Sin outfit planificado todavía.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
