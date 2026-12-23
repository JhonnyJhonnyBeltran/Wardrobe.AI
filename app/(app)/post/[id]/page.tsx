'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { Heart, MessageCircle, Bookmark, Share, Link2, Check, MoreHorizontal, MoreVertical, X, Send, ChevronLeft, ChevronRight, Edit2, Trash2, Languages, Flag, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { ReportModal } from '@/components/Moderation/ReportModal';
import { useModerationStore } from '@/store/moderationStore';
import { useLanguageStore } from '@/store/languageStore';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { useUser } from '@/store/userStore';
import { useFocusRefetch } from '@/hooks/useFocusRefetch';
import * as followService from '@/lib/services/followService';
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock';
import Avatar from '@/components/Avatar';
import { useUiStore } from '@/store/uiStore';
import { motion, AnimatePresence } from 'framer-motion';
import InteractiveOutfitViewer from '@/components/InteractiveOutfitViewer';
import ProductModal from '@/components/ProductModal';
import { ClothingItem } from '@/components/ClothingItem';
import { SkeletonPostDetail, ExportStoryModal, PinchZoomPhoto } from '@/components';
import LikeBurstOverlay, { useLikeBurst } from '@/components/LikeBurstOverlay';
import { haptics } from '@/lib/haptic';
import { useFeedStore } from '@/store/feedStore';
import { useSearchStore } from '@/store/searchStore';
import { likeManager } from '@/lib/services/likeManager';
import { interestManager } from '@/lib/services/interestManager';
import { showDatabaseError } from '@/lib/errorModal';

interface Comment {
    id: string;
    content: string;
    created_at: string;
    user: {
        id: string;
        username: string;
        avatar_url: string;
    };
}

