'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface NavIconProps {
  active: boolean;
  className?: string;
}

const appearSpring = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 24,
  mass: 0.65,
};

const fadeOutEase = {
  duration: 0.13,
  ease: [0.7, 0, 0.84, 0] as const,
};

/**
 * Apple SF-Symbol-inspired Home icon:
 * - Inactive: crisp 1.85px outline
 * - Active: solid filled silhouette with negative-space doorway cutout
 */
export function NavHomeIcon({ active, className = 'w-[23px] h-[23px]' }: NavIconProps) {
  const reduced = useReducedMotion();

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      {/* Outline layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 0 : 1, scale: active ? 0.92 : 1 }}
        transition={reduced ? { duration: 0.1 } : { duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
        aria-hidden="true"
      >
        <path
          d="M3.5 10.6L11.15 4.05C11.64 3.63 12.36 3.63 12.85 4.05L20.5 10.6C20.82 10.87 21 11.27 21 11.69V19.25C21 20.22 20.22 21 19.25 21H15.25V15.5C15.25 14.26 14.24 13.25 13 13.25H11C9.76 13.25 8.75 14.26 8.75 15.5V21H4.75C3.78 21 3 20.22 3 19.25V11.69C3 11.27 3.18 10.87 3.5 10.6Z"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.svg>

      {/* Filled active layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 1 : 0, scale: active ? 1 : 0.76 }}
        transition={reduced ? { duration: 0.1 } : active ? appearSpring : fadeOutEase}
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M10.75 3.35C11.47 2.74 12.53 2.74 13.25 3.35L20.9 9.9C21.44 10.36 21.75 11.04 21.75 11.75V19.25C21.75 20.63 20.63 21.75 19.25 21.75H15.5C14.95 21.75 14.5 21.3 14.5 20.75V15.6C14.5 14.72 13.78 14 12.9 14H11.1C10.22 14 9.5 14.72 9.5 15.6V20.75C9.5 21.3 9.05 21.75 8.5 21.75H4.75C3.37 21.75 2.25 20.63 2.25 19.25V11.75C2.25 11.04 2.56 10.36 3.1 9.9L10.75 3.35Z"
          fill="currentColor"
        />
      </motion.svg>
    </span>
  );
}

/**
 * Apple SF-Symbol-inspired Search icon:
 * - Inactive: crisp 1.85px outline lens + handle
 * - Active: bold lens with filled translucent optical core + solid handle
 */
export function NavSearchIcon({ active, className = 'w-[23px] h-[23px]' }: NavIconProps) {
  const reduced = useReducedMotion();

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      {/* Outline layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 0 : 1, scale: active ? 0.92 : 1 }}
        transition={reduced ? { duration: 0.1 } : { duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
        aria-hidden="true"
      >
        <circle cx="10.75" cy="10.75" r="7" stroke="currentColor" strokeWidth="1.85" />
        <path d="M16 16L20.5 20.5" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" />
      </motion.svg>

      {/* Filled active layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 1 : 0, scale: active ? 1 : 0.76 }}
        transition={reduced ? { duration: 0.1 } : active ? appearSpring : fadeOutEase}
        aria-hidden="true"
      >
        <circle
          cx="10.75"
          cy="10.75"
          r="7.1"
          fill="currentColor"
          fillOpacity="0.28"
          stroke="currentColor"
          strokeWidth="2.45"
        />
        <path
          d="M8.1 8.55C8.75 7.75 9.7 7.25 10.75 7.25"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.7"
        />
        <path d="M16.1 16.1L20.6 20.6" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      </motion.svg>
    </span>
  );
}

/**
 * Apple SF-Symbol-inspired Heart icon:
 * - Inactive: crisp 1.85px outline
 * - Active: solid filled heart
 */
export function NavHeartIcon({ active, className = 'w-[23px] h-[23px]' }: NavIconProps) {
  const reduced = useReducedMotion();

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      {/* Outline layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 0 : 1, scale: active ? 0.9 : 1 }}
        transition={reduced ? { duration: 0.1 } : { duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
        aria-hidden="true"
      >
        <path
          d="M12 20.25C12 20.25 3.75 15.1 3.75 9.35C3.75 6.45 6 4.25 8.75 4.25C10.35 4.25 11.45 5.05 12 6.05C12.55 5.05 13.65 4.25 15.25 4.25C18 4.25 20.25 6.45 20.25 9.35C20.25 15.1 12 20.25 12 20.25Z"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.svg>

      {/* Filled active layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 1 : 0, scale: active ? 1 : 0.74 }}
        transition={reduced ? { duration: 0.1 } : active ? appearSpring : fadeOutEase}
        aria-hidden="true"
      >
        <path
          d="M12 20.8C11.68 20.8 11.37 20.7 11.12 20.53C9.96 19.74 3.25 14.98 3.25 9.25C3.25 5.95 5.83 3.5 8.85 3.5C10.34 3.5 11.43 4.18 12 4.96C12.57 4.18 13.66 3.5 15.15 3.5C18.17 3.5 20.75 5.95 20.75 9.25C20.75 14.98 14.04 19.74 12.88 20.53C12.63 20.7 12.32 20.8 12 20.8Z"
          fill="currentColor"
        />
      </motion.svg>
    </span>
  );
}

/**
 * Apple SF-Symbol-inspired Profile icon:
 * - Inactive: crisp 1.85px outline head + shoulders
 * - Active: solid filled person silhouette
 */
export function NavProfileIcon({ active, className = 'w-[23px] h-[23px]' }: NavIconProps) {
  const reduced = useReducedMotion();

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      {/* Outline layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 0 : 1, scale: active ? 0.92 : 1 }}
        transition={reduced ? { duration: 0.1 } : { duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
        aria-hidden="true"
      >
        <circle cx="12" cy="8.25" r="3.75" stroke="currentColor" strokeWidth="1.85" />
        <path
          d="M4.75 19.75C5.5 16.45 8.35 14.5 12 14.5C15.65 14.5 18.5 16.45 19.25 19.75"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
      </motion.svg>

      {/* Filled active layer */}
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        className="absolute inset-0 w-full h-full"
        initial={false}
        animate={{ opacity: active ? 1 : 0, scale: active ? 1 : 0.76 }}
        transition={reduced ? { duration: 0.1 } : active ? appearSpring : fadeOutEase}
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="4.15" fill="currentColor" />
        <path
          d="M4.1 19.45C4.88 15.85 7.98 13.75 12 13.75C16.02 13.75 19.12 15.85 19.9 19.45C20.06 20.18 19.5 20.85 18.75 20.85H5.25C4.5 20.85 3.94 20.18 4.1 19.45Z"
          fill="currentColor"
        />
      </motion.svg>
    </span>
  );
}
