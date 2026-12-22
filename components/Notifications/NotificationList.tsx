'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Heart, Bell } from 'lucide-react';
import { useUser } from '@/store/userStore';
import { useRealtimeStore } from '@/store/realtimeStore';
import Image from 'next/image';
import { supabase } from '@/lib/supabase/client';
import { getRecentFollowActivity, followUser, unfollowUser, getMyFollowStatusMap, getFollowStatus, acceptFollowRequest, rejectFollowRequest } from '@/lib/services/followService';
import { getSmartSuggestions } from '@/lib/services/suggestionService';
import { LogoMark, Avatar, InfiniteScrollFooter, SkeletonNotifications, KloeEmptyVisual } from '@/components';
import Link from 'next/link';
import { useWardrobe } from '@/lib/hooks/useWardrobe';
import { useRouter } from 'next/navigation';
import { haptics } from '@/lib/haptic';
import { useLanguageStore } from '@/store/languageStore';
import { formatRelativeTime, getNotificationUiCopy } from '@/lib/notifications/notificationCopy';
import SwipeableNotificationRow from './SwipeableNotificationRow';

// Types
export interface Notification {
    id: string;
    type: 'like' | 'follow' | 'follow_request' | 'system' | 'comment';
    actor?: {
        id: string;
        username: string;
        name: string;
        avatar: string;
    };
    content?: string;
    time: string;
    timestamp: number; // For sorting
    image?: string; // For liked posts
    postId?: string; // For linking to post
}

interface NotificationListProps {
    compact?: boolean;
    onClose?: () => void;
}

