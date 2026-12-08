'use client';

import { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import NotificationList from './NotificationList';
import { useLanguageStore } from '@/store/languageStore';
import { getNotificationUiCopy } from '@/lib/notifications/notificationCopy';

interface NotificationsPopoverProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function NotificationsPopover({ isOpen, onClose }: NotificationsPopoverProps) {
    const popoverRef = useRef<HTMLDivElement>(null);

    // Close when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Element;
            if (target.closest('#notifications-nav-btn')) {
                return; // Let the button handle the toggle
            }
            if (popoverRef.current && !popoverRef.current.contains(target)) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen, onClose]);

    const language = useLanguageStore((state) => state.language);
    const copy = getNotificationUiCopy(language);

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    ref={popoverRef}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                    className="fixed top-0 left-[72px] h-screen w-[400px] bg-[var(--background)] border-r border-[var(--border-color)] shadow-2xl z-[60] flex flex-col"
                >
                    <div className="p-4 border-b border-[var(--border-color)] flex justify-between items-center bg-[var(--background)]/95 backdrop-blur-md z-10 shrink-0">
                        <h2 className="text-xl font-bold text-[var(--foreground)]">{copy.popoverTitle}</h2>
                        <button onClick={onClose} className="p-2 hover:bg-[var(--background-secondary)] rounded-full transition-colors" aria-label={copy.closeLabel}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x text-[var(--foreground-secondary)]"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto min-h-0 bg-[var(--background)]">
                        <NotificationList compact onClose={onClose} />
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
