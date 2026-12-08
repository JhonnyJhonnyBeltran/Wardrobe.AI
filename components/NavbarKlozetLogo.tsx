'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';

interface NavbarKlozetLogoProps {
  isActive: boolean;
  className?: string;
}

type LogoVariant = 'klzt' | 'k' | 'klozet';

const logoAppearSpring = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 24,
  mass: 0.65,
};

const logoFadeOut = {
  duration: 0.13,
  ease: [0.7, 0, 0.84, 0] as const,
};

function LayeredLogoMark({
  isActive,
  pinkSrc,
  blackSrc,
  whiteSrc,
  alt,
  width,
  height,
}: {
  isActive: boolean;
  pinkSrc: string;
  blackSrc: string;
  whiteSrc: string;
  alt: string;
  width: number;
  height: number;
}) {
  const reduced = useReducedMotion();

  return (
    <span className="relative flex items-center justify-center w-full h-full">
      {/* Inactive monochrome layer */}
      <motion.span
        initial={false}
        animate={{ opacity: isActive ? 0 : 1, scale: isActive ? 0.9 : 1 }}
        transition={reduced ? { duration: 0.1 } : { duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
        className="absolute inset-0 flex items-center justify-center"
      >
        <img
          src={blackSrc}
          alt={alt}
          width={width}
          height={height}
          className="object-contain w-full h-full dark:hidden opacity-80 group-hover:opacity-100 transition-opacity duration-200"
        />
        <img
          src={whiteSrc}
          alt={alt}
          width={width}
          height={height}
          className="object-contain w-full h-full hidden dark:block opacity-80 group-hover:opacity-100 transition-opacity duration-200"
        />
      </motion.span>

      {/* Active pink layer with smooth spring appear */}
      <motion.img
        src={pinkSrc}
        alt={alt}
        width={width}
        height={height}
        initial={false}
        animate={{ opacity: isActive ? 1 : 0, scale: isActive ? 1.05 : 0.78 }}
        transition={reduced ? { duration: 0.1 } : isActive ? logoAppearSpring : logoFadeOut}
        className="relative object-contain w-full h-full"
      />
    </span>
  );
}

/**
 * NavbarKlozetLogo
 * Logo reactivo para navbars (ordenador y móvil).
 * 1. Secuencia cíclica: klzt -> k -> klozet -> klzt -> ... cada 15 segundos.
 * 2. En reposo se muestra en negro (o blanco en dark mode).
 * 3. Al estar activo aparece suavemente en rosa de marca (--brand-pink / #FF66C4).
 */
export default function NavbarKlozetLogo({ isActive, className = '' }: NavbarKlozetLogoProps) {
  const [logoIndex, setLogoIndex] = useState<number>(0);
  const sequence: LogoVariant[] = ['klzt', 'k', 'klozet'];
  const currentVariant = sequence[logoIndex];

  useEffect(() => {
    const timer = setInterval(() => {
      setLogoIndex((prev) => (prev + 1) % sequence.length);
    }, 15000);
    return () => clearInterval(timer);
  }, [sequence.length]);

  const variants: Variants = {
    initial: {
      scale: 1.45,
      opacity: 0,
      filter: 'blur(3px)',
    },
    animate: {
      scale: 1,
      opacity: 1,
      filter: 'blur(0px)',
      transition: {
        type: 'spring',
        stiffness: 440,
        damping: 24,
        mass: 0.65,
        filter: { duration: 0.24, ease: 'easeOut' },
      },
    },
    exit: {
      scale: 0,
      opacity: 0,
      filter: 'blur(2px)',
      transition: {
        duration: 0.3,
        ease: [0.4, 0, 0.7, -0.4],
        filter: { duration: 0.25, ease: 'easeIn' },
      },
    },
  };

  return (
    <div className={`relative flex items-center justify-center select-none overflow-visible ${className}`}>
      <AnimatePresence mode="wait">
        {currentVariant === 'klzt' && (
          <motion.div
            key="klzt"
            variants={variants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="relative flex items-center justify-center w-[24px] h-[26px] sm:w-[26px] sm:h-[28px]"
          >
            <LayeredLogoMark
              isActive={isActive}
              pinkSrc="/klzt-pink.png"
              blackSrc="/klzt-black.png"
              whiteSrc="/klzt-white.png"
              alt="KLZT"
              width={26}
              height={28}
            />
          </motion.div>
        )}

        {currentVariant === 'k' && (
          <motion.div
            key="k"
            variants={variants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="relative flex items-center justify-center w-[22px] h-[26px] sm:w-[24px] sm:h-[28px]"
          >
            <LayeredLogoMark
              isActive={isActive}
              pinkSrc="/k-bubble-pink.png"
              blackSrc="/k-bubble-black.png"
              whiteSrc="/k-bubble-white.png"
              alt="Klozet Mascot"
              width={24}
              height={28}
            />
          </motion.div>
        )}

        {currentVariant === 'klozet' && (
          <motion.div
            key="klozet"
            variants={variants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="relative flex items-center justify-center w-[46px] h-[20px] sm:w-[50px] sm:h-[22px]"
          >
            <LayeredLogoMark
              isActive={isActive}
              pinkSrc="/klozet-bubble-pink.png"
              blackSrc="/klozet-bubble-black.png"
              whiteSrc="/klozet-bubble-white.png"
              alt="Klozet"
              width={50}
              height={22}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
