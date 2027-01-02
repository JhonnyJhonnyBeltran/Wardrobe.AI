'use client';

import { useEffect, RefObject } from 'react';

interface RubberBandOptions {
  /** Maximum damped visual stretch in px (default 44) */
  maxOffset?: number;
  /** Axis to apply rubber-banding ('y' | 'x', default 'y') */
  axis?: 'y' | 'x';
  /** Enable/disable dynamically (default true) */
  enabled?: boolean;
}

/**
 * Adds tactile iOS-style springy rubber-band overscroll when dragging past
 * the start or end of any scrollable container (modals, sheets, chat lists, drawers).
 *
 * Uses ux-motion Principle #13 logarithmic damping:
 *   offset = (1 - 1 / (drag * 0.55 / size + 1)) * size
 * and snaps back with a springy overshoot curve on release.
 * Respects `prefers-reduced-motion` and never interferes with normal scrolling.
 */
export function useRubberBandOverscroll<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: RubberBandOptions = {}
) {
  const { maxOffset = 44, axis = 'y', enabled = true } = options;

  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let startPos = 0;
    let startCross = 0;
    let pulling = false;
    let currentOffset = 0;
    let snapTimer: ReturnType<typeof setTimeout> | null = null;

    const rubberDamp = (delta: number): number => {
      const sign = delta < 0 ? -1 : 1;
      const absDelta = Math.abs(delta);
      const damped = (1 - 1 / (absDelta * 0.55 / maxOffset + 1)) * maxOffset;
      return sign * damped;
    };

    const setTransform = (offset: number, springBack: boolean) => {
      if (snapTimer) {
        clearTimeout(snapTimer);
        snapTimer = null;
      }
      if (springBack) {
        el.style.transition = 'transform 340ms cubic-bezier(0.22, 1.38, 0.36, 1)';
        el.style.transform = 'translate3d(0px, 0px, 0px)';
        snapTimer = setTimeout(() => {
          el.style.transition = '';
          el.style.transform = '';
        }, 350);
      } else {
        el.style.transition = 'none';
        el.style.transform =
          axis === 'y'
            ? `translate3d(0px, ${offset.toFixed(1)}px, 0px)`
            : `translate3d(${offset.toFixed(1)}px, 0px, 0px)`;
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      startPos = axis === 'y' ? touch.clientY : touch.clientX;
      startCross = axis === 'y' ? touch.clientX : touch.clientY;
      pulling = false;
      currentOffset = 0;
      if (snapTimer) {
        clearTimeout(snapTimer);
        snapTimer = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const pos = axis === 'y' ? touch.clientY : touch.clientX;
      const cross = axis === 'y' ? touch.clientX : touch.clientY;
      const delta = pos - startPos;
      const crossDelta = Math.abs(cross - startCross);

      // Ignore mostly perpendicular gestures
      if (!pulling && crossDelta > Math.abs(delta) * 1.15) return;

      const atStart = axis === 'y' ? el.scrollTop <= 0 : el.scrollLeft <= 0;
      const atEnd =
        axis === 'y'
          ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1
          : el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;

      if ((atStart && delta > 0) || (atEnd && delta < 0)) {
        pulling = true;
        currentOffset = rubberDamp(delta);
        setTransform(currentOffset, false);
      } else if (pulling) {
        pulling = false;
        currentOffset = 0;
        setTransform(0, true);
      }
    };

    const onTouchEnd = () => {
      if (pulling || Math.abs(currentOffset) > 0.5) {
        pulling = false;
        currentOffset = 0;
        setTransform(0, true);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      if (snapTimer) clearTimeout(snapTimer);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.style.transition = '';
      el.style.transform = '';
    };
  }, [ref, maxOffset, axis, enabled]);
}
