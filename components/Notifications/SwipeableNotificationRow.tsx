'use client';

import React, { useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useTransform,
  animate,
  type PanInfo,
} from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { triggerHaptic } from '@/lib/haptic';

interface SwipeableNotificationRowProps {
  children: React.ReactNode;
  onDelete: () => void;
  roundedClass?: string;
}

const FULL_SWIPE_THRESHOLD = -112;
const PARTIAL_SNAP_OFFSET = -80;
const PARTIAL_OPEN_THRESHOLD = -44;

/**
 * Gmail / Instagram-style swipe-left-to-delete row:
 * - Horizontal drag with `dragDirectionLock` so vertical list scroll stays 100% fluid
 * - Reveals animated red trash pill behind the row with spring icon pop + haptic tick at threshold
 * - Full swipe left or tapping the revealed red trash button deletes immediately (zero confirmation modal)
 * - Smooth spring snap-back if released early
 */
export default function SwipeableNotificationRow({
  children,
  onDelete,
  roundedClass = 'rounded-2xl',
}: SwipeableNotificationRowProps) {
  const x = useMotionValue(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const crossedThresholdRef = useRef(false);

  // Dynamic visual transforms tied directly to swipe distance (60fps GPU-driven)
  const bgOpacity = useTransform(x, [0, -18, -72], [0, 0.9, 1]);
  const iconScale = useTransform(x, [0, -32, -80, FULL_SWIPE_THRESHOLD, -160], [0.55, 0.85, 1, 1.24, 1.3]);
  const iconRotate = useTransform(x, [0, -60, FULL_SWIPE_THRESHOLD], [-18, -4, 0]);
  const iconOpacity = useTransform(x, [0, -16, -42], [0, 0.5, 1]);

  const commitDelete = () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      triggerHaptic('medium');
    } catch {}
    animate(x, -420, {
      duration: 0.2,
      ease: [0.4, 0, 1, 1],
      onComplete: () => {
        onDelete();
      },
    });
  };

  const snapClosed = () => {
    setIsOpen(false);
    crossedThresholdRef.current = false;
    animate(x, 0, {
      type: 'spring',
      stiffness: 440,
      damping: 32,
      mass: 0.75,
    });
  };

  const snapOpen = () => {
    setIsOpen(true);
    animate(x, PARTIAL_SNAP_OFFSET, {
      type: 'spring',
      stiffness: 440,
      damping: 30,
      mass: 0.75,
    });
  };

  const handleDrag = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const currentX = x.get();
    if (currentX <= FULL_SWIPE_THRESHOLD && !crossedThresholdRef.current) {
      crossedThresholdRef.current = true;
      try {
        triggerHaptic('light');
      } catch {}
    } else if (currentX > FULL_SWIPE_THRESHOLD + 12 && crossedThresholdRef.current) {
      crossedThresholdRef.current = false;
    }
    // Prevent dragging right past 0
    if (info.offset.x > 0 && currentX > 0) {
      x.set(currentX * 0.2);
    }
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isDeleting) return;
    const currentX = x.get();
    const vx = info.velocity.x;

    // 1. Fast flick left or deep pull past threshold -> instant Gmail-style delete
    if (currentX <= FULL_SWIPE_THRESHOLD || (vx < -520 && currentX < -36)) {
      commitDelete();
      return;
    }

    // 2. Partial pull left -> snap open to reveal Instagram-style red trash button
    if (currentX <= PARTIAL_OPEN_THRESHOLD || (vx < -220 && currentX < -24)) {
      snapOpen();
      return;
    }

    // 3. Otherwise bounce cleanly back to rest
    snapClosed();
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        height: 0,
        marginTop: 0,
        marginBottom: 0,
        transition: {
          opacity: { duration: 0.14 },
          height: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
        },
      }}
      className={`relative overflow-hidden ${roundedClass}`}
    >
      {/* Red Trash Action Layer Behind Foreground */}
      <motion.div
        style={{ opacity: bgOpacity }}
        className={`absolute inset-0 bg-red-500 ${roundedClass} flex items-center justify-end pr-5`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            commitDelete();
          }}
          aria-label="Eliminar notificación"
          className="h-full px-3 flex items-center justify-center text-white cursor-pointer touch-manipulation"
        >
          <motion.span
            style={{ scale: iconScale, rotate: iconRotate, opacity: iconOpacity }}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15"
          >
            <Trash2 className="w-5 h-5 text-white" strokeWidth={2.2} />
          </motion.span>
        </button>
      </motion.div>

      {/* Draggable Foreground Row */}
      <motion.div
        drag={isDeleting ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: -240, right: 0 }}
        dragElastic={{ left: 0.22, right: 0.04 }}
        style={{ x }}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        onClick={(e) => {
          if (isOpen) {
            e.preventDefault();
            e.stopPropagation();
            snapClosed();
          }
        }}
        className={`relative z-10 bg-[var(--background)] ${roundedClass} touch-pan-y will-change-transform`}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
