'use client';

/**
 * ProfileStatsBar - Contadores del Armario
 * Muestra los contadores limpios de prendas y outfits en diseño Apple minimalista.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shirt, Layers } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store/userStore';

export default function ProfileProgressBar() {
  const { user } = useUser();
  const [stats, setStats] = useState<{
    itemsCount: number;
    outfitsCount: number;
    loading: boolean;
  }>({
    itemsCount: 0,
    outfitsCount: 0,
    loading: true,
  });

  useEffect(() => {
    if (!user?.id) return;

    let isMounted = true;

    async function fetchStats() {
      try {
        const [itemsRes, outfitsRes] = await Promise.all([
          supabase
            .from('clothing_items')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user!.id),
          supabase
            .from('outfits')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user!.id),
        ]);

        if (isMounted) {
          setStats({
            itemsCount: itemsRes.count || 0,
            outfitsCount: outfitsRes.count || 0,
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
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 text-center">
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
