'use client';

import React from 'react';
import { Grid3x3, Bookmark, Shirt } from 'lucide-react';

interface SkeletonProps {
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Base Skeleton with smooth Instagram wave shimmer
 */
export function Skeleton({ className = '', style }: SkeletonProps) {
  return (
    <div
      className={`skeleton-wave ${className}`}
      style={style}
    />
  );
}

/**
 * Card skeleton with wave shimmer and optional contextual caption lines
 */
export function SkeletonCard({
  className = '',
  height = 260,
  aspectClass,
  withContext = false,
}: {
  className?: string;
  height?: number | string;
  aspectClass?: string;
  withContext?: boolean;
}) {
  return (
    <div className={`w-full overflow-hidden rounded-[20px] kz-surface-card flex flex-col ${className}`}>
      <div
        className={`w-full skeleton-wave ${withContext ? 'rounded-t-[20px] rounded-b-none' : 'rounded-[20px]'} ${aspectClass || ''}`}
        style={aspectClass ? undefined : { height: typeof height === 'number' ? `${height}px` : height }}
      />
      {withContext && (
        <div className="p-2.5 space-y-1.5">
          <div className="h-3.5 w-3/4 rounded-full skeleton-wave" />
          <div className="h-2.5 w-1/2 rounded-full skeleton-wave opacity-65" />
        </div>
      )}
    </div>
  );
}

/**
 * Closet Grid/List Skeleton matching real garment cards (NO text below in grid)
 */
export function SkeletonCloset({
  count = 10,
  viewMode = 'grid',
  aspectClass = 'aspect-[3/4]',
  className = '',
}: {
  count?: number;
  viewMode?: 'grid' | 'list';
  aspectClass?: string;
  className?: string;
}) {
  if (viewMode === 'list') {
    return (
      <div className={`w-full px-4 space-y-3 ${className}`}>
        {[...Array(count)].map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 kz-surface-card p-3 rounded-[20px]"
          >
            <div className="w-16 h-16 rounded-[14px] skeleton-wave shrink-0" />
            <div className="flex-1 space-y-2 min-w-0">
              <div className="h-4 w-36 rounded-md skeleton-wave" />
              <div className="h-3 w-24 rounded-md skeleton-wave opacity-65" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`w-full ${className}`}>
      <div className="px-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
        {[...Array(count)].map((_, i) => (
          <div
            key={i}
            className={`w-full ${aspectClass} rounded-[20px] kz-surface-card skeleton-wave`}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Pinterest-style Masonry Grid Skeleton for Profile (Staggered varied heights)
 */
export function SkeletonProfileGrid({ count = 9, className = '' }: { count?: number; className?: string }) {
  const heights = [260, 310, 220, 290, 250, 330, 230, 300, 270];
  const items = Array.from({ length: count }, (_, i) => heights[i % heights.length]);
  return (
    <div className={`w-full p-2 md:p-4 ${className}`}>
      {/* Mobile 2-column layout */}
      <div className="grid grid-cols-2 gap-2.5 md:hidden items-start">
        <div className="flex flex-col gap-2.5">
          {items.filter((_, i) => i % 2 === 0).map((h, i) => (
            <div key={`pm-l-${i}`} className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          ))}
        </div>
        <div className="flex flex-col gap-2.5">
          {items.filter((_, i) => i % 2 === 1).map((h, i) => (
            <div key={`pm-r-${i}`} className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          ))}
        </div>
      </div>

      {/* Desktop 3-Column Masonry matching .profile-masonry-grid */}
      <div className="hidden md:block profile-masonry-grid">
        {items.map((h, i) => (
          <div
            key={`pd-${i}`}
            className="w-full break-inside-avoid mb-4 rounded-[20px] skeleton-wave"
            style={{ height: `${h}px` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Profile Skeleton 1:1 with real Profile (own) and Public Profile (public)
 */
export function SkeletonProfile({
  variant = 'own',
  className = '',
}: {
  variant?: 'own' | 'public';
  className?: string;
}) {
  const isPublic = variant === 'public';
  return (
    <div className={`w-full min-h-screen bg-[var(--background)] pb-24 ${className}`}>
      {/* Top Header Bar */}
      {isPublic ? (
        <header className="sticky top-0 z-30 apple-glass-bar pt-safe">
          <div className="flex items-center justify-between px-4 h-14 w-full md:max-w-[70%] mx-auto">
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full skeleton-wave" />
              <div className="h-5 w-28 rounded-full skeleton-wave" />
            </div>
            <div className="w-6 h-6 rounded-full skeleton-wave" />
          </div>
        </header>
      ) : (
        <header className="md:hidden sticky top-0 z-30 apple-glass-bar pt-safe">
          <div className="flex items-center justify-between px-4 h-14 w-full mx-auto">
            <div className="w-6 h-6 rounded-full skeleton-wave" />
            <div className="h-5 w-28 rounded-full skeleton-wave" />
            <div className="w-6 h-6 rounded-full skeleton-wave" />
          </div>
        </header>
      )}

      <main className="w-full md:max-w-[70%] mx-auto">
        <div className={isPublic ? 'px-5 pt-6' : 'px-5 pt-6 md:pt-10 lg:pt-12'}>
          {/* Avatar + Stats Header */}
          <div className="flex items-center gap-8 mb-6">
            <div className="w-24 h-24 rounded-full skeleton-wave shrink-0" />
            <div className="flex-1 flex justify-around">
              <div className="flex flex-col items-center gap-1.5">
                <div className="h-5 w-8 rounded skeleton-wave" />
                <div className="h-3 w-10 rounded skeleton-wave opacity-60" />
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <div className="h-5 w-8 rounded skeleton-wave" />
                <div className="h-3 w-14 rounded skeleton-wave opacity-60" />
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <div className="h-5 w-8 rounded skeleton-wave" />
                <div className="h-3 w-12 rounded skeleton-wave opacity-60" />
              </div>
            </div>
          </div>

          {/* User Name, Handle, Bio & Action Buttons */}
          {isPublic ? (
            <div className="pb-6 border-b border-[var(--border-color)]">
              <div className="h-4 w-32 rounded skeleton-wave mb-1.5" />
              <div className="h-3.5 w-48 rounded skeleton-wave opacity-70" />
              <div className="flex gap-2 mt-4">
                <div className="flex-1 h-9 rounded-lg skeleton-wave" />
                <div className="w-10 h-9 rounded-lg skeleton-wave shrink-0" />
                <div className="w-10 h-9 rounded-lg skeleton-wave shrink-0" />
              </div>
            </div>
          ) : (
            <div className="pb-3">
              <div className="h-5 w-36 rounded-md skeleton-wave mb-1.5" />
              <div className="h-3.5 w-24 rounded-md skeleton-wave opacity-75 mb-2" />
              <div className="h-3.5 w-52 rounded-md skeleton-wave opacity-60 mb-4" />
              <div className="flex items-center gap-3 mt-4 mb-4">
                <div className="flex-1 h-11 rounded-full skeleton-wave" />
                <div className="hidden md:block h-11 w-36 rounded-full skeleton-wave shrink-0" />
              </div>
            </div>
          )}
        </div>

        {/* Profile Tabs */}
        <div
          className={`flex sticky ${isPublic ? 'top-14' : 'top-14 md:top-0'} z-20 bg-[var(--background)] border-b border-[var(--border-color)]/60`}
        >
          <div className="relative flex-1 flex items-center justify-center py-3 text-[var(--brand-pink)]">
            <Grid3x3 className="w-6 h-6 opacity-40" />
            <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-[var(--brand-pink)]" />
          </div>
          <div className="flex-1 flex items-center justify-center py-3 text-[var(--foreground-tertiary)]">
            {isPublic ? (
              <Shirt className="w-6 h-6 opacity-30" />
            ) : (
              <Bookmark className="w-6 h-6 opacity-30" />
            )}
          </div>
        </div>

        {/* Posts Masonry Grid */}
        <SkeletonProfileGrid count={9} />
      </main>
    </div>
  );
}

/**
 * Feed Skeleton with Wave Animation (Mobile 2-col parallel + Desktop .masonry-grid)
 */
export function SkeletonFeed({ count = 10, className = '' }: { count?: number; className?: string }) {
  const baseHeights = [240, 300, 210, 280, 260, 320, 220, 290, 250, 310];
  const items = Array.from({ length: count }, (_, i) => baseHeights[i % baseHeights.length]);
  return (
    <div className={`w-full ${className}`}>
      {/* Mobile 2-column layout */}
      <div className="grid grid-cols-2 gap-2.5 md:hidden items-start">
        <div className="flex flex-col gap-2.5">
          {items.filter((_, i) => i % 2 === 0).map((h, i) => (
            <div key={`m-l-${i}`} className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          ))}
        </div>
        <div className="flex flex-col gap-2.5">
          {items.filter((_, i) => i % 2 === 1).map((h, i) => (
            <div key={`m-r-${i}`} className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          ))}
        </div>
      </div>

      {/* Desktop Masonry matching .masonry-grid */}
      <div className="hidden md:block masonry-grid">
        {items.map((h, i) => (
          <div key={`d-${i}`} className="break-inside-avoid mb-6">
            <div className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Search Page Skeleton matching Mobile 2-col parallel + Desktop .masonry-grid
 */
export function SkeletonSearch({ count = 10, className = '' }: { count?: number; className?: string }) {
  const baseHeights = [220, 280, 250, 300, 210, 290, 240, 310, 230, 270];
  const items = Array.from({ length: count }, (_, i) => baseHeights[i % baseHeights.length]);
  return (
    <div className={`w-full ${className}`}>
      <div className="grid grid-cols-2 gap-2.5 md:hidden items-start">
        <div className="flex flex-col gap-2.5">
          {items.filter((_, i) => i % 2 === 0).map((h, i) => (
            <div key={`sm-l-${i}`} className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          ))}
        </div>
        <div className="flex flex-col gap-2.5">
          {items.filter((_, i) => i % 2 === 1).map((h, i) => (
            <div key={`sm-r-${i}`} className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          ))}
        </div>
      </div>

      <div className="hidden md:block masonry-grid">
        {items.map((h, i) => (
          <div key={`sd-${i}`} className="break-inside-avoid mb-6">
            <div className="w-full rounded-[20px] skeleton-wave" style={{ height: `${h}px` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * User Search Results Skeleton (List of users with avatar, text, button)
 */
export function SkeletonUserList({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3 w-full">
      {[...Array(count)].map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 p-3 bg-[var(--background-secondary)] rounded-xl border border-[var(--border-color)]"
        >
          <div className="w-12 h-12 rounded-full skeleton-wave shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5 min-w-0">
            <div className="h-4 w-32 rounded skeleton-wave" />
            <div className="h-3 w-20 rounded skeleton-wave opacity-60" />
          </div>
          <div className="w-20 h-9 rounded-full skeleton-wave shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Notifications Skeleton List matching real read rows (no heavy box border, w-10 avatar, h-6 pill)
 */
export function SkeletonNotifications({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-3 w-full">
      {[...Array(count)].map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3 rounded-2xl">
          <div className="w-10 h-10 rounded-full skeleton-wave shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5 min-w-0">
            <div className="h-3.5 w-4/5 rounded skeleton-wave" />
            <div className="h-3 w-1/4 rounded skeleton-wave opacity-60" />
          </div>
          {i % 2 === 0 ? (
            <div className="w-10 h-10 rounded-md skeleton-wave shrink-0" />
          ) : (
            <div className="w-16 h-6 rounded-full skeleton-wave shrink-0" />
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Post Detail Page Skeleton 1:1 with app/(app)/post/[id]/page.tsx
 */
export function SkeletonPostDetail() {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[var(--background)] flex flex-col">
      {/* Mobile Author Bar */}
      <div className="flex md:hidden items-center justify-between px-4 py-3 border-b border-[var(--border-color)]/50 bg-[var(--background)]/90 backdrop-blur-md sticky top-0 z-40 pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-full skeleton-wave shrink-0" />
          <div className="h-3.5 w-24 rounded-md skeleton-wave" />
          <div className="h-6 w-16 rounded-full skeleton-wave" />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full skeleton-wave" />
          <div className="w-5 h-5 rounded-full skeleton-wave" />
        </div>
      </div>

      {/* Main 2-Column Desktop / Mobile Stacked Layout */}
      <div className="flex flex-col md:flex-row w-full flex-1 md:h-screen overflow-hidden">
        {/* Left: Media Area */}
        <div className="w-full md:flex-1 md:h-screen bg-[var(--background)] md:bg-[var(--background-secondary)]/30 flex-shrink-0 flex items-center justify-center">
          <div className="w-full aspect-[3/4] md:w-auto md:h-full md:aspect-[3/4] max-h-[85vh] md:max-h-screen rounded-none skeleton-wave" />
        </div>

        {/* Right: Author (desktop), Actions, Caption, Comments, Composer */}
        <div className="flex flex-col w-full min-w-0 md:w-[440px] lg:w-[480px] xl:w-[520px] md:h-screen bg-[var(--background)] pb-[72px] md:pb-0 border-l border-[var(--border-color)]/50 flex-shrink-0">
          {/* Desktop Author Header */}
          <div className="hidden md:flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]/50 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full skeleton-wave shrink-0" />
              <div className="h-4 w-28 rounded-md skeleton-wave" />
              <div className="h-6 w-16 rounded-full skeleton-wave" />
            </div>
            <div className="w-6 h-6 rounded-full skeleton-wave" />
          </div>

          {/* Action Bar */}
          <div className="border-b border-[var(--border-color)]/60 px-4 py-3 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-5">
              <div className="w-6 h-6 rounded-md skeleton-wave" />
              <div className="w-6 h-6 rounded-md skeleton-wave" />
              <div className="w-6 h-6 rounded-md skeleton-wave" />
              <div className="w-6 h-6 rounded-md skeleton-wave" />
            </div>
            <div className="w-7 h-7 rounded-md skeleton-wave" />
          </div>

          {/* Scrollable Caption & Comments */}
          <div className="flex-1 overflow-hidden">
            <div className="px-4 py-4 space-y-2">
              <div className="h-3.5 w-3/4 rounded skeleton-wave" />
              <div className="h-3.5 w-1/2 rounded skeleton-wave opacity-70" />
            </div>
            <div className="px-4 py-4 border-t border-[var(--border-color)]/60 space-y-4">
              <div className="h-4 w-28 rounded skeleton-wave" />
              {[...Array(4)].map((_, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full skeleton-wave shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-4/5 rounded skeleton-wave" />
                    <div className="h-2.5 w-24 rounded skeleton-wave opacity-60" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Bottom Composer */}
          <div className="hidden md:flex items-center gap-3 px-4 py-4 border-t border-[var(--border-color)]/60 flex-shrink-0">
            <div className="w-6 h-6 rounded-full skeleton-wave shrink-0" />
            <div className="h-10 flex-1 rounded-full skeleton-wave" />
            <div className="h-4 w-14 rounded skeleton-wave" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Create Outfit Skeleton 1:1 with mobile 3-col selection step & desktop split studio
 */
export function SkeletonCreateOutfit() {
  return (
    <div className="min-h-screen w-full bg-[var(--background)] flex flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-30 apple-glass-bar border-b border-[var(--border-color)]/60"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="h-14 px-4 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full skeleton-wave" />
            <div className="h-5 w-32 rounded-full skeleton-wave" />
          </div>
          <div className="h-6 w-14 lg:w-32 rounded-full skeleton-wave" />
        </div>
      </header>

      {/* Mobile Step 1 (Selection 3-col grid) */}
      <div className="flex-1 flex flex-col gap-4 p-4 pb-24 lg:hidden">
        <div className="rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] p-4 space-y-3">
          <div className="h-10 w-full rounded-xl skeleton-wave" />
          <div className="flex gap-2">
            <div className="h-7 w-20 rounded-full skeleton-wave" />
            <div className="h-7 w-20 rounded-full skeleton-wave" />
            <div className="h-7 w-20 rounded-full skeleton-wave" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[...Array(9)].map((_, i) => (
            <div key={i} className="w-full aspect-[3/4] rounded-2xl skeleton-wave" />
          ))}
        </div>
      </div>

      {/* Desktop Split Studio */}
      <div className="hidden lg:flex flex-1 gap-8 px-8 py-5">
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <div className="rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] p-4 space-y-3">
            <div className="h-10 w-full rounded-xl skeleton-wave" />
            <div className="flex gap-2">
              <div className="h-7 w-20 rounded-full skeleton-wave" />
              <div className="h-7 w-20 rounded-full skeleton-wave" />
              <div className="h-7 w-20 rounded-full skeleton-wave" />
            </div>
          </div>
          <div className="flex-1 rounded-3xl bg-[var(--card-bg)]/50 border border-[var(--border-color)]/50 p-6">
            <div className="grid grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5">
              {[...Array(12)].map((_, i) => (
                <div key={i} className="w-full aspect-[3/4] rounded-2xl skeleton-wave" />
              ))}
            </div>
          </div>
        </div>
        <div className="w-[460px] xl:w-[500px] shrink-0 flex flex-col gap-4">
          <div className="h-11 w-full rounded-2xl skeleton-wave" />
          <div className="w-full aspect-[3/4] max-h-[540px] min-h-[440px] rounded-3xl skeleton-wave" />
          <div className="h-44 w-full rounded-2xl skeleton-wave" />
          <div className="h-14 w-full rounded-2xl skeleton-wave" />
        </div>
      </div>
    </div>
  );
}

/**
 * Settings Page Skeleton matching mobile & desktop grouped cards
 */
export function SkeletonSettings() {
  return (
    <div className="min-h-screen w-full bg-[var(--background)] pb-24">
      <header className="md:hidden sticky top-0 z-30 apple-glass-bar pt-safe">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="w-8 h-8 rounded-full skeleton-wave" />
          <div className="h-5 w-24 rounded-full skeleton-wave" />
          <div className="w-8 h-8" />
        </div>
      </header>
      <div className="max-w-4xl mx-auto px-4 py-4 md:py-8 space-y-4">
        <div className="hidden md:block h-8 w-36 rounded-lg skeleton-wave mb-4" />
        {[120, 180, 140, 120, 100].map((h, i) => (
          <div
            key={i}
            className="w-full rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] skeleton-wave"
            style={{ height: `${h}px` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Outfit Detail Page Skeleton with Wave Shimmer (Left Canvas + Right Garments & Details)
 */
export function SkeletonOutfitDetail() {
  return (
    <div className="min-h-screen w-full bg-[var(--background)] flex flex-col">
      {/* Header Skeleton */}
      <div className="sticky top-0 z-50 w-full bg-[var(--background)]/85 backdrop-blur-xl border-b border-[var(--border-color)]/50 pt-safe h-16 flex items-center justify-between px-4 max-w-7xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full skeleton-wave" />
          <div className="w-8 h-8 rounded-full skeleton-wave" />
          <div className="h-4 w-28 rounded-md skeleton-wave" />
        </div>
      </div>

      {/* Main 2-Column Desktop / Mobile Stacked Layout */}
      <div className="w-full flex flex-col md:flex-row md:h-[calc(100vh-64px)] md:justify-center overflow-hidden bg-[var(--background)]">
        {/* Left: Canvas Area */}
        <div className="w-full aspect-[3/4] md:w-auto md:h-full md:aspect-[3/4] md:max-w-[calc(100%-400px)] shrink-0 p-4 flex items-center justify-center border-b md:border-b-0 md:border-r border-[var(--border-color)]">
          <div className="w-full h-full rounded-3xl skeleton-wave" />
        </div>

        {/* Right: Details & Garments Grid */}
        <div className="w-full md:w-[400px] lg:w-[450px] p-4 md:p-6 space-y-6 flex flex-col overflow-y-auto">
          {/* Title & Badge */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="h-7 w-48 rounded-lg skeleton-wave" />
              <div className="h-6 w-20 rounded-full skeleton-wave" />
            </div>
            <div className="h-4 w-3/4 rounded skeleton-wave opacity-70" />
          </div>

          {/* Garments Grid Skeleton */}
          <div className="space-y-4">
            <div className="h-5 w-40 rounded skeleton-wave" />
            <div className="grid grid-cols-2 gap-3">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="aspect-square rounded-2xl skeleton-wave" />
              ))}
            </div>
          </div>

          {/* Related Posts Skeleton */}
          <div className="space-y-3 pt-4 border-t border-[var(--border-color)]">
            <div className="h-5 w-32 rounded skeleton-wave" />
            <div className="grid grid-cols-2 gap-3">
              <div className="aspect-square rounded-xl skeleton-wave" />
              <div className="aspect-square rounded-xl skeleton-wave" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

