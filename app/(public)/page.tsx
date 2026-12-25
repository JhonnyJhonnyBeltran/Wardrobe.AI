'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowRight, 
  ChevronDown, 
  Globe, 
  Star
} from 'lucide-react';
import { useUser } from '@/store';
import { triggerHaptic } from '@/lib/haptic';
import { useLanguageStore, SUPPORTED_LANGUAGES } from '@/store/languageStore';
import { LANDING_TRANSLATIONS } from '@/lib/i18n/landingTranslations';
import { Capacitor } from '@capacitor/core';
import IosNativeLanding from '@/components/native/IosNativeLanding';

function detectMobileOrNative(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
    if ((window.navigator as any).standalone === true) return true;
    return window.innerWidth < 768;
  } catch {
    return false;
  }
}

export default function LandingPage() {
  const router = useRouter();
  const { user } = useUser();
  const { initLanguage } = useLanguageStore();
  const [isMobileOrNative, setIsMobileOrNative] = useState<boolean>(detectMobileOrNative);

  // If already logged in, redirect straight to closet (never stay on landing)
  useEffect(() => {
    if (user) {
      router.replace('/closet');
    }
  }, [user, router]);

  useEffect(() => {
    initLanguage();
    const handleResize = () => setIsMobileOrNative(detectMobileOrNative());
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [initLanguage]);

  // Logged-in users should never see the landing
  if (user) {
    return null;
  }

  // Separate Mobile/Native Landing vs Desktop Web Scroll Landing
  if (isMobileOrNative) {
    return <IosNativeLanding />;
  }

  return <DesktopWebLanding />;
}

/**
 * Renders a headline line where ONLY the single key word uses Klozet's extra-chunky
 * round bubble font (Bagel Fat One, matching Kloe's logo) in pink (#FF66C4).
 * Every other word in the title stays pure black (text-zinc-950).
 */
function BubbleAccentLine({
  text,
  accentPosition = 'first',
}: {
  text: string;
  accentPosition?: 'first' | 'last';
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
                style={{ fontFamily: 'var(--font-bubble-chunky), var(--font-bubble-fallback), cursive' }}
                className="font-normal text-[1.36em] tracking-[0.01em] leading-[0.95] inline-block -rotate-1 text-[#FF66C4] align-baseline"
              >
                {word}
              </span>
            ) : (
              <span className="text-zinc-950">{word}</span>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}

function DesktopWebLanding() {
  const { user } = useUser();
  const { language, setLanguage } = useLanguageStore();
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);

  const t = LANDING_TRANSLATIONS[language] || LANDING_TRANSLATIONS.es;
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
  const totalFrames = 5;
  const isAnimatingRef = useRef(false);
  const touchStartYRef = useRef(0);

  // Frame switcher with debounce
  const goToFrame = (index: number) => {
    if (isAnimatingRef.current) return;
    isAnimatingRef.current = true;
    setCurrentFrame(Math.max(0, Math.min(totalFrames - 1, index)));
    try {
      triggerHaptic('light');
    } catch {}
    setTimeout(() => {
      isAnimatingRef.current = false;
    }, 600);
  };

  const nextFrame = () => goToFrame(currentFrame + 1);
  const prevFrame = () => goToFrame(currentFrame - 1);

  // Wheel listener
  const handleWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 25) return;
    if (e.deltaY > 0) {
      if (currentFrame < totalFrames - 1) nextFrame();
    } else {
      if (currentFrame > 0) prevFrame();
    }
  };

  // Touch swipe gestures
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaY = touchStartYRef.current - e.changedTouches[0].clientY;
    if (Math.abs(deltaY) > 35) {
      if (deltaY > 0) {
        if (currentFrame < totalFrames - 1) nextFrame();
      } else {
        if (currentFrame > 0) prevFrame();
      }
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        nextFrame();
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        prevFrame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentFrame]);

  // Framer Motion Animation Variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.09,
        delayChildren: 0.04,
      },
    },
    exit: {
      opacity: 0,
      y: -10,
      transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  const itemFadeUp = {
    hidden: { opacity: 0, y: 20, scale: 0.98 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  const itemFloatIn = (xOffset = 0, yOffset = 0, rotation = 0) => ({
    hidden: { opacity: 0, x: xOffset, y: yOffset + 18, rotate: rotation - 8, scale: 0.9 },
    visible: {
      opacity: 1,
      x: 0,
      y: 0,
      rotate: rotation,
      scale: 1,
      transition: { 
        type: 'spring' as const, 
        stiffness: 280, 
        damping: 22, 
        mass: 0.85 
      },
    },
  });

  // Force light mode on Landing Page (never dark); ThemeProvider manages restoration on other routes
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }, []);

  return (
    <div 
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      data-no-translate="true"
      style={{ colorScheme: 'light', backgroundColor: '#ffffff', color: '#09090b' }}
      className="h-[100dvh] min-h-[100dvh] w-screen overflow-hidden bg-white text-zinc-900 selection:bg-[var(--brand-pink,#FF66C4)] selection:text-white flex flex-col justify-between fixed inset-0 select-none antialiased"
    >
      {/* 1. TOP BAR WITH LOGO AND AUTH BUTTONS (Desktop Web Header) */}
      <header 
        style={{
          paddingTop: 'max(1.25rem, env(safe-area-inset-top, 0px))',
          paddingLeft: 'max(1.5rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(1.5rem, env(safe-area-inset-right, 0px))',
        }}
        className="fixed top-0 left-0 right-0 z-50 px-6 sm:px-10 py-4 flex items-center justify-between pointer-events-none"
      >
        {/* Left: Brand Logo (Se oculta en el último frame junto a los botones) */}
        <div className={`pointer-events-auto flex items-center gap-2 transition-opacity duration-300 ${currentFrame === 4 ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          <Link href="/" className="inline-block transition-transform active:scale-95">
            <Image 
              src="/landing/klozet-nombre-grande.png" 
              alt="Klozet" 
              width={145} 
              height={46} 
              className="h-8 sm:h-10 w-auto object-contain" 
              priority
            />
          </Link>
        </div>

        {/* Right: Language Selector + Auth Buttons */}
        <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-4">
          {/* Subtle Apple Glass Language Switcher (Always accessible) */}
          <div className="relative pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                setIsLangMenuOpen((prev) => !prev);
                triggerHaptic('light');
              }}
              className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-full bg-white/90 backdrop-blur-md border border-zinc-200/90 shadow-xs hover:border-zinc-300 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-800 hover:text-black transition-all active:scale-95 cursor-pointer"
              aria-label="Seleccionar idioma"
              title="Language"
            >
              <Globe className="w-4 h-4 text-zinc-600" />
              <span className="uppercase text-xs font-bold tracking-wide">{language}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 ${isLangMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {isLangMenuOpen && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setIsLangMenuOpen(false)} 
                />
                <div className="absolute right-0 mt-2 w-40 py-1.5 bg-white/95 backdrop-blur-xl border border-zinc-200/90 rounded-2xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                  {SUPPORTED_LANGUAGES.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setLanguage(opt.code);
                        setIsLangMenuOpen(false);
                        triggerHaptic('light');
                      }}
                      className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        language === opt.code
                          ? 'font-bold text-[var(--brand-pink,#FF66C4)] bg-pink-50/60'
                          : 'font-medium text-zinc-700 hover:bg-zinc-100/80 hover:text-zinc-950'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-sm">{opt.flag}</span>
                        <span>{opt.nativeName}</span>
                      </span>
                      {language === opt.code && <span className="text-xs font-bold text-[var(--brand-pink,#FF66C4)]">✓</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Auth Buttons (Hidden gracefully on the final frame where big CTAs live) */}
          <div className={`flex items-center gap-2 sm:gap-3.5 transition-opacity duration-300 ${currentFrame === 4 ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            {user ? (
              <Link 
                href="/closet" 
                className="px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-base font-bold bg-[var(--brand-pink,#FF66C4)] text-white hover:opacity-95 transition-all shadow-sm active:scale-95 flex items-center gap-1.5"
              >
                <span>{t.myCloset}</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </Link>
            ) : (
              <>
                <Link 
                  href="/auth" 
                  className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-base font-bold text-zinc-950 hover:text-black bg-white backdrop-blur-md border border-zinc-200 shadow-sm transition-all active:scale-95"
                >
                  {t.login}
                </Link>
                <Link 
                  href="/auth" 
                  className="px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-base font-bold bg-[var(--brand-pink,#FF66C4)] text-white hover:opacity-95 transition-all shadow-sm active:scale-95 flex items-center gap-1.5"
                >
                  <span>{t.register}</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 2. SUBTLE KLOZET PINK AMBIENT BACKDROP (Brand-pure pink, zero purple) */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] sm:w-[860px] h-[520px] sm:h-[860px] rounded-full pointer-events-none transition-opacity duration-700 -z-10"
        style={{
          background:
            currentFrame === 4
              ? 'radial-gradient(circle, rgba(255,102,196,0.10) 0%, rgba(255,102,196,0.03) 48%, rgba(255,255,255,0) 74%)'
              : 'radial-gradient(circle, rgba(255,102,196,0.14) 0%, rgba(255,102,196,0.04) 48%, rgba(255,255,255,0) 74%)',
        }}
      />

      {/* 2B. SUBTLE VERTICAL SLIDE INDICATOR */}
      <nav
        aria-label="Secciones"
        className="fixed right-5 top-1/2 -translate-y-1/2 z-40 hidden md:flex flex-col items-center gap-2.5"
      >
        {Array.from({ length: totalFrames }).map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => goToFrame(idx)}
            aria-label={`Slide ${idx + 1}`}
            className={`rounded-full transition-all duration-300 cursor-pointer ${
              currentFrame === idx
                ? 'w-2 h-6 bg-[#FF66C4]'
                : 'w-2 h-2 bg-zinc-300 hover:bg-zinc-400'
            }`}
          />
        ))}
      </nav>

      {/* 3. SUBTLE WATERMARK BACKGROUND */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-[450px] sm:max-w-[900px] opacity-[0.03] pointer-events-none -z-10 transition-transform duration-700">
        <Image 
          src="/landing/klozet-nombre-grande.png" 
          alt="" 
          role="presentation"
          aria-hidden="true"
          width={720} 
          height={230} 
          sizes="(max-width: 640px) 360px, 720px"
          className="w-full h-auto object-contain"
        />
      </div>

      {/* 4. MAIN FLUID STAGE */}
      <main className="w-full h-full relative overflow-hidden flex items-center justify-center">
        <AnimatePresence mode="wait">
          
          {/* ======================================================== */}
          {/* FRAME 0: ARMARIO LLENO - NADA QUE PONERTE */}
          {/* ======================================================== */}
          {currentFrame === 0 && (
            <motion.div
              key="frame-0"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar flex flex-col items-center text-center px-4 sm:px-8 z-10 pt-16 sm:pt-20 pb-8 max-w-4xl mx-auto"
            >
              <div className="my-auto w-full flex flex-col items-center gap-3 sm:gap-4 py-2">
                {/* Headline matching Mobile Landing Typography */}
                <motion.div variants={itemFadeUp} className="flex flex-col items-center">
                  <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-[4.25rem] font-bold tracking-tight leading-[1.08] text-zinc-950">
                    {f0Line1}
                  </h1>
                  <h2 className="text-4xl sm:text-5xl md:text-6xl lg:text-[4.25rem] font-bold tracking-tight leading-[1.08] text-zinc-950 mt-0.5 sm:mt-1">
                    <BubbleAccentLine text={f0Line2} accentPosition="last" />
                  </h2>
                </motion.div>

                {/* Narrative Text */}
                <motion.p 
                  variants={itemFadeUp}
                  className="text-xs sm:text-sm md:text-base text-zinc-600 max-w-xs sm:max-w-md font-normal leading-relaxed"
                >
                  {t.f0_desc}
                </motion.p>

                {/* Central Floating Fashion Cluster with Organic Spring Motion */}
                <motion.div 
                  variants={itemFadeUp}
                  className="w-full max-w-[320px] sm:max-w-[500px] md:max-w-[600px] lg:max-w-[660px] h-[180px] sm:h-[235px] md:h-[265px] relative flex items-center justify-center my-1"
                >
                  {/* Flank Top-Left: Jersey Punto Rayas (Hombre) */}
                  <motion.div 
                    variants={itemFloatIn(-50, -18, -10)}
                    animate={{ y: [0, -7, 0], rotate: [-10, -8, -10] }}
                    transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut', delay: 0.1 }}
                    whileHover={{ scale: 1.1, rotate: -4 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute left-0 md:left-2 top-0 w-16 sm:w-22 md:w-28 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/jersey-rayas-hombre.png" 
                      alt="Jersey Punto Rayas" 
                      width={180} 
                      height={160} 
                      className="w-full h-auto object-contain -rotate-10" 
                      priority 
                    />
                  </motion.div>

                  {/* Left: Top Halter Oliva (Mujer) */}
                  <motion.div 
                    variants={itemFloatIn(-35, 10, -8)}
                    animate={{ y: [0, 8, 0], rotate: [-8, -6, -8] }}
                    transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.08, rotate: -3 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute left-4 sm:left-14 md:left-20 top-3 sm:top-5 w-18 sm:w-24 md:w-30 drop-shadow-md z-10 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/top-halter-oliva.png" 
                      alt="Top Halter Plisado" 
                      width={180} 
                      height={220} 
                      className="w-full h-auto object-contain -rotate-8" 
                      priority 
                    />
                  </motion.div>

                  {/* Center Hero: Chaqueta Militar Oliva (Hombre) */}
                  <motion.div 
                    variants={itemFloatIn(0, -6, 2)}
                    animate={{ y: [0, -10, 0], rotate: [2, 0, 2] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.07, rotate: 0 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => triggerHaptic('light')}
                    className="relative z-20 w-30 sm:w-42 md:w-48 drop-shadow-[0_16px_32px_rgba(255,102,196,0.28)] cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/chaqueta-militar.png" 
                      alt="Chaqueta Militar" 
                      width={320} 
                      height={320} 
                      className="w-full h-auto object-contain rotate-2 transition-transform duration-500" 
                      priority 
                    />
                  </motion.div>

                  {/* Right: Jeans Wide Leg (Mujer) */}
                  <motion.div 
                    variants={itemFloatIn(35, 10, 8)}
                    animate={{ y: [0, 7, 0], rotate: [8, 10, 8] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.08, rotate: 4 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute right-4 sm:right-14 md:right-20 top-3 sm:top-5 w-16 sm:w-24 md:w-28 drop-shadow-md z-10 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/jeans-wide-mujer.png" 
                      alt="Jeans Wide Leg" 
                      width={180} 
                      height={260} 
                      className="w-full h-auto object-contain rotate-8" 
                      priority 
                    />
                  </motion.div>

                  {/* Flank Top-Right: Reloj Cartier Tank */}
                  <motion.div 
                    variants={itemFloatIn(55, -18, 12)}
                    animate={{ y: [0, -8, 0], rotate: [12, 10, 12] }}
                    transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                    whileHover={{ scale: 1.12, rotate: 6 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute right-0 md:right-2 top-0 w-10 sm:w-14 md:w-16 drop-shadow-md z-25 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/reloj-cartier-tank.png" 
                      alt="Reloj Cartier Tank" 
                      width={140} 
                      height={220} 
                      className="w-full h-auto object-contain rotate-12" 
                      priority 
                    />
                  </motion.div>

                  {/* Flank Bottom-Left: Bolso Ante Beige */}
                  <motion.div 
                    variants={itemFloatIn(-45, 25, -10)}
                    animate={{ y: [0, 8, 0], rotate: [-10, -7, -10] }}
                    transition={{ duration: 4.7, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
                    whileHover={{ scale: 1.1, rotate: -5 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden md:block absolute left-0 bottom-0 w-20 md:w-26 drop-shadow-md z-25 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bolso-ante-beige.png" 
                      alt="Bolso Ante Beige" 
                      width={200} 
                      height={200} 
                      className="w-full h-auto object-contain -rotate-10" 
                      priority 
                    />
                  </motion.div>

                  {/* Bottom-Right: Bailarinas Alaïa */}
                  <motion.div 
                    variants={itemFloatIn(25, 20, -6)}
                    animate={{ y: [0, -6, 0], rotate: [-6, -4, -6] }}
                    transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.1, rotate: -2 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute bottom-0 right-2 sm:right-4 md:right-6 w-16 sm:w-22 md:w-26 drop-shadow-lg z-30 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bailarinas-alaia.png" 
                      alt="Bailarinas Alaïa" 
                      width={200} 
                      height={180} 
                      className="w-full h-auto object-contain -rotate-6" 
                      priority 
                    />
                  </motion.div>
                </motion.div>

                {/* Primary CTA Button with Spring Hover */}
                <motion.div variants={itemFadeUp} className="z-30 mt-2">
                  <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                    <Link
                      href={user ? "/closet" : "/auth"}
                      className="px-7 sm:px-8 py-3 rounded-full font-bold text-sm bg-[var(--brand-pink,#FF66C4)] text-white hover:opacity-95 transition-all shadow-md shadow-[var(--brand-pink,#FF66C4)]/20 inline-flex items-center gap-2 group"
                    >
                      <span>{user ? t.f0_cta_closet : t.f0_cta_start}</span>
                      <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </motion.div>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* ======================================================== */}
          {/* FRAME 1: DIGITALIZACIÓN & RECORTE AL TOQUE */}
          {/* ======================================================== */}
          {currentFrame === 1 && (
            <motion.div
              key="frame-1"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar flex flex-col md:flex-row items-center justify-between px-4 sm:px-8 md:px-12 lg:px-24 z-10 pt-16 sm:pt-20 md:pt-0 pb-12 sm:pb-8 md:pb-0 max-w-6xl mx-auto"
            >
              <div className="w-full my-auto flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-8 md:gap-12">
                {/* Left Column: Headline matching Mobile Landing Typography */}
                <div className="w-full md:w-1/2 text-center md:text-left flex flex-col justify-center z-20">
                  <motion.h2 
                    variants={itemFadeUp}
                    className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950"
                  >
                    {f1Line1}
                  </motion.h2>
                  <motion.h3 
                    variants={itemFadeUp}
                    className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950 mt-1"
                  >
                    <BubbleAccentLine text={f1Line2} accentPosition="last" />
                  </motion.h3>
                  <motion.p 
                    variants={itemFadeUp}
                    className="mt-4 text-xs sm:text-sm md:text-base text-zinc-600 leading-relaxed max-w-xs sm:max-w-md mx-auto md:mx-0 font-normal"
                  >
                    {t.f1_desc}
                  </motion.p>
                </div>

                {/* Right Column: Laser Scan Showcase with Spring Animation */}
                <div className="w-full md:w-1/2 h-[220px] sm:h-[300px] md:h-[420px] relative flex items-center justify-center z-10 max-w-[310px] sm:max-w-[420px] md:max-w-none">
                  
                  {/* Top-Left: Jersey Punto Rayas (Hombre) */}
                  <motion.div 
                    variants={itemFloatIn(-40, -15, -8)}
                    animate={{ y: [0, -7, 0], rotate: [-8, -6, -8] }}
                    transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.1, rotate: -4 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute left-0 sm:left-2 top-2 md:top-4 w-16 sm:w-24 md:w-32 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/jersey-rayas-hombre.png" 
                      alt="Jersey Punto Rayas" 
                      width={200} 
                      height={180} 
                      className="w-full h-auto object-contain -rotate-8" 
                    />
                  </motion.div>

                  {/* Bottom-Left: Zapatillas Margiela Replica (Hombre) */}
                  <motion.div 
                    variants={itemFloatIn(-30, 20, -10)}
                    animate={{ y: [0, 6, 0], rotate: [-10, -8, -10] }}
                    transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.08, rotate: -6 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute left-2 md:left-4 bottom-2 md:bottom-4 w-16 sm:w-22 md:w-26 drop-shadow-md z-10 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/zapatillas-margiela.png" 
                      alt="Zapatillas Margiela Replica" 
                      width={160} 
                      height={220} 
                      className="w-full h-auto object-contain -rotate-10" 
                    />
                  </motion.div>

                  {/* Center Hero: Top Halter Plisado with Laser Scanner */}
                  <motion.div 
                    variants={itemFloatIn(0, -6, 2)}
                    animate={{ y: [0, 8, 0], rotate: [2, 0, 2] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => triggerHaptic('light')}
                    className="relative z-20 w-28 sm:w-40 md:w-48 drop-shadow-[0_16px_32px_rgba(255,102,196,0.28)] cursor-pointer"
                  >
                    <div className="relative overflow-hidden rounded-2xl p-1">
                      <Image 
                        src="/landing/piezas/top-halter-oliva.png" 
                        alt="Top Halter Plisado" 
                        width={320} 
                        height={320} 
                        className="w-full h-auto object-contain rotate-2" 
                        priority
                      />

                      {/* Smooth Glowing Laser Sweep Line */}
                      <motion.div 
                        animate={{ top: ['0%', '100%', '0%'] }}
                        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--brand-pink,#FF66C4)] to-transparent shadow-[0_0_14px_var(--brand-pink,#FF66C4)] pointer-events-none"
                      />
                    </div>
                  </motion.div>

                  {/* Top-Right: Jeans Lavado Gris (Hombre) */}
                  <motion.div 
                    variants={itemFloatIn(40, -15, 10)}
                    animate={{ y: [0, -6, 0], rotate: [10, 8, 10] }}
                    transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.08, rotate: 6 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute right-0 sm:right-2 top-2 md:top-4 w-16 sm:w-22 md:w-28 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/jeans-gris-hombre.png" 
                      alt="Jeans Lavado Gris" 
                      width={160} 
                      height={260} 
                      className="w-full h-auto object-contain rotate-10" 
                    />
                  </motion.div>

                  {/* Bottom-Right: Bailarinas Chanel (Mujer) */}
                  <motion.div 
                    variants={itemFloatIn(30, 20, -6)}
                    animate={{ y: [0, 5, 0], rotate: [-6, -4, -6] }}
                    transition={{ duration: 4.1, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.1, rotate: -2 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute right-4 md:right-6 bottom-2 md:bottom-4 w-14 sm:w-18 md:w-22 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bailarinas-chanel.png" 
                      alt="Bailarinas Chanel" 
                      width={180} 
                      height={160} 
                      className="w-full h-auto object-contain -rotate-6" 
                    />
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ======================================================== */}
          {/* FRAME 2: KLOE TE AYUDA (ESTILISMO INTELIGENTE) */}
          {/* ======================================================== */}
          {currentFrame === 2 && (
            <motion.div
              key="frame-2"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar flex flex-col md:flex-row items-center justify-between px-4 sm:px-8 md:px-12 lg:px-24 z-10 pt-16 sm:pt-20 md:pt-0 pb-12 sm:pb-8 md:pb-0 max-w-6xl mx-auto"
            >
              <div className="w-full my-auto flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-8 md:gap-12">
                {/* Left Column: Headline matching Mobile Landing Typography */}
                <div className="w-full md:w-1/2 text-center md:text-left flex flex-col justify-center z-20">
                  <motion.h2 
                    variants={itemFadeUp}
                    className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950"
                  >
                    {f2Line1}
                  </motion.h2>
                  <motion.h3 
                    variants={itemFadeUp}
                    className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950 mt-1"
                  >
                    <BubbleAccentLine text={f2Line2} accentPosition="first" />
                  </motion.h3>
                  <motion.p 
                    variants={itemFadeUp}
                    className="mt-4 text-xs sm:text-sm md:text-base text-zinc-600 leading-relaxed max-w-xs sm:max-w-md mx-auto md:mx-0 font-normal"
                  >
                    {t.f2_desc}
                  </motion.p>
                </div>

                {/* Right Column: Kloe Mascot & Interactive Apple Speech Bubbles (Zero overlap) */}
                <div className="w-full md:w-1/2 h-[260px] sm:h-[340px] md:h-[460px] relative flex items-center justify-center z-10 max-w-[320px] sm:max-w-[440px] md:max-w-none">
                  
                  {/* Floating Pulsing Aura */}
                  <div className="absolute w-[180px] sm:w-[260px] md:w-[340px] h-[180px] sm:h-[260px] md:h-[340px] rounded-full bg-gradient-to-tr from-[var(--brand-pink,#FF66C4)]/20 via-pink-300/10 to-transparent blur-2xl animate-pulse pointer-events-none" />

                  {/* Top-Right Outfit Sticker: Chaqueta Militar (Hombre) */}
                  <motion.div 
                    variants={itemFloatIn(45, -25, 8)}
                    animate={{ y: [0, -8, 0], rotate: [8, 5, 8] }}
                    transition={{ duration: 4.3, repeat: Infinity, ease: 'easeInOut', delay: 0.1 }}
                    whileHover={{ scale: 1.1, rotate: 2 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute top-0 right-0 sm:right-2 md:right-4 w-16 sm:w-24 md:w-30 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/chaqueta-militar.png" 
                      alt="Chaqueta Militar" 
                      width={180} 
                      height={190} 
                      className="w-full h-auto object-contain rotate-8" 
                    />
                  </motion.div>

                  {/* Bottom-Left Outfit Sticker: Jeans Wide Leg (Mujer) */}
                  <motion.div 
                    variants={itemFloatIn(-45, 25, -8)}
                    animate={{ y: [0, 7, 0], rotate: [-8, -6, -8] }}
                    transition={{ duration: 4.7, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                    whileHover={{ scale: 1.1, rotate: -3 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute bottom-2 left-0 sm:left-2 md:left-4 w-14 sm:w-20 md:w-26 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/jeans-wide-mujer.png" 
                      alt="Jeans Wide Leg" 
                      width={160} 
                      height={260} 
                      className="w-full h-auto object-contain -rotate-8" 
                    />
                  </motion.div>

                  {/* Top-Left Accessory: Gafas Miu Miu (Clear above user bubble) */}
                  <motion.div 
                    variants={itemFloatIn(-35, -20, -6)}
                    animate={{ y: [0, -6, 0], rotate: [-6, -3, -6] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
                    whileHover={{ scale: 1.12, rotate: 0 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute top-0 left-2 sm:left-4 w-18 sm:w-24 md:w-28 drop-shadow-md z-25 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/gafas-miumiu.png" 
                      alt="Gafas Miu Miu" 
                      width={180} 
                      height={100} 
                      className="w-full h-auto object-contain -rotate-6" 
                    />
                  </motion.div>

                  {/* Bottom-Right Accessory: Bolso Ante Beige (Clear to the left of Kloe bubble) */}
                  <motion.div 
                    variants={itemFloatIn(40, 25, 6)}
                    animate={{ y: [0, 6, 0], rotate: [6, 4, 6] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut', delay: 0.15 }}
                    whileHover={{ scale: 1.1, rotate: 2 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute bottom-2 right-0 sm:right-2 w-16 sm:w-22 md:w-26 drop-shadow-md z-15 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bolso-ante-beige.png" 
                      alt="Bolso Ante Beige" 
                      width={180} 
                      height={160} 
                      className="w-full h-auto object-contain rotate-6" 
                    />
                  </motion.div>

                  {/* Kloe Mascot with Spring Float */}
                  <motion.div 
                    variants={itemFloatIn(0, 0, 0)}
                    animate={{ y: [0, -10, 0], rotate: [0, 2, -2, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => triggerHaptic('light')}
                    className="relative z-10 w-[120px] sm:w-[170px] md:w-[225px] flex items-center justify-center p-1 drop-shadow-[0_16px_36px_rgba(255,102,196,0.3)] cursor-pointer"
                  >
                    <Image 
                      src="/landing/kloe-grande-landing.png" 
                      alt="Kloe Estilista" 
                      width={440} 
                      height={440} 
                      className="w-full h-auto object-contain"
                      priority 
                    />
                  </motion.div>

                  {/* Speech Bubble 1: User Request (Positioned clearly below sunglasses) */}
                  <motion.div 
                    variants={itemFloatIn(-30, -30, -2)}
                    animate={{ y: [0, -5, 0] }}
                    transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute top-12 sm:top-16 left-2 sm:left-6 z-20 px-3.5 py-2.5 rounded-2xl rounded-bl-xs bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-md max-w-[180px] sm:max-w-[220px]"
                  >
                    <p className="text-[11px] sm:text-xs text-zinc-800 font-medium leading-snug">
                      {t.f2_chat_user}
                    </p>
                  </motion.div>

                  {/* Speech Bubble 2: Kloe Suggestion (Centered-bottom, clear of bag & jeans) */}
                  <motion.div 
                    variants={itemFloatIn(30, 30, 2)}
                    animate={{ y: [0, 5, 0] }}
                    transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                    className="absolute bottom-2 sm:bottom-5 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-28 z-20 px-4 py-2.5 rounded-2xl rounded-tr-xs bg-[var(--brand-pink,#FF66C4)] text-white shadow-md max-w-[200px] sm:max-w-[235px]"
                  >
                    <div className="flex items-center gap-1 mb-0.5">
                      <Star className="w-3 h-3 text-white" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">Kloe</span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-white/95 font-medium leading-snug">
                      {t.f2_chat_kloe}
                    </p>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ======================================================== */}
          {/* FRAME 3: MONTA TU FIT (LIENZO LIBRE) */}
          {/* ======================================================== */}
          {currentFrame === 3 && (
            <motion.div
              key="frame-3"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar flex flex-col md:flex-row items-center justify-between px-4 sm:px-8 md:px-12 lg:px-24 z-10 pt-16 sm:pt-20 md:pt-0 pb-12 sm:pb-8 md:pb-0 max-w-6xl mx-auto"
            >
              <div className="w-full my-auto flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-8 md:gap-12">
                {/* Left Column: Headline matching Mobile Landing Typography */}
                <div className="w-full md:w-1/2 text-center md:text-left flex flex-col justify-center z-20">
                  <motion.h2 
                    variants={itemFadeUp}
                    className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950"
                  >
                    {f3Line1}
                  </motion.h2>
                  <motion.h3 
                    variants={itemFadeUp}
                    className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950 mt-1"
                  >
                    <BubbleAccentLine text={f3Line2} accentPosition="last" />
                  </motion.h3>
                  <motion.p 
                    variants={itemFadeUp}
                    className="mt-4 text-xs sm:text-sm md:text-base text-zinc-600 leading-relaxed max-w-xs sm:max-w-md mx-auto md:mx-0 font-normal"
                  >
                    {t.f3_desc}
                  </motion.p>
                </div>

                {/* Right Column: Editorial Moodboard Cluster with Tactile Floating Stickers */}
                <div className="w-full md:w-1/2 h-[220px] sm:h-[300px] md:h-[440px] relative flex items-center justify-center z-10 max-w-[310px] sm:max-w-[440px] md:max-w-none">
                  
                  {/* Left: Outfit Mujer Halter & Alaïa */}
                  <motion.div 
                    variants={itemFloatIn(-40, -8, -8)}
                    animate={{ y: [0, 7, 0], rotate: [-8, -6, -8] }}
                    transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.08, rotate: -3 }}
                    className="absolute left-0 sm:left-2 md:left-4 top-2 sm:top-4 md:top-6 w-18 sm:w-28 md:w-36 lg:w-40 aspect-[3/4] rounded-2xl bg-white border border-black/[0.08] shadow-lg -rotate-8 transition-transform duration-500 z-10 cursor-pointer p-1.5"
                  >
                    <div className="relative w-full h-full rounded-xl overflow-hidden">
                      <Image 
                        src="/landing/outfits/mujer-halter-alaia.jpg" 
                        alt="Outfit Mujer Halter & Alaïa" 
                        fill 
                        className="object-contain p-1" 
                      />
                    </div>
                  </motion.div>

                  {/* Canvas Floating Sticker 1: Zapatillas Margiela Replica */}
                  <motion.div 
                    variants={itemFloatIn(-30, -35, 12)}
                    animate={{ y: [0, -7, 0], rotate: [12, 9, 12] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut', delay: 0.1 }}
                    whileHover={{ scale: 1.15, rotate: 6 }}
                    whileTap={{ scale: 0.93 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute -top-2 sm:top-0 left-0 sm:left-2 w-14 sm:w-18 md:w-22 drop-shadow-lg z-25 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/zapatillas-margiela.png" 
                      alt="Zapatillas Margiela Replica" 
                      width={160} 
                      height={180} 
                      className="w-full h-auto object-contain rotate-12" 
                    />
                  </motion.div>

                  {/* Centerpiece: Hero Canvas Collage (Hombre Militar & Margiela) */}
                  <motion.div 
                    variants={itemFloatIn(0, -6, 0)}
                    animate={{ y: [0, -7, 0] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.06 }}
                    className="relative z-20 w-30 sm:w-44 md:w-54 lg:w-58 aspect-[3/4] rounded-2xl md:rounded-[24px] bg-white border border-black/[0.08] shadow-[0_16px_36px_rgba(0,0,0,0.16)] cursor-pointer p-2"
                  >
                    <div className="relative w-full h-full rounded-xl overflow-hidden">
                      <Image 
                        src="/landing/outfits/hombre-militar-margiela.png" 
                        alt="Outfit Hombre Militar & Margiela" 
                        fill 
                        className="object-contain p-1" 
                      />
                    </div>
                  </motion.div>

                  {/* Canvas Floating Sticker 2: Bolso Ante Beige */}
                  <motion.div 
                    variants={itemFloatIn(35, 30, -10)}
                    animate={{ y: [0, 6, 0], rotate: [-10, -7, -10] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                    whileHover={{ scale: 1.15, rotate: -4 }}
                    whileTap={{ scale: 0.93 }}
                    onClick={() => triggerHaptic('light')}
                    className="absolute -bottom-2 sm:bottom-0 right-0 sm:right-2 w-14 sm:w-20 md:w-24 drop-shadow-lg z-30 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bolso-ante-beige.png" 
                      alt="Bolso Ante Beige" 
                      width={180} 
                      height={180} 
                      className="w-full h-auto object-contain -rotate-10" 
                    />
                  </motion.div>

                  {/* Canvas Floating Sticker 3: Bailarinas Alaïa */}
                  <motion.div 
                    variants={itemFloatIn(-35, 30, 8)}
                    animate={{ y: [0, 6, 0], rotate: [8, 5, 8] }}
                    transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
                    whileHover={{ scale: 1.15, rotate: 3 }}
                    whileTap={{ scale: 0.93 }}
                    onClick={() => triggerHaptic('light')}
                    className="hidden sm:block absolute bottom-0 left-2 sm:left-4 md:left-6 w-14 sm:w-18 md:w-22 drop-shadow-lg z-30 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bailarinas-alaia.png" 
                      alt="Bailarinas Alaïa" 
                      width={160} 
                      height={140} 
                      className="w-full h-auto object-contain rotate-8" 
                    />
                  </motion.div>

                  {/* Right: Outfit Mujer Rayas & Miu Miu */}
                  <motion.div 
                    variants={itemFloatIn(40, 8, 8)}
                    animate={{ y: [0, 6, 0], rotate: [8, 10, 8] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    whileHover={{ scale: 1.08, rotate: 5 }}
                    className="absolute right-0 sm:right-2 md:right-4 bottom-2 sm:bottom-4 md:bottom-6 w-18 sm:w-28 md:w-36 lg:w-40 aspect-[3/4] rounded-2xl bg-white border border-black/[0.08] shadow-lg rotate-8 transition-transform duration-500 z-10 cursor-pointer p-1.5"
                  >
                    <div className="relative w-full h-full rounded-xl overflow-hidden">
                      <Image 
                        src="/landing/outfits/mujer-rayas-miumiu-byredo.jpg" 
                        alt="Outfit Mujer Rayas & Miu Miu" 
                        fill 
                        className="object-contain p-1" 
                      />
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ======================================================== */}
          {/* FRAME 4: ACCESO FINAL & FOOTER LEGAL INTEGRADO */}
          {/* ======================================================== */}
          {currentFrame === 4 && (
            <motion.div
              key="frame-4"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="absolute inset-0 w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar flex flex-col justify-between items-center text-center px-4 sm:px-6 pt-16 sm:pt-20 pb-4 sm:pb-6 z-10"
            >
              {/* Left Flanking Look (No overflow-hidden on outer wrapper so sticker never clips) */}
              <motion.div
                variants={itemFloatIn(-50, 0, -6)}
                animate={{ y: [0, -7, 0], rotate: [-6, -4, -6] }}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden md:block absolute left-6 lg:left-10 xl:left-20 top-1/2 -translate-y-1/2 w-28 lg:w-40 xl:w-48 aspect-[3/4] rounded-2xl bg-white border border-black/[0.08] shadow-xl -rotate-6 pointer-events-auto cursor-pointer z-10 p-1.5"
                whileHover={{ scale: 1.05, rotate: -3 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => triggerHaptic('light')}
              >
                <div className="relative w-full h-full rounded-xl overflow-hidden">
                  <Image 
                    src="/landing/outfits/hombre-cpcompany-cartier.png" 
                    alt="Outfit Hombre C.P. Company & Cartier" 
                    fill 
                    className="object-contain p-1.5" 
                  />
                </div>

                {/* Overlapping Chaqueta Militar Sticker Accent (unclipped) */}
                <div className="absolute -top-5 -right-5 w-16 lg:w-20 drop-shadow-md z-20 pointer-events-none">
                  <Image 
                    src="/landing/piezas/chaqueta-militar.png" 
                    alt="Chaqueta Militar" 
                    width={120} 
                    height={120} 
                    className="w-full h-auto object-contain rotate-12" 
                  />
                </div>
              </motion.div>

              {/* Right Flanking Look (No overflow-hidden on outer wrapper so sticker never clips) */}
              <motion.div
                variants={itemFloatIn(50, 0, 6)}
                animate={{ y: [0, 7, 0], rotate: [6, 8, 6] }}
                transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden md:block absolute right-10 lg:right-14 xl:right-24 top-1/2 -translate-y-1/2 w-28 lg:w-40 xl:w-48 aspect-[3/4] rounded-2xl bg-white border border-black/[0.08] shadow-xl rotate-6 pointer-events-auto cursor-pointer z-10 p-1.5"
                whileHover={{ scale: 1.05, rotate: 3 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => triggerHaptic('light')}
              >
                <div className="relative w-full h-full rounded-xl overflow-hidden">
                  <Image 
                    src="/landing/outfits/mujer-black-cartier-chanel.png" 
                    alt="Outfit Mujer Cartier & Chanel" 
                    fill 
                    className="object-contain p-1.5" 
                  />
                </div>

                {/* Overlapping Suede Bag Sticker Accent (unclipped) */}
                <div className="absolute -top-5 -left-5 w-16 lg:w-20 drop-shadow-md z-20 pointer-events-none">
                  <Image 
                    src="/landing/piezas/bolso-ante-beige.png" 
                    alt="Bolso Ante Beige" 
                    width={120} 
                    height={110} 
                    className="w-full h-auto object-contain -rotate-12" 
                  />
                </div>
              </motion.div>

              {/* Center Conversion Card */}
              <div className="my-auto w-full max-w-lg flex flex-col items-center relative z-20 py-2 sm:py-4">
                
                {/* Brand Logo in Foreground */}
                <motion.div variants={itemFadeUp} className="mb-3 sm:mb-5">
                  <Image 
                    src="/landing/klozet-nombre-grande.png" 
                    alt="Klozet" 
                    width={220} 
                    height={70} 
                    className="h-12 sm:h-16 w-auto object-contain mx-auto" 
                  />
                </motion.div>

                {/* Closing Headline matching Mobile Landing Typography */}
                <motion.div variants={itemFadeUp} className="flex flex-col items-center">
                  <h2 className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950">
                    {f4Line1}
                  </h2>
                  <h3 className="text-3xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-zinc-950 mt-1">
                    <BubbleAccentLine text={f4Line2} accentPosition="first" />
                  </h3>
                </motion.div>
                
                <motion.p 
                  variants={itemFadeUp}
                  className="mt-3 sm:mt-4 text-xs sm:text-sm md:text-base text-zinc-600 leading-relaxed max-w-xs sm:max-w-md font-normal"
                >
                  {t.f4_desc}
                </motion.p>

                {/* Mobile Preview Cards with Tactile Stickers */}
                <motion.div variants={itemFadeUp} className="flex md:hidden items-center justify-center gap-2.5 my-3 relative">
                  <motion.div 
                    whileHover={{ scale: 1.08 }} 
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="w-16 sm:w-20 aspect-[3/4] rounded-xl overflow-hidden bg-white border border-black/[0.08] shadow-sm -rotate-3 relative cursor-pointer p-1"
                  >
                    <Image 
                      src="/landing/outfits/hombre-jersey-rayas-samba.jpg" 
                      alt="Outfit Hombre Rayas & Samba" 
                      fill 
                      className="object-contain p-1" 
                    />
                  </motion.div>

                  {/* Center Floating Sticker between mobile cards */}
                  <motion.div 
                    animate={{ y: [0, -4, 0], rotate: [-6, 6, -6] }}
                    transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => triggerHaptic('light')}
                    className="w-11 drop-shadow-md z-20 cursor-pointer"
                  >
                    <Image 
                      src="/landing/piezas/bolso-ante-beige.png" 
                      alt="Bolso Ante Beige" 
                      width={80} 
                      height={80} 
                      className="w-full h-auto object-contain" 
                    />
                  </motion.div>

                  <motion.div 
                    whileHover={{ scale: 1.08 }} 
                    whileTap={{ scale: 0.94 }}
                    onClick={() => triggerHaptic('light')}
                    className="w-16 sm:w-20 aspect-[3/4] rounded-xl overflow-hidden bg-white border border-black/[0.08] shadow-sm rotate-3 relative cursor-pointer p-1"
                  >
                    <Image 
                      src="/landing/outfits/mujer-halter-alaia.jpg" 
                      alt="Outfit Mujer Halter & Alaïa" 
                      fill 
                      className="object-contain p-1" 
                    />
                  </motion.div>
                </motion.div>

                {/* Call to Action Buttons */}
                <motion.div variants={itemFadeUp} className="mt-4 sm:mt-6 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 w-full sm:w-auto z-30">
                  <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                    <Link
                      href="/auth"
                      className="w-full sm:w-auto px-7 sm:px-9 py-3 sm:py-3.5 rounded-full font-bold text-xs sm:text-sm md:text-base bg-[var(--brand-pink,#FF66C4)] text-white hover:opacity-95 transition-all shadow-md shadow-[var(--brand-pink,#FF66C4)]/20 inline-flex items-center justify-center gap-2 group"
                    >
                      <span>{t.f4_cta_join}</span>
                      <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </motion.div>
                  
                  {user && (
                    <Link
                      href="/closet"
                      className="w-full sm:w-auto px-5 sm:px-7 py-3 rounded-full font-bold text-xs sm:text-sm bg-white hover:bg-zinc-50 text-zinc-950 border border-zinc-200 shadow-sm transition-all active:scale-95 inline-flex items-center justify-center"
                    >
                      {t.f4_cta_closet}
                    </Link>
                  )}
                </motion.div>
              </div>

              {/* Integrated Apple Legal & Directory Footer (Clean single-line alignment) */}
              <motion.div 
                variants={itemFadeUp}
                className="w-full pt-3 sm:pt-4 border-t border-zinc-200/60 flex flex-col lg:flex-row items-center justify-between gap-2 text-[11px] text-zinc-500 font-normal max-w-5xl mx-auto relative z-20 mt-auto"
              >
                <p className="text-[11px] text-zinc-400 whitespace-nowrap shrink-0">
                  © {new Date().getFullYear()} Klozet. {t.footer_rights}
                </p>
                
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px]">
                  <Link href="/trends" className="hover:text-[var(--brand-pink,#FF66C4)] font-semibold transition-colors whitespace-nowrap">
                    {t.footer_trends}
                  </Link>
                  <Link href="/about" className="hover:text-[var(--brand-pink,#FF66C4)] transition-colors whitespace-nowrap">
                    {t.footer_about}
                  </Link>
                  <Link href="/terms" className="hover:text-[var(--brand-pink,#FF66C4)] transition-colors whitespace-nowrap">
                    {t.footer_terms}
                  </Link>
                  <Link href="/privacy" className="hover:text-[var(--brand-pink,#FF66C4)] transition-colors whitespace-nowrap">
                    {t.footer_privacy}
                  </Link>
                  <Link href="/cookies" className="hover:text-[var(--brand-pink,#FF66C4)] transition-colors whitespace-nowrap">
                    {t.footer_cookies}
                  </Link>
                  <Link href="/contact" className="hover:text-[var(--brand-pink,#FF66C4)] transition-colors whitespace-nowrap">
                    {t.footer_contact}
                  </Link>
                  <a href="mailto:soporte@klozet.es" className="hover:text-[var(--brand-pink,#FF66C4)] transition-colors whitespace-nowrap">
                    soporte@klozet.es
                  </a>
                </div>
              </motion.div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
