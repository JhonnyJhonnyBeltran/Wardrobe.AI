'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Home, Search, Heart, UserRound, RotateCw } from 'lucide-react';
import { reportClientCrash } from '@/lib/telemetry/reportClientCrash';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isReloading, setIsReloading] = useState(false);

  useEffect(() => {
    console.error('[ErrorBoundary] Runtime error or offline state intercepted:', error);
    reportClientCrash('RouteErrorBoundary', error, { digest: error?.digest });
    const handleOnline = () => {
      try {
        reset();
      } catch {}
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [error, reset]);

  const handleReload = () => {
    setIsReloading(true);
    try {
      reset();
    } catch {}
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <div
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))',
      }}
      className="fixed inset-0 w-screen h-screen bg-[var(--background)] text-[var(--foreground)] flex flex-col justify-between px-4 sm:px-6 z-[9999] overflow-hidden select-none"
    >
      {/* 1. Native Header with official Klozet logo and Embedded Reload Action */}
      <header className="w-full flex items-center justify-between py-2 border-b border-[var(--border)] z-10">
        <Image
          src="/landing/klozet-nombre-grande.png"
          alt="Klozet"
          width={120}
          height={38}
          className="h-7 w-auto object-contain"
          priority
        />
        <button
          type="button"
          onClick={handleReload}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface-hover)] border border-[var(--border)] text-xs font-bold text-[var(--foreground)] transition-all active:scale-95 cursor-pointer"
        >
          <RotateCw className={`w-3.5 h-3.5 text-[var(--brand-pink,#FF66C4)] ${isReloading ? 'animate-spin' : ''}`} />
          <span>Recargar</span>
        </button>
      </header>

      {/* 2. Embedded App Skeleton Grid */}
      <div className="flex-1 w-full max-w-md mx-auto grid grid-cols-2 gap-3 py-4 overflow-hidden pointer-events-none">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className="w-full aspect-[3/4] rounded-3xl bg-[var(--surface)] border border-[var(--border)] animate-pulse"
          />
        ))}
      </div>

      {/* 3. Real Bottom TabBar Structure (Home, Search, Klozet, Heart, Profile) */}
      <nav
        aria-label="Navegación principal"
        className="w-full max-w-sm mx-auto z-10 select-none pb-[env(safe-area-inset-bottom)]"
      >
        <div className="relative flex justify-between items-center h-[58px] px-2 rounded-full apple-glass-bar">
          {/* Home */}
          <button
            type="button"
            onClick={handleReload}
            className="flex-1 flex justify-center items-center h-full text-zinc-500 hover:text-black cursor-pointer"
            aria-label="Inicio"
          >
            <Home className="w-[23px] h-[23px]" strokeWidth={1.8} />
          </button>

          {/* Search */}
          <button
            type="button"
            onClick={handleReload}
            className="flex-1 flex justify-center items-center h-full text-zinc-500 hover:text-black cursor-pointer"
            aria-label="Buscar"
          >
            <Search className="w-[23px] h-[23px]" strokeWidth={1.8} />
          </button>

          {/* Center Klozet Logo Mark */}
          <button
            type="button"
            onClick={handleReload}
            className="flex-1 flex justify-center items-center h-full cursor-pointer"
            aria-label="Armario"
          >
            <div className="w-[26px] h-[28px] relative flex items-center justify-center">
              <Image
                src="/klzt-pink.png"
                alt="Klozet"
                width={26}
                height={28}
                className="object-contain w-full h-full"
              />
            </div>
          </button>

          {/* Notifications */}
          <button
            type="button"
            onClick={handleReload}
            className="flex-1 flex justify-center items-center h-full text-zinc-500 hover:text-black cursor-pointer"
            aria-label="Notificaciones"
          >
            <Heart className="w-[23px] h-[23px]" strokeWidth={1.8} />
          </button>

          {/* Profile */}
          <button
            type="button"
            onClick={handleReload}
            className="flex-1 flex justify-center items-center h-full text-zinc-500 hover:text-black cursor-pointer"
            aria-label="Perfil"
          >
            <UserRound className="w-[23px] h-[23px]" strokeWidth={1.8} />
          </button>
        </div>
      </nav>
    </div>
  );
}
