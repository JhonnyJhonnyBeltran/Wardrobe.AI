'use client';

/**
 * ProfileStatsBar - Racha y Contadores del Armario
 * Muestra la racha de actividad del usuario y los contadores
 * limpios de prendas y outfits en diseño Apple minimalista.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shirt, Layers, Flame } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store/userStore';

export default function ProfileProgressBar() {
  const { user } = useUser();
  const [stats, setStats] = useState<{
    itemsCount: number;
    outfitsCount: number;
    streakDays: number;
    loading: boolean;
  }>({
    itemsCount: 0,
    outfitsCount: 0,
    streakDays: 0,
    loading: true,
  });

  useEffect(() => {
    if (!user?.id) return;

    let isMounted = true;

    async function fetchStats() {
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
            .select('date')
            .eq('user_id', user!.id),
        ]);

        // Calculate real streak from calendar outfits dates
        const datesSet = new Set<string>();
        ((calendarRes.data as any[]) || []).forEach((row) => {
          if (row.date) datesSet.add(row.date.split('T')[0]);
        });

        let streak = 0;
        const now = new Date();
        // Check consecutive days starting today or yesterday
        for (let i = 0; i < 365; i++) {
          const d = new Date(now);
          d.setDate(d.getDate() - i);
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          const dateStr = `${yyyy}-${mm}-${dd}`;

          if (datesSet.has(dateStr)) {
            streak++;
          } else if (i === 0) {
            // If today is not planned yet, check from yesterday
            continue;
          } else {
            break;
          }
        }

        // Fallback: if user has outfits in calendar but not consecutive, show count of planned days, min 1 if active
        if (streak === 0 && datesSet.size > 0) {
          streak = Math.min(datesSet.size, 1);
        }

        if (isMounted) {
          setStats({
            itemsCount: itemsRes.count || 0,
            outfitsCount: outfitsRes.count || 0,
            streakDays: streak,
            loading: false,
          });
        }
      } catch (err) {
        console.warn('[ProfileProgressBar] Error fetching stats:', err);
        if (isMounted) {
          setStats((prev) => ({ ...prev, loading: false }));
        }
      }
    }

    fetchStats();

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  if (!user || stats.loading) return null;

  return (
    <div className="mb-6 rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] p-3.5 sm:p-4 shadow-xs">
      <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
        {/* Racha */}
        <Link
          href="/closet?tab=calendar"
          className="p-3 rounded-2xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)]/40 transition-all flex flex-col items-center justify-center group cursor-pointer active:scale-95"
        >
          <div className="flex items-center justify-center gap-1.5 text-[var(--foreground-secondary)] mb-1">
            <Flame className="w-4 h-4 text-orange-500 fill-orange-500/20" />
            <span className="text-xs font-semibold">Racha</span>
          </div>
          <div className="font-extrabold text-lg sm:text-xl text-[var(--foreground)] tracking-tight">
            {stats.streakDays > 0 ? `${stats.streakDays}d` : '0d'}
          </div>
        </Link>

        {/* Prendas */}
        <Link
          href="/closet?tab=items"
          className="p-3 rounded-2xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)]/40 transition-all flex flex-col items-center justify-center group cursor-pointer active:scale-95"
        >
          <div className="flex items-center justify-center gap-1.5 text-[var(--foreground-secondary)] mb-1">
            <Shirt className="w-4 h-4 text-[var(--brand-pink)]" />
            <span className="text-xs font-semibold">Prendas</span>
          </div>
          <div className="font-extrabold text-lg sm:text-xl text-[var(--foreground)] tracking-tight">
            {stats.itemsCount}
          </div>
        </Link>

        {/* Outfits */}
        <Link
          href="/closet?tab=outfits"
          className="p-3 rounded-2xl bg-[var(--background-secondary)] hover:bg-[var(--border-color)]/40 transition-all flex flex-col items-center justify-center group cursor-pointer active:scale-95"
        >
          <div className="flex items-center justify-center gap-1.5 text-[var(--foreground-secondary)] mb-1">
            <Layers className="w-4 h-4 text-[var(--brand-pink)]" />
            <span className="text-xs font-semibold">Outfits</span>
          </div>
          <div className="font-extrabold text-lg sm:text-xl text-[var(--foreground)] tracking-tight">
            {stats.outfitsCount}
          </div>
        </Link>
      </div>
    </div>
  );
}
