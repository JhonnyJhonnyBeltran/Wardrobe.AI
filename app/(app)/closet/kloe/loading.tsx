export default function KloeLoading() {
  return (
    <div className="fixed top-0 left-0 right-0 md:left-[72px] bottom-0 bg-[var(--background)] flex flex-col">
      {/* Floating 3-pill Apple Glass Header matching Kloe */}
      <div
        className="absolute top-0 left-0 right-0 z-20 px-4 flex items-center justify-between pointer-events-none"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
      >
        <div className="w-11 h-11 md:w-12 md:h-12 rounded-full apple-glass-bar skeleton-wave" />
        <div className="h-11 md:h-12 w-32 md:w-36 rounded-full apple-glass-bar skeleton-wave" />
        <div className="h-11 md:h-12 w-24 rounded-full apple-glass-bar skeleton-wave" />
      </div>

      {/* Chat Viewport */}
      <div className="flex-1 max-w-5xl mx-auto w-full px-4 md:px-6 pt-[calc(4.75rem+env(safe-area-inset-top,0px))] md:pt-24 space-y-6">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-full skeleton-wave shrink-0" />
          <div className="h-24 w-3/4 max-w-md rounded-3xl rounded-tl-sm skeleton-wave" />
        </div>
        <div className="flex flex-wrap gap-2 pl-10">
          <div className="h-8 w-44 rounded-full skeleton-wave" />
          <div className="h-8 w-36 rounded-full skeleton-wave" />
          <div className="h-8 w-40 rounded-full skeleton-wave" />
        </div>
      </div>

      {/* Bottom Input Pill */}
      <div
        className="px-4 pb-4 flex justify-center"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="max-w-sm md:max-w-2xl w-full h-12 rounded-full skeleton-wave" />
      </div>
    </div>
  );
}
