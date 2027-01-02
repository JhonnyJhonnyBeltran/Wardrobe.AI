import { useEffect } from 'react';

let lockCount = 0;
let lockedScrollY = 0;

/**
 * Safely force-unlocks all body/html scroll locks.
 * Pass `restoreScroll = false` during route changes so the new page is not
 * scrolled to the previous page's locked Y offset.
 */
export function forceUnlockBodyScroll(restoreScroll = true) {
    if (typeof window === 'undefined') return;
    lockCount = 0;
    const top = document.body.style.top;
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.inset = '';
    document.body.style.width = '';
    document.body.style.overscrollBehavior = '';
    document.documentElement.style.overflow = '';
    document.documentElement.classList.remove('modal-open');
    if (restoreScroll && top) {
        const y = Math.max(0, parseInt(top || '0', 10) * -1);
        window.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
    }
}

/**
 * Hook to lock body scroll when a modal or drawer is open.
 * Uses reference counting and always clears inline lock styles cleanly to ''
 * (never snapshotting 'fixed'/'hidden' from another page/modal).
 */
export function useBodyScrollLock(isLocked: boolean) {
    useEffect(() => {
        if (!isLocked || typeof window === 'undefined') return;

        if (lockCount === 0) {
            lockedScrollY = window.scrollY;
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
                document.body.style.position = '';
                document.body.style.top = '';
                document.body.style.inset = '';
                document.body.style.width = '';
                document.body.style.overflow = '';
                document.body.style.paddingRight = '';
                document.body.style.overscrollBehavior = '';
                document.documentElement.style.overflow = '';
                document.documentElement.classList.remove('modal-open');

                const restoreY = prevTop ? Math.max(0, parseInt(prevTop, 10) * -1) : lockedScrollY;
                window.scrollTo({ top: restoreY, left: 0, behavior: 'instant' as ScrollBehavior });
            }
        };
    }, [isLocked]);
}
