import { SkeletonCloset } from '@/components/Skeleton';

export default function ClosetLoading() {
  return (
    <div className="min-h-screen bg-[var(--background)] pb-28">
      {/* Exact Closet Sticky Glass Header: Kloe Hero Pill + Streak Flame Pill + 3 Tabs */}
      <div className="sticky top-0 z-30 apple-glass-bar !border-b-0 pb-2 pt-safe">
        <div className="max-w-7xl mx-auto px-4 pt-4 space-y-5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex-1 h-[78px] sm:h-[84px] rounded-full skeleton-wave" />
            <div className="h-[78px] sm:h-[84px] w-[78px] sm:w-[92px] rounded-full skeleton-wave shrink-0" />
          </div>
          <div className="flex items-center border-b border-[var(--border-color)]/60 pt-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex-1 min-h-[48px] flex items-center justify-center">
                <div className="w-6 h-6 rounded-md skeleton-wave" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Exact 3:4 Garment Grid (NO fake text lines below) */}
      <div className="max-w-7xl mx-auto pt-4 pb-4">
        <SkeletonCloset count={10} />
      </div>
    </div>
  );
}
