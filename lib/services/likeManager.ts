'use client';

import { useFeedStore } from '@/store/feedStore';
import { useSearchStore } from '@/store/searchStore';
import { useTourStore } from '@/store/tourStore';
import { supabase } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { recordDailyActivity } from '@/lib/notifications/dailyActivityTracker';

class LikeManager {
  private pendingLikes = new Map<string, boolean>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        this.flushAll();
      });
    }
  }

  /**
   * Toggles the like state for a post.
   * Immediately updates Zustand feed & search stores optimistically,
   * then persists the database write instantly without debounce lag.
   */
  public toggleLike(
    postId: string,
    currentLiked: boolean,
    currentCount: number = 0
  ): { isLiked: boolean; likesCount: number } {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.error('Sin conexión. Inténtalo de nuevo cuando tengas red.');
      return { isLiked: currentLiked, likesCount: currentCount };
    }

    const nextLiked = !currentLiked;
    const nextCount = Math.max(0, currentLiked ? currentCount - 1 : currentCount + 1);

    this.pendingLikes.set(postId, nextLiked);

    // 1. Instant optimistic update across stores
    try {
      useFeedStore.getState().updatePostLike(postId, nextLiked, nextCount);
      useSearchStore.getState().updatePostLike(postId, nextLiked, nextCount);
    } catch (e) {
      console.warn('[LikeManager] Error updating stores:', e);
    }

    // Guided tour real-time trigger + smart daily activity tracker when user gives a like
    if (nextLiked) {
      try {
        recordDailyActivity('liked');
        useTourStore.getState().markStepComplete('explore_like', '¡Has entrenado tu algoritmo dando like a un look!', true);
      } catch (tourErr) {
        console.warn('[LikeManager] Error updating tour step:', tourErr);
      }
    }

    // 2. Direct immediate execution with keepalive
    this.executeLikeToggle(postId, nextLiked, currentLiked, currentCount);

    return { isLiked: nextLiked, likesCount: nextCount };
  }

  private async executeLikeToggle(
    postId: string,
    nextLiked: boolean,
    previousLiked: boolean,
    previousCount: number
  ): Promise<void> {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const userId = session?.user?.id;

      // Guaranteed direct client write if user is authenticated
      if (userId) {
        if (nextLiked) {
          const { data: existing } = await supabase
            .from('likes' as any)
            .select('user_id')
            .eq('post_id', postId)
            .eq('user_id', userId)
            .limit(1);

          if (!existing || existing.length === 0) {
            await supabase
              .from('likes' as any)
              .insert({ post_id: postId, user_id: userId });
          }
        } else {
          await supabase
            .from('likes' as any)
            .delete()
            .eq('post_id', postId)
            .eq('user_id', userId);
        }
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      if (nextLiked) {
        const res = await fetch('/api/likes', {
          method: 'POST',
          headers,
          body: JSON.stringify({ post_id: postId }),
          keepalive: true
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.likes_count === 'number') {
            useFeedStore.getState().updatePostLike(postId, true, data.likes_count);
            useSearchStore.getState().updatePostLike(postId, true, data.likes_count);
          }
        }
      } else {
        const res = await fetch(`/api/likes?post_id=${postId}`, {
          method: 'DELETE',
          headers,
          keepalive: true
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.likes_count === 'number') {
            useFeedStore.getState().updatePostLike(postId, false, data.likes_count);
            useSearchStore.getState().updatePostLike(postId, false, data.likes_count);
          }
        }
      }
    } catch (err) {
      console.error(`[LikeManager] Error persisting like for post ${postId}:`, err);
      this.pendingLikes.delete(postId);
      try {
        useFeedStore.getState().updatePostLike(postId, previousLiked, previousCount);
        useSearchStore.getState().updatePostLike(postId, previousLiked, previousCount);
      } catch {}
      toast.error('Sin conexión. No se pudo actualizar el like.');
    }
  }

  /**
   * Flush operations
   */
  public flushAll(): void {
    // Immediate execution guarantees no delayed operations
  }

  /**
   * Checks if a post has a pending or session-toggled like state
   */
  public getPendingState(postId: string): boolean | undefined {
    return this.pendingLikes.get(postId);
  }
}

export const likeManager = new LikeManager();
