'use client';

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  Loader2,
  MessageCircle,
  Bookmark,
  Ban,
  Minus,
  ShieldCheck,
  X,
} from 'lucide-react';
import KloeMascot from '@/components/KloeMascot';
import { MAX_PER_DAY_FREE, MAX_PER_DAY_PREMIUM } from '@/lib/closy/rateLimiter';
import type { RevenueCatPlanPricing } from '@/lib/revenuecat/client';

const FLOATING_GARMENTS = [
  { src: '/landing/piezas/chaqueta-militar.png', cls: 'top-16 -left-8 w-28 h-28 sm:w-32 sm:h-32 -rotate-12', dy: -10, dur: 6.2 },
  { src: '/landing/piezas/gafas-miumiu.png', cls: 'top-24 -right-6 w-24 h-24 sm:w-28 sm:h-28 rotate-12', dy: 12, dur: 7.1 },
  { src: '/landing/piezas/bolso-ante-beige.png', cls: 'top-[42%] -left-10 w-28 h-28 sm:w-32 sm:h-32 rotate-6', dy: -12, dur: 7.8 },
  { src: '/landing/piezas/jersey-rayas-hombre.png', cls: 'top-[48%] -right-10 w-32 h-32 sm:w-36 sm:h-36 -rotate-6', dy: 10, dur: 6.8 },
  { src: '/landing/piezas/jeans-wide-mujer.png', cls: 'bottom-28 -left-8 w-28 h-28 sm:w-32 sm:h-32 rotate-12', dy: -9, dur: 7.4 },
  { src: '/landing/piezas/zapatillas-margiela.png', cls: 'bottom-24 -right-6 w-28 h-28 sm:w-32 sm:h-32 -rotate-12', dy: 11, dur: 6.5 },
];

export const PAYWALL_FEATURES = [
  {
    icon: MessageCircle,
    title: `Hasta ${MAX_PER_DAY_PREMIUM} conversaciones diarias con Kloe`,
    desc: `El máximo diario completo disponible (en lugar de las ${MAX_PER_DAY_FREE} gratuitas).`,
  },
  {
    icon: Bookmark,
    title: 'Pásale a Kloe prendas y looks guardados',
    desc: 'Adjunta cualquier prenda o look guardado para recibir asesoría al instante.',
  },
  {
    icon: Ban,
    title: 'Feed limpio sin anuncios',
    desc: 'Explora looks en tu feed y en búsquedas sin tarjetas promocionales.',
  },
];

interface ComparisonRow {
  label: string;
  free: boolean | string;
  pro: boolean | string;
  highlight?: boolean;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    label: 'Armario digital y outfits ilimitados',
    free: true,
    pro: true,
  },
  {
    label: 'Calendario, racha y widgets',
    free: true,
    pro: true,
  },
  {
    label: 'Conversaciones diarias con Kloe',
    free: `${MAX_PER_DAY_FREE}/día`,
    pro: `${MAX_PER_DAY_PREMIUM}/día`,
    highlight: true,
  },
  {
    label: 'Pásale prendas y looks guardados a Kloe',
    free: false,
    pro: true,
    highlight: true,
  },
  {
    label: 'Feed limpio sin anuncios',
    free: false,
    pro: true,
    highlight: true,
  },
];

export function PaywallFloatingGarments({ className = '' }: { className?: string }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={`pointer-events-none select-none overflow-hidden ${className}`} aria-hidden="true">
      {FLOATING_GARMENTS.map((item, idx) => (
        <motion.img
          key={item.src}
          src={item.src}
          alt=""
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  y: [0, item.dy, 0],
                }
          }
          transition={{
            duration: item.dur,
            repeat: Infinity,
            repeatType: 'reverse',
            ease: 'easeInOut',
            delay: idx * 0.35,
          }}
          className={`absolute object-contain opacity-25 dark:opacity-20 blur-[4px] ${item.cls}`}
        />
      ))}
    </div>
  );
}

interface KlozetPaywallContentProps {
  selectedPlan: 'monthly' | 'yearly';
  onSelectPlan: (plan: 'monthly' | 'yearly') => void;
  pricing: RevenueCatPlanPricing;
  loading: boolean;
  restoring: boolean;
  isNative: boolean;
  onStartCheckout: () => void;
  onRestorePurchases: () => void;
  onDismiss: () => void;
  onOpenWidgetsPage?: () => void;
  onboardingMode?: boolean;
  trialDays?: number;
}

/**
 * Clean Klozet Pro Paywall (shared across Onboarding, KloeProModal & /premium):
 * - Small floating X fixed top-left (no bulky top header bar)
 * - Clean borderless card-style Free vs Pro comparison table
 * - Annual (3-day free trial) & Monthly plan cards
 * - Pinned bottom glass CTA dock + Restore Purchases link
 */
