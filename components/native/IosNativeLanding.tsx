'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ChevronLeft, Loader2, Star } from 'lucide-react';
import { haptics } from '@/lib/haptic';
import { signInWithGoogleNativeOrWeb, initNativeOAuthListener } from '@/lib/auth/nativeOAuth';
import { useRouter } from 'next/navigation';
import { LANDING_TRANSLATIONS } from '@/lib/i18n/landingTranslations';
import { useLanguageStore } from '@/store/languageStore';

export default function IosNativeLanding() {
  const router = useRouter();
  const { language } = useLanguageStore();
  const t = LANDING_TRANSLATIONS[language] || LANDING_TRANSLATIONS.es;

  const [activeSlide, setActiveSlide] = useState(0);
  const [googleLoading, setGoogleLoading] = useState(false);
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
    if (googleLoading) return;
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

  // Touch swipe support
  const touchStartXRef = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaX = touchStartXRef.current - e.changedTouches[0].clientX;
    if (deltaX > 40 && activeSlide < totalSlides - 1) {
      handleNextSlide();
    } else if (deltaX < -40 && activeSlide > 0) {
      handlePrevSlide();
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        paddingTop: 'max(2rem, calc(env(safe-area-inset-top, 44px) + 0.25rem))',
        paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 0.5rem))',
        colorScheme: 'light',
      }}
      className="fixed inset-0 w-screen h-screen bg-white text-zinc-950 flex flex-col justify-between px-4 sm:px-6 z-[999] overflow-hidden select-none"
    >
      {/* 1. ATMOSPHERIC BACKDROP AURA */}
      <div
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] rounded-full blur-3xl pointer-events-none transition-all duration-700 -z-10 ${
          activeSlide === 0 ? 'bg-pink-300/30' :
          activeSlide === 1 ? 'bg-purple-300/30' :
          activeSlide === 2 ? 'bg-rose-300/35' :
          activeSlide === 3 ? 'bg-indigo-300/30' :
          'bg-pink-400/35'
        }`}
      />

      {/* 3. SLIDES CONTAINER (HORIZONTAL CAROUSEL - TEXTS & GARMENTS +20% LARGER) */}
      <div className="flex-1 w-full flex items-center justify-center relative overflow-hidden py-1 my-auto">
        <AnimatePresence mode="wait">
          {/* SLIDE 0: ARMARIO LLENO / NADA QUE PONERTE */}
          {activeSlide === 0 && (
            <motion.div
              key="slide-0"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h1 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-zinc-950">
                  <span className="text-[1.25em] italic font-serif text-[var(--brand-pink,#FF66C4)] mr-0.5">{t.f0_title1_drop}</span>{t.f0_title1_rest}
                </h1>
                <h2 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] bg-gradient-to-r from-[var(--brand-pink,#FF66C4)] via-pink-400 to-purple-500 bg-clip-text text-transparent mt-1.5">
                  <span className="text-[1.25em] italic font-serif text-pink-400 mr-0.5">{t.f0_title2_drop}</span>{t.f0_title2_rest}
                </h2>
              </div>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg md:text-xl text-zinc-600 max-w-lg sm:max-w-xl leading-relaxed font-normal">
                {t.f0_desc}
              </p>

              {/* Floating Real Garments (+30% Scale & Interactive) */}
              <div className="w-full max-w-[480px] sm:max-w-[580px] md:max-w-[680px] h-[330px] sm:h-[400px] md:h-[450px] relative flex items-center justify-center my-4 sm:my-6">
                {/* Left: Top Halter */}
                <motion.div
                  animate={{ y: [0, 8, 0], rotate: [-8, -6, -8] }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-1 sm:left-4 top-2 sm:top-4 w-36 sm:w-44 md:w-52 drop-shadow-md z-10 cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/top-halter-oliva.png"
                    alt={t.tag_top_halter}
                    width={260}
                    height={300}
                    className="w-full h-auto object-contain -rotate-8"
                    priority
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 sm:px-3.5 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap">
                    {t.tag_top_halter}
                  </div>
                </motion.div>

                {/* Center Hero: Chaqueta Militar */}
                <motion.div
                  animate={{ y: [0, -10, 0], rotate: [2, 0, 2] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-60 sm:w-72 md:w-84 drop-shadow-[0_24px_48px_rgba(255,102,196,0.36)] cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/chaqueta-militar.png"
                    alt={t.tag_jacket_militar}
                    width={400}
                    height={400}
                    className="w-full h-auto object-contain rotate-2"
                    priority
                  />
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)]" />
                    <span>{t.tag_jacket_militar}</span>
                  </div>
                </motion.div>

                {/* Right: Jeans Wide Leg */}
                <motion.div
                  animate={{ y: [0, 8, 0], rotate: [8, 10, 8] }}
                  transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute right-1 sm:right-4 top-2 sm:top-4 w-36 sm:w-44 md:w-52 drop-shadow-md z-10 cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/jeans-wide-mujer.png"
                    alt={t.tag_denim_wide}
                    width={260}
                    height={340}
                    className="w-full h-auto object-contain rotate-8"
                    priority
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 sm:px-3.5 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap">
                    {t.tag_denim_wide}
                  </div>
                </motion.div>

                {/* Bottom Center: Zapatos Alaïa */}
                <motion.div
                  animate={{ y: [0, -7, 0], rotate: [-4, -2, -4] }}
                  transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                  className="absolute -bottom-2 right-8 sm:right-16 w-32 sm:w-38 md:w-44 drop-shadow-md z-25 cursor-pointer"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                >
                  <Image
                    src="/landing/piezas/bailarinas-alaia.png"
                    alt={t.tag_alaia_strass}
                    width={220}
                    height={230}
                    className="w-full h-auto object-contain -rotate-4"
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-[11px] sm:text-xs font-bold text-zinc-950 whitespace-nowrap">
                    {t.tag_alaia_strass}
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SLIDE 1: TODA TU ROPA / EN UN TOQUE */}
          {activeSlide === 1 && (
            <motion.div
              key="slide-1"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h2 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-zinc-950">
                  <span className="text-[1.25em] italic font-serif text-[var(--brand-pink,#FF66C4)] mr-0.5">{t.f1_title1_drop}</span>{t.f1_title1_rest}
                </h2>
                <h3 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-[var(--brand-pink,#FF66C4)] mt-1.5">
                  <span className="text-[1.25em] italic font-serif text-purple-400 mr-0.5">{t.f1_title2_drop}</span>{t.f1_title2_rest}
                </h3>
              </div>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg md:text-xl text-zinc-600 max-w-lg sm:max-w-xl leading-relaxed font-normal">
                {t.f1_desc}
              </p>

              {/* Laser Scanner Visual (+30% Scale) */}
              <div className="w-full max-w-[480px] sm:max-w-[580px] md:max-w-[680px] h-[330px] sm:h-[400px] md:h-[450px] relative flex items-center justify-center my-4 sm:my-6">
                {/* Top-Left: Jersey Punto */}
                <motion.div
                  animate={{ y: [0, -7, 0] }}
                  transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-1 sm:left-4 top-2 sm:top-4 w-36 sm:w-44 md:w-52 drop-shadow-md z-10"
                >
                  <Image
                    src="/landing/piezas/jersey-rayas-hombre.png"
                    alt={t.tag_jersey_punto}
                    width={260}
                    height={240}
                    className="w-full h-auto object-contain -rotate-8"
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 sm:px-3.5 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap">
                    {t.tag_jersey_punto}
                  </div>
                </motion.div>

                {/* Center Hero with Glowing Laser Sweep Line */}
                <motion.div
                  animate={{ y: [0, 8, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-60 sm:w-72 md:w-84 drop-shadow-[0_24px_48px_rgba(255,102,196,0.36)]"
                >
                  <div className="relative overflow-hidden rounded-2xl p-1 bg-white/40 backdrop-blur-xs">
                    <Image
                      src="/landing/piezas/top-halter-oliva.png"
                      alt={t.tag_top_plisado}
                      width={400}
                      height={400}
                      className="w-full h-auto object-contain rotate-2"
                      priority
                    />
                    {/* Glowing Laser Sweep */}
                    <motion.div
                      animate={{ top: ['0%', '100%', '0%'] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[var(--brand-pink,#FF66C4)] to-transparent shadow-[0_0_16px_var(--brand-pink,#FF66C4)] pointer-events-none"
                    />
                  </div>
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{t.tag_top_plisado}</span>
                  </div>
                </motion.div>

                {/* Right: Margiela Sneakers */}
                <motion.div
                  animate={{ y: [0, -7, 0] }}
                  transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute right-1 sm:right-4 top-2 sm:top-4 w-36 sm:w-44 md:w-52 drop-shadow-md z-10"
                >
                  <Image
                    src="/landing/piezas/zapatillas-margiela.png"
                    alt={t.tag_replica_gat}
                    width={260}
                    height={280}
                    className="w-full h-auto object-contain rotate-8"
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 sm:px-3.5 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap">
                    {t.tag_replica_gat}
                  </div>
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
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h2 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-zinc-950">
                  <span className="text-[1.25em] italic font-serif text-pink-400 mr-0.5">{t.f2_title1_drop}</span>{t.f2_title1_rest}
                </h2>
                <h3 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] bg-gradient-to-r from-[var(--brand-pink,#FF66C4)] via-pink-400 to-purple-500 bg-clip-text text-transparent mt-1.5">
                  <span className="text-[1.25em] italic font-serif text-[var(--brand-pink,#FF66C4)] mr-0.5">{t.f2_title2_drop}</span>{t.f2_title2_rest}
                </h3>
              </div>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg md:text-xl text-zinc-600 max-w-lg sm:max-w-xl leading-relaxed font-normal">
                {t.f2_desc}
              </p>

              {/* Kloe Mascot & Apple Dialogue Speech Bubbles */}
              <div className="w-full max-w-[480px] sm:max-w-[580px] md:max-w-[680px] h-[330px] sm:h-[400px] md:h-[450px] relative flex flex-col items-center justify-center my-4 sm:my-6">
                {/* Central Kloe Character (+30% Scale) */}
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-10 w-48 h-48 sm:w-60 sm:h-60 md:w-72 md:h-72 flex items-center justify-center drop-shadow-[0_24px_52px_rgba(255,102,196,0.42)]"
                >
                  <Image
                    src="/landing/kloe-grande-landing.png"
                    alt="Kloe Estilista"
                    width={360}
                    height={360}
                    className="w-full h-auto object-contain"
                    priority
                  />
                </motion.div>

                {/* Speech Bubble 1: User Question */}
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="absolute top-2 left-1 sm:left-4 bg-white/95 backdrop-blur-md border border-zinc-200/90 rounded-2xl rounded-bl-xs px-4 sm:px-5 py-2.5 sm:py-3 shadow-md max-w-[250px] sm:max-w-[310px] text-left z-20"
                >
                  <p className="text-xs sm:text-sm font-semibold text-zinc-800 leading-snug">
                    {t.f2_chat_user}
                  </p>
                </motion.div>

                {/* Speech Bubble 2: Kloe Suggestion */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="absolute bottom-2 right-1 sm:right-4 bg-[var(--brand-pink,#FF66C4)] text-white rounded-2xl rounded-tr-xs px-5 sm:px-6 py-3 sm:py-3.5 shadow-md max-w-[260px] sm:max-w-[320px] text-left z-20"
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <Star className="w-3.5 h-3.5 text-white" />
                    <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider">Kloe</span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-white/95 leading-snug">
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
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="flex flex-col items-center">
                <h2 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-zinc-950">
                  <span className="text-[1.25em] italic font-serif text-purple-400 mr-0.5">{t.f3_title1_drop}</span>{t.f3_title1_rest}
                </h2>
                <h3 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-[var(--brand-pink,#FF66C4)] mt-1.5">
                  <span className="text-[1.25em] italic font-serif text-[var(--brand-pink,#FF66C4)] mr-0.5">{t.f3_title2_drop}</span>{t.f3_title2_rest}
                </h3>
              </div>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg md:text-xl text-zinc-600 max-w-lg sm:max-w-xl leading-relaxed font-normal">
                {t.f3_desc}
              </p>

              {/* Moodboard Real Editorial Outfits (+30% Scale) */}
              <div className="w-full max-w-[480px] sm:max-w-[580px] md:max-w-[680px] h-[330px] sm:h-[400px] md:h-[450px] relative flex items-center justify-center my-4 sm:my-6">
                {/* Look 1: Mujer Halter */}
                <motion.div
                  animate={{ y: [0, 7, 0], rotate: [-8, -6, -8] }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-2 sm:left-4 w-44 sm:w-52 md:w-60 aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-zinc-200/90 shadow-lg -rotate-8 p-1 z-10"
                >
                  <Image
                    src="/landing/outfits/mujer-halter-alaia.jpg"
                    alt={t.tag_look_mujer}
                    fill
                    className="object-contain p-1"
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white border border-zinc-200 shadow-xs text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap">
                    {t.tag_look_mujer}
                  </div>
                </motion.div>

                {/* Hero Centerpiece: Hombre Militar Collage */}
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-20 w-54 sm:w-66 md:w-76 aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-zinc-200/90 shadow-xl p-2"
                >
                  <Image
                    src="/landing/outfits/hombre-militar-margiela.png"
                    alt={t.tag_lienzo_hoy}
                    fill
                    className="object-contain p-1"
                  />
                  <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-white border border-zinc-200/90 shadow-sm text-xs sm:text-sm font-bold text-zinc-950 whitespace-nowrap flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-[var(--brand-pink,#FF66C4)]" />
                    <span>{t.tag_lienzo_hoy}</span>
                  </div>
                </motion.div>

                {/* Look 3: Mujer Rayas */}
                <motion.div
                  animate={{ y: [0, 7, 0], rotate: [8, 6, 8] }}
                  transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute right-2 sm:right-4 w-44 sm:w-52 md:w-60 aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-zinc-200/90 shadow-lg rotate-8 p-1 z-15"
                >
                  <Image
                    src="/landing/outfits/mujer-rayas-miumiu-byredo.jpg"
                    alt={t.tag_look_diario}
                    fill
                    className="object-contain p-1"
                  />
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white border border-zinc-200 shadow-xs text-xs sm:text-sm font-bold text-[var(--brand-pink,#FF66C4)] whitespace-nowrap">
                    {t.tag_look_diario}
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SLIDE 4: VÍSTETE MEJOR / DISFRUTA TU ROPA (Conversion Final Step) */}
          {activeSlide === 4 && (
            <motion.div
              key="slide-4"
              initial={{ opacity: 0, x: 45 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -45 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center text-center my-auto"
            >
              <div className="mb-4">
                <Image
                  src="/landing/klozet-nombre-grande.png"
                  alt="Klozet"
                  width={240}
                  height={72}
                  className="h-14 sm:h-18 md:h-20 w-auto object-contain mx-auto"
                  priority
                />
              </div>

              <div className="flex flex-col items-center">
                <h2 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] text-zinc-950">
                  <span className="text-[1.25em] italic font-serif text-[var(--brand-pink,#FF66C4)] mr-0.5">{t.f4_title1_drop}</span>{t.f4_title1_rest}
                </h2>
                <h3 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tighter uppercase leading-[0.92] bg-gradient-to-r from-[var(--brand-pink,#FF66C4)] to-purple-500 bg-clip-text text-transparent mt-1.5">
                  <span className="text-[1.25em] italic font-serif text-pink-400 mr-0.5">{t.f4_title2_drop}</span>{t.f4_title2_rest}
                </h3>
              </div>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg md:text-xl text-zinc-600 max-w-lg sm:max-w-xl leading-relaxed font-normal mb-6">
                {t.f4_desc}
              </p>

              {/* Action Buttons Stack (+30% Scale) */}
              <div className="w-full max-w-sm sm:max-w-md flex flex-col gap-3.5">
                {/* Continuar con Google */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={googleLoading}
                  className="w-full h-14 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200/90 shadow-sm flex items-center justify-center gap-3 text-sm sm:text-base font-bold text-zinc-900 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {googleLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-600" />
                  ) : (
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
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

                {/* Empezar gratis (Register) */}
                <Link
                  href="/auth?mode=register"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                  className="w-full h-14 rounded-full kz-pink-surface text-white shadow-md flex items-center justify-center gap-2 text-sm sm:text-base font-bold transition-all active:scale-[0.98]"
                >
                  <span>Empezar gratis</span>
                  <ArrowRight className="w-5 h-5" />
                </Link>

                {/* Iniciar sesión (Login directo) */}
                <Link
                  href="/auth?mode=login"
                  onClick={() => { try { haptics.tap(); } catch {} }}
                  className="w-full py-2.5 text-center text-sm sm:text-base font-semibold text-zinc-600 hover:text-black transition-colors"
                >
                  ¿Ya tienes cuenta? <span className="font-bold text-zinc-950 underline">Iniciar sesión</span>
                </Link>

                {/* Botón Atrás para volver al carrusel */}
                <button
                  type="button"
                  onClick={handlePrevSlide}
                  className="w-full py-2 text-center text-sm font-semibold text-zinc-500 hover:text-zinc-900 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Atrás</span>
                </button>
              </div>

              <p className="mt-5 text-[11px] sm:text-xs text-zinc-400">
                Al continuar, aceptas nuestros{' '}
                <Link href="/terms" className="underline hover:text-zinc-600">Términos</Link> y{' '}
                <Link href="/privacy" className="underline hover:text-zinc-600">Privacidad</Link>.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. BOTTOM NAVIGATION: 5 DOTS & CONTINUAR / ATRÁS BUTTONS (+30% Scale) */}
      <footer className="w-full flex flex-col items-center gap-3.5 z-20 pb-1 sm:pb-3">
        {/* Slide Dots */}
        <div className="flex items-center gap-2">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                try { haptics.selection(); } catch {}
                setActiveSlide(idx);
              }}
              className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                activeSlide === idx
                  ? 'w-9 sm:w-10 bg-[var(--brand-pink,#FF66C4)]'
                  : 'w-2.5 sm:w-3 bg-zinc-200 hover:bg-zinc-300'
              }`}
              aria-label={`Ir al paso ${idx + 1}`}
            />
          ))}
        </div>

        {/* Action Buttons (Shown on slides 0-3) */}
        {activeSlide < totalSlides - 1 && (
          <div className="w-full max-w-sm sm:max-w-md flex items-center gap-3">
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
                  className="h-14 sm:h-15 px-6 rounded-full bg-zinc-100 hover:bg-zinc-200 active:scale-95 border border-zinc-200/90 text-zinc-800 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
                  aria-label="Volver a la pantalla anterior"
                >
                  <ChevronLeft className="w-5 h-5 text-zinc-700" />
                  <span>Atrás</span>
                </motion.button>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={handleNextSlide}
              className="flex-1 h-14 sm:h-15 rounded-full kz-pink-surface text-white font-bold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              <span>Continuar</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
