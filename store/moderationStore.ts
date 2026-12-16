import { create } from 'zustand';
import { supabase } from '@/lib/supabase/client';

export interface BlockedUserEntry {
  id: string;
  username: string;
  name?: string;
  avatar?: string | null;
  blockedAt: string;
}

interface ModerationState {
  currentUserId: string | null;
  hiddenPostIds: string[];
  blockedUsers: BlockedUserEntry[];

  hydrateModeration: (userId: string) => void;
  hidePost: (postId: string) => void;
  blockUser: (target: { id: string; username: string; name?: string; avatar?: string | null }) => Promise<void>;
  unblockUser: (targetUserId: string) => Promise<void>;
  isUserBlocked: (userId?: string | null) => boolean;
  isPostHidden: (postId?: string | null) => boolean;
  resetModeration: () => void;
}

const storageKeyFor = (userId: string) => `klozet_moderation_v1_${userId}`;

function readLocal(userId: string): { hiddenPostIds: string[]; blockedUsers: BlockedUserEntry[] } {
  if (typeof window === 'undefined' || !userId) {
    return { hiddenPostIds: [], blockedUsers: [] };
  }
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    if (!raw) return { hiddenPostIds: [], blockedUsers: [] };
    const parsed = JSON.parse(raw);
    return {
      hiddenPostIds: Array.isArray(parsed.hiddenPostIds) ? parsed.hiddenPostIds : [],
      blockedUsers: Array.isArray(parsed.blockedUsers) ? parsed.blockedUsers : [],
    };
  } catch {
    return { hiddenPostIds: [], blockedUsers: [] };
  }
}

function writeLocal(userId: string | null, hiddenPostIds: string[], blockedUsers: BlockedUserEntry[]) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(storageKeyFor(userId), JSON.stringify({ hiddenPostIds, blockedUsers }));
  } catch {}
}

export const useModerationStore = create<ModerationState>((set, get) => ({
  currentUserId: null,
  hiddenPostIds: [],
  blockedUsers: [],

  hydrateModeration: (userId: string) => {
    if (!userId) return;
    if (get().currentUserId === userId) return;
    const local = readLocal(userId);
    set({
      currentUserId: userId,
      hiddenPostIds: local.hiddenPostIds,
      blockedUsers: local.blockedUsers,
    });
  },

  hidePost: (postId: string) => {
    if (!postId) return;
    const { currentUserId, hiddenPostIds, blockedUsers } = get();
    if (hiddenPostIds.includes(postId)) return;
    const next = [...hiddenPostIds, postId];
    set({ hiddenPostIds: next });
    writeLocal(currentUserId, next, blockedUsers);
  },

  blockUser: async (target) => {
    if (!target?.id) return;
    const { currentUserId, hiddenPostIds, blockedUsers } = get();
    const exists = blockedUsers.some((u) => u.id === target.id);
    const nextBlocked: BlockedUserEntry[] = exists
      ? blockedUsers
      : [
          {
            id: target.id,
            username: target.username || 'usuario',
            name: target.name || target.username || 'Usuario',
            avatar: target.avatar ?? null,
            blockedAt: new Date().toISOString(),
          },
          ...blockedUsers,
        ];

    set({ blockedUsers: nextBlocked });
    writeLocal(currentUserId, hiddenPostIds, nextBlocked);

    // Best-effort: remove follows in both directions so blocked user disappears from social graph
    if (currentUserId) {
      try {
        await Promise.allSettled([
          supabase.from('follows').delete().eq('follower_id', currentUserId).eq('following_id', target.id),
          supabase.from('follows').delete().eq('follower_id', target.id).eq('following_id', currentUserId),
        ]);
      } catch {}
    }
  },

  unblockUser: async (targetUserId: string) => {
    if (!targetUserId) return;
    const { currentUserId, hiddenPostIds, blockedUsers } = get();
    const nextBlocked = blockedUsers.filter((u) => u.id !== targetUserId);
    set({ blockedUsers: nextBlocked });
    writeLocal(currentUserId, hiddenPostIds, nextBlocked);
  },

  isUserBlocked: (userId?: string | null) => {
    if (!userId) return false;
    return get().blockedUsers.some((u) => u.id === userId);
  },

  isPostHidden: (postId?: string | null) => {
    if (!postId) return false;
    return get().hiddenPostIds.includes(postId);
  },

  resetModeration: () => {
    set({ currentUserId: null, hiddenPostIds: [], blockedUsers: [] });
  },
}));
