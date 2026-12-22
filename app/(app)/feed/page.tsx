'use client';

import { useState, useEffect, Fragment, useRef, useCallback, useMemo } from 'react';
import { PlusSquare, Sparkles, Compass } from 'lucide-react';
import PostCard from '@/components/Feed/PostCard';
import PremiumAdCard from '@/components/Feed/PremiumAdCard';
import SponsoredAdCard from '@/components/Feed/SponsoredAdCard';
import { EmptyState, InfiniteScrollFooter, KloeEmptyVisual, PullToRefresh, SkeletonFeed } from '@/components';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

import { useUser } from '@/store/userStore';
import { useFocusRefetch } from '@/hooks/useFocusRefetch';
import { useModerationStore } from '@/store/moderationStore';
import { useFeedStore } from '@/store/feedStore';
import { getFollowing, getBlockedUserIds } from '@/lib/services/followService';
import { likeManager } from '@/lib/services/likeManager';
import { interestManager } from '@/lib/services/interestManager';

export default function FeedPage() {
  const { posts, setPosts, hasMore, setHasMore, lastFetchedAt } = useFeedStore();
  const [loading, setLoading] = useState(posts.length === 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isOnlySuggested, setIsOnlySuggested] = useState(false);
  const { user, isPremium } = useUser();
  const hiddenPostIds = useModerationStore((s) => s.hiddenPostIds);
  const blockedUsers = useModerationStore((s) => s.blockedUsers);
  const router = useRouter();

  const pageRef = useRef(0);
  // 40 posts per chunk for instant bulk scrolling
  const POSTS_PER_PAGE = 40;
  const observerElement = useRef<HTMLDivElement | null>(null);

  const fetchPosts = useCallback(async (isLoadMore = false, force = false) => {
    try {
      setLoadError(false);
      if (isLoadMore) {
        setLoadingMore(true);
      } else {
        if (posts.length === 0) {
          setLoading(true);
        }
      }

      if (!user) {
        if (!isLoadMore) {
          setPosts([]);
          setHasMore(false);
          setLoading(false);
        }
        return;
      }

      // If offline, preserve cached posts and avoid wiping state
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setLoadError(true);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      // If already have fresh posts in cache and not forced, skip network call
      if (!isLoadMore && !force && posts.length > 0 && Date.now() - lastFetchedAt < 120000) {
        setLoading(false);
        return;
      }

      const currentPage = isLoadMore ? pageRef.current + 1 : 0;
      const from = currentPage * POSTS_PER_PAGE;
      const to = from + POSTS_PER_PAGE - 1;

      // 1. Get all users that the current user follows
      const following = await getFollowing(user.id);
      const followingIds = following.map(f => f.id);
      const targetIds = [user.id, ...followingIds];
      setIsOnlySuggested(followingIds.length === 0);

      // 2. Fetch friends of friends (users followed by the people the current user follows)
      let fofIds: string[] = [];
      if (followingIds.length > 0) {
        try {
          const { data: fofRows } = await supabase
            .from('follows')
            .select('following_id')
            .in('follower_id', followingIds.slice(0, 50))
            .limit(100);

          if (fofRows) {
            const uniqueFof = new Set<string>(
              (fofRows as any[])
                .map((r: any) => r.following_id as string)
                .filter((id: string) => id && id !== user.id && !followingIds.includes(id))
            );
            fofIds = Array.from(uniqueFof).slice(0, 40);
          }
        } catch (e) {
          console.warn('Error fetching friends of friends:', e);
        }
      }

      // 3. Fetch posts from following & current user
      let followingPostsData: any[] = [];
      if (targetIds.length > 0) {
        const { data: fData, error: postsError } = await supabase
          .from('posts')
          .select(`
            id, caption, image_url, created_at, user_id,
            outfits ( name, outfit_items ( clothing_items ( image_url ) ) ),
            likes_count, comments_count, style_ids
          `)
          .in('user_id', targetIds)
          .order('created_at', { ascending: false })
          .range(from, to);

        if (postsError) throw postsError;
        followingPostsData = fData || [];
      }

      // 4. Fetch posts from friends of friends (FOFs)
      let fofPostsData: any[] = [];
      if (fofIds.length > 0) {
        try {
          const { data: fofPosts } = await supabase
            .from('posts')
            .select(`
              id, caption, image_url, created_at, user_id,
              outfits ( name, outfit_items ( clothing_items ( image_url ) ) ),
              likes_count, comments_count, style_ids
            `)
            .in('user_id', fofIds)
            .order('created_at', { ascending: false })
            .limit(30);

          if (fofPosts) {
            fofPostsData = fofPosts.map((p: any) => ({ ...p, isFof: true, isSuggested: true }));
          }
        } catch (e) {
          console.warn('Error fetching FOF posts:', e);
        }
      }

      // 5. Fetch suggested posts based on preferredStyles & affinity
      let suggestedPostsData: any[] = [];
      const userStyles = user.preferredStyles || [];

      if (userStyles.length > 0) {
        const excludedIds = [...targetIds, ...fofIds];
        let query = supabase
          .from('posts')
          .select(`
            id, caption, image_url, created_at, user_id,
            outfits ( name, outfit_items ( clothing_items ( image_url ) ) ),
            likes_count, comments_count, style_ids
          `)
          .overlaps('style_ids', userStyles)
          .order('likes_count', { ascending: false });

        if (excludedIds.length > 0) {
          query = query.not('user_id', 'in', `(${excludedIds.join(',')})`);
        }

        const { data: suggestions } = await query.range(currentPage * 20, (currentPage * 20) + 19);
        if (suggestions && suggestions.length > 0) {
          suggestedPostsData = suggestions.map((p: any) => ({ ...p, isSuggested: true }));
        }
      }

      // Fallback: If user has no following/fof or no posts found, fetch top explore community posts
      if (followingPostsData.length === 0 && fofPostsData.length === 0 && (suggestedPostsData.length === 0 || currentPage === 0)) {
        const { data: explorePosts } = await supabase
          .from('posts')
          .select(`
            id, caption, image_url, created_at, user_id,
            outfits ( name, outfit_items ( clothing_items ( image_url ) ) ),
            likes_count, comments_count, style_ids
          `)
          .order('likes_count', { ascending: false })
          .limit(POSTS_PER_PAGE);

        if (explorePosts && explorePosts.length > 0) {
          const exploreMapped = explorePosts.map((p: any) => ({ ...p, isSuggested: true }));
          suggestedPostsData = [...suggestedPostsData, ...exploreMapped];
        }
      }

      // 4. Filter out any posts from blocked users (bidirectional)
      const blockedIds = await getBlockedUserIds(user.id);

      // Combine and rank all candidate posts:
      // Priority 1: Following + Recency
      // Priority 2: Friends of Friends + Recency
      // Priority 3: Affinity / Community + Recency
      const allCandidatePosts = [...followingPostsData, ...fofPostsData, ...suggestedPostsData]
        .filter(post => !blockedIds.has(post.user_id));
      
      // Deduplicate by ID
      const uniquePostsMap = new Map<string, any>();
      allCandidatePosts.forEach((post) => {
        if (!uniquePostsMap.has(post.id)) {
          uniquePostsMap.set(post.id, post);
        }
      });

      const mixedPosts = Array.from(uniquePostsMap.values()).sort((a: any, b: any) => {
        const scorePost = (p: any) => {
          let score = 0;
          const isDirect = followingIds.includes(p.user_id) || p.user_id === user.id;
          const isFriendOfFriend = fofIds.includes(p.user_id);

          if (isDirect) {
            score += 50; // Direct following priority
          } else if (isFriendOfFriend) {
            score += 25; // Friends of friends priority
          } else {
            score += 5; // Community explore / suggestion
          }

          // Recency Boost (up to 18 pts for newest posts)
          score += interestManager.calculateRecencyScore(p.created_at);

          // Interaction / Style Interest bonus (up to 10 pts)
          score += interestManager.getStyleInterestBonus(p.style_ids);

          // Author interaction bonus (up to 6 pts)
          score += interestManager.getAuthorInterestBonus(p.user_id);

          // Likes popularity bonus
          score += Math.min((p.likes_count || 0) * 0.2, 5);

          return score;
        };

        return scorePost(b) - scorePost(a);
      });

      if (mixedPosts.length > 0) {
        // Manually fetch profiles for ALL mixed posts
        const userIds = [...new Set(mixedPosts.map(p => p.user_id))];

        let profilesMap: Record<string, any> = {};

        if (userIds.length > 0) {
          const { data: profilesData } = await supabase
            .from('profiles')
            .select('id, username, avatar_url')
            .in('id', userIds);

          if (profilesData) {
            (profilesData as any[]).forEach(p => {
              profilesMap[p.id] = p;
            });
          }
        }

        // Check which posts the current user has liked
        let likedPostIds = new Set<string>();
        const { data: userLikes, error: likesError } = await supabase
          .from('likes' as any)
          .select('post_id')
          .eq('user_id', user.id)
          .in('post_id', mixedPosts.map(p => p.id));
        
        if (!likesError && userLikes) {
          (userLikes as any[]).forEach(l => likedPostIds.add(l.post_id));
        }

        // Check which posts the current user has saved
        let savedPostIds = new Set<string>();
        const { data: userSaves, error: savesError } = await supabase
          .from('saves')
          .select('post_id')
          .eq('user_id', user.id)
          .in('post_id', mixedPosts.map(p => p.id));
        
        if (!savesError && userSaves) {
          (userSaves as any[]).forEach(s => savedPostIds.add(s.post_id));
        }

        const postsData = mixedPosts;

        const formattedPosts = postsData.map((post: any) => {
          let displayImage = post.image_url;

          if (!displayImage && post.outfits?.outfit_items?.length > 0) {
            const itemWithImage = post.outfits.outfit_items.find((oi: any) => oi.clothing_items?.image_url);
            if (itemWithImage) {
              displayImage = itemWithImage.clothing_items.image_url;
            }
          }

          const profile = profilesMap[post.user_id];

          return {
            id: post.id,
            title: post.caption || post.outfits?.name || 'Publicación sin título',
            description: post.caption,
            imageUrl: displayImage,
            author: {
              name: profile?.username || 'Usuario',
              avatar: profile?.avatar_url || null
            },
            likes: post.likes_count || 0,
            comments: post.comments_count || 0,
            isLiked: likeManager.getPendingState(post.id) !== undefined ? likeManager.getPendingState(post.id) : likedPostIds.has(post.id),
            isSaved: savedPostIds.has(post.id),
            isSuggested: post.isSuggested
          };
        });

        if (isLoadMore) {
          setPosts(prev => [...prev, ...formattedPosts]);
        } else {
          setPosts(formattedPosts);
        }

        setHasMore(postsData.length >= POSTS_PER_PAGE);
        pageRef.current = currentPage;
      } else {
        if (!isLoadMore && (typeof navigator === 'undefined' || navigator.onLine) && posts.length === 0) {
          setPosts([]);
        }
        setHasMore(false);
      }
    } catch (error: any) {
      console.error('Error fetching posts:', error.message || error);
      // Preserve cached posts on network/offline failure — never wipe the feed
      setHasMore(false);
      setLoadError(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [user?.id, user?.preferredStyles, lastFetchedAt]);

  // Silent auto-recovery when network returns or app regains focus
  useFocusRefetch(() => {
    if (user?.id) {
      setLoadError(false);
      fetchPosts(false, true);
    }
  }, [user?.id, fetchPosts]);

  // Initial Fetch - only fetch if data is stale or empty
  useEffect(() => {
    if (user?.id) {
      const isFresh = posts.length > 0 && Date.now() - lastFetchedAt < 120000;
      if (!isFresh) {
        fetchPosts(false);
      } else {
        setLoading(false);
      }
    }
  }, [user?.id]);

  const loadMorePosts = useCallback(() => {
    if (loading || loadingMore || !hasMore || loadError) return;
    fetchPosts(true);
  }, [loading, loadingMore, hasMore, loadError, fetchPosts]);

  // Intersection Observer for Infinite Scroll
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMore && !loadingMore && !loading && !loadError) {
        loadMorePosts();
      }
    }, { threshold: 0.1 });

    if (observerElement.current) observer.observe(observerElement.current);
    return () => observer.disconnect();
  }, [loadMorePosts, hasMore, loadingMore, loading, loadError]);

  // Filter out reported/hidden posts and posts from blocked users immediately
  const visiblePosts = useMemo(() => {
    const blockedSet = new Set(blockedUsers.map((u) => u.id));
    const hiddenSet = new Set(hiddenPostIds);
    return posts.filter((post) => {
      if (hiddenSet.has(post.id)) return false;
      const authorId = post.user_id || post.author?.id;
      if (authorId && blockedSet.has(authorId)) return false;
      return true;
    });
  }, [posts, hiddenPostIds, blockedUsers]);

  // Memoized 2-column distribution for stutter-free mobile scrolling
  const { col1, col2 } = useMemo(() => {
    const c1: { post: any; index: number }[] = [];
    const c2: { post: any; index: number }[] = [];
    visiblePosts.forEach((post, i) => {
      if (i % 2 === 0) c1.push({ post, index: i });
      else c2.push({ post, index: i });
    });
    return { col1: c1, col2: c2 };
  }, [visiblePosts]);

  return (
    <div className="min-h-screen bg-[var(--background)] pb-24 md:pb-8 pt-safe md:pt-0">
      {/* Feed Content with inline Pull-To-Refresh above posts */}
      <PullToRefresh onRefresh={() => fetchPosts(false, true)}>
        <div className="px-3 pt-3 md:px-6 md:pt-6">
          {(loading || loadError || (typeof navigator !== 'undefined' && !navigator.onLine)) && posts.length === 0 ? (
            <div className="flex flex-col items-center w-full">
              <SkeletonFeed count={8} />
              {(loadError || (typeof navigator !== 'undefined' && !navigator.onLine)) && (
                <div className="w-full flex justify-center py-6">
                  <button
                    type="button"
                    onClick={() => {
                      setLoadError(false);
                      fetchPosts(false, true);
                    }}
                    className="px-5 py-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)] text-white text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </div>
          ) : posts.length === 0 ? (
            <EmptyState
              icon={PlusSquare}
              title="No hay publicaciones aún."
              description="Sé el primero en compartir tu estilo con la comunidad."
              actionLabel="Crear publicación"
              actionHref="/create-post"
              fullHeight={true}
              previewSlot={<KloeEmptyVisual variant="post" />}
            />
          ) : (
            <>
              {/* Encouragement banner when user does not follow accounts yet */}
              {isOnlySuggested && posts.length > 0 && (
                <div className="mb-3.5 p-3.5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] flex items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src="/kloe-blink-open.png"
                      alt="Kloe"
                      className="w-7 h-7 object-contain shrink-0 select-none"
                    />
                    <p className="text-xs text-[var(--foreground-secondary)] line-clamp-2">
                      Inspiración de la comunidad mientras comienzas a seguir a tus primeros creadores.
                    </p>
                  </div>
                  <Link
                    href="/search"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-pink)] hover:underline shrink-0"
                  >
                    <span>Descubrir</span>
                    <Compass className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              {/* Mobile 2-Column Parallel Layout: Guarantees column 1 & column 2 start at the exact same top height */}
              <div className="grid grid-cols-2 gap-2.5 md:hidden items-start">
                <div className="flex flex-col gap-2.5">
                  {col1.map(({ post, index }) => (
                    <Fragment key={post.id}>
                      <div className="w-full">
                        <PostCard post={post} />
                      </div>
                      {!isPremium() && (index + 1) % 5 === 0 && (
                        <div key={`ad-col0-${index}`} className="w-full">
                          <SponsoredAdCard index={index} />
                        </div>
                      )}
                    </Fragment>
                  ))}
                </div>
                <div className="flex flex-col gap-2.5">
                  {col2.map(({ post, index }) => (
                    <Fragment key={post.id}>
                      <div className="w-full">
                        <PostCard post={post} />
                      </div>
                      {!isPremium() && (index + 1) % 6 === 0 && (
                        <div key={`ad-col1-${index}`} className="w-full">
                          <SponsoredAdCard index={index + 2} />
                        </div>
                      )}
                    </Fragment>
                  ))}
                </div>
              </div>

              {/* Desktop Masonry Grid */}
              <div className="hidden md:block masonry-grid">
                {visiblePosts.map((post, index) => (
                  <Fragment key={post.id}>
                    <div className="break-inside-avoid mb-6">
                      <PostCard post={post} />
                    </div>
                    {!isPremium() && (index + 1) % 8 === 0 && (
                      <div key={`sponsored-ad-${index}`} className="break-inside-avoid mb-6">
                        <SponsoredAdCard index={index} />
                      </div>
                    )}
                  </Fragment>
                ))}
              </div>
            </>
          )}

          {/* Infinite Scroll Trigger only if there are posts */}
          {posts.length > 0 && hasMore && (
            <div ref={observerElement} className="w-full flex items-center justify-center col-span-full mt-4">
              <InfiniteScrollFooter
                isLoading={loadingMore}
                isError={loadError}
                hasMore={hasMore}
                hasItems={posts.length > 0}
                onRetry={() => loadMorePosts()}
                skeleton={<SkeletonFeed count={2} className="py-2" />}
              />
            </div>
          )}
        </div>
      </PullToRefresh>
    </div>
  );
}