export default function NotificationList({ compact = false, onClose }: NotificationListProps) {
    const { user } = useUser();
    const language = useLanguageStore((state) => state.language);
    const uiCopy = getNotificationUiCopy(language);
    const [fetchedNotifications, setFetchedNotifications] = useState<Notification[]>(() => {
        if (typeof window === 'undefined' || !user?.id) return [];
        try {
            const raw = localStorage.getItem(`klozet_notifications_cache_${user.id}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch {}
        return [];
    });
    const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() => {
        if (typeof window === 'undefined') return new Set();
        try {
            const raw = localStorage.getItem('klozet_dismissed_notifications_v1');
            return raw ? new Set<string>(JSON.parse(raw)) : new Set();
        } catch {
            return new Set();
        }
    });
    const realtimeNotifications = useRealtimeStore(state => state.notifications);
    const removeRealtimeNotification = useRealtimeStore(state => state.removeNotification);
    const [loading, setLoading] = useState(() => fetchedNotifications.length === 0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [lastViewedAt, setLastViewedAt] = useState<number>(0);
    
    const pageRef = useRef(0);
    const NOTIFS_PER_PAGE = 10;
    const observerElement = useRef<HTMLDivElement | null>(null);
    // Use a ref to ensure we only capture/mark once on mount, regardless of re-renders
    const hasMarkedViewedRef = useRef(false);

    // Merge fetched and realtime notifications with strict deduplication
    const rawList = [...realtimeNotifications, ...fetchedNotifications];
    const deduplicatedMap = new Map();
    for (const item of rawList) {
        const rawActorId = (item as any)?.actor?.id || (item as any)?.actor_id || (item as any)?.sender_id || (item as any)?.data?.actor_id || (item as any)?.data?.sender_id || (item as any)?.data?.follower_id || (item as any)?.entity_id;
        const actorNameOrUsername = (item as any)?.actor?.username || (item as any)?.actor?.name || (item as any)?.sender?.username || (item as any)?.sender?.full_name || '';
        const actorKey = (rawActorId && rawActorId !== 'system' && rawActorId !== 'unknown') ? rawActorId : (actorNameOrUsername || 'unknown');
        
        const rawType = (item as any)?.type || 'notification';
        const typeKey = rawType === 'new_follower' ? 'follow' : rawType;
        const entityKey = (item as any)?.postId || (item as any)?.entity_id || (item as any)?.resource_id || (item as any)?.data?.post_id || '';
        
        let dedupeKey = '';
        if (typeKey === 'follow' || typeKey === 'follow_request') {
            dedupeKey = `follow_${actorKey}`;
        } else if (typeKey === 'like') {
            dedupeKey = `like_${actorKey}_${entityKey}`;
        } else if (typeKey === 'comment') {
            const contentSnippet = ((item as any)?.content || '').slice(0, 20);
            dedupeKey = `comment_${actorKey}_${entityKey}_${contentSnippet}`;
        } else if (typeKey === 'system') {
            dedupeKey = item.id || `system_${entityKey}_${actorKey}`;
        } else {
            dedupeKey = `${actorKey}_${typeKey}_${entityKey}`;
        }
        
        if (dismissedKeys.has(dedupeKey) || (item.id && dismissedKeys.has(item.id))) {
            continue;
        }

        if (!deduplicatedMap.has(dedupeKey)) {
            deduplicatedMap.set(dedupeKey, {
                ...item,
                type: typeKey as any,
                _dedupeKey: dedupeKey,
            });
        }
    }

    const handleDeleteNotification = useCallback((notif: any) => {
        const id = notif?.id;
        const dedupeKey = notif?._dedupeKey;

        setDismissedKeys((prev) => {
            const next = new Set(prev);
            if (id) next.add(id);
            if (dedupeKey) next.add(dedupeKey);
            try {
                const arr = Array.from(next).slice(-250);
                localStorage.setItem('klozet_dismissed_notifications_v1', JSON.stringify(arr));
            } catch {}
            return next;
        });

        if (id) {
            setFetchedNotifications((prev) => prev.filter((n) => n.id !== id));
            removeRealtimeNotification(id);
            // Best-effort delete from Supabase notifications table (non-blocking)
            (supabase as any)
                .from('notifications')
                .delete()
                .eq('id', id)
                .then(() => {})
                .catch(() => {});
        }
    }, [removeRealtimeNotification]);

    const notifications = Array.from(deduplicatedMap.values()).sort((a: any, b: any) => {
        const timeA = a.timestamp || new Date(a.created_at || a.time || 0).getTime() || 0;
        const timeB = b.timestamp || new Date(b.created_at || b.time || 0).getTime() || 0;
        return timeB - timeA;
    });

    const NotificationSkeleton = () => (
        <div className="flex items-start gap-4 p-4 rounded-3xl bg-[var(--background)]/50 border border-[var(--border-color)]/30 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-[var(--background-secondary)] shrink-0" />
            <div className="flex-1 space-y-2">
                <div className="h-4 bg-[var(--background-secondary)] rounded w-3/4" />
                <div className="h-3 bg-[var(--background-secondary)] rounded w-1/2" />
            </div>
        </div>
    );
    const markActivityAsViewed = useRealtimeStore(state => state.markActivityAsViewed);
    const { items: wardrobeItems } = useWardrobe(); // For Create Outfit check
    const [followMap, setFollowMap] = useState<Record<string, string>>({}); // Track follow status
    const router = useRouter();

    // Fetch Follow Status Map on mount
    useEffect(() => {
        if (user?.id) {
            getMyFollowStatusMap(user.id).then((map) => {
                const simplifiedMap: Record<string, string> = {};
                Object.entries(map).forEach(([key, val]) => simplifiedMap[key] = val);
                setFollowMap(simplifiedMap);
            });
        }
        // IMPORTANT: Only capture last_viewed_activity once per mount.
        // If we do this on every user change, we race with re-renders caused by profile
        // hydration and end up overwriting the timestamp with "now" before notifications are shown.
        if (!hasMarkedViewedRef.current && typeof window !== 'undefined') {
            hasMarkedViewedRef.current = true;
            const lv = localStorage.getItem('last_viewed_activity') || (user?.notificationSettings as any)?.last_viewed_activity;
            if (lv) {
                setLastViewedAt(new Date(lv).getTime());
            } else {
                setLastViewedAt(Date.now());
            }
            // Mark as viewed AFTER capturing the old timestamp into state.
            setTimeout(() => {
                markActivityAsViewed(new Date().toISOString());
            }, 100);
        }
    }, [user?.id, user?.notificationSettings, markActivityAsViewed]);


    const fetchNotifications = async (isLoadMore = false) => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setLoading(false);
            setLoadingMore(false);
            if (fetchedNotifications.length === 0) setLoadError(true);
            return;
        }
        const currentPage = isLoadMore ? pageRef.current + 1 : 0;
        const from = currentPage * NOTIFS_PER_PAGE;
        const to = from + NOTIFS_PER_PAGE - 1;

        if (isLoadMore) {
            setLoadingMore(true);
        } else if (fetchedNotifications.length === 0) {
            setLoading(true);
        }
        setLoadError(false);

        if (!user?.id) {
            setLoading(false);
            setLoadingMore(false);
            return;
        }

        const realNotifications: Notification[] = [];
        let hadError = false;
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const thirtyDaysAgoISO = thirtyDaysAgo.toISOString();

        // Helper to get relative time localized to active app language
        const getTimeAgo = (dateString: string) => formatRelativeTime(dateString, language);

        // 1. Obtener sugerencias inteligentes (Solo primera página)
        if (currentPage === 0) {
            try {
                const smartSuggestions = await getSmartSuggestions(user.id, language);
                if (smartSuggestions && smartSuggestions.length > 0) {
                    realNotifications.push(...smartSuggestions);
                }
            } catch (suggErr) {
                console.warn("[NotificationList] Smart suggestions error:", suggErr);
            }
        }

        try {
            // 2. Fetch Follows (Últimos 30 días)
            const { data: followsData, error: followsError } = await supabase
                .from('follows')
                .select('*, follower:follower_id(*)')
                .eq('following_id', user.id)
                .gte('created_at', thirtyDaysAgoISO)
                .order('created_at', { ascending: false })
                .range(from, to);

            if (followsError) {
                console.warn("[NotificationList] Error fetching follows:", followsError);
            }

            const follows = followsData || [];

            if (follows.length > 0) {
                follows.forEach((f: any) => {
                    const isPending = f.status === 'pending';
                    realNotifications.push({
                        id: `follow_${f.follower_id}::${f.following_id}`,
                        type: isPending ? 'follow_request' : 'follow',
                        actor: {
                            id: f.follower_id,
                            username: f.follower?.username || '',
                            name: f.follower?.full_name || f.follower?.username || 'Usuario',
                            avatar: f.follower?.avatar_url || null
                        },
                        time: getTimeAgo(f.created_at),
                        timestamp: new Date(f.created_at).getTime(),
                    });
                });
            }

            // 3. Fetch Likes & Comments
            const { data: myPosts } = await supabase
                .from('posts')
                .select('id')
                .eq('user_id', user.id);

            if (myPosts && myPosts.length > 0) {
                const myPostIds = myPosts.map((p: any) => p.id);
                // LIKES (Últimos 30 días)
                const { data: likes, error: likesError } = await supabase
                    .from('likes')
                    .select(`
              user_id, post_id, created_at,
              user:user_id(id, full_name, username, avatar_url),
              post:post_id(image_url)
           `)
                    .in('post_id', myPostIds)
                    .neq('user_id', user.id) // Avoid self-likes
                    .gte('created_at', thirtyDaysAgoISO)
                    .order('created_at', { ascending: false })
                    .range(from, to);

                if (likesError) {
                    console.warn("[NotificationList] Error fetching likes:", likesError);
                }

                if (likes) {
                    likes.forEach((l: any) => {
                        realNotifications.push({
                            id: `like_${l.user_id}_${l.post_id}_${l.created_at}`,
                            type: 'like',
                            actor: {
                                id: l.user_id,
                                username: l.user?.username || '',
                                name: l.user?.full_name || l.user?.username || 'Usuario',
                                avatar: l.user?.avatar_url || null
                            },
                            time: getTimeAgo(l.created_at),
                            timestamp: new Date(l.created_at).getTime(),
                            image: l.post?.image_url,
                            postId: l.post_id
                        });
                    });
                }

                // COMMENTS (Últimos 30 días)
                const { data: comments, error: commentsError } = await supabase
                    .from('comments' as any)
                    .select(`
              id, user_id, post_id, created_at, content,
              user:user_id(id, full_name, username, avatar_url),
              post:post_id(image_url)
           `)
                    .in('post_id', myPostIds)
                    .neq('user_id', user.id) // Avoid self-comments
                    .gte('created_at', thirtyDaysAgoISO)
                    .order('created_at', { ascending: false })
                    .range(from, to);

                if (commentsError) {
                    console.warn("[NotificationList] Error fetching comments:", commentsError);
                }

                if (comments) {
                    comments.forEach((c: any) => {
                        const commentContent = c.content || c.text || c.comment || (c.data as any)?.content || '';
                        realNotifications.push({
                            id: `comment_${c.id}`,
                            type: 'comment',
                            actor: {
                                id: c.user_id,
                                username: c.user?.username || '',
                                name: c.user?.full_name || c.user?.username || 'Usuario',
                                avatar: c.user?.avatar_url || null
                            },
                            content: commentContent,
                            time: getTimeAgo(c.created_at),
                            timestamp: new Date(c.created_at).getTime(),
                            image: c.post?.image_url,
                            postId: c.post_id
                        });
                    });
                }
            }

            // 4. Fetch Direct Notifications (tabla notifications, últimos 30 días)
            const { data: dbNotifs, error: dbNotifsError } = await supabase
                .from('notifications')
                .select('*')
                .eq('user_id', user.id)
                .gte('created_at', thirtyDaysAgoISO)
                .order('created_at', { ascending: false })
                .range(from, to);

            if (!dbNotifsError && dbNotifs && dbNotifs.length > 0) {
                const senderIds = Array.from(new Set(
                    dbNotifs
                        .map((n: any) => n.sender_id || n.actor_id || n.data?.actor_id || n.data?.sender_id || n.data?.follower_id || n.entity_id)
                        .filter(Boolean)
                ));

                let senderProfileMap: Record<string, any> = {};
                if (senderIds.length > 0) {
                    const { data: profiles } = await supabase
                        .from('profiles')
                        .select('id, username, full_name, avatar_url')
                        .in('id', senderIds);
                    if (profiles) {
                        profiles.forEach((p: any) => {
                            senderProfileMap[p.id] = p;
                        });
                    }
                }

                dbNotifs.forEach((n: any) => {
                    const sid = n.sender_id || n.actor_id || n.data?.actor_id || n.data?.sender_id || n.data?.follower_id || n.entity_id;
                    const profile = sid ? senderProfileMap[sid] : null;
                    const rawType = (n.type as any) || 'system';
                    const notifType = rawType === 'new_follower' ? 'follow' : rawType;

                    realNotifications.push({
                        id: n.id,
                        type: notifType,
                        actor: {
                            id: sid || 'system',
                            username: profile?.username || n.data?.username || 'klozet',
                            name: profile?.full_name || profile?.username || n.title || 'Klozet',
                            avatar: profile?.avatar_url || n.data?.avatar_url || ''
                        },
                        content: n.message || n.data?.content || n.title || '',
                        time: getTimeAgo(n.created_at),
                        timestamp: new Date(n.created_at).getTime(),
                        image: n.data?.image_url,
                        postId: n.entity_id || n.data?.post_id
                    });
                });
            }

        } catch (err) {
            console.error("Error fetching activity", err);
            hadError = true;
            setLoadError(true);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }

        if (!hadError) {
            const newFetched = realNotifications;
            
            if (isLoadMore) {
                setFetchedNotifications(prev => {
                    const all = [...prev, ...newFetched];
                    return Array.from(new Map(all.map(item => [item.id, item])).values())
                        .sort((a, b) => b.timestamp - a.timestamp);
                });
            } else {
                const sortedNotifications = newFetched.sort((a, b) => b.timestamp - a.timestamp);
                setFetchedNotifications(sortedNotifications);
                if (user?.id) {
                    try {
                        localStorage.setItem(
                            `klozet_notifications_cache_${user.id}`,
                            JSON.stringify(sortedNotifications.slice(0, 50))
                        );
                    } catch {}
                }
            }

            setHasMore(newFetched.length > 0);
            if (newFetched.length > 0) {
                pageRef.current = currentPage;
            }
        }
    };

    useEffect(() => {
        fetchNotifications(false);

        if (!user?.id) return;

        let syncTimer: ReturnType<typeof setTimeout> | null = null;
        const scheduleSync = () => {
            if (syncTimer) clearTimeout(syncTimer);
            syncTimer = setTimeout(() => {
                fetchNotifications(false);
            }, 400);
        };

        // 1. Listen for global notification custom event from RealtimeManager
        // (realtimeNotifications from Zustand already renders instantaneously; debounce DB reconciliation)
        const handleNewNotificationEvent = () => {
            scheduleSync();
        };
        window.addEventListener('klozet:new_notification', handleNewNotificationEvent);
        const handleOnline = () => {
            setLoadError(false);
            fetchNotifications(false);
        };
        window.addEventListener('online', handleOnline);

        // 2. Direct Realtime Subscription for notifications, follows, likes & comments
        const channel = supabase
            .channel(`notification-list-feed-${user.id}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'notifications',
                    filter: `user_id=eq.${user.id}`
                },
                scheduleSync
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'follows',
                    filter: `following_id=eq.${user.id}`
                },
                scheduleSync
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'likes'
                },
                scheduleSync
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'comments'
                },
                scheduleSync
            )
            .subscribe();

        // 3. Auto-sync on window focus
        const handleFocus = () => {
            fetchNotifications(false);
        };
        window.addEventListener('focus', handleFocus);

        return () => {
            if (syncTimer) clearTimeout(syncTimer);
            window.removeEventListener('klozet:new_notification', handleNewNotificationEvent);
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('focus', handleFocus);
            supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    const loadMoreNotifications = () => {
        if (loading || loadingMore || !hasMore || loadError) return;
        fetchNotifications(true);
    };

    // Observers
    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && hasMore && !loadingMore && !loading && !loadError) {
                loadMoreNotifications();
            }
        }, { threshold: 0.1 });

        if (observerElement.current) observer.observe(observerElement.current);
        return () => observer.disconnect();
    }, [hasMore, loadingMore, loading, loadError]);

    const handleDismissSystem = (e: React.MouseEvent, id: string) => {
        e.stopPropagation(); // Prevent triggering the main click
        localStorage.setItem('dismissed_system_msg_id', id);
        localStorage.setItem('last_klozet_msg_date', new Date().toISOString());
        setFetchedNotifications(prev => prev.filter(n => n.id !== id));
    };

    // Handler for System/Reminder Notification Click
    const handleSystemClick = (notif: Notification) => {
        if (onClose) onClose();
        
        // AI / Stylist prompt -> go to /closet/kloe (opens KloeProModal if Free)
        if (
            notif.id?.includes('use_ai') ||
            notif.content?.toLowerCase().includes('kloe') ||
            notif.content?.toLowerCase().includes('inteligencia') ||
            notif.content?.toLowerCase().includes('estilista')
        ) {
            router.push('/closet/kloe');
            return;
        }

        // Outfits / Calendar prompt -> go to /create
        if (notif.id?.includes('first_outfit') || notif.id?.includes('calendar')) {
            router.push('/create');
            return;
        }

        // Clothes / Wardrobe prompt -> go to /closet
        router.push('/closet');
    };

    // Handler for Follow/Unfollow - Direct follow (no pending)
    const handleFollow = async (targetId: string) => {
        if (!user) return;
        haptics.tap();
        const currentStatus = followMap[targetId];
        const isFollowing = currentStatus === 'accepted';

        // Optimistic Update - Follow directly
        const newMap = { ...followMap };
        if (isFollowing) {
            delete newMap[targetId]; // Will unfollow
        } else {
            newMap[targetId] = 'accepted'; // Direct follow
        }
        setFollowMap(newMap);

        try {
            if (isFollowing) {
                await unfollowUser(user.id, targetId);
            } else {
                await followUser(user.id, targetId);
            }
            // Verify status
            const realStatus = await getFollowStatus(user.id, targetId);
            setFollowMap(prev => ({ ...prev, [targetId]: realStatus }));
        } catch (err) {
            console.error("Follow failed", err);
            // Revert
            setFollowMap(followMap);
        }
    };

    const handleAcceptFollow = async (followerId: string, notifId: string) => {
        if (!user) return;
        haptics.success();
        setFetchedNotifications(prev => prev.filter(n => n.id !== notifId));
        await acceptFollowRequest(followerId, user.id);
    };

    const handleRejectFollow = async (followerId: string, notifId: string) => {
        if (!user) return;
        haptics.warning();
        setFetchedNotifications(prev => prev.filter(n => n.id !== notifId));
        await rejectFollowRequest(followerId, user.id);
    };

    const hasSystem = notifications.some(n => n.type === 'system');
    const activityNotifications = notifications.filter(n => n.type !== 'system');

    if (loading && notifications.length === 0) {
        return (
            <div className={`space-y-4 flex-1 ${compact ? 'p-2' : 'p-4'}`}>
                <SkeletonNotifications count={compact ? 4 : 8} />
            </div>
        );
    }

    if (loadError && notifications.length === 0) {
        return (
            <div className={`flex flex-col items-center justify-center text-center py-16 px-4 ${compact ? 'py-10' : 'py-20'}`}>
                <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mb-3">
                    <X className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-[var(--foreground)] mb-1">
                    {uiCopy.loadErrorTitle}
                </h3>
                <p className="text-xs text-[var(--foreground-secondary)] mb-4">
                    {uiCopy.loadErrorBody}
                </p>
                <button
                    onClick={() => fetchNotifications(false)}
                    className="px-4 py-2 rounded-full bg-[var(--brand-pink)] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                >
                    {uiCopy.retry}
                </button>
            </div>
        );
    }

    if (notifications.length === 0) {
        return (
            <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-12 px-4' : 'min-h-[55vh] py-16 px-6'} w-full`}>
                <div className="mb-5">
                    <KloeEmptyVisual variant="notifications" />
                </div>

                <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] mb-1.5 tracking-tight">
                    {uiCopy.emptyTitle}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--foreground-secondary)] max-w-sm leading-relaxed mb-6">
                    {uiCopy.emptyBody}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Link
                        href="/feed"
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-full bg-[var(--foreground)] text-[var(--background)] text-xs font-bold hover:opacity-90 transition-all shadow-xs cursor-pointer"
                    >
                        {uiCopy.exploreFeed}
                    </Link>
                    <Link
                        href="/create"
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-full bg-[var(--background-secondary)] border border-[var(--border-color)] text-[var(--foreground)] text-xs font-bold hover:bg-[var(--border-color)] transition-all cursor-pointer"
                    >
                        {uiCopy.createLook}
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className={`space-y-8 flex-1 ${compact ? 'p-2' : 'p-4'}`}>
            {/* Automated System Messages (Top Priority) */}
            <AnimatePresence>
                {hasSystem && (
                    <section className="space-y-3">
                        <h2 className="text-xs font-bold text-[var(--foreground-secondary)] uppercase tracking-wider">{uiCopy.remindersSection}</h2>
                        <AnimatePresence initial={false}>
                            {notifications.filter(n => n.type === 'system').map(notif => (
                                <SwipeableNotificationRow
                                    key={notif.id}
                                    roundedClass="rounded-xl"
                                    onDelete={() => handleDeleteNotification(notif)}
                                >
                                    <div
                                        onClick={() => handleSystemClick(notif)}
                                        className="relative p-4 rounded-xl bg-[var(--background-secondary)] border border-[var(--brand-pink)]/20 flex items-start gap-4 pr-10 cursor-pointer hover:bg-[var(--background-secondary)]/80 transition-colors"
                                    >
                                        <button
                                            onClick={(e) => handleDismissSystem(e, notif.id)}
                                            className="absolute top-2 right-2 p-1 text-[var(--foreground-tertiary)] hover:text-[var(--foreground)] rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors z-10"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>

                                        <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0">
                                            <LogoMark size="sm" />
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-[var(--foreground)] text-sm">
                                                {(notif as any).title || uiCopy.defaultSystemTitle}
                                            </h3>
                                            <p className="text-sm text-[var(--foreground-secondary)] mt-1">
                                                {notif.content || (notif as any).message}
                                            </p>
                                        </div>
                                    </div>
                                </SwipeableNotificationRow>
                            ))}
                        </AnimatePresence>
                    </section>
                )}
            </AnimatePresence>

            {/* Actividad Reciente */}
            {activityNotifications.length > 0 && (
                <section className="space-y-4">
                    <div className="space-y-3">
                        <AnimatePresence initial={false}>
                        {activityNotifications.map((notif) => {
                            const isNew = notif.timestamp > lastViewedAt;
                            const bgClass = isNew ? "bg-[var(--brand-pink)]/10" : "";
                            const actor = notif.actor || {
                                id: (notif as any).sender_id || (notif as any).actor_id || 'unknown',
                                username: (notif as any).sender?.username || '',
                                name: (notif as any).sender?.username || 'Klozet',
                                avatar: (notif as any).sender?.avatar_url || null,
                            };
                            const actorHref = `/profile/${actor.username || actor.id}`;
                            
                            if (notif.type === 'follow_request') {
                                return (
                                    <SwipeableNotificationRow key={notif.id} onDelete={() => handleDeleteNotification(notif)}>
                                    <div className={`flex items-center gap-3 group p-3 rounded-2xl transition-colors bg-[var(--brand-pink)]/10 border border-[var(--brand-pink)]/20`}>
                                        <Link href={actorHref} className="relative shrink-0" onClick={onClose}>
                                            <Avatar src={actor.avatar || null} alt={actor.name} size="md" />
                                        </Link>
                                        <div className="flex-1 text-sm min-w-0">
                                            <Link href={actorHref} onClick={onClose} className="font-semibold text-[var(--foreground)] hover:underline truncate">
                                                {actor.name}
                                            </Link>
                                            <span className="text-[var(--foreground-secondary)]">{uiCopy.wantsToFollow}</span>
                                            <span className="text-[var(--foreground-tertiary)] text-xs ml-2 block sm:inline">{notif.time}</span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                onClick={() => handleAcceptFollow(actor.id, notif.id)}
                                                className="px-3 py-1.5 rounded-full text-xs font-bold bg-[var(--brand-pink)] text-white hover:bg-[var(--brand-pink-dark)] transition-colors shadow-sm"
                                            >
                                                {uiCopy.accept}
                                            </button>
                                            <button
                                                onClick={() => handleRejectFollow(actor.id, notif.id)}
                                                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--background-secondary)] text-[var(--foreground-secondary)] hover:bg-[var(--border-color)] transition-colors"
                                            >
                                                {uiCopy.reject}
                                            </button>
                                        </div>
                                    </div>
                                    </SwipeableNotificationRow>
                                );
                            }

                            if (notif.type === 'follow') {
                                return (
                                    <SwipeableNotificationRow key={notif.id} onDelete={() => handleDeleteNotification(notif)}>
                                    <div className={`flex items-center gap-3 group p-3 rounded-2xl transition-colors ${bgClass}`}>
                                        <Link href={actorHref} className="relative shrink-0" onClick={onClose}>
                                            <Avatar src={actor.avatar || null} alt={actor.name} size="md" />
                                        </Link>
                                        <div className="flex-1 text-sm min-w-0">
                                            <Link href={actorHref} onClick={onClose} className="font-semibold text-[var(--foreground)] hover:underline truncate">
                                                {actor.name}
                                            </Link>
                                            <span className="text-[var(--foreground-secondary)]">{uiCopy.startedFollowing}</span>
                                            <span className="text-[var(--foreground-tertiary)] text-xs ml-2 block sm:inline">{notif.time}</span>
                                        </div>
                                        <button
                                            onClick={() => handleFollow(actor.id)}
                                            className={`px-3 py-1 rounded-full text-xs font-semibold hover:opacity-90 transition-opacity shrink-0
                                                ${(followMap[actor.id] === 'accepted' || followMap[actor.id] === 'pending')
                                                    ? 'bg-[var(--background-secondary)] text-[var(--foreground)] border border-[var(--border-color)]'
                                                    : 'bg-[var(--brand-pink)] text-white'}`}
                                        >
                                            {followMap[actor.id] === 'accepted' ? uiCopy.following :
                                                followMap[actor.id] === 'pending' ? uiCopy.requested : uiCopy.follow}
                                        </button>
                                    </div>
                                    </SwipeableNotificationRow>
                                );
                            }

                            if ((notif.type as string) === 'follow_accepted') {
                                return (
                                    <SwipeableNotificationRow key={notif.id} onDelete={() => handleDeleteNotification(notif)}>
                                    <div className={`flex items-center gap-3 group p-3 rounded-2xl transition-colors ${bgClass}`}>
                                        <Link href={actorHref} className="relative shrink-0" onClick={onClose}>
                                            <Avatar src={actor.avatar || null} alt={actor.name} size="md" />
                                        </Link>
                                        <div className="flex-1 text-sm min-w-0">
                                            <Link href={actorHref} onClick={onClose} className="font-semibold text-[var(--foreground)] hover:underline truncate">
                                                {actor.name}
                                            </Link>
                                            <span className="text-[var(--foreground-secondary)]">{uiCopy.acceptedFollow}</span>
                                            <span className="text-[var(--foreground-tertiary)] text-xs ml-2 block sm:inline">{notif.time}</span>
                                        </div>
                                    </div>
                                    </SwipeableNotificationRow>
                                );
                            }
                            
                            if (notif.type === 'like') {
                                return (
                                    <SwipeableNotificationRow key={notif.id} onDelete={() => handleDeleteNotification(notif)}>
                                    <div className={`flex items-center gap-3 group p-3 rounded-2xl transition-colors ${bgClass}`}>
                                        <Link href={actorHref} className="relative shrink-0" onClick={onClose}>
                                            <Avatar src={actor.avatar || null} alt={actor.name} size="md" />
                                        </Link>
                                        <div className="flex-1 text-sm min-w-0">
                                            <Link href={actorHref} onClick={onClose} className="font-semibold text-[var(--foreground)] hover:underline truncate">
                                                {actor.name}
                                            </Link>
                                            <span className="text-[var(--foreground-secondary)]">{uiCopy.likedPost}</span>
                                            <span className="text-[var(--foreground-tertiary)] text-xs ml-2 block sm:inline">{notif.time}</span>
                                        </div>
                                        {notif.image && (
                                            <Link href={`/post/${notif.postId}`} onClick={onClose} className="w-10 h-10 rounded-md overflow-hidden relative border border-[var(--border-color)] hover:opacity-80 transition-opacity shrink-0">
                                                <Image src={notif.image} alt="Post" fill className="object-cover" />
                                            </Link>
                                        )}
                                    </div>
                                    </SwipeableNotificationRow>
                                );
                            }

                            if (notif.type === 'comment') {
                                return (
                                    <SwipeableNotificationRow key={notif.id} onDelete={() => handleDeleteNotification(notif)}>
                                    <div className={`flex items-center gap-3 group p-3 rounded-2xl transition-colors ${bgClass}`}>
                                        <Link href={actorHref} className="relative shrink-0" onClick={onClose}>
                                            <Avatar src={actor.avatar || null} alt={actor.name} size="md" />
                                        </Link>
                                        <div className="flex-1 text-sm min-w-0">
                                            <Link href={actorHref} onClick={onClose} className="font-semibold text-[var(--foreground)] hover:underline truncate">
                                                {actor.name}
                                            </Link>
                                            <span className="text-[var(--foreground-secondary)] text-wrap break-words">
                                                {notif.content && notif.content.trim()
                                                    ? `${uiCopy.commentedPrefix} "${notif.content.trim()}"`
                                                    : `${uiCopy.commentedPrefix.replace(':', '.')}`}
                                            </span>
                                            <span className="text-[var(--foreground-tertiary)] text-xs ml-2 block sm:inline">{notif.time}</span>
                                        </div>
                                        {notif.image && (
                                            <Link href={`/post/${notif.postId}`} onClick={onClose} className="w-10 h-10 rounded-md overflow-hidden relative border border-[var(--border-color)] hover:opacity-80 transition-opacity shrink-0">
                                                <Image src={notif.image} alt="Post" fill className="object-cover" />
                                            </Link>
                                        )}
                                    </div>
                                    </SwipeableNotificationRow>
                                );
                            }

                            // Generic notification fallback
                            return (
                                <SwipeableNotificationRow key={notif.id} onDelete={() => handleDeleteNotification(notif)}>
                                <div className={`flex items-center gap-3 group p-3 rounded-2xl transition-colors ${bgClass}`}>
                                    {notif.actor?.avatar ? (
                                        <Link href={`/profile/${notif.actor!.username || notif.actor!.id}`} className="relative shrink-0" onClick={onClose}>
                                            <Avatar src={notif.actor.avatar} alt={notif.actor.name} size="md" />
                                        </Link>
                                    ) : (
                                        <div className="w-10 h-10 rounded-full bg-[var(--background-secondary)] flex items-center justify-center shrink-0 border border-[var(--border-color)]">
                                            <Bell className="w-5 h-5 text-[var(--brand-pink)]" />
                                        </div>
                                    )}
                                    <div className="flex-1 text-sm min-w-0">
                                        <p className="font-semibold text-[var(--foreground)] truncate">
                                            {notif.actor?.name || 'Klozet'}
                                        </p>
                                        <p className="text-[var(--foreground-secondary)] text-xs mt-0.5">
                                            {notif.content}
                                        </p>
                                        <span className="text-[var(--foreground-tertiary)] text-[11px] block mt-0.5">{notif.time}</span>
                                    </div>
                                    {notif.image && notif.postId && (
                                        <Link href={`/post/${notif.postId}`} onClick={onClose} className="w-10 h-10 rounded-md overflow-hidden relative border border-[var(--border-color)] hover:opacity-80 transition-opacity shrink-0">
                                            <Image src={notif.image} alt="Post" fill className="object-cover" />
                                        </Link>
                                    )}
                                </div>
                                </SwipeableNotificationRow>
                            );
                        })}
                        </AnimatePresence>
                    </div>
                </section>
            )}

            {/* Infinite Scroll Footer */}
            <div ref={observerElement}>
                <InfiniteScrollFooter
                    isLoading={loadingMore}
                    isError={loadError}
                    hasMore={hasMore}
                    hasItems={activityNotifications.length > 0}
                    onRetry={loadMoreNotifications}
                    skeleton={<SkeletonNotifications count={2} />}
                    endMessage="Estás al día con tus notificaciones"
                />
            </div>
        </div>
    );
}
