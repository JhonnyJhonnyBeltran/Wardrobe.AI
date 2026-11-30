import { useEffect } from 'react';

let lockCount = 0;
let originalOverflow = '';
let originalPaddingRight = '';
let originalPosition = '';
let originalTop = '';
let originalWidth = '';
let originalOverscroll = '';
let lockedScrollY = 0;

/**
 * Safely force-unlocks all body scroll locks
 * Useful during route changes or emergency error recovery
 */
export function forceUnlockBodyScroll() {
    if (typeof window === 'undefined') return;
    lockCount = 0;
    const top = document.body.style.top;
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    document.body.style.overscrollBehavior = '';
    document.documentElement.classList.remove('modal-open');
    if (top) {
        window.scrollTo(0, parseInt(top || '0', 10) * -1);
    }
}

/**
 * Hook to lock body scroll when a modal or drawer is open
 * Uses reference counting so multiple nested modals do not break scroll on close.
 * Uses iOS-tested position:fixed technique to prevent iOS Safari background freeze.
 */
export function useBodyScrollLock(isLocked: boolean) {
    useEffect(() => {
        if (!isLocked || typeof window === 'undefined') return;

        if (lockCount === 0) {
            lockedScrollY = window.scrollY;
            originalOverflow = document.body.style.overflow;
            originalPaddingRight = document.body.style.paddingRight;
            originalPosition = document.body.style.position;
            originalTop = document.body.style.top;
            originalWidth = document.body.style.width;
            originalOverscroll = document.body.style.overscrollBehavior;

            const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

            document.body.style.position = 'fixed';
            document.body.style.top = `-${lockedScrollY}px`;
            document.body.style.width = '100%';
            document.body.style.overflow = 'hidden';
            document.documentElement.classList.add('modal-open');

            if (scrollbarWidth > 0) {
                document.body.style.paddingRight = `${scrollbarWidth}px`;
            }

            document.body.style.overscrollBehavior = 'none';
        }

        lockCount++;

        return () => {
            lockCount = Math.max(0, lockCount - 1);

            if (lockCount === 0) {
                const prevTop = document.body.style.top;
                document.body.style.position = originalPosition || '';
                document.body.style.top = originalTop || '';
                document.body.style.width = originalWidth || '';
                document.body.style.overflow = originalOverflow || '';
                document.body.style.paddingRight = originalPaddingRight || '';
                document.body.style.overscrollBehavior = originalOverscroll || '';
                document.documentElement.classList.remove('modal-open');

                const restoreY = prevTop ? parseInt(prevTop, 10) * -1 : lockedScrollY;
                window.scrollTo(0, restoreY);
            }
        };
    }, [isLocked]);
}
