'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ChevronLeft, Loader2, Star } from 'lucide-react';
import { haptics } from '@/lib/haptic';
import { signInWithGoogleNativeOrWeb, signInWithAppleNativeOrWeb, initNativeOAuthListener } from '@/lib/auth/nativeOAuth';
import { useRouter } from 'next/navigation';
import { LANDING_TRANSLATIONS } from '@/lib/i18n/landingTranslations';
import { useLanguageStore } from '@/store/languageStore';
import LegalModal, { type LegalDocumentType } from '@/components/LegalModal';

/**
 * Renders a headline line where the key word uses Klozet's puffy bubble display font
 * (matching Kloe's bubble logo) in Klozet pink (#FF66C4), with zero purple or italic serif.
 */
function BubbleAccentLine({
  text,
  accentPosition = 'first',
  baseClassName = 'text-zinc-950',
  accentClassName = 'text-[#FF66C4]',
}: {
  text: string;
  accentPosition?: 'first' | 'last';
  baseClassName?: string;
  accentClassName?: string;
}) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const targetIdx = accentPosition === 'first' ? 0 : words.length - 1;

  return (
    <>
      {words.map((word, idx) => {
        const isAccent = idx === targetIdx;
        return (
          <React.Fragment key={`${word}-${idx}`}>
            {idx > 0 && ' '}
            {isAccent ? (
              <span
                className={`font-[family-name:var(--font-bubble)] font-bold text-[1.16em] tracking-[-0.01em] inline-block ${accentClassName}`}
              >
                {word}
              </span>
            ) : (
              <span className={baseClassName}>{word}</span>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}

export default function IosNativeLanding() {
  const router = useRouter();
  const { language } = useLanguageStore();
  const t = LANDING_TRANSLATIONS[language] || LANDING_TRANSLATIONS.es;

  const [activeSlide, setActiveSlide] = useState(0);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [legalModalType, setLegalModalType] = useState<LegalDocumentType>(null);
  const totalSlides = 5;

  // Global deep link listener for OAuth return
  useEffect(() => {
    initNativeOAuthListener(
      () => {
        router.push('/closet');
      },
      (err) => {
        console.warn('OAuth error:', err);
        setGoogleLoading(false);
      }
    );
  }, [router]);

  const handleNextSlide = () => {
    try { haptics.selection(); } catch {}
    if (activeSlide < totalSlides - 1) {
      setActiveSlide((prev) => prev + 1);
    }
  };

  const handlePrevSlide = () => {
    try { haptics.selection(); } catch {}
    if (activeSlide > 0) {
      setActiveSlide((prev) => prev - 1);
    }
  };

  const handleGoogleLogin = async () => {
    if (googleLoading || appleLoading) return;
    setGoogleLoading(true);
    try {
      try { haptics.tap(); } catch {}
      const res = await signInWithGoogleNativeOrWeb();
      if (!res.success && res.error) {
        setGoogleLoading(false);
      }
    } catch {
      setGoogleLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    if (appleLoading || googleLoading) return;
    setAppleLoading(true);
    try {
      try { haptics.tap(); } catch {}
      const res = await signInWithAppleNativeOrWeb();
      if (res.success) {
        if (typeof res.needsOnboarding === 'boolean') {
          router.push(res.needsOnboarding ? '/onboarding/preferences' : '/closet');
        }
      } else {
        setAppleLoading(false);
      }
    } catch {
      setAppleLoading(false);
    }
  };

  // Touch swipe support (disabled while LegalModal is open)
  const touchStartXRef = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => {
    if (legalModalType) return;
    touchStartXRef.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (legalModalType) return;
    const deltaX = touchStartXRef.current - e.changedTouches[0].clientX;
    if (deltaX > 40 && activeSlide < totalSlides - 1) {
      handleNextSlide();
    } else if (deltaX < -40 && activeSlide > 0) {
      handlePrevSlide();
    }
  };

  const f0Line1 = `${t.f0_title1_drop}${t.f0_title1_rest}`;
  const f0Line2 = `${t.f0_title2_drop}${t.f0_title2_rest}`;
  const f1Line1 = `${t.f1_title1_drop}${t.f1_title1_rest}`;
  const f1Line2 = `${t.f1_title2_drop}${t.f1_title2_rest}`;
  const f2Line1 = `${t.f2_title1_drop}${t.f2_title1_rest}`;
  const f2Line2 = `${t.f2_title2_drop}${t.f2_title2_rest}`;
  const f3Line1 = `${t.f3_title1_drop}${t.f3_title1_rest}`;
  const f3Line2 = `${t.f3_title2_drop}${t.f3_title2_rest}`;
  const f4Line1 = `${t.f4_title1_drop}${t.f4_title1_rest}`;
  const f4Line2 = `${t.f4_title2_drop}${t.f4_title2_rest}`;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        paddingTop: 'max(1.75rem, calc(env(safe-area-inset-top, 44px) + 0.25rem))',
        paddingBottom: 'max(1.25rem, calc(env(safe-area-inset-bottom, 0px) + 0.5rem))',
        colorScheme: 'light',
      }}
      className="fixed inset-0 w-screen h-screen bg-white text-zinc-950 flex flex-col justify-between px-4 sm:px-6 z-[999] overflow-hidden select-none"
    >
      {/* 1. SUBTLE KLOZET PINK AMBIENT BACKDROP (No purple, soft high-legibility tint) */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full pointer-events-none transition-opacity duration-700 -z-10"
        style={{
          background:
            activeSlide === 4
              ? 'radial-gradient(circle, rgba(255,102,196,0.10) 0%, rgba(255,102,196,0.03) 48%, rgba(255,255,255,0) 74%)'
              : 'radial-gradient(circle, rgba(255,102,196,0.13) 0%, rgba(255,102,196,0.04) 48%, rgba(255,255,255,0) 74%)',
        }}
      />

      {/* 2. SLIDES CONTAINER */}
      <div className="flex-1 w-full flex items-center justify-center relative overflow-hidden py-1 my-auto">
        <AnimatePresence mode="wait">
          {/* SLIDE 0: ARMARIO LLENO / NADA QUE PONERTE */}
          {activeSlide === 0 && (
            <motion.div
              key="slide-0"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h1 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] text-zinc-950">
                  {f0Line1}
                </h1>
                <h2 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] mt-0.5">
                  <BubbleAccentLine
                    text={f0Line2}
                    accentPosition="last"
                    baseClassName="text-[#E04A9F]"
                    accentClassName="text-[#FF66C4]"
                  />
                </h2>
              </div>

              <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed font-normal">
                {t.f0_desc}
              </p>

              {/* Floating Real Garments */}
              <div className="w-full max-w-[380px] sm:max-w-[430px] h-[260px] sm:h-[285px] relative flex items-center justify-center my-2 sm:my-3">
                {/* Left: Top Halter */}
                <motion.div
                  animate={{ y: [0, 7, 0], rotate: [-7, -5, -7] }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-1 top-3 w-28 sm:w-32 drop-shadow-md z-10 cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/top-halter-oliva.png"
                    alt={t.tag_top_halter}
                    width={220}
                    height={260}
                    className="w-full h-auto object-contain"
                    priority
                  />
                </motion.div>

                {/* Center Hero: Chaqueta Militar */}
                <motion.div
                  animate={{ y: [0, -9, 0], rotate: [2, 0, 2] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-44 sm:w-52 drop-shadow-[0_18px_32px_rgba(255,102,196,0.24)] cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/chaqueta-militar.png"
                    alt={t.tag_jacket_militar}
                    width={340}
                    height={340}
                    className="w-full h-auto object-contain"
                    priority
                  />
                </motion.div>

                {/* Right: Jeans Wide Leg */}
                <motion.div
                  animate={{ y: [0, 7, 0], rotate: [7, 9, 7] }}
                  transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute right-1 top-3 w-28 sm:w-32 drop-shadow-md z-10 cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/jeans-wide-mujer.png"
                    alt={t.tag_denim_wide}
                    width={220}
                    height={300}
                    className="w-full h-auto object-contain"
                    priority
                  />
                </motion.div>

                {/* Bottom Right: Zapatos Alaïa */}
                <motion.div
                  animate={{ y: [0, -6, 0], rotate: [-4, -2, -4] }}
                  transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                  className="absolute -bottom-1 right-6 sm:right-10 w-24 sm:w-28 drop-shadow-md z-25 cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/bailarinas-alaia.png"
                    alt={t.tag_alaia_strass}
                    width={180}
                    height={190}
                    className="w-full h-auto object-contain"
                  />
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SLIDE 1: TODA TU ROPA / EN UN TOQUE (Clean Apple-framed floating garment cards) */}
          {activeSlide === 1 && (
            <motion.div
              key="slide-1"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h2 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] text-zinc-950">
                  {f1Line1}
                </h2>
                <h3 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] mt-0.5">
                  <BubbleAccentLine
                    text={f1Line2}
                    accentPosition="last"
                    baseClassName="text-[#E04A9F]"
                    accentClassName="text-[#FF66C4]"
                  />
                </h3>
              </div>

              <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed font-normal">
                {t.f1_desc}
              </p>

              {/* Clean Floating Garment Cards Composition */}
              <div className="w-full max-w-[360px] sm:max-w-[420px] h-[270px] sm:h-[295px] relative flex items-center justify-center my-3">
                {/* Left Card: Jersey Punto */}
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-2 top-8 w-[112px] sm:w-[126px] aspect-[3/4] rounded-[22px] bg-white border border-zinc-200/80 shadow-[0_12px_28px_rgba(0,0,0,0.08)] p-2.5 flex items-center justify-center -rotate-6 z-10"
                >
                  <Image
                    src="/landing/piezas/jersey-rayas-hombre.png"
                    alt={t.tag_jersey_punto}
                    width={200}
                    height={220}
                    className="w-full h-full object-contain mix-blend-multiply"
                  />
                </motion.div>

                {/* Center Hero Card: Top Plisado with refined pink scan sweep */}
                <motion.div
                  animate={{ y: [0, 6, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-[166px] sm:w-[186px] aspect-[3/4] rounded-[28px] bg-white border border-[#FF66C4]/25 shadow-[0_20px_42px_rgba(255,102,196,0.18)] p-3.5 flex items-center justify-center overflow-hidden"
                >
                  <Image
                    src="/landing/piezas/top-halter-oliva.png"
                    alt={t.tag_top_plisado}
                    width={300}
                    height={340}
                    className="w-full h-full object-contain mix-blend-multiply"
                    priority
                  />
                  <motion.div
                    animate={{ top: ['6%', '92%', '6%'] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#FF66C4] to-transparent shadow-[0_0_12px_rgba(255,102,196,0.75)] pointer-events-none"
                  />
                </motion.div>

                {/* Right Card: Replica GAT Sneakers */}
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 4.7, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
                  className="absolute right-2 top-8 w-[112px] sm:w-[126px] aspect-[3/4] rounded-[22px] bg-white border border-zinc-200/80 shadow-[0_12px_28px_rgba(0,0,0,0.08)] p-2.5 flex items-center justify-center rotate-6 z-10"
                >
                  <Image
                    src="/landing/piezas/zapatillas-margiela.png"
                    alt={t.tag_replica_gat}
                    width={200}
                    height={220}
                    className="w-full h-full object-contain mix-blend-multiply"
                  />
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SLIDE 2: QUÉ ME PONGO / KLOE TE AYUDA */}
          {activeSlide === 2 && (
            <motion.div
              key="slide-2"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h2 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] text-zinc-950">
                  {f2Line1}
                </h2>
                <h3 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] mt-0.5">
                  <BubbleAccentLine
                    text={f2Line2}
                    accentPosition="first"
                    baseClassName="text-[#E04A9F]"
                    accentClassName="text-[#FF66C4]"
                  />
                </h3>
              </div>

              <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed font-normal">
                {t.f2_desc}
              </p>

              {/* Kloe Mascot & Dialogue Bubbles */}
              <div className="w-full max-w-[380px] sm:max-w-[430px] h-[250px] sm:h-[280px] relative flex flex-col items-center justify-center my-2 sm:my-3">
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-10 w-36 h-36 sm:w-42 sm:h-42 flex items-center justify-center"
                >
                  <Image
                    src="/landing/kloe-grande-landing.png"
                    alt="Kloe Estilista"
                    width={280}
                    height={280}
                    className="w-full h-auto object-contain"
                    priority
                  />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="absolute top-1 left-1 bg-white/95 backdrop-blur-md border border-zinc-200/90 rounded-2xl rounded-bl-xs px-3.5 py-2 shadow-md max-w-[210px] sm:max-w-[240px] text-left z-20"
                >
                  <p className="text-[11px] sm:text-xs font-semibold text-zinc-800 leading-snug">
                    {t.f2_chat_user}
                  </p>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="absolute bottom-2 right-1 bg-[#FF66C4] text-white rounded-2xl rounded-tr-xs px-4 py-2.5 shadow-md max-w-[220px] sm:max-w-[250px] text-left z-20"
                >
                  <div className="flex items-center gap-1 mb-0.5">
                    <Star className="w-3 h-3 text-white" />
                    <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider">Kloe</span>
                  </div>
                  <p className="text-[11px] sm:text-xs font-medium text-white/95 leading-snug">
                    {t.f2_chat_kloe}
                  </p>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SLIDE 3: MONTA TU FIT / LISTO PARA HOY */}
          {activeSlide === 3 && (
            <motion.div
              key="slide-3"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h2 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] text-zinc-950">
                  {f3Line1}
                </h2>
                <h3 className="text-[28px] sm:text-4xl font-bold tracking-tight leading-[1.08] mt-0.5">
                  <BubbleAccentLine
                    text={f3Line2}
                    accentPosition="last"
                    baseClassName="text-[#E04A9F]"
                    accentClassName="text-[#FF66C4]"
                  />
                </h3>
              </div>

              <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed font-normal">
                {t.f3_desc}
              </p>

              {/* Moodboard Real Editorial Outfits */}
              <div className="w-full max-w-[380px] sm:max-w-[430px] h-[250px] sm:h-[280px] relative flex items-center justify-center my-2 sm:my-3">
                <motion.div
                  animate={{ y: [0, 7, 0], rotate: [-8, -6, -8] }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-2 w-32 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-zinc-200/90 shadow-lg -rotate-8 p-1.5 z-10"
                >
                  <Image
                    src="/landing/outfits/mujer-halter-alaia.jpg"
                    alt={t.tag_look_mujer}
                    fill
                    className="object-contain p-1.5"
                  />
                </motion.div>

                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-40 sm:w-46 aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-zinc-200/90 shadow-xl p-1.5"
                >
                  <Image
                    src="/landing/outfits/hombre-militar-margiela.png"
                    alt={t.tag_lienzo_hoy}
                    fill
                    className="object-contain p-1.5"
                  />
                </motion.div>

                <motion.div
                  animate={{ y: [0, 7, 0], rotate: [8, 6, 8] }}
                  transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute right-2 w-32 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-zinc-200/90 shadow-lg rotate-8 p-1.5 z-15"
                >
                  <Image
                    src="/landing/outfits/mujer-rayas-miumiu-byredo.jpg"
                    alt={t.tag_look_diario}
                    fill
                    className="object-contain p-1.5"
                  />
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SLIDE 4: VÍSTETE MEJOR / DISFRUTA TU ROPA (300% bigger logo, crisp contrast, LegalModal) */}
          {activeSlide === 4 && (
            <motion.div
              key="slide-4"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto px-2"
            >
              {/* Klozet Bubble Logo — 300% larger on mobile */}
              <div className="mb-5">
                <Image
                  src="/landing/klozet-nombre-grande.png"
                  alt="Klozet"
                  width={480}
                  height={160}
                  className="h-28 sm:h-32 w-auto object-contain mx-auto"
                  priority
                />
              </div>

              <div className="flex flex-col items-center">
                <h2 className="text-[30px] sm:text-4xl font-bold tracking-tight leading-[1.08] text-zinc-950">
                  {f4Line1}
                </h2>
                <h3 className="text-[30px] sm:text-4xl font-bold tracking-tight leading-[1.08] mt-1">
                  <BubbleAccentLine
                    text={f4Line2}
                    accentPosition="first"
                    baseClassName="text-[#E04A9F]"
                    accentClassName="text-[#FF66C4]"
                  />
                </h3>
              </div>

              <p className="mt-3 text-sm text-zinc-700 max-w-xs sm:max-w-sm leading-relaxed font-normal">
                {t.f4_desc}
              </p>

              {/* Iniciar sesión (Login directo) */}
              <Link
                href="/auth?mode=login"
                onClick={() => { try { haptics.tap(); } catch {} }}
                className="mt-6 py-2 text-center text-xs sm:text-sm font-medium text-zinc-700 hover:text-zinc-950 transition-colors"
              >
                ¿Ya tienes cuenta? <span className="font-bold text-zinc-950 underline underline-offset-2">Iniciar sesión</span>
              </Link>

              {/* Legal Modal Triggers (in-app modal instead of external / settings redirect) */}
              <p className="mt-2 text-[11px] text-zinc-500">
                Al continuar, aceptas nuestros{' '}
                <button
                  type="button"
                  onClick={() => {
                    try { haptics.tap(); } catch {}
                    setLegalModalType('terms');
                  }}
                  className="underline underline-offset-2 font-medium text-zinc-700 hover:text-zinc-950 cursor-pointer"
                >
                  Términos
                </button>{' '}
                y{' '}
                <button
                  type="button"
                  onClick={() => {
                    try { haptics.tap(); } catch {}
                    setLegalModalType('privacy');
                  }}
                  className="underline underline-offset-2 font-medium text-zinc-700 hover:text-zinc-950 cursor-pointer"
                >
                  Privacidad
                </button>
                .
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. BOTTOM NAVIGATION: DOTS + ACTION BUTTONS */}
      <footer className="w-full flex flex-col items-center gap-3 z-20 pb-1 sm:pb-2">
        {/* Slide Dots */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                try { haptics.selection(); } catch {}
                setActiveSlide(idx);
              }}
              className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                activeSlide === idx
                  ? 'w-7 sm:w-8 bg-[#FF66C4]'
                  : 'w-2 bg-zinc-200 hover:bg-zinc-300'
              }`}
              aria-label={`Ir al paso ${idx + 1}`}
            />
          ))}
        </div>

        {/* Slides 0-3: Atrás + Continuar */}
        {activeSlide < totalSlides - 1 ? (
          <div className="w-full max-w-xs sm:max-w-sm flex items-center gap-2.5">
            <AnimatePresence>
              {activeSlide > 0 && (
                <motion.button
                  key="landing-back-btn"
                  type="button"
                  initial={{ opacity: 0, scale: 0.88, width: 0 }}
                  animate={{ opacity: 1, scale: 1, width: 'auto' }}
                  exit={{ opacity: 0, scale: 0.88, width: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  onClick={handlePrevSlide}
                  className="h-12 sm:h-13 px-4.5 sm:px-5 rounded-full bg-zinc-100 hover:bg-zinc-200 active:scale-95 border border-zinc-200/90 text-zinc-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
                  aria-label="Volver a la pantalla anterior"
                >
                  <ChevronLeft className="w-4 h-4 text-zinc-700" />
                  <span>Atrás</span>
                </motion.button>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={handleNextSlide}
              className="flex-1 h-12 sm:h-13 rounded-full kz-pink-surface text-white font-bold text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              <span>Continuar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* Slide 4 (Final): Continuar con Apple + Continuar con Google + Atrás (left) & Empezar gratis (right) */
          <div className="w-full max-w-xs sm:max-w-sm flex flex-col gap-2">
            <button
              type="button"
              onClick={handleAppleLogin}
              disabled={appleLoading || googleLoading}
              className="w-full h-12 sm:h-13 rounded-full bg-black hover:bg-zinc-900 text-white shadow-sm flex items-center justify-center gap-2.5 text-xs sm:text-sm font-bold transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              {appleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                </svg>
              )}
              <span>Continuar con Apple</span>
            </button>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={googleLoading || appleLoading}
              className="w-full h-12 sm:h-13 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200 shadow-sm flex items-center justify-center gap-3 text-xs sm:text-sm font-bold text-zinc-900 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-zinc-600" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              )}
              <span>Continuar con Google</span>
            </button>

            <div className="w-full flex items-center gap-2.5">
              <button
                type="button"
                onClick={handlePrevSlide}
                className="h-12 sm:h-13 px-4.5 sm:px-5 rounded-full bg-zinc-100 hover:bg-zinc-200 active:scale-95 border border-zinc-200/90 text-zinc-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
                aria-label="Volver a la pantalla anterior"
              >
                <ChevronLeft className="w-4 h-4 text-zinc-700" />
                <span>Atrás</span>
              </button>

              <Link
                href="/auth?mode=register"
                onClick={() => { try { haptics.tap(); } catch {} }}
                className="flex-1 h-12 sm:h-13 rounded-full kz-pink-surface text-white font-bold text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <span>Empezar gratis</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}
      </footer>

      {/* In-app Privacy Policy & Terms of Service Modal */}
      <LegalModal type={legalModalType} onClose={() => setLegalModalType(null)} />
    </div>
  );
}