export default function PostDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useUser();
    const postId = params.id as string;

    // Synchronously hydrate from Feed/Search caches so preloaded posts open instantly even offline
    const initialCachedPost = (() => {
        if (!postId) return null;
        const feedPost = useFeedStore.getState().posts.find((p: any) => p.id === postId);
        const searchState = useSearchStore.getState();
        const searchPost =
            searchState.explorePosts.find((p: any) => p.id === postId) ||
            searchState.results.find((p: any) => p.id === postId);
        const cached: any = feedPost || searchPost;
        if (!cached) return null;
        return {
            id: cached.id,
            caption: cached.description || cached.title || cached.caption || '',
            image_url: cached.imageUrl || cached.image_url || null,
            created_at: cached.created_at || new Date().toISOString(),
            user_id: cached.user_id || cached.author?.id || null,
            likes_count: cached.likes ?? cached.likes_count ?? 0,
            comments_count: cached.comments ?? cached.comments_count ?? 0,
            profiles: cached.profiles || {
                id: cached.user_id || cached.author?.id || null,
                username: cached.author?.name || 'usuario',
                avatar_url: cached.author?.avatar || null,
            },
            outfits: cached.outfits || null,
        };
    })();

    const [post, setPost] = useState<any>(initialCachedPost);
    const [comments, setComments] = useState<Comment[]>([]);
    const [newComment, setNewComment] = useState('');
    const [loading, setLoading] = useState(!initialCachedPost);
    const [fetchError, setFetchError] = useState<'offline' | 'not_found' | null>(null);
    const [retryTick, setRetryTick] = useState(0);
    const [activeSlide, setActiveSlide] = useState(0);
    const [isMobile, setIsMobile] = useState(false);
    const [showExportModal, setShowExportModal] = useState(false);
    const [copiedPostLink, setCopiedPostLink] = useState(false);

    // Initial like state from likeManager or store caches
    const initialLiked = (() => {
        if (!postId) return false;
        const pending = likeManager.getPendingState(postId);
        if (pending !== undefined) return pending;
        const searchState = useSearchStore.getState();
        const searchPost = searchState.explorePosts.find(p => p.id === postId) || searchState.results.find(p => p.id === postId);
        if (searchPost?.isLiked !== undefined) return searchPost.isLiked;
        const feedPost = useFeedStore.getState().posts.find(p => p.id === postId);
        if (feedPost?.isLiked !== undefined) return feedPost.isLiked;
        return false;
    })();

    const initialLikesCount = (() => {
        if (!postId) return 0;
        const searchState = useSearchStore.getState();
        const searchPost = searchState.explorePosts.find(p => p.id === postId) || searchState.results.find(p => p.id === postId);
        if (searchPost?.likes !== undefined) return searchPost.likes;
        if ((searchPost as any)?.likes_count !== undefined) return (searchPost as any).likes_count;
        const feedPost = useFeedStore.getState().posts.find(p => p.id === postId);
        if (feedPost?.likes !== undefined) return feedPost.likes;
        if ((feedPost as any)?.likes_count !== undefined) return (feedPost as any).likes_count;
        return 0;
    })();

    // Interaction States
    const [isLiked, setIsLiked] = useState<boolean>(initialLiked);
    const [likesCount, setLikesCount] = useState<number>(initialLikesCount);
    const [isSaved, setIsSaved] = useState(false);
    const [isFollowing, setIsFollowing] = useState(false);
    const [submittingComment, setSubmittingComment] = useState(false);
    const [showMobileComments, setShowMobileComments] = useState(false);
    const [showSaveModal, setShowSaveModal] = useState(false);
    const [showOptions, setShowOptions] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const blockUser = useModerationStore((s) => s.blockUser);
    const [deleting, setDeleting] = useState(false);
    const [replyingTo, setReplyingTo] = useState<{ id: string, username: string } | null>(null);
    const { burst: likeBurst, triggerBurst: triggerLikeBurst } = useLikeBurst();
    const lastPhotoTapRef = useRef<number>(0);
    const [selectedItem, setSelectedItem] = useState<any | null>(null);

    // Caption Translation States
    const { language } = useLanguageStore();
    const [translatedCaption, setTranslatedCaption] = useState<string | null>(null);
    const [showTranslatedCaption, setShowTranslatedCaption] = useState(false);
    const [translatingCaption, setTranslatingCaption] = useState(false);
    const [canTranslateCaption, setCanTranslateCaption] = useState(true);

    const CAPTION_TRANSLATE_LABELS: Record<string, { see: string; original: string; loading: string }> = {
        es: { see: 'Ver traducción', original: 'Ver original', loading: 'Traduciendo...' },
        en: { see: 'See translation', original: 'See original', loading: 'Translating...' },
        fr: { see: 'Voir la traduction', original: 'Voir l’original', loading: 'Traduction...' },
        de: { see: 'Übersetzung anzeigen', original: 'Original anzeigen', loading: 'Wird übersetzt...' },
        it: { see: 'Vedi traduzione', original: 'Vedi originale', loading: 'Traduzione...' },
        pt: { see: 'Ver tradução', original: 'Ver original', loading: 'Traduzindo...' },
    };
    const captionT = CAPTION_TRANSLATE_LABELS[language] || CAPTION_TRANSLATE_LABELS.en;

    useEffect(() => {
        setShowTranslatedCaption(false);
        setTranslatedCaption(null);
        const rawCaption = typeof post?.caption === 'string' ? post.caption.trim() : '';
        if (!rawCaption) {
            setCanTranslateCaption(false);
            return;
        }
        setCanTranslateCaption(true);
        let cancelled = false;

        fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: rawCaption, targetLang: language }),
        })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (cancelled || !data) return;
                const translated = typeof data.translatedText === 'string' ? data.translatedText.trim() : '';
                const sourceLang = typeof data.detectedSourceLang === 'string' ? data.detectedSourceLang.toLowerCase() : '';
                if (translated) {
                    setTranslatedCaption(translated);
                    const isSameText = translated.toLowerCase() === rawCaption.toLowerCase();
                    if (isSameText && sourceLang === language) {
                        setCanTranslateCaption(false);
                    } else {
                        setCanTranslateCaption(true);
                    }
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [post?.caption, language]);

    const handleToggleCaptionTranslation = async () => {
        if (showTranslatedCaption) {
            setShowTranslatedCaption(false);
            return;
        }
        if (translatedCaption) {
            setShowTranslatedCaption(true);
            return;
        }
        const rawCaption = typeof post?.caption === 'string' ? post.caption.trim() : '';
        if (!rawCaption || translatingCaption) return;
        setTranslatingCaption(true);
        try {
            const res = await fetch('/api/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: rawCaption, targetLang: language }),
            });
            if (res.ok) {
                const data = await res.json();
                if (data?.translatedText) {
                    setTranslatedCaption(data.translatedText.trim());
                    setShowTranslatedCaption(true);
                }
            }
        } catch (err) {
            console.error('Error translating caption:', err);
        } finally {
            setTranslatingCaption(false);
        }
    };

    const { showSaveToast, openFolderModal, setTabBarHidden, showModal } = useUiStore();

    // Sync mobile comments and item drawer visibility with global TabBar state
    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 768;
            setIsMobile(mobile);
            const hasOverlayOpen = showMobileComments || !!selectedItem;
            
            if (mobile) {
                setTabBarHidden(hasOverlayOpen);
            } else {
                setTabBarHidden(false);
            }
        };

        handleResize();
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            setTabBarHidden(false);
        };
    }, [showMobileComments, selectedItem, setTabBarHidden]);

    useBodyScrollLock(!!selectedItem || showMobileComments);

    const commentInputRef = useRef<HTMLInputElement>(null);
    const mobileCommentInputRef = useRef<HTMLInputElement>(null);
    const carouselScrollRef = useRef<HTMLDivElement>(null);
    const isAnimatingScrollRef = useRef(false);
    const [isPhotoZoomed, setIsPhotoZoomed] = useState(false);

    // Silent auto-recovery when network reconnects
    useFocusRefetch(() => {
        setRetryTick((t) => t + 1);
    }, []);

    // Fetch Post Data
    useEffect(() => {
        if (!postId) return;

        const fetchData = async () => {
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                setLoading(false);
                if (!post) setFetchError('offline');
                return;
            }
            if (!post) setLoading(true);
            setFetchError(null);
            try {
                console.log('[PostDetail] Fetching data for post:', postId);

                let postData: any = null;

                // Strategy 1: Server API with Admin Service Role (Bypasses RLS, eager loads outfit and garments all at once)
                try {
                    const apiRes = await fetch(`/api/posts/${postId}`, { cache: 'no-store' });
                    if (apiRes.ok) {
                        const resJson = await apiRes.json();
                        if (resJson?.post) {
                            postData = resJson.post;
                        }
                    }
                } catch (apiErr) {
                    console.warn('[PostDetail] Server API fetch fallback to Supabase:', apiErr);
                }

                // Strategy 2: Direct Supabase Client (Fallback)
                if (!postData) {
                    const { data: directPost, error: postError } = await supabase
                        .from('posts')
                        .select(`
                            id, caption, image_url, created_at, user_id, likes_count, comments_count, outfit_id,
                            profiles (id, username, avatar_url),
                            outfits (
                                id, name, image_url, occasion,
                                outfit_items (
                                    position_x,
                                    position_y,
                                    scale,
                                    rotation,
                                    layer_order,
                                    clothing_item_id,
                                    clothing_items (id, name, brand, image_url, color, color_hex, category, size, reference, fabric, season, source_url)
                                )
                            )
                        `)
                        .eq('id', postId as any)
                        .single();

                    if (postError) {
                        console.error('[PostDetail] Post fetch error:', postError);
                        throw postError;
                    }
                    postData = directPost;
                }

                // Fallback for creator profile if not loaded via join
                if ((!postData?.profiles?.username && !postData?.user?.username) && postData?.user_id) {
                    try {
                        const { data: directProf } = await supabase
                            .from('profiles')
                            .select('id, username, full_name, avatar_url')
                            .eq('id', postData.user_id)
                            .maybeSingle();
                        if (directProf) {
                            postData.profiles = directProf;
                            postData.user = directProf;
                        }
                    } catch (e) {}
                }

                // If post has outfit_id but outfits is null, fetch outfit directly
                if (postData && !postData.outfits && postData.outfit_id) {
                    try {
                        const { data: directOutfit } = await supabase
                            .from('outfits')
                            .select(`
                                id, name, image_url, occasion,
                                outfit_items (
                                    position_x, position_y, scale, rotation, layer_order, clothing_item_id,
                                    clothing_items (id, name, brand, image_url, color, color_hex, category, size, reference, fabric, season, source_url)
                                )
                            `)
                            .eq('id', postData.outfit_id)
                            .maybeSingle();

                        if (directOutfit) {
                            postData.outfits = directOutfit;
                            postData.outfit = directOutfit;
                        }
                    } catch (e) {}
                }

                // Ensure outfit items and garments are fully resolved even if join had missing clothing_items
                if (postData?.outfits || postData?.outfit) {
                    const outfitObj = Array.isArray(postData.outfits) ? postData.outfits[0] : (postData.outfits || postData.outfit);
                    let oiList = outfitObj?.outfit_items || outfitObj?.items || [];

                    // If outfit_items was empty, fetch them directly
                    if (oiList.length === 0 && outfitObj?.id) {
                        const { data: directOi } = await supabase
                            .from('outfit_items')
                            .select('position_x, position_y, scale, rotation, layer_order, clothing_item_id, clothing_items (id, name, brand, image_url, color, color_hex, category, size, reference, fabric, season, source_url)')
                            .eq('outfit_id', outfitObj.id);
                        if (directOi && directOi.length > 0) {
                            oiList = directOi;
                            outfitObj.outfit_items = oiList;
                        }
                    }

                    // Check if clothing_item_id exists but clothing_items is missing
                    const missingIds = oiList
                        .filter((oi: any) => !oi.clothing_items && !oi.clothing_item && oi.clothing_item_id)
                        .map((oi: any) => oi.clothing_item_id);

                    if (missingIds.length > 0) {
                        const { data: clothesList } = await supabase
                            .from('clothing_items')
                            .select('id, name, brand, image_url, color, color_hex, category, size, reference, fabric, season, source_url')
                            .in('id', missingIds);

                        if (clothesList) {
                            const map = new Map(clothesList.map((c: any) => [c.id, c]));
                            oiList = oiList.map((oi: any) => ({
                                ...oi,
                                clothing_items: oi.clothing_items || oi.clothing_item || map.get(oi.clothing_item_id)
                            }));
                            outfitObj.outfit_items = oiList;
                        }
                    }

                    // Also extract garments list if not present
                    if (!postData.clothing_items || postData.clothing_items.length === 0) {
                        const garments = oiList
                            .map((oi: any) => oi.clothing_items || oi.clothing_item)
                            .filter(Boolean);
                        postData.clothing_items = garments;
                        postData.garments = garments;
                    }

                    postData.outfits = outfitObj;
                    postData.outfit = outfitObj;
                }

                let likeRes: any = { data: [] }, saveRes: any = { data: [] }, followStatus = null;

                let activeUserId = user?.id;
                if (!activeUserId) {
                    const { data: sessionData } = await supabase.auth.getSession();
                    activeUserId = sessionData?.session?.user?.id;
                }

                if (activeUserId) {
                    const [l, s, f] = await Promise.all([
                        supabase.from('likes' as any).select('user_id').eq('post_id', postId).eq('user_id', activeUserId),
                        supabase.from('saves' as any).select('user_id').eq('post_id', postId).eq('user_id', activeUserId),
                        // @ts-ignore
                        followService.getFollowStatus(activeUserId, postData.user_id),
                    ]);
                    likeRes = l;
                    saveRes = s;
                    followStatus = f;
                }

                // Comments
                const { data: commentsData } = await supabase
                    .from('comments' as any)
                    .select('id, content, created_at, user_id, profiles(id, username, avatar_url)')
                    .eq('post_id', postId)
                    .order('created_at', { ascending: true });

                setPost(postData);

                try {
                    interestManager.recordPostInteraction(postData.id, postData.user_id, postData.style_ids);
                } catch {}

                // Prioritize likeManager pending state, DB state, or cached feedStore state
                const pendingLike = likeManager.getPendingState(postId);
                const dbLiked = Boolean(likeRes.data && (likeRes.data as any[]).length > 0);
                const cachedFeedPost = useFeedStore.getState().posts.find(p => p.id === postId);
                const cachedSearchState = useSearchStore.getState();
                const cachedSearchPost = cachedSearchState.explorePosts.find(p => p.id === postId) || cachedSearchState.results.find(p => p.id === postId);
                const cachedLiked = cachedFeedPost?.isLiked ?? cachedSearchPost?.isLiked;

                if (pendingLike !== undefined) {
                    setIsLiked(pendingLike);
                } else if (dbLiked) {
                    setIsLiked(true);
                    useFeedStore.getState().updatePostLike(postId, true, Math.max(1, (postData as any)?.likes_count || 0));
                } else if (cachedLiked === true && activeUserId) {
                    // Self-heal if post was liked in Feed cache before DB sync completed
                    setIsLiked(true);
                    fetch('/api/likes', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ post_id: postId, is_liked: true }),
                    }).catch(() => {});
                } else {
                    setIsLiked(false);
                }

                setIsSaved(saveRes.data && (saveRes.data as any[]).length > 0);
                setIsFollowing(followStatus === 'accepted');
                const dbLikesCount = (postData as any)?.likes_count || 0;
                setLikesCount( (!dbLiked && (pendingLike === true || cachedLiked === true)) ? Math.max(1, dbLikesCount) : dbLikesCount );

                // Format comments
                if (commentsData) {
                    setComments(commentsData.map((c: any) => ({
                        id: c.id,
                        content: c.content,
                        created_at: c.created_at,
                        user: {
                            id: c.profiles?.id,
                            username: c.profiles?.username || 'Usuario',
                            avatar_url: c.profiles?.avatar_url || null
                        }
                    })));
                }

            } catch (error: any) {
                console.error('Error fetching post:', error?.message || error?.details || JSON.stringify(error));
                if (!post) setFetchError('offline');
            } finally {
                setLoading(false);
            }
        };

        fetchData();

        return () => {
            try {
                likeManager.flushAll();
            } catch {}
        };
    }, [postId, user?.id, retryTick]);


    // Build Slides Array
    const getSlides = useCallback(() => {
        const slides: { type: 'photo' | 'outfit'; url?: string; outfit?: any }[] = [];
        
        const outfitData = post?.outfits ? (Array.isArray(post.outfits) ? post.outfits[0] : post.outfits) : (post?.outfit || null);
        
        // Check if there is a distinct photo uploaded by the user (not just the canvas export)
        const hasDistinctPhoto = post?.image_url && (!outfitData || (post.image_url !== outfitData.image_url && post.image_url !== outfitData.imageUrl));
        
        if (hasDistinctPhoto) {
            slides.push({ type: 'photo', url: post.image_url });
        }
        
        // 2. Outfit Slide (Interactive Canvas)
        if (outfitData) {
            // Ensure outfit has clothing items attached
            const rawOutfitItems = outfitData.outfit_items || outfitData.items || [];
            const garments = (post?.clothing_items && post.clothing_items.length > 0)
                ? post.clothing_items
                : (post?.garments && post.garments.length > 0)
                ? post.garments
                : [];
                
            if (rawOutfitItems.length === 0 && garments.length > 0) {
                outfitData.outfit_items = garments.map((g: any) => ({
                    clothing_items: g,
                    clothing_item: g,
                    clothing: g,
                    position_x: 50,
                    position_y: 50,
                    scale: 1,
                    rotation: 0
                }));
            }
            slides.push({ type: 'outfit', outfit: outfitData });
        } else if (!hasDistinctPhoto && post?.image_url) {
            slides.push({ type: 'photo', url: post.image_url });
        }
        
        // Fallback
        if (slides.length === 0) {
            slides.push({ type: 'photo', url: '/placeholder.png' });
        }
        
        return slides;
    }, [post]);

    const slides = getSlides();
    const currentSlide = slides[activeSlide] || slides[0];

    const goToSlide = useCallback((idx: number) => {
        const container = carouselScrollRef.current;
        if (!container) {
            setActiveSlide(idx);
            return;
        }

        const targetChild = container.children[idx] as HTMLElement | undefined;
        const targetLeft = targetChild ? targetChild.offsetLeft : idx * container.clientWidth;
        const startLeft = container.scrollLeft;

        setActiveSlide(idx);

        if (Math.abs(targetLeft - startLeft) < 2) {
            return;
        }

        isAnimatingScrollRef.current = true;

        // Temporarily disable scroll-snap during programmatic slide so it doesn't fight the animation
        container.style.scrollSnapType = 'none';
        container.style.scrollBehavior = 'auto';

        const startTime = performance.now();
        const duration = 320; // 320ms smooth sliding duration

        const easeInOutCubic = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        const animate = (currentTime: number) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const ease = easeInOutCubic(progress);

            container.scrollLeft = startLeft + (targetLeft - startLeft) * ease;

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                container.scrollLeft = targetLeft;
                // Re-enable native scroll snap
                container.style.scrollSnapType = '';
                container.style.scrollBehavior = '';
                isAnimatingScrollRef.current = false;
            }
        };

        requestAnimationFrame(animate);
    }, []);

    const handleCarouselScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
        if (isAnimatingScrollRef.current) return;
        const el = e.currentTarget;
        if (!el || el.clientWidth === 0) return;
        const slideIndex = Math.round(el.scrollLeft / el.clientWidth);
        if (slideIndex !== activeSlide && slideIndex >= 0 && slideIndex < slides.length) {
            setActiveSlide(slideIndex);
        }
    }, [activeSlide, slides.length]);
    
    // Normalize author data
    const authorRaw = post?.profiles || post?.user || post?.author;
    const author = Array.isArray(authorRaw) ? authorRaw[0] : (authorRaw || {});
    const authorIdentifier = author.username || author.id || post?.user_id || '';

    // Handle Interactions
    const toggleLike = () => {
        if (!user) {
            router.push('/auth');
            return;
        }

        try {
            haptics.selection();
        } catch {}

        const res = likeManager.toggleLike(postId, isLiked, likesCount);
        setIsLiked(res.isLiked);
        setLikesCount(res.likesCount);
        if (res.isLiked) {
            triggerLikeBurst();
        }
    };

    const handleDoubleLikeTrigger = () => {
        if (!isLiked) {
            if (!user) {
                router.push('/auth');
                return;
            }
            const res = likeManager.toggleLike(postId, false, likesCount);
            setIsLiked(res.isLiked);
            setLikesCount(res.likesCount);
        }
        try {
            haptics.tap();
        } catch {}
        triggerLikeBurst();
    };

    const toggleSave = async () => {
        if (!user) {
            router.push('/auth');
            return;
        }
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            toast.error('Sin conexión. No se pudo guardar la publicación.');
            return;
        }

        const previousState = isSaved;
        setIsSaved(!previousState);

        if (!previousState) {
            // Optimistic Quick Save
            showSaveToast({
                message: "Guardado",
                actionLabel: "Añadir a carpeta",
                onAction: () => openFolderModal(postId)
            });

            try {
                const res = await fetch('/api/saves', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ post_id: postId })
                });
                if (!res.ok) throw new Error('Failed to save');
            } catch (error) {
                console.error('Error saving:', error);
                setIsSaved(previousState); // Revert
                useUiStore.getState().hideSaveToast();
                toast.error('Sin conexión. No se pudo guardar.');
            }
        } else {
            // Unsave
            try {
                const res = await fetch(`/api/saves?post_id=${postId}`, { method: 'DELETE' });
                if (!res.ok) throw new Error('Failed to unsave');
            } catch (error) {
                console.error('Error unsaving:', error);
                setIsSaved(previousState); // Revert
                toast.error('Sin conexión. No se pudo quitar de guardados.');
            }
        }
    };

    const handleCopyPostLink = async () => {
        try {
            try { haptics.selection(); } catch {}
            const url = typeof window !== 'undefined' ? `${window.location.origin}/post/${postId}` : '';
            if (navigator.clipboard && url) {
                await navigator.clipboard.writeText(url);
            }
            setCopiedPostLink(true);
            showSaveToast({ message: "Enlace de la publicación copiado", actionLabel: "" });
            setTimeout(() => setCopiedPostLink(false), 2500);
        } catch (error) {
            console.log('Error copying post link:', error);
        }
    };

    const handleShare = async () => {
        try {
            if (navigator.share) {
                await navigator.share({
                    title: 'Klozet',
                    text: 'Mira esta publicación en Klozet',
                    url: window.location.href,
                });
            } else {
                await navigator.clipboard.writeText(window.location.href);
                showSaveToast({ message: "Enlace copiado", actionLabel: "" });
            }
        } catch (error) {
            console.log('Error sharing:', error);
        }
    };

    const toggleFollow = async () => {
        if (!user) {
            router.push('/login');
            return;
        }
        // @ts-ignore
        if (user.id === post.user_id) return;

        const previousState = isFollowing;
        setIsFollowing(!previousState);

        try {
            if (previousState) {
                // @ts-ignore
                await followService.unfollowUser(user.id, post.user_id);
            } else {
                // @ts-ignore
                await followService.followUser(user.id, post.user_id);
            }
        } catch (error) {
            console.error(error);
            setIsFollowing(previousState);
        }
    };

    // Handle Comments
    const handleAddComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newComment.trim() || !user || submittingComment) return;

        setSubmittingComment(true);
        try {
            const { data, error } = await (supabase.from('comments') as any)
                .insert({
                    post_id: postId,
                    user_id: user.id,
                    content: newComment.trim()
                })
                .select()
                .single();

            if (error) throw error;

            setComments(prev => [...prev, {
                id: data.id,
                content: data.content,
                created_at: data.created_at,
                user: {
                    id: user.id,
                    username: user.username || 'Usuario',
                    avatar_url: user.avatar || ''
                }
            }]);
            setNewComment('');
            setReplyingTo(null);

            // Notify post author immediately (Realtime broadcast + persistent row)
            // @ts-ignore
            if (post?.user_id && post.user_id !== user.id) {
                import('@/lib/services/notificationClient').then(({ dispatchClientNotification }) => {
                    dispatchClientNotification({
                        type: 'comment',
                        // @ts-ignore
                        recipientId: post.user_id,
                        postId,
                        commentId: data.id,
                        commentContent: data.content,
                    });
                }).catch(() => {});
            }

            // Sync total comments count in the 'posts' table
            const newCommentCount = (post?.comments_count || comments.length) + 1;
            setPost((prev: any) => prev ? { ...prev, comments_count: newCommentCount } : prev);
            await (supabase.from('posts') as any)
                .update({ comments_count: newCommentCount })
                .eq('id', postId);

        } catch (error) {
            console.error('Error adding comment:', error);
            showDatabaseError(error, 'No se pudo publicar el comentario.');
        } finally {
            setSubmittingComment(false);
        }
    };

    const handleDeleteComment = async (commentId: string) => {
        try {
            const { error } = await (supabase.from('comments') as any)
                .delete()
                .eq('id', commentId);

            if (error) throw error;

            setComments(prev => prev.filter(c => c.id !== commentId));
            const newCount = Math.max(0, (post?.comments_count || comments.length) - 1);
            setPost((prev: any) => prev ? { ...prev, comments_count: newCount } : prev);
            await (supabase.from('posts') as any)
                .update({ comments_count: newCount })
                .eq('id', postId);
        } catch (err) {
            console.error('Error deleting comment:', err);
        }
    };

    const handleReply = (comment: Comment) => {
        setReplyingTo({ id: comment.id, username: comment.user.username });
        setNewComment(`@${comment.user.username} `);
        if (window.innerWidth < 768) {
            setShowMobileComments(true);
            setTimeout(() => {
                mobileCommentInputRef.current?.focus();
            }, 120);
        } else {
            setTimeout(() => {
                commentInputRef.current?.focus();
            }, 60);
        }
    };

    const handleCancelReply = () => {
        if (replyingTo && newComment.startsWith(`@${replyingTo.username} `)) {
            setNewComment(newComment.replace(`@${replyingTo.username} `, ''));
        }
        setReplyingTo(null);
    };
    
    // Deletion and Editing handlers
    const handleDeletePost = async () => {
        if (!user || user.id !== post.user_id) return;
        
        setDeleting(true);
        setShowOptions(false);
        try {
            const { error } = await supabase
                .from('posts')
                .delete()
                .eq('id', postId);
                
            if (error) throw error;
            
            showSaveToast({ message: "Publicación eliminada", actionLabel: "" });
            router.push('/profile');
        } catch (error) {
            console.error('Error deleting post:', error);
            showModal({
                title: 'Error',
                message: 'Error al eliminar la publicación. Por favor, inténtalo de nuevo.',
                type: 'error'
            });
        } finally {
            setDeleting(false);
        }
    };
    
    const handleEditPost = () => {
        router.push(`/create-post?postId=${postId}`);
    };

    const handleBack = () => {
        try {
            likeManager.flushAll();
        } catch {}
        if (window.history.length > 2) {
            router.back();
        } else {
            router.push('/feed');
        }
    };

    // Loading state
    if (loading) return <SkeletonPostDetail />;

    if (!post) {
        const isOfflineState = fetchError === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine);
        return (
            <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--foreground)]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)]/50 pt-safe">
                    <button
                        type="button"
                        onClick={handleBack}
                        className="w-10 h-10 rounded-full bg-[var(--background-secondary)] border border-[var(--border-color)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                        aria-label="Volver"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
                    <p className="text-base font-bold">
                        {isOfflineState ? 'Sin conexión' : 'Publicación no encontrada'}
                    </p>
                    <p className="text-xs text-[var(--foreground-secondary)] max-w-xs">
                        {isOfflineState
                            ? 'Esta publicación se cargará automáticamente cuando recuperes la conexión.'
                            : 'Puede que haya sido eliminada o ya no esté disponible.'}
                    </p>
                    {isOfflineState && (
                        <button
                            type="button"
                            onClick={() => setRetryTick((t) => t + 1)}
                            className="px-5 py-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)] text-white text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer"
                        >
                            Reintentar
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <motion.div
            initial={{ x: '18%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="min-h-screen w-full overflow-x-hidden bg-[var(--background)] flex flex-col"
        >
            {/* MOBILE AUTHOR BAR (Replaces separate top header) */}
            <div className="flex md:hidden items-center justify-between px-4 py-3 border-b border-[var(--border-color)]/50 bg-[var(--background)]/90 backdrop-blur-md sticky top-0 z-40 pt-safe">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Link href={`/profile/${authorIdentifier}`} className="flex-shrink-0">
                        <Avatar src={author.avatar_url || null} alt={author.username || 'Usuario'} size="sm" />
                    </Link>
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <Link 
                            href={`/profile/${authorIdentifier}`} 
                            className="font-bold text-[14px] text-[var(--foreground)] hover:text-[var(--brand-pink)] transition-colors truncate"
                        >
                            @{author.username || 'usuario'}
                        </Link>

                        {/* Follow button */}
                        {user?.id !== post.user_id && (
                            <button 
                                onClick={toggleFollow} 
                                className={`px-3 py-1 rounded-full font-bold text-xs transition-all active:scale-95 ${
                                    isFollowing 
                                        ? 'bg-[var(--background-secondary)] text-[var(--foreground)] border border-[var(--border-color)]' 
                                        : 'bg-[var(--brand-pink)] text-white hover:bg-[var(--brand-pink-dark)]'
                                }`}
                            >
                                {isFollowing ? 'Siguiendo' : 'Seguir'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Right side: Options (owner: edit/delete; other users: report/block) + Close X Button */}
                <div className="flex items-center gap-1 flex-shrink-0">
                    {user && (
                        <div className="relative">
                            <button 
                                onClick={() => setShowOptions(!showOptions)}
                                className="p-2 rounded-full text-[var(--foreground)] hover:text-[var(--brand-pink)] transition-colors active:scale-90 flex items-center justify-center cursor-pointer"
                                aria-label="Opciones de publicación"
                            >
                                <MoreVertical className="w-5 h-5" />
                            </button>
                            
                            <AnimatePresence>
                                {showOptions && (
                                    <>
                                        <div 
                                            className="fixed inset-0 z-40" 
                                            onClick={() => setShowOptions(false)}
                                        />
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0.95, y: -10 }}
                                            animate={{ opacity: 1, scale: 1, y: 0 }}
                                            exit={{ opacity: 0, scale: 0.95, y: -10 }}
                                            className="absolute right-0 mt-2 w-52 bg-[var(--card-bg)] rounded-2xl shadow-xl border border-[var(--border-color)] py-1.5 z-50 overflow-hidden"
                                        >
                                            {user.id === post.user_id ? (
                                                <>
                                                    <button
                                                        onClick={handleEditPost}
                                                        className="w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition-colors cursor-pointer"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                        Editar publicación
                                                    </button>
                                                    <button
                                                        onClick={handleDeletePost}
                                                        disabled={deleting}
                                                        className="w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50 cursor-pointer"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                        {deleting ? 'Borrando...' : 'Borrar publicación'}
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setShowOptions(false);
                                                            setShowReportModal(true);
                                                        }}
                                                        className="w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition-colors cursor-pointer"
                                                    >
                                                        <Flag className="w-4 h-4 text-[var(--brand-pink)]" />
                                                        Reportar publicación
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            setShowOptions(false);
                                                            try { haptics.warning(); } catch {}
                                                            await blockUser({
                                                                id: post.user_id,
                                                                username: author.username || 'usuario',
                                                                name: author.full_name || author.username || 'Usuario',
                                                                avatar: author.avatar_url || null,
                                                            });
                                                            toast.success(`Has bloqueado a @${author.username || 'usuario'}`);
                                                            handleBack();
                                                        }}
                                                        className="w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
                                                    >
                                                        <Ban className="w-4 h-4" />
                                                        Bloquear a @{author.username || 'usuario'}
                                                    </button>
                                                </>
                                            )}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    )}

                    {/* Close Button X to the right of username */}
                    <button
                        onClick={handleBack}
                        className="p-2 -mr-1 rounded-full text-[var(--foreground)] hover:text-[var(--brand-pink)] hover:bg-[var(--background-secondary)]/50 transition-colors active:scale-90 flex items-center justify-center cursor-pointer"
                        aria-label="Cerrar"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Main Content Area - Full width with left image area and right details column docked to the right edge */}
            <div className={`flex flex-col md:flex-row w-full flex-1 md:h-screen overflow-hidden ${showMobileComments ? 'pointer-events-none select-none' : ''}`}>

                {/* IMAGE CAROUSEL - Native smooth scroll snap track */}
                <div 
                    className="relative w-full h-auto md:flex-1 md:h-screen bg-[var(--background)] md:bg-[var(--background-secondary)]/30 flex-shrink-0 overflow-hidden flex items-center justify-center select-none"
                    onDoubleClick={handleDoubleLikeTrigger}
                    onTouchEnd={() => {
                        const now = Date.now();
                        if (now - lastPhotoTapRef.current < 280) {
                            lastPhotoTapRef.current = 0;
                            handleDoubleLikeTrigger();
                        } else {
                            lastPhotoTapRef.current = now;
                        }
                    }}
                >
                    {/* Instagram / Pinterest style Like Heart + occasional Kloe Mascot */}
                    <LikeBurstOverlay burst={likeBurst} size="lg" />

                    {/* Sliding track: native CSS scroll snap with real-time 1:1 smooth swipe */}
                    <div 
                        ref={carouselScrollRef}
                        onScroll={handleCarouselScroll}
                        className={`flex w-full h-auto md:h-full ${isPhotoZoomed ? 'overflow-x-hidden' : 'overflow-x-auto'} snap-x snap-mandatory no-scrollbar items-center select-none overscroll-x-contain`}
                        style={{ WebkitOverflowScrolling: 'touch' }}
                    >
                        {slides.map((slide, idx) => (
                            <div
                                key={idx}
                                className="w-full h-auto md:h-full flex-shrink-0 snap-center snap-always flex items-center justify-center relative select-none"
                            >
                                {slide.type === 'photo' ? (
                                    <PinchZoomPhoto
                                        className="w-full h-auto md:h-full"
                                        resetKey={activeSlide}
                                        onZoomChange={setIsPhotoZoomed}
                                    >
                                        <Image
                                            src={slide.url || '/placeholder.png'}
                                            alt="Post"
                                            width={1400}
                                            height={1400}
                                            quality={95}
                                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 80vw, 1200px"
                                            className="w-full h-auto md:w-auto md:h-full max-h-[85vh] md:max-h-screen object-contain pointer-events-none transform-gpu"
                                            priority
                                            draggable={false}
                                        />
                                    </PinchZoomPhoto>
                                ) : (
                                    <div className="w-full aspect-[3/4] md:w-auto md:h-full md:aspect-[3/4] max-h-[85vh] md:max-h-screen relative bg-white">
                                        <InteractiveOutfitViewer 
                                            outfit={slide.outfit} 
                                            onItemClick={(item) => setSelectedItem(item)}
                                            className="w-full h-full absolute inset-0"
                                            isMobileSticker={true}
                                            isActive={false}
                                        />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    {/* Navigation Arrows (Conditional & Shaded without solid background) & Dots Indicator */}
                    {slides.length > 1 && (
                        <>
                            {/* Left Arrow: Only appears when activeSlide > 0 */}
                            {activeSlide > 0 && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); goToSlide(Math.max(0, activeSlide - 1)); }}
                                    className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 text-white/90 hover:text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] z-30 transition-all duration-200 hover:scale-125 active:scale-95 p-2 focus:outline-none cursor-pointer"
                                    aria-label="Anterior"
                                >
                                    <ChevronLeft className="w-10 h-10 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]" strokeWidth={2.5} />
                                </button>
                            )}

                            {/* Right Arrow: Only appears when activeSlide < slides.length - 1 */}
                            {activeSlide < slides.length - 1 && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); goToSlide(Math.min(slides.length - 1, activeSlide + 1)); }}
                                    className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 text-white/90 hover:text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] z-30 transition-all duration-200 hover:scale-125 active:scale-95 p-2 focus:outline-none cursor-pointer"
                                    aria-label="Siguiente"
                                >
                                    <ChevronRight className="w-10 h-10 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]" strokeWidth={2.5} />
                                </button>
                            )}

                            {/* Dots indicator - Clean Instagram style without dark container */}
                            <div className="absolute bottom-3 md:bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-30 pointer-events-auto">
                                {slides.map((_, idx) => (
                                    <button
                                        key={idx}
                                        onClick={(e) => { e.stopPropagation(); goToSlide(idx); }}
                                        className={`rounded-full transition-all duration-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)] cursor-pointer ${
                                            activeSlide === idx 
                                                ? 'w-2 h-2 bg-[var(--brand-pink,#FF66C4)] scale-110' 
                                                : 'w-1.5 h-1.5 bg-white/70 hover:bg-white'
                                        }`}
                                        aria-label={`View slide ${idx + 1}`}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </div>

            {/* RIGHT COLUMN: Actions, Details, Comments (Docked tightly to the right edge) */}
            <div className="flex flex-col w-full min-w-0 md:w-[440px] lg:w-[480px] xl:w-[520px] md:h-screen bg-[var(--background)] overflow-x-hidden pb-[72px] md:pb-0 border-l border-[var(--border-color)]/50 flex-shrink-0">
                
                {/* DESKTOP AUTHOR HEADER */}
                <div className="hidden md:flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]/50 flex-shrink-0 bg-[var(--background)]">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Link href={`/profile/${authorIdentifier}`} className="flex-shrink-0">
                            <Avatar src={author.avatar_url || null} alt={author.username || 'Usuario'} size="md" />
                        </Link>
                        <div className="flex items-center gap-3 min-w-0 flex-wrap">
                            <Link 
                                href={`/profile/${authorIdentifier}`} 
                                className="font-bold text-[15px] text-[var(--foreground)] hover:text-[var(--brand-pink)] transition-colors truncate"
                            >
                                @{author.username || 'usuario'}
                            </Link>

                            {/* Follow button immediately to the right of the username */}
                            {user?.id !== post.user_id && (
                                <button 
                                    onClick={toggleFollow} 
                                    className={`px-3.5 py-1 rounded-full font-bold text-xs transition-all active:scale-95 ${
                                        isFollowing 
                                            ? 'bg-[var(--background-secondary)] text-[var(--foreground)] border border-[var(--border-color)]' 
                                            : 'bg-[var(--brand-pink)] text-white hover:bg-[var(--brand-pink-dark)] shadow-sm shadow-[var(--brand-pink)]/20'
                                    }`}
                                >
                                    {isFollowing ? 'Siguiendo' : 'Seguir'}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Right side: Owner Options + Close X Button */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                        {user?.id === post.user_id && (
                            <div className="relative">
                                <button 
                                    onClick={() => setShowOptions(!showOptions)}
                                    className="p-2 rounded-full text-[var(--foreground)] hover:text-[var(--brand-pink)] hover:bg-[var(--background-secondary)]/50 transition-colors active:scale-90 flex items-center justify-center cursor-pointer"
                                    aria-label="Opciones de publicación"
                                >
                                    <MoreVertical className="w-5 h-5" />
                                </button>
                                
                                <AnimatePresence>
                                    {showOptions && (
                                        <>
                                            <div 
                                                className="fixed inset-0 z-40" 
                                                onClick={() => setShowOptions(false)}
                                            />
                                            <motion.div
                                                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                                                className="absolute right-0 mt-2 w-48 bg-[var(--card-bg)] rounded-2xl shadow-xl border border-[var(--border-color)] py-2 z-50 overflow-hidden"
                                            >
                                                <button
                                                    onClick={handleEditPost}
                                                    className="w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition-colors"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                    Editar publicación
                                                </button>
                                                <button
                                                    onClick={handleDeletePost}
                                                    disabled={deleting}
                                                    className="w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                    {deleting ? 'Borrando...' : 'Borrar publicación'}
                                                </button>
                                            </motion.div>
                                        </>
                                    )}
                                </AnimatePresence>
                            </div>
                        )}

                        {/* Close button X */}
                        <button
                            onClick={handleBack}
                            className="p-2 -mr-1 rounded-full text-[var(--foreground)] hover:text-[var(--brand-pink)] hover:bg-[var(--background-secondary)]/60 transition-colors active:scale-90 flex items-center justify-center cursor-pointer"
                            aria-label="Cerrar"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* ACTION BAR - Below image on mobile / Below author on desktop */}
                <div className="border-b border-gray-100 dark:border-gray-800 px-4 py-3 flex items-center justify-between flex-shrink-0">
                    <div className="flex items-center gap-5">
                        <button onClick={toggleLike} className="flex items-center gap-1.5 font-bold hover:opacity-70 transition-opacity cursor-pointer" aria-label={isLiked ? "Quitar me gusta" : "Me gusta"}>
                            <Heart className={`w-6 h-6 transition-colors ${isLiked ? 'fill-[var(--brand-pink)] text-transparent' : 'text-gray-900 dark:text-white'}`} strokeWidth={isLiked ? 0 : 2.2} />
                        </button>
                        <button 
                            onClick={() => {
                                if (activeSlide !== 0) {
                                    goToSlide(0);
                                }
                                if (window.innerWidth < 768) {
                                    setShowMobileComments(true);
                                } else {
                                    setTimeout(() => {
                                        commentInputRef.current?.focus();
                                    }, 100);
                                }
                            }} 
                            className="flex items-center gap-1.5 hover:opacity-70 transition-opacity"
                        >
                            <MessageCircle className="w-6 h-6 text-gray-900 dark:text-white" strokeWidth={2.5} />
                            {comments.length > 0 && <span className="text-[15px] text-gray-900 dark:text-white">{comments.length}</span>}
                        </button>
                        <button 
                            onClick={() => setShowExportModal(true)} 
                            className="flex items-center gap-1.5 hover:opacity-70 transition-opacity text-gray-900 dark:text-white cursor-pointer"
                            title="Generar sticker HD"
                            aria-label="Generar sticker HD"
                        >
                            <Share className="w-6 h-6 text-gray-900 dark:text-white" strokeWidth={2.2} />
                        </button>
                        <button
                            onClick={handleCopyPostLink}
                            className="flex items-center gap-1.5 hover:opacity-70 transition-opacity text-gray-900 dark:text-white cursor-pointer"
                            title="Copiar enlace de la publicación"
                            aria-label="Copiar enlace de la publicación"
                        >
                            {copiedPostLink ? (
                                <Check className="w-6 h-6 text-[var(--brand-pink)]" strokeWidth={2.5} />
                            ) : (
                                <Link2 className="w-6 h-6 text-gray-900 dark:text-white" strokeWidth={2.2} />
                            )}
                        </button>
                    </div>
                    <button onClick={toggleSave} className="p-2 -mr-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                        <Bookmark className={`w-7 h-7 transition-colors duration-200 ${isSaved ? 'fill-[var(--brand-pink)] text-[var(--brand-pink)]' : 'text-gray-900 dark:text-white'}`} strokeWidth={isSaved ? 2 : 2.5} />
                    </button>
                </div>

                {/* SCROLLABLE CONTENT */}
                <div className="flex-1 overflow-y-auto no-scrollbar">
                {/* Caption - h6 instead of h3 */}
                {/* @ts-ignore */}
                {post.caption && (
                    <div className="px-4 py-4 w-full">
                        <h6
                            data-no-translate="true"
                            className="text-[14px] text-gray-900 dark:text-white whitespace-pre-wrap leading-relaxed break-words"
                        >
                            {showTranslatedCaption && translatedCaption ? translatedCaption : post.caption}
                        </h6>
                        {canTranslateCaption && (
                            <button
                                type="button"
                                onClick={handleToggleCaptionTranslation}
                                disabled={translatingCaption}
                                data-no-translate="true"
                                className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-gray-500 dark:text-gray-400 hover:text-[var(--brand-pink)] dark:hover:text-[var(--brand-pink)] transition-colors cursor-pointer select-none"
                            >
                                <Languages className="w-3.5 h-3.5 opacity-80" />
                                <span>
                                    {translatingCaption
                                        ? captionT.loading
                                        : showTranslatedCaption
                                        ? captionT.original
                                        : captionT.see}
                                </span>
                            </button>
                        )}
                    </div>
                )}

                {/* OUTFIT ITEMS SECTION - Always show when post has garments */}
                {(() => {
                    const outfitObject = post?.outfits || post?.outfit;
                    const rawOutfitItems = outfitObject?.outfit_items || outfitObject?.items || [];
                    
                    let postGarments: any[] = (post?.clothing_items && Array.isArray(post.clothing_items) && post.clothing_items.length > 0)
                        ? post.clothing_items
                        : (post?.garments && Array.isArray(post.garments) && post.garments.length > 0)
                        ? post.garments
                        : [];

                    if (postGarments.length === 0 && rawOutfitItems.length > 0) {
                        postGarments = rawOutfitItems
                            .map((item: any) => {
                                const clothingRaw = item.clothing_items || item.clothing_item || item.clothing || item;
                                return Array.isArray(clothingRaw) ? clothingRaw[0] : clothingRaw;
                            })
                            .filter((c: any) => c && (c.image_url || c.imageUrl));
                    }

                    if (postGarments.length === 0) return null;

                    return (
                        <div className="px-4 py-4 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="font-bold text-[15px] text-gray-900 dark:text-white">Prendas del look ({postGarments.length})</h3>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                {postGarments.map((clothing: any, idx: number) => (
                                    <ClothingItem 
                                        key={clothing.id || idx} 
                                        id={clothing.id}
                                        name={clothing.name}
                                        brand={clothing.brand}
                                        type={clothing.category}
                                        color={clothing.color}
                                        colorHex={clothing.color_hex || clothing.colorHex}
                                        imageUrl={clothing.image_url || clothing.imageUrl || '/placeholder.png'}
                                        onClick={() => setSelectedItem(clothing)}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })()}

                {/* COMMENTS SECTION */}
                <div className="px-4 py-4 border-t border-gray-100 dark:border-gray-800">
                    <h3 className="font-bold text-[15px] text-gray-900 dark:text-white mb-4">Comentarios ({comments.length})</h3>

                    {comments.length === 0 ? (
                        <div className="text-center py-6 text-gray-400">
                            <p className="text-sm">Sé el primero en comentar.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {comments.map((comment) => (
                                <div key={comment.id} className="flex gap-3">
                                    <Link href={`/profile/${comment.user.id}`} className="flex-shrink-0">
                                        <Avatar src={comment.user.avatar_url || null} alt={comment.user.username} size="sm" />
                                    </Link>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex gap-2 items-baseline flex-wrap">
                                            <Link href={`/profile/${comment.user.id}`} className="font-bold text-[14px] text-gray-900 dark:text-white hover:underline">
                                                {comment.user.username}
                                            </Link>
                                            <span className="text-[14px] text-gray-900 dark:text-white break-words">{comment.content}</span>
                                        </div>
                                        <div className="flex gap-3 mt-1 text-[11px] font-medium text-gray-400 items-center">
                                            <span>{new Date(comment.created_at).toLocaleDateString()}</span>
                                            <button 
                                                type="button"
                                                onClick={() => handleReply(comment)} 
                                                className="hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                                            >
                                                Responder
                                            </button>
                                            {(comment.user.id === user?.id || post?.user_id === user?.id) && (
                                                <button 
                                                    type="button"
                                                    onClick={() => handleDeleteComment(comment.id)} 
                                                    className="hover:text-red-500 transition-colors cursor-pointer"
                                                    title="Eliminar comentario"
                                                >
                                                    Eliminar
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Add Comment Input - Hidden on mobile, sticky bottom on desktop */}
            <div className="hidden md:flex flex-col border-t border-gray-100 dark:border-gray-800 md:sticky md:bottom-0 bg-white dark:bg-black flex-shrink-0 w-full z-10">
                {replyingTo && (
                    <div className="flex items-center justify-between px-4 py-1.5 bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 text-xs text-gray-500 dark:text-gray-400">
                        <span>Respondiendo a <strong className="text-[var(--brand-pink)] font-semibold">@{replyingTo.username}</strong></span>
                        <button 
                            type="button" 
                            onClick={handleCancelReply} 
                            className="p-1 hover:text-gray-800 dark:hover:text-gray-200 transition-colors cursor-pointer"
                            aria-label="Cancelar respuesta"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}
                <form onSubmit={handleAddComment} className="px-4 py-4 flex gap-3 items-center w-full">
                    <Avatar src={user?.avatar || null} alt="Tú" size="sm" />
                    <div className="flex-1">
                        <input
                            ref={commentInputRef}
                            type="text"
                            placeholder={replyingTo ? `Responde a @${replyingTo.username}...` : "Añadir comentario..."}
                            className="w-full bg-gray-100 dark:bg-gray-800 rounded-full px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:ring-2 focus:ring-gray-200 dark:focus:ring-gray-700"
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={!newComment.trim() || submittingComment}
                        className="text-[var(--brand-pink)] font-bold text-sm hover:text-[var(--brand-pink-dark)] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                        Publicar
                    </button>
                </form>
            </div>

            </div> {/* End Right Column */}
            </div> {/* End Main Content Wrapper */}

            {/* Mobile Comments Bottom Sheet */}
            <AnimatePresence>
                {showMobileComments && (
                    <div className="fixed inset-0 z-[100] md:hidden flex items-end">
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            onClick={() => setShowMobileComments(false)}
                            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        />

                        {/* Sheet */}
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                            drag="y"
                            dragConstraints={{ top: 0, bottom: 0 }}
                            dragElastic={{ top: 0, bottom: 0.5 }}
                            onDragEnd={(_, info) => {
                                if (info.offset.y > 80 || info.velocity.y > 350) {
                                    setShowMobileComments(false);
                                }
                            }}
                            className="relative w-full max-h-[85dvh] h-[85dvh] bg-white dark:bg-[#121214] rounded-t-[32px] flex flex-col shadow-2xl border-t border-black/5 dark:border-white/10 overflow-hidden overscroll-contain after:content-[''] after:absolute after:top-full after:left-0 after:right-0 after:h-[100vh] after:bg-white dark:after:bg-[#121214]"
                        >
                            {/* Drag Handle Bar */}
                            <div className="w-full flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing touch-none select-none">
                                <div className="w-12 h-1.5 bg-neutral-300 dark:bg-neutral-700 rounded-full" />
                            </div>

                            {/* Header */}
                            <div className="flex items-center justify-between px-6 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                                <div>
                                    <h2 className="font-bold text-lg text-gray-900 dark:text-white">Comentarios</h2>
                                    <p className="text-xs text-neutral-400">{comments.length} {comments.length === 1 ? 'comentario' : 'comentarios'}</p>
                                </div>
                                <button 
                                    onClick={() => setShowMobileComments(false)} 
                                    className="p-2 bg-neutral-100 dark:bg-neutral-800 rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                                    aria-label="Cerrar comentarios"
                                >
                                    <X className="w-4 h-4 text-gray-900 dark:text-white" />
                                </button>
                            </div>

                            {/* Comments List */}
                            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 overscroll-contain">
                                {comments.length === 0 ? (
                                    <div className="text-center py-12 text-neutral-400">
                                        <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-20" />
                                        <p className="text-sm">Sé el primero en comentar</p>
                                    </div>
                                ) : (
                                    comments.map((comment) => (
                                        <div key={comment.id} className="flex gap-3">
                                            <Link href={`/profile/${comment.user.id}`} className="flex-shrink-0">
                                                <Avatar src={comment.user.avatar_url || null} alt={comment.user.username} size="md" />
                                            </Link>
                                            <div className="flex-1">
                                                <div className="flex gap-2 items-baseline">
                                                    <Link href={`/profile/${comment.user.id}`} className="font-bold text-[15px] text-gray-900 dark:text-white hover:underline">
                                                        {comment.user.username}
                                                    </Link>
                                                    <span className="text-[15px] text-gray-900 dark:text-white leading-tight break-words">{comment.content}</span>
                                                </div>
                                                <div className="flex gap-4 mt-1 text-xs font-medium text-neutral-400 items-center">
                                                    <span>{new Date(comment.created_at).toLocaleDateString()}</span>
                                                    <button 
                                                        type="button"
                                                        onClick={() => handleReply(comment)} 
                                                        className="hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                                                    >
                                                        Responder
                                                    </button>
                                                    {(comment.user.id === user?.id || post?.user_id === user?.id) && (
                                                        <button 
                                                            type="button"
                                                            onClick={() => handleDeleteComment(comment.id)} 
                                                            className="hover:text-red-500 transition-colors cursor-pointer"
                                                            title="Eliminar comentario"
                                                        >
                                                            Eliminar
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Comment Input in Overlay - Flush to keyboard when open */}
                            <div
                                className="border-t border-neutral-100 dark:border-neutral-800 bg-white dark:bg-[#121214] transition-[padding] duration-200"
                                style={{ paddingBottom: 'calc(var(--kb-height, 0px) + max(var(--kb-safe-bottom, env(safe-area-inset-bottom, 0px)), 8px))' }}
                            >
                                {replyingTo && (
                                    <div className="flex items-center justify-between px-6 py-2 bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-100 dark:border-neutral-800 text-xs text-neutral-500">
                                        <span>Respondiendo a <strong className="text-[var(--brand-pink)] font-semibold">@{replyingTo.username}</strong></span>
                                        <button 
                                            type="button" 
                                            onClick={handleCancelReply} 
                                            className="p-1 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors cursor-pointer"
                                            aria-label="Cancelar respuesta"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                )}
                                <form 
                                    onSubmit={handleAddComment} 
                                    className="px-4 py-3 flex gap-2.5 items-center"
                                >
                                    <Avatar src={user?.avatar || null} alt="Tú" size="sm" />
                                    <div className="flex-1">
                                        <input
                                            ref={mobileCommentInputRef}
                                            type="text"
                                            autoComplete="off"
                                            autoCorrect="off"
                                            autoCapitalize="sentences"
                                            spellCheck={false}
                                            name="comment_text_mobile"
                                            placeholder={replyingTo ? `Responde a @${replyingTo.username}...` : "Añadir comentario..."}
                                            className="w-full bg-neutral-100 dark:bg-neutral-800/80 rounded-full px-4 py-2.5 text-[15px] text-gray-900 dark:text-white placeholder-neutral-400 outline-none focus:ring-1 focus:ring-[var(--brand-pink)]"
                                            value={newComment}
                                            onChange={(e) => setNewComment(e.target.value)}
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={!newComment.trim() || submittingComment}
                                        className="w-10 h-10 rounded-full bg-[var(--brand-pink)] text-white flex items-center justify-center hover:opacity-90 disabled:opacity-40 transition-all flex-shrink-0 cursor-pointer shadow-md shadow-[var(--brand-pink)]/20"
                                    >
                                        <Send className="w-4 h-4" />
                                    </button>
                                </form>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Garment Detail Modal */}
            <ProductModal
                isOpen={!!selectedItem}
                onClose={() => setSelectedItem(null)}
                item={selectedItem ? ({
                    id: selectedItem.id,
                    name: selectedItem.name,
                    brand: selectedItem.brand,
                    price: selectedItem.price,
                    imageUrl: selectedItem.image_url || selectedItem.imageUrl,
                    sourceUrl: selectedItem.source_url || selectedItem.sourceUrl,
                    type: selectedItem.type || selectedItem.category,
                    category: selectedItem.category || selectedItem.type,
                    color: selectedItem.color,
                    colorHex: selectedItem.color_hex || selectedItem.colorHex,
                    size: selectedItem.size,
                    fabric: selectedItem.fabric,
                    season: selectedItem.season,
                    reference: selectedItem.reference
                } as any) : null}
            />

            {/* Creator Story / Post Export for Instagram */}
            {post && (
                <ExportStoryModal
                    isOpen={showExportModal}
                    onClose={() => setShowExportModal(false)}
                    postId={post.id}
                    title={post.title || post.caption || 'Look Klozet'}
                    coverImageUrl={(() => {
                        const ro = post?.outfits ? (Array.isArray(post.outfits) ? post.outfits[0] : post.outfits) : (post?.outfit || null);
                        const hasDistinct = Boolean(post?.image_url && (!ro || (post.image_url !== ro.image_url && post.image_url !== ro.imageUrl)));
                        return hasDistinct ? (post.image_url || post.imageUrl) : undefined;
                    })()}
                    initialMode={currentSlide?.type === 'outfit' ? 'outfit' : undefined}
                    outfit={post?.outfits ? (Array.isArray(post.outfits) ? post.outfits[0] : post.outfits) : (post?.outfit || null)}
                    garments={(post?.clothing_items && post.clothing_items.length > 0)
                        ? post.clothing_items
                        : (post?.garments && post.garments.length > 0)
                        ? post.garments
                        : []}
                    items={post.outfit?.outfit_items || post.outfit?.items || []}
                    authorName={author.full_name || author.username || 'Klozet Creator'}
                    authorHandle={author.username || 'klozet'}
                    authorAvatarUrl={author.avatar_url}
                />
            )}

            <ReportModal
                isOpen={showReportModal}
                onClose={() => setShowReportModal(false)}
                targetType="post"
                targetId={post.id}
                reportedUserId={post.user_id}
                reportedUsername={author.username}
                onReported={handleBack}
            />
        </motion.div>
    );
}
