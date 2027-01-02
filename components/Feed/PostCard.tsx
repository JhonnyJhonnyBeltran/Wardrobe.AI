'use client';

import { useState, useRef, useEffect, memo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Heart, Bookmark } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import Avatar from '@/components/Avatar';
import { useUiStore } from '@/store/uiStore';
import { useUser } from '@/store/userStore';
import { supabase } from '@/lib/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import { haptics } from '@/lib/haptic';
import PostPreviewModal from './PostPreviewModal';
import LikeBurstOverlay, { useLikeBurst } from '@/components/LikeBurstOverlay';
import { likeManager } from '@/lib/services/likeManager';
import { interestManager } from '@/lib/services/interestManager';

export interface Post {
    id: string;
    imageUrl: string | null;
    title: string;
    author: {
        name: string;
        avatar: string;
    };
    likes: number;
    comments: number;
    isLiked?: boolean;
    isSaved?: boolean;
    description?: string;
    isSuggested?: boolean;
    style_ids?: string[];
}

interface PostCardProps {
    post: Post;
    onClick?: () => void;
    hideSaveButton?: boolean;
    hideLikeButton?: boolean;
    hideAuthorOverlay?: boolean;
}

function PostCard({ 
    post, 
    onClick, 
    hideSaveButton = false,
    hideLikeButton = false,
    hideAuthorOverlay = false 
}: PostCardProps) {
    const { user } = useUser();
    const [isHovered, setIsHovered] = useState(false);
    const [isSavedState, setIsSavedState] = useState(post.isSaved || false);
    const [isLikedState, setIsLikedState] = useState(post.isLiked || false);
    const [likesCountState, setLikesCountState] = useState(post.likes || 0);
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    // Use getState() in handlers instead of subscribing all 40-80+ PostCards to the entire useUiStore
    const { burst: likeBurst, triggerBurst: triggerLikeBurst } = useLikeBurst();
    const router = useRouter();

    const cardRef = useRef<HTMLDivElement>(null);
    const [sourceRect, setSourceRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
    const longPressTimer = useRef<NodeJS.Timeout | null>(null);
    const isLongPressedRef = useRef(false);

    useEffect(() => {
        setIsSavedState(post.isSaved || false);
    }, [post.isSaved]);

    useEffect(() => {
        setIsLikedState(post.isLiked || false);
        setLikesCountState(post.likes || 0);
    }, [post.isLiked, post.likes]);

    useEffect(() => {
        return () => {
            if (longPressTimer.current) clearTimeout(longPressTimer.current);
        };
    }, []);

    const handleTouchStart = () => {
        isLongPressedRef.current = false;
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        longPressTimer.current = setTimeout(() => {
            isLongPressedRef.current = true;
            if (cardRef.current) {
                const rect = cardRef.current.getBoundingClientRect();
                setSourceRect({
                    top: rect.top,
                    left: rect.left,
                    width: rect.width,
                    height: rect.height,
                });
            }
            try {
                haptics.heavy();
            } catch {}
            setShowPreviewModal(true);
        }, 450);
    };

    const handleTouchEnd = () => {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        if (!showPreviewModal) {
            isLongPressedRef.current = false;
        } else {
            setTimeout(() => {
                isLongPressedRef.current = false;
            }, 100);
        }
    };

    const handleTouchMove = () => {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        isLongPressedRef.current = false;
    };

    const handleNavigation = (e: React.MouseEvent) => {
        if (isLongPressedRef.current) {
            isLongPressedRef.current = false;
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        try {
            interestManager.recordPostInteraction(post.id, null, (post as any).style_ids);
        } catch {}
        if (onClick) {
            onClick();
        } else {
            router.push(`/post/${post.id}`);
        }
    };

    const toggleQuickSave = async (e: React.MouseEvent | React.TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        haptics.tap();

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            toast.error('Sin conexión. No se pudo guardar la publicación.');
            return;
        }

        const previousState = isSavedState;
        setIsSavedState(!previousState);

        if (!previousState) {
            useUiStore.getState().showSaveToast({
                message: "Guardado",
                actionLabel: "Añadir a carpeta",
                onAction: () => {
                    setShowPreviewModal(false);
                    useUiStore.getState().openFolderModal(post.id);
                }
            });

            try {
                const res = await fetch('/api/saves', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ post_id: post.id })
                });
                if (!res.ok) throw new Error('Save failed');
            } catch (err) {
                console.error(err);
                setIsSavedState(previousState);
                useUiStore.getState().hideSaveToast();
                toast.error('Sin conexión. No se pudo guardar.');
            }
        } else {
            try {
                const res = await fetch(`/api/saves?post_id=${post.id}`, { method: 'DELETE' });
                if (!res.ok) throw new Error('Unsave failed');
            } catch (err) {
                console.error(err);
                setIsSavedState(previousState);
                toast.error('Sin conexión. No se pudo quitar de guardados.');
            }
        }
    };

    const toggleQuickLike = async (e: React.MouseEvent | React.TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (!user) {
            router.push('/auth');
            return;
        }

        try {
            haptics.tap();
        } catch {}

        const res = likeManager.toggleLike(post.id, isLikedState, likesCountState);
        setIsLikedState(res.isLiked);
        setLikesCountState(res.likesCount);
        if (res.isLiked) {
            triggerLikeBurst();
        }
    };

    // If no image, show text card
    if (!post.imageUrl) {
        return (
            <div onClick={handleNavigation} className="block w-full h-full outline-none">
                <div className="group relative rounded-2xl overflow-hidden bg-[var(--card-bg)] shadow-sm hover:shadow-xl hover:scale-[1.02] transition-all duration-300 cursor-pointer p-6 flex flex-col gap-4 border border-[var(--border-color)] h-full w-full">
                    {!hideAuthorOverlay && (
                        <div className="hidden md:flex items-center gap-2">
                            <Avatar src={post.author.avatar || null} alt={post.author.name} size="sm" />
                            <span className="text-xs font-medium text-[var(--foreground-secondary)]">{post.author.name}</span>
                        </div>
                    )}
                    <p className="text-[var(--foreground)] font-sans font-medium text-base leading-relaxed line-clamp-4">
                        {post.title || post.description}
                    </p>
                    {!hideLikeButton && (
                        <div className="hidden md:flex items-center gap-1 text-xs mt-auto">
                            <Heart
                                className={cn(
                                    "w-4 h-4 transition-colors",
                                    isLikedState ? "fill-[var(--brand-pink,#FF66C4)] text-transparent" : "text-[var(--foreground-tertiary)]"
                                )}
                                strokeWidth={isLikedState ? 0 : 2}
                                stroke={isLikedState ? "none" : "currentColor"}
                            />
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <>
            <motion.div
                ref={cardRef}
                onClick={handleNavigation}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                onTouchMove={handleTouchMove}
                onTouchCancel={handleTouchEnd}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.08, ease: "easeOut" }}
                className="w-full h-full relative z-10 select-none transform-gpu touch-manipulation"
            >
                <div
                    className="group relative rounded-[20px] overflow-hidden bg-[var(--card-bg)] shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] border border-black/[0.05] dark:border-white/[0.07] transition-all duration-300 cursor-pointer h-full w-full"
                    onMouseEnter={() => setIsHovered(true)}
                    onMouseLeave={() => setIsHovered(false)}
                >
                    <LikeBurstOverlay burst={likeBurst} size="md" />

                    <div className="relative w-full h-full flex flex-col pointer-events-none">
                        <Image
                            src={post.imageUrl}
                            alt={post.title || (post.author?.name ? `Publicación de @${post.author.name}` : "Publicación de look")}
                            width={720}
                            height={900}
                            quality={82}
                            className="w-full h-full object-cover transform-gpu"
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                        />

                        {!hideAuthorOverlay && (
                            <div className="hidden md:block absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-60" />
                        )}

                        {!hideAuthorOverlay && (
                            <div className={cn(
                                "absolute bottom-3 left-3 right-3 hidden md:flex items-center justify-between transition-opacity duration-300 pointer-events-auto",
                                isLikedState && !hideLikeButton ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                            )}>
                                <div className="flex items-center gap-2 pointer-events-none">
                                    <Avatar src={post.author.avatar || null} alt={post.author.name || "Foto de perfil"} size="sm" />
                                    <span className="text-xs font-semibold text-white truncate max-w-[120px] drop-shadow-md">{post.author.name}</span>
                                </div>
                                {!hideLikeButton && (
                                    <button
                                        type="button"
                                        onClick={toggleQuickLike}
                                        aria-label={isLikedState ? "Quitar me gusta" : "Me gusta"}
                                        className="p-1 flex items-center justify-center text-white hover:scale-115 active:scale-90 transition-transform cursor-pointer filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
                                    >
                                        <motion.div
                                            key={isLikedState ? 'liked' : 'unliked'}
                                            animate={isLikedState ? { scale: [1, 1.38, 0.92, 1.05, 1] } : { scale: 1 }}
                                            transition={{ type: 'spring', stiffness: 550, damping: 20 }}
                                        >
                                            <Heart
                                                className={cn(
                                                    "w-5 h-5 transition-colors",
                                                    isLikedState ? "fill-[var(--brand-pink,#FF66C4)] text-transparent" : "text-white"
                                                )}
                                                strokeWidth={isLikedState ? 0 : 2}
                                                stroke={isLikedState ? "none" : "currentColor"}
                                            />
                                        </motion.div>
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Mobile 1-Tap Quick Like without circle */}
                        {!hideLikeButton && (
                            <button
                                type="button"
                                onClick={toggleQuickLike}
                                aria-label={isLikedState ? "Quitar me gusta" : "Me gusta"}
                                className="md:hidden absolute bottom-2.5 right-2.5 z-30 p-2 flex items-center justify-center pointer-events-auto active:scale-90 transition-transform cursor-pointer filter drop-shadow-[0_2px_5px_rgba(0,0,0,0.7)]"
                            >
                                <motion.div
                                    key={isLikedState ? 'm-liked' : 'm-unliked'}
                                    animate={isLikedState ? { scale: [1, 1.38, 0.92, 1.05, 1] } : { scale: 1 }}
                                    transition={{ type: 'spring', stiffness: 550, damping: 20 }}
                                >
                                    <Heart
                                        className={cn(
                                            "w-5 h-5 transition-colors",
                                            isLikedState ? "fill-[var(--brand-pink,#FF66C4)] text-transparent" : "text-white"
                                        )}
                                        strokeWidth={isLikedState ? 0 : 2}
                                        stroke={isLikedState ? "none" : "currentColor"}
                                    />
                                </motion.div>
                            </button>
                        )}
                    </div>
                    
                    {!hideSaveButton && (
                        <AnimatePresence>
                            {isHovered && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.85 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.85 }}
                                    transition={{ duration: 0.15 }}
                                    className="absolute top-3 right-3 hidden md:block z-[40]"
                                >
                                    <motion.button
                                        whileTap={{ scale: 0.85 }}
                                        transition={{ duration: 0.08, ease: 'easeOut' }}
                                        onClick={toggleQuickSave}
                                        aria-label={isSavedState ? "Eliminar publicación de guardados" : "Guardar publicación"}
                                        className="touch-target-44 bg-[var(--card-bg)]/90 backdrop-blur-md border border-[var(--border-color)]/60 rounded-full shadow-sm cursor-pointer"
                                    >
                                        <motion.div
                                            animate={isSavedState ? { scale: [1, 1.35, 0.92, 1] } : { scale: 1 }}
                                            transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                                        >
                                            <Bookmark className={cn("w-4.5 h-4.5", isSavedState ? "fill-[var(--brand-pink)] text-[var(--brand-pink)]" : "text-[var(--foreground)]")} />
                                        </motion.div>
                                    </motion.button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    )}
                </div>
            </motion.div>

            {/* Fullscreen Mobile Long-Press Preview Modal - Mounted only when active */}
            {showPreviewModal && (
                <PostPreviewModal
                    isOpen={showPreviewModal}
                    onClose={() => {
                        setShowPreviewModal(false);
                        isLongPressedRef.current = false;
                    }}
                    postId={post.id}
                    initialImageUrl={post.imageUrl}
                    postTitle={post.title}
                    isSaved={isSavedState}
                    onToggleSave={toggleQuickSave}
                    isLiked={isLikedState}
                    onToggleLike={toggleQuickLike}
                    hideSaveButton={hideSaveButton}
                    sourceRect={sourceRect}
                />
            )}
        </>
    );
}

export default memo(PostCard);