export default function KlozetPaywallContent({
  selectedPlan,
  onSelectPlan,
  pricing,
  loading,
  restoring,
  isNative,
  onStartCheckout,
  onRestorePurchases,
  onDismiss,
  onboardingMode = false,
  trialDays = 3,
}: KlozetPaywallContentProps) {
  const [showCloseButton, setShowCloseButton] = useState(!onboardingMode);

  useEffect(() => {
    if (!onboardingMode) {
      setShowCloseButton(true);
      return;
    }
    const timer = setTimeout(() => setShowCloseButton(true), 2500);
    return () => clearTimeout(timer);
  }, [onboardingMode]);

  const activePrice = selectedPlan === 'yearly' ? pricing.yearlyPrice : pricing.monthlyPrice;
  const activeOriginalPrice =
    selectedPlan === 'yearly' ? pricing.yearlyOriginalPrice : pricing.monthlyOriginalPrice;
  const activePeriod = selectedPlan === 'yearly' ? '/año' : '/mes';

  const renderCell = (val: boolean | string, isPro: boolean) => {
    if (typeof val === 'string') {
      return (
        <span
          className={`text-xs font-bold tabular-nums ${
            isPro ? 'text-[var(--brand-pink)]' : 'text-[var(--foreground-secondary)]'
          }`}
        >
          {val}
        </span>
      );
    }
    if (val) {
      return (
        <span
          className={`inline-flex items-center justify-center w-5 h-5 rounded-full ${
            isPro
              ? 'bg-[var(--brand-pink)]/15 text-[var(--brand-pink)]'
              : 'bg-[var(--background-secondary)] text-[var(--foreground-secondary)]'
          }`}
        >
          <Check className="w-3 h-3 stroke-[3]" />
        </span>
      );
    }
    return <Minus className="w-3.5 h-3.5 text-[var(--foreground-tertiary)]/60 mx-auto" />;
  };

  return (
    <div className="relative z-10 flex flex-col h-full max-h-[100dvh] md:max-h-[92vh] w-full overflow-hidden">
      {/* Small Fixed Close Button Top-Left Only (no top header bar) */}
      {showCloseButton && (
        <motion.button
          type="button"
          initial={onboardingMode ? { opacity: 0, scale: 0.85 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.22 }}
          onClick={onDismiss}
          style={{ top: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
          className="fixed md:absolute left-4 z-40 w-8 h-8 rounded-full bg-[var(--card-bg)]/90 backdrop-blur-md border border-[var(--border-color)] hover:border-[var(--brand-pink)]/45 flex items-center justify-center text-[var(--foreground)] transition-all active:scale-95 cursor-pointer shadow-xs"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </motion.button>
      )}

      {/* Scrollable Body */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-auto scroll-rubber-band scroll-smooth"
        style={{
          WebkitOverflowScrolling: 'touch',
          paddingTop: 'max(3.25rem, calc(env(safe-area-inset-top, 0px) + 2.75rem))',
        }}
      >
        <div className="max-w-md md:max-w-lg mx-auto w-full px-4 sm:px-6 pb-6">
          {/* Compact Brand Hero */}
          <div className="flex flex-col items-center text-center mb-5">
            <KloeMascot
              mood="excited"
              size="lg"
              variant="pink"
              interactive
              className="-rotate-3 mb-2"
            />
            <h2 className="font-display text-[28px] sm:text-[32px] font-bold tracking-tight leading-tight text-[var(--foreground)]">
              Klozet Pro
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[var(--foreground-secondary)] mt-1">
              Saca todo el partido a Kloe y a tu armario
            </p>
          </div>

          {/* Clean Borderless Card-Style Comparison Table: Klozet Free vs Klozet Pro */}
          <div className="rounded-3xl bg-[var(--card-bg)]/95 border border-[var(--border-color)] p-4 sm:p-5 mb-5 shadow-xs">
            {/* Table Column Headers */}
            <div className="grid grid-cols-[1fr_56px_56px] items-center gap-2 pb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--foreground-tertiary)]">
                Qué incluye
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--foreground-secondary)] text-center">
                Gratis
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-pink)] text-center">
                Pro
              </span>
            </div>

            {/* Clean Rows — zero cell grid lines */}
            <div className="space-y-3">
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_56px_56px] items-center gap-2 py-0.5"
                >
                  <span
                    className={`text-xs sm:text-[13px] leading-snug ${
                      row.highlight
                        ? 'font-semibold text-[var(--foreground)]'
                        : 'font-medium text-[var(--foreground-secondary)]'
                    }`}
                  >
                    {row.label}
                  </span>
                  <div className="flex items-center justify-center">
                    {renderCell(row.free, false)}
                  </div>
                  <div className="flex items-center justify-center">
                    {renderCell(row.pro, true)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Plan Selector Cards: Annual (3 days free) + Monthly */}
          <div className="space-y-3 pt-1">
            {/* Yearly Card */}
            <div
              onClick={() => onSelectPlan('yearly')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPlan('yearly');
                }
              }}
              className={`relative rounded-2xl border-2 px-4 py-4 pt-5 cursor-pointer transition-all backdrop-blur-md active:scale-[0.99] ${
                selectedPlan === 'yearly'
                  ? 'border-[var(--brand-pink)] bg-[var(--card-bg)]/95 shadow-[0_10px_28px_-10px_rgba(255,102,196,0.28)]'
                  : 'border-[var(--border-color)] bg-[var(--card-bg)]/85 hover:border-[var(--brand-pink)]/45'
              }`}
            >
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3.5 py-0.5 rounded-full kz-pink-surface border border-white/25 text-white text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                Más popular
              </span>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[var(--foreground)]">Plan Anual</span>
                    <span className="text-xs font-semibold text-[var(--foreground-tertiary)] line-through tabular-nums">
                      {pricing.yearlyOriginalPrice}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="font-display text-2xl font-bold text-[var(--foreground)] tabular-nums">
                      {pricing.yearlyPrice}
                    </span>
                    <span className="text-xs font-medium text-[var(--foreground-secondary)]">/año</span>
                  </div>
                  <p className="text-[11px] font-semibold text-[var(--brand-pink)] mt-0.5">
                    {trialDays} días gratis · {pricing.yearlyMonthlyPrice} tras la prueba
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="px-3 py-1.5 rounded-full kz-pink-surface border border-white/25 text-white text-xs font-bold whitespace-nowrap">
                    -{pricing.yearlyDiscountPercent}%
                  </span>
                  <div
                    className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center ${
                      selectedPlan === 'yearly'
                        ? 'border-[var(--brand-pink)] bg-[var(--brand-pink)]'
                        : 'border-[var(--border-color)]'
                    }`}
                  >
                    {selectedPlan === 'yearly' && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                  </div>
                </div>
              </div>
            </div>

            {/* Monthly Card */}
            <div
              onClick={() => onSelectPlan('monthly')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPlan('monthly');
                }
              }}
              className={`rounded-2xl border-2 px-4 py-3.5 cursor-pointer transition-all flex items-center justify-between gap-3 backdrop-blur-md active:scale-[0.99] ${
                selectedPlan === 'monthly'
                  ? 'border-[var(--brand-pink)] bg-[var(--card-bg)]/95 shadow-[0_8px_24px_-10px_rgba(255,102,196,0.22)]'
                  : 'border-[var(--border-color)] bg-[var(--card-bg)]/85 hover:border-[var(--brand-pink)]/45'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[var(--foreground)]">Plan Mensual</span>
                  <span className="text-xs font-semibold text-[var(--foreground-tertiary)] line-through tabular-nums">
                    {pricing.monthlyOriginalPrice}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="font-display text-xl font-bold text-[var(--foreground)] tabular-nums">
                    {pricing.monthlyPrice}
                  </span>
                  <span className="text-xs font-medium text-[var(--foreground-secondary)]">/mes</span>
                </div>
                <p className="text-[11px] text-[var(--foreground-secondary)] mt-0.5">
                  Cancela cuando quieras
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="px-2.5 py-1 rounded-full bg-[var(--brand-pink)]/12 border border-[var(--brand-pink)]/30 text-[var(--brand-pink-dark,#ED4C9E)] dark:text-[var(--brand-pink)] text-[11px] font-bold whitespace-nowrap">
                  -{pricing.monthlyDiscountPercent}%
                </span>
                <div
                  className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    selectedPlan === 'monthly'
                      ? 'border-[var(--brand-pink)] bg-[var(--brand-pink)]'
                      : 'border-[var(--border-color)]'
                  }`}
                >
                  {selectedPlan === 'monthly' && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pinned Bottom Checkout Dock */}
      <footer className="shrink-0 z-30 apple-glass-bar border-t border-[var(--border-color)]/70 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-4 md:rounded-b-[36px]">
        <div className="max-w-md md:max-w-lg mx-auto">
          <button
            type="button"
            onClick={onStartCheckout}
            disabled={loading || restoring}
            className="w-full h-12 px-5 rounded-full kz-pink-surface border border-white/25 text-white font-bold text-sm hover:scale-[1.01] active:scale-[0.98] flex items-center justify-center gap-2 transition-all disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Conectando...</span>
              </>
            ) : selectedPlan === 'yearly' ? (
              <span>Probar {trialDays} días gratis</span>
            ) : (
              <span className="flex items-center justify-center gap-2 flex-wrap">
                <span>Continuar</span>
                <span className="text-white/75 line-through text-xs font-medium tabular-nums">
                  {activeOriginalPrice}
                </span>
                <span className="tabular-nums">
                  {activePrice}
                  {activePeriod}
                </span>
              </span>
            )}
          </button>

          <div className="flex flex-col items-center gap-1 mt-2.5 text-[11px] text-[var(--foreground-secondary)] text-center font-medium">
            <div className="flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                {selectedPlan === 'yearly'
                  ? `Luego ${pricing.yearlyPrice}/año (${pricing.yearlyMonthlyPrice}) · Cancela cuando quieras`
                  : `Renovable automáticamente · Cancela cuando quieras`}
              </span>
            </div>
            <button
              type="button"
              onClick={onRestorePurchases}
              disabled={restoring || loading}
              className="text-[11px] font-semibold text-[var(--foreground-tertiary)] hover:text-[var(--brand-pink)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {restoring ? 'Restaurando compras...' : 'Restaurar compras'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
