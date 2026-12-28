'use client';

const MAX_REPORTS_PER_SESSION = 5;
const reportedSignatures = new Set<string>();
let reportsSentThisSession = 0;

const IGNORED_PATTERNS = [
  'ResizeObserver loop',
  'AbortError',
  'The user aborted a request',
  'removeChild',
  'reportAllChanges',
  "reading 'startTime'",
  'Script error.',
  'ChunkLoadError',
  'Loading chunk',
];

function shouldIgnore(message: string): boolean {
  if (!message) return true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (/failed to fetch|load failed|networkerror|network request failed/i.test(message)) {
      return true;
    }
  }
  return IGNORED_PATTERNS.some((p) => message.includes(p));
}

export function reportClientCrash(
  source: 'GlobalErrorBoundary' | 'RouteErrorBoundary' | 'window.error' | 'unhandledrejection',
  error: unknown,
  extra?: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  if (reportsSentThisSession >= MAX_REPORTS_PER_SESSION) return;

  try {
    const errObj = error instanceof Error ? error : null;
    const rawMessage = errObj
      ? `${errObj.name}: ${errObj.message}`
      : typeof error === 'string'
      ? error
      : (() => {
          try {
            return JSON.stringify(error);
          } catch {
            return String(error);
          }
        })();

    const cleanMessage = (rawMessage || 'Unknown client error').trim().slice(0, 500);
    if (shouldIgnore(cleanMessage)) return;

    const pathname = window.location?.pathname || '/';
    const signature = `${source}|${pathname}|${cleanMessage.slice(0, 120)}`;
    if (reportedSignatures.has(signature)) return;

    reportedSignatures.add(signature);
    reportsSentThisSession += 1;

    const payload = JSON.stringify({
      category: 'auto_crash',
      message: `[${source}] ${cleanMessage}`,
      metadata: {
        source,
        pathname,
        href: window.location?.href?.slice(0, 300) || '',
        stack: errObj?.stack ? errObj.stack.slice(0, 1500) : undefined,
        userAgent: navigator.userAgent?.slice(0, 220),
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        online: navigator.onLine,
        timestamp: new Date().toISOString(),
        ...(extra || {}),
      },
    });

    if (typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const queued = navigator.sendBeacon('/api/feedback', blob);
      if (queued) return;
    }

    fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never throw
  }
}
