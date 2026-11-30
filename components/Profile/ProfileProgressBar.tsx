'use client';

/**
 * ProfileProgressBar - La Hucha de Valor Acumulado del Armario
 * Muestra el progreso de digitalización del armario, outfits creados,
 * días planificados en el calendario y el valor generado por el usuario.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shirt, Layers, Calendar, ChevronRight, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store/userStore';

export default function ProfileProgressBar() {
  const { user } = useUser();
  const [stats, setStats] = useState<{
    itemsCount: number;
    outfitsCount: number;
    calendarCount: number;
    loading: boolean;
  }>({
    itemsCount: 0,
    outfitsCount: 0,
    calendarCount: 0,
    loading: true,
  });

  useEffect(() => {
    if (!user?.id) return;

    let isMounted = true;

    async function fetchAccumulatedValue() {
      try {
        const [itemsRes, outfitsRes, calendarRes] = await Promise.all([
          supabase
            .from('clothing_items')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user!.id),
          supabase
            .from('outfits')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user!.id),
          supabase
            .from('calendar_outfits')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user!.id),
        ]);

        if (isMounted) {
          setStats({
            itemsCount: itemsRes.count || 0,
            outfitsCount: outfitsRes.count || 0,
            calendarCount: calendarRes.count || 0,
            loading: false,
          });
        }
      } catch (err) {
        console.warn('[ProfileProgressBar] Error fetching accumulated stats:', err);
        if (isMounted) {
          setStats((prev) => ({ ...prev, loading: false }));
        }
      }
    }

    fetchAccumulatedValue();

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  if (!user || stats.loading) return null;

  // Target capsule wardrobe: 30 items
  const TARGET_ITEMS = 30;
  const progressPercent = Math.min(100, Math.round((stats.itemsCount / TARGET_ITEMS) * 100));

  // Combinaciones calculadas estimadas
  const estimatedCombos = Math.max(stats.outfitsCount, Math.round(stats.itemsCount * 2.5));

  return (
    <div className="mb-6 rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] p-4 sm:p-5 shadow-xs">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[var(--brand-pink)]/10 text-[var(--brand-pink)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm text-[var(--foreground)] tracking-tight">
            Tu Armario Digital
          </span>
        </div>
        <span className="text-xs font-semibold text-[var(--brand-pink)]">
          {progressPercent}% completado
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2 rounded-full bg-[var(--background-secondary)] overflow-hidden mb-4">
        <div
          className="h-full bg-[var(--brand-pink)] rounded-full transition-all duration-700 ease-out"
          style={{ width: `${Math.max(6, progressPercent)}%` }}
        />
      </div>

      {/* 3 Metric Pills */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center mb-4">
        <Link
          href="/closet?tab=items"
          className="p-2.5 rounded-2xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)]/50 transition-colors group"
        >
          <div className="flex items-center justify-center gap-1 text-[var(--foreground-secondary)] mb-1">
            <Shirt className="w-3.5 h-3.5 text-[var(--brand-pink)]" />
            <span className="text-[11px] font-medium">Prendas</span>
          </div>
          <div className="font-bold text-base text-[var(--foreground)]">
            {stats.itemsCount}
          </div>
        </Link>

        <Link
          href="/closet?tab=outfits"
          className="p-2.5 rounded-2xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)]/50 transition-colors group"
        >
          <div className="flex items-center justify-center gap-1 text-[var(--foreground-secondary)] mb-1">
            <Layers className="w-3.5 h-3.5 text-[var(--brand-pink)]" />
            <span className="text-[11px] font-medium">Looks</span>
          </div>
          <div className="font-bold text-base text-[var(--foreground)]">
            {stats.outfitsCount}
          </div>
        </Link>

        <Link
          href="/closet?tab=calendar"
          className="p-2.5 rounded-2xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)]/50 transition-colors group"
        >
          <div className="flex items-center justify-center gap-1 text-[var(--foreground-secondary)] mb-1">
            <Calendar className="w-3.5 h-3.5 text-[var(--brand-pink)]" />
            <span className="text-[11px] font-medium">Días</span>
          </div>
          <div className="font-bold text-base text-[var(--foreground)]">
            {stats.calendarCount}
          </div>
        </Link>
      </div>

      {/* Suggested next action */}
      <div className="pt-2 border-t border-[var(--border-color)] flex items-center justify-between text-xs">
        <span className="text-[var(--foreground-secondary)]">
          {stats.itemsCount < 3
            ? 'Sube 3 prendas para armar tu primer look'
            : stats.outfitsCount === 0
            ? 'Combina tus prendas en el lienzo'
            : stats.calendarCount === 0
            ? 'Planifica qué ponerte esta semana'
            : `~${estimatedCombos} combinaciones posibles calculadas`}
        </span>
        <Link
          href={
            stats.itemsCount < 3
              ? '/closet?action=new-item'
              : stats.outfitsCount === 0
              ? '/create'
              : '/closet?tab=calendar'
          }
          className="font-bold text-[var(--brand-pink)] hover:underline inline-flex items-center gap-0.5 shrink-0 ml-2"
        >
          <span>Ir</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
