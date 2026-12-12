'use client';

import { Plus, X, Image as ImageIcon, Shirt, Layers } from 'lucide-react';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import { usePathname, useRouter } from 'next/navigation';
import { triggerHaptic } from '@/lib/haptic';
import { useEffect } from 'react';
import { useUiStore } from '@/store/uiStore';

export default function FloatingCreateButton() {
    const pathname = usePathname();
    const router = useRouter();
    const { isCreateMenuOpen, setCreateMenuOpen, toggleCreateMenu } = useUiStore();

    // Close on route change
    useEffect(() => {
        setCreateMenuOpen(false);
    }, [pathname, setCreateMenuOpen]);

    // Only show on feed and profile paths
    if (pathname !== '/feed' && !pathname.startsWith('/profile')) return null;

    const isFeed = pathname === '/feed';

    const handleToggle = () => {
        triggerHaptic('medium');
        toggleCreateMenu();
    };

    const handleActionClick = (path: string) => {
        triggerHaptic('light');
        setCreateMenuOpen(false);
        router.push(path);
    };

    // Actions arranged for bottom-to-top progressive cascade
    const actions = [
        { id: 'post', label: 'Nuevo Post', icon: ImageIcon, path: '/create-post' },
        { id: 'outfit', label: 'Nuevo Outfit', icon: Layers, path: '/create' },
        { id: 'item', label: 'Nueva Prenda', icon: Shirt, path: '/closet?action=new-item' },
    ];

    // Cascading spring animation (UX-Motion: origin-bottom-right, 40ms stagger, 2.5x faster exit)
    const containerVariants: Variants = {
        hidden: {
            opacity: 0,
            transition: {
                staggerChildren: 0.02,
                staggerDirection: -1,
                when: 'afterChildren',
            },
        },
        visible: {
            opacity: 1,
            transition: {
                delayChildren: 0.015,
                staggerChildren: 0.04,
            },
        },
    };

    const itemVariants: Variants = {
        hidden: {
            opacity: 0,
            y: 16,
            scale: 0.82,
            transition: {
                duration: 0.11,
                ease: [0.4, 0, 1, 1],
            },
        },
        visible: {
            opacity: 1,
            y: 0,
            scale: 1,
            transition: {
                type: 'spring' as const,
                stiffness: 460,
                damping: 26,
                mass: 0.72,
            },
        },
    };

    return (
        <>
            {/* Transparent click-outside area (NO BLUR, NO DARKENING) */}
            {isCreateMenuOpen && (
                <div
                    onClick={() => setCreateMenuOpen(false)}
                    className="fixed inset-0 z-40 bg-transparent"
                />
            )}

            {/* Speed Dial (Desktop + Mobile /feed adapted above TabBar) */}
            <div
                className={`${
                    isFeed
                        ? 'flex fixed bottom-[calc(env(safe-area-inset-bottom,0px)+88px)] right-4 md:bottom-10 md:right-16 z-[5010]'
                        : 'hidden md:flex fixed bottom-24 md:bottom-10 right-12 md:right-16 z-50'
                } flex-col items-end pointer-events-none`}
            >
                {/* Cascade Options */}
                <AnimatePresence>
                    {isCreateMenuOpen && (
                        <motion.div
                            key="fab-menu-list"
                            className="flex flex-col items-end gap-2.5 md:gap-3 mb-3 md:mb-3.5 origin-bottom-right pointer-events-auto"
                            variants={containerVariants}
                            initial="hidden"
                            animate="visible"
                            exit="hidden"
                        >
                            {actions.map((action) => {
                                const Icon = action.icon;
                                return (
                                    <motion.button
                                        key={action.id}
                                        type="button"
                                        variants={itemVariants}
                                        whileHover={{ scale: 1.03 }}
                                        whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                                        onClick={() => handleActionClick(action.path)}
                                        className="group h-11 md:h-12 px-4 md:px-5 rounded-full kz-pink-surface border border-white/25 shadow-[0_8px_24px_rgba(255,102,196,0.36),inset_0_1px_0_rgba(255,255,255,0.4)] flex items-center justify-center gap-2.5 text-white font-bold transition-colors cursor-pointer select-none pointer-events-auto touch-manipulation origin-right"
                                    >
                                        <Icon className="w-4.5 h-4.5 md:w-5 md:h-5 flex-shrink-0" strokeWidth={2.4} />
                                        <span className="text-sm font-bold whitespace-nowrap">
                                            {action.label}
                                        </span>
                                    </motion.button>
                                );
                            })}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Single Persistent Trigger Button — Smoothly rotates + into × with zero mount/unmount glitch */}
                <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scaleX: 1.08, scaleY: 0.92 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                    onClick={handleToggle}
                    className="w-[52px] h-[52px] md:w-14 md:h-14 rounded-full kz-pink-surface border border-white/25 shadow-[0_8px_28px_rgba(255,102,196,0.4),inset_0_1px_0_rgba(255,255,255,0.45)] flex items-center justify-center text-white cursor-pointer z-20 pointer-events-auto select-none touch-manipulation"
                    aria-label={isCreateMenuOpen ? 'Cerrar opciones' : 'Crear nuevo'}
                    aria-expanded={isCreateMenuOpen}
                >
                    <motion.span
                        animate={{ rotate: isCreateMenuOpen ? 45 : 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                        className="inline-flex items-center justify-center"
                    >
                        <Plus className="w-6.5 h-6.5 md:w-7 md:h-7" strokeWidth={2.5} />
                    </motion.span>
                </motion.button>
            </div>

            {/* Mobile Bottom Sheet Modal (solo rutas distintas a /feed, ej. /profile) */}
            <AnimatePresence>
                {!isFeed && isCreateMenuOpen && (
                    <motion.div
                        className="fixed inset-0 z-[5990] flex flex-col justify-end items-center md:hidden pb-[110px]"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        {/* Backdrop */}
                        <div
                            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
                            onClick={() => setCreateMenuOpen(false)}
                        />

                        {/* Sheet */}
                        <motion.div
                            initial={{ y: "100%" }}
                            animate={{ y: 0 }}
                            exit={{ y: "100%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 30 }}
                            className="relative w-[calc(100%-32px)] max-w-sm bg-[var(--card-bg)] pt-2 pb-safe shadow-2xl border border-[var(--border-color)] overflow-hidden rounded-3xl mx-4"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="w-12 h-1.5 bg-[var(--border-color)] rounded-full mx-auto my-3" />
                            <div className="px-4 pb-[calc(var(--tabbar-height)+32px)]">
                                <h3 className="text-lg font-bold text-center text-[var(--foreground)] mb-5">Crear Nuevo</h3>
                                <div className="space-y-3">
                                    {actions.map((action) => {
                                        const Icon = action.icon;
                                        return (
                                            <motion.button
                                                key={action.id}
                                                whileTap={{ scale: 0.95 }}
                                                transition={{ duration: 0.08, ease: 'easeOut' }}
                                                onClick={() => handleActionClick(action.path)}
                                                className="w-full kz-pink-surface border border-white/25 shadow-[0_6px_20px_rgba(255,102,196,0.3),inset_0_1px_0_rgba(255,255,255,0.35)] text-white p-3.5 rounded-full flex items-center justify-center gap-3 hover:scale-[1.02] transition-all cursor-pointer font-bold text-sm touch-manipulation select-none"
                                            >
                                                <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={2.3} />
                                                <span className="font-bold text-sm text-white">
                                                    {action.label}
                                                </span>
                                            </motion.button>
                                        );
                                    })}
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}


