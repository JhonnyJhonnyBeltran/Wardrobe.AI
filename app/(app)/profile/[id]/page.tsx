'use client';

/**
 * Public Profile Page - View another user's profile
 * Styled exactly like "My Profile"
 */

import { motion, AnimatePresence } from 'framer-motion';
import { useUser } from '@/store/userStore';
import { useModerationStore } from '@/store/moderationStore';
import { ReportModal } from '@/components/Moderation/ReportModal';
import { toast } from 'sonner';
import { haptics } from '@/lib/haptic';
import { useTranslation } from '@/lib/i18n';
import { supabase } from '@/lib/supabase/client';
import * as followService from '@/lib/services/followService';
import OutfitCard from '@/components/OutfitCard';
import PostCard, { type Post } from '@/components/Feed/PostCard';
import AvatarModal from '@/components/AvatarModal';
import { EmptyState, KloeEmptyVisual, SkeletonProfile } from '@/components';
import Link from 'next/link';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';

import {
  ArrowLeft,
  Grid3x3,
  UserPlus,
  UserMinus,
  Clock,
  MoreHorizontal,
  Settings,
  MoreVertical,
  Flag,
  Ban,
  Loader2,
  Lock,
  Shirt
} from 'lucide-react';

type TabType = 'posts' | 'outfits';

interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  bio?: string;
  is_private?: boolean;
}

export default function PublicProfilePage() {
  const { user: currentUser } = useUser();
  const { t } = useTranslation();
  const params = useParams();
  const router = useRouter();
  const profileId = params.id as string;

  const [activeTab, setActiveTab] = useState<TabType>('posts');
  const [showReportModal, setShowReportModal] = useState(false);
  const blockedUsers = useModerationStore((s) => s.blockedUsers);
  const blockUser = useModerationStore((s) => s.blockUser);
  const unblockUser = useModerationStore((s) => s.unblockUser);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [isFollowedByMe, setIsFollowedByMe] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockStatus, setBlockStatus] = useState<followService.BlockStatus>({ isBlockedByMe: false, isBlockedByThem: false, isBlocked: false });
  const [isBlocking, setIsBlocking] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [outfits, setOutfits] = useState<any[]>([]);

  const handleOutfitClick = useCallback((outfit: any) => {
    const userSlug = profile?.username || profileId;
    router.push(`/profile/${userSlug}/outfit/${outfit.id}`);
  }, [router, profile?.username, profileId]);
  // isMutual removed as outfits are now public

  // Stats
  const [profileStats, setProfileStats] = useState({
    posts: 0,
    followers: 0,
    following: 0
  });
  const [posts, setPosts] = useState<any[]>([]);

  // Check if viewing own profile
  const isOwnProfile = currentUser?.id === profileId || currentUser?.username === decodeURIComponent(profileId);



  useEffect(() => {
    if (isOwnProfile) {
      router.replace('/profile');
      return;
    }
    fetchProfileData();
    const handleOnline = () => fetchProfileData();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [profileId, currentUser]);

  const fetchProfileData = async () => {
    if (!profileId) return;
    const cacheKey = `klozet_public_profile_${profileId}`;
    let hydratedFromCache = false;
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.profile) {
          setProfile(parsed.profile);
          if (parsed.profileStats) setProfileStats(parsed.profileStats);
          if (Array.isArray(parsed.posts)) setPosts(parsed.posts);
          setIsLoading(false);
          hydratedFromCache = true;
        }
      }
    } catch {}

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsLoading(false);
      return;
    }

    try {
      if (!hydratedFromCache) setIsLoading(true);

      let profileQuery = supabase.from('profiles').select('*');
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      
      if (uuidRegex.test(profileId)) {
        profileQuery = profileQuery.eq('id', profileId);
      } else {
        profileQuery = profileQuery.eq('username', decodeURIComponent(profileId));
      }
      
      const { data: profileData, error: profileError } = await profileQuery.single();

      if (profileError || !profileData) {
        const isNotFound = profileError?.code === 'PGRST116' || (!profileError && !profileData);
        if (isNotFound && (typeof navigator === 'undefined' || navigator.onLine)) {
          router.push('/404');
        }
        return;
      }

      const targetId = profileData.id;
      setProfile(profileData);

      // 2. Fetch stats
      const { count: postCount } = await supabase
        .from('posts')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', targetId);

      const followersCount = await followService.getFollowersCount(targetId);
      const followingCount = await followService.getFollowingCount(targetId);

      const nextStats = {
        posts: postCount || 0,
        followers: followersCount,
        following: followingCount
      };
      setProfileStats(nextStats);

      // 3. Fetch posts
      const { data: postsData } = await supabase
        .from('posts')
        .select('*')
        .eq('user_id', targetId)
        .order('created_at', { ascending: false });

      try {
        sessionStorage.setItem(
          cacheKey,
          JSON.stringify({
            profile: profileData,
            profileStats: nextStats,
            posts: (postsData || []).slice(0, 30),
          })
        );
      } catch {}

      setPosts(postsData || []);

      // 4. Check follow status
      if (currentUser) {
        const status = await followService.getFollowStatus(currentUser.id, targetId);
        setFollowStatus(status);
        setIsFollowedByMe(status === 'accepted');
        
        // 5. Check bidirectional block status
        const bStatus = await followService.checkBlockStatus(currentUser.id, targetId);
        setBlockStatus(bStatus);
        setIsBlocked(bStatus.isBlocked);

        if (bStatus.isBlocked) {
          setPosts([]);
          setOutfits([]);
          setIsLoading(false);
          return;
        }

        // 6. Fetch Outfits unconditionally (public profiles)
        const { data: outfitsData, error: outfitsError } = await supabase
          .from('outfits')
          .select(`
            *,
            outfit_items (
              position_x,
              position_y,
              scale,
              rotation,
              layer_order,
              clothing_item_id
            )
          `)
          .eq('user_id', targetId)
          .order('created_at', { ascending: false });
        
        if (outfitsError) {
          console.error('[Profile] Error fetching outfits:', outfitsError);
        }
        
        let mappedOutfits = outfitsData || [];
        const allClothingIds = [
          ...new Set(
            (outfitsData || []).flatMap((o: any) =>
              (o.outfit_items || []).map((oi: any) => oi.clothing_item_id).filter(Boolean)
            )
          )
        ];

        if (allClothingIds.length > 0) {
          const { data: clothesList } = await supabase
            .from('clothing_items')
            .select('id, image_url, name, brand, category, color, color_hex')
            .in('id', allClothingIds);

          const clothesMap = new Map((clothesList || []).map((c: any) => [c.id, c]));

          mappedOutfits = (outfitsData || []).map((outfit: any) => ({
            ...outfit,
            outfit_items: (outfit.outfit_items || []).map((oi: any) => ({
              ...oi,
              clothing_items: clothesMap.get(oi.clothing_item_id),
              clothing_item: clothesMap.get(oi.clothing_item_id)
            }))
          }));
        }

        setOutfits(mappedOutfits);
      }

    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFollow = async () => {
    if (!currentUser || !profileId) return;

    const targetId = profile?.id || profileId;
    const isPrivate = Boolean(profile?.is_private);

    if (followStatus === 'pending') {
      // Cancel follow request
      setFollowStatus('none');
      setIsFollowedByMe(false);
      await followService.cancelFollowRequest(currentUser.id, targetId);
      return;
    }

    // Optimistic update
    const nextStatus = isPrivate ? 'pending' : 'accepted';
    setFollowStatus(nextStatus);
    setIsFollowedByMe(!isPrivate);

    const result = await followService.followUser(currentUser.id, targetId);

    if (!result.success) {
      setFollowStatus('none');
      setIsFollowedByMe(false);
      console.error('Error following:', result.error);
    } else {
      setFollowStatus(result.status);
      if (result.status === 'accepted') {
        setIsFollowedByMe(true);
        setProfileStats(prev => ({
          ...prev,
          followers: prev.followers + 1
        }));
      } else {
        setIsFollowedByMe(false);
      }
    }
  };

  const handleUnfollow = async () => {
    if (!currentUser || !profileId) return;

    // Optimistic update
    const previousStatus = followStatus;
    setFollowStatus('none');
    setIsFollowedByMe(false);

    const targetId = profile?.id || profileId;
    const result = await followService.unfollowUser(currentUser.id, targetId);

    if (!result.success) {
      setFollowStatus(previousStatus);
      setIsFollowedByMe(previousStatus === 'accepted');
      console.error('Error unfollowing:', result.error);
    } else {
      if (previousStatus === 'accepted') {
        setProfileStats(prev => ({
          ...prev,
          followers: Math.max(0, prev.followers - 1)
        }));
      }
    }
  };

  const handleBlock = async () => {
    if (!currentUser || !profileId) return;
    
    setIsBlocking(true);
    
    if (blockStatus.isBlockedByMe) {
      // Unblock the user
      const result = await followService.unblockUser(currentUser.id, profileId);
      if (result.success) {
        setBlockStatus(prev => ({ ...prev, isBlockedByMe: false, isBlocked: prev.isBlockedByThem }));
        setIsBlocked(false);
      } else {
        console.error('Error unblocking:', result.error);
      }
    } else {
      // Block the user
      const result = await followService.blockUser(currentUser.id, profileId);
      if (result.success) {
        setBlockStatus(prev => ({ ...prev, isBlockedByMe: true, isBlocked: true }));
        setIsBlocked(true);
        // Navigate away after blocking
        router.push('/feed');
      } else {
        console.error('Error blocking:', result.error);
      }
    }
    
    setIsBlocking(false);
    setShowOptions(false);
  };

  if (isLoading) {
    return <SkeletonProfile variant="public" />;
  }

  if (blockStatus.isBlocked) {
    const isBlockedByMe = blockStatus.isBlockedByMe;
    return (
      <div className="min-h-screen bg-[var(--background)] pb-24">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-[var(--background)]/80 backdrop-blur-md border-b border-[var(--border-color)]/50">
          <div className="flex items-center justify-between px-4 h-14 w-full md:max-w-[70%] mx-auto">
            <div className="flex items-center gap-3">
              <button onClick={() => window.history.length > 2 ? router.back() : router.push('/feed')} className="p-1 -ml-1 hover:bg-[var(--background-secondary)] rounded-full transition-colors cursor-pointer">
                <ArrowLeft className="w-6 h-6 text-[var(--foreground)]" />
              </button>
              <span className="font-bold text-[var(--foreground)] truncate max-w-[200px] sm:max-w-[280px]">
                {isBlockedByMe ? 'Usuario bloqueado' : 'Perfil no disponible'}
              </span>
            </div>
          </div>
        </header>

        <main className="w-full md:max-w-[70%] mx-auto flex flex-col items-center justify-center pt-32 px-4 text-center">
          <div className="w-24 h-24 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center mb-6">
            <Lock className="w-12 h-12 text-red-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2">
            {isBlockedByMe ? 'Has bloqueado a este usuario' : 'Este perfil no está disponible'}
          </h2>
          <p className="text-[var(--foreground-secondary)] mb-8 max-w-sm mx-auto">
            {isBlockedByMe
              ? 'No puedes ver las publicaciones ni los outfits de los usuarios que has bloqueado. Ellos tampoco pueden ver tu perfil ni interactuar contigo.'
              : 'No tienes acceso al perfil, outfits ni publicaciones de este usuario.'}
          </p>
          {isBlockedByMe && (
            <button
              onClick={handleBlock}
              disabled={isBlocking}
              className="flex items-center justify-center gap-2 px-8 py-3 rounded-xl bg-[var(--brand-pink)] text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {isBlocking ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Desbloquear'}
            </button>
          )}
        </main>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] flex flex-col">
        <header className="sticky top-0 z-30 apple-glass-bar pt-safe">
          <div className="flex items-center px-4 h-14 w-full md:max-w-[70%] mx-auto">
            <button
              type="button"
              onClick={() => window.history.length > 2 ? router.back() : router.push('/feed')}
              className="touch-target-44 -ml-2 text-[var(--foreground)] hover:bg-[var(--background-secondary)]/80 rounded-full transition-all active:scale-90"
              aria-label="Volver"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
          </div>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
          <p className="text-base font-bold">Sin conexión</p>
          <p className="text-xs text-[var(--foreground-secondary)] max-w-xs">
            Este perfil se cargará automáticamente cuando recuperes la conexión.
          </p>
          <button
            type="button"
            onClick={() => fetchProfileData()}
            className="px-5 py-2.5 rounded-full bg-[var(--brand-pink,#FF66C4)] text-white text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] pb-24">
      {/* Header */}
      <header className="sticky top-0 z-30 apple-glass-bar pt-safe">
        <div className="flex items-center justify-between px-4 h-14 w-full md:max-w-[70%] mx-auto">
          <div className="flex items-center gap-2">
            <button 
              onClick={() => window.history.length > 2 ? router.back() : router.push('/feed')} 
              className="touch-target-44 -ml-2 text-[var(--foreground)] hover:bg-[var(--background-secondary)]/80 rounded-full transition-all active:scale-90"
              aria-label="Volver"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <span className="font-bold text-[var(--foreground)] truncate max-w-[200px] sm:max-w-[280px] select-none">
              {profile.username ? `@${profile.username}` : (profile.full_name || 'Perfil')}
            </span>
          </div>
          <div className="relative -mr-2">
            <button
              type="button"
              onClick={() => setShowOptions(!showOptions)}
              className="touch-target-44 text-[var(--foreground)] hover:bg-[var(--background-secondary)]/80 rounded-full transition-all active:scale-90"
              aria-label="Opciones de perfil"
            >
              <MoreHorizontal className="w-6 h-6" />
            </button>

            <AnimatePresence>
              {showOptions && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: -4, transition: { duration: 0.11 } }}
                  transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                  style={{ transformOrigin: 'top right' }}
                  className="absolute right-0 top-full mt-2 w-48 bg-[var(--background)] border border-[var(--border-color)] rounded-xl shadow-xl overflow-hidden z-40"
                >
                  <button
                    type="button"
                    onClick={handleBlock}
                    disabled={isBlocking}
                    className="w-full px-4 py-3 text-left text-sm font-semibold flex items-center gap-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    {isBlocking ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isBlocked ? (
                      <>Desbloquear usuario</>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        Bloquear usuario
                      </>
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <main className="w-full md:max-w-[70%] mx-auto">
        {/* Profile Info */}
        <div className="px-5 pt-6">
          <div className="flex items-center gap-8 mb-6">
            {/* Avatar - Clean circular without border */}
            <button
              onClick={() => setShowAvatarModal(true)}
              className="w-24 h-24 rounded-full overflow-hidden flex-shrink-0 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer group"
              title="Ver foto de perfil"
            >
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name || ''}
                  className="w-full h-full object-cover group-hover:opacity-90 transition-opacity"
                />
              ) : (
                <div className="w-full h-full bg-[var(--brand-pink)] flex items-center justify-center">
                  <span className="text-3xl md:text-4xl font-bold text-white">
                    {(profile.full_name || profile.username || '?')[0].toUpperCase()}
                  </span>
                </div>
              )}
            </button>

            {/* Stats - Exact Style */}
            <div className="flex-1 flex justify-around text-center">
              <div>
                <div className="font-bold text-lg">{profileStats.posts}</div>
                <div className="text-xs text-[var(--foreground-secondary)]">Posts</div>
              </div>
              <div>
                {isFollowedByMe ? (
                  <Link href={`/profile/${profileId}/follows?tab=followers`} className="block hover:opacity-80 transition-opacity">
                    <div className="font-bold text-lg">{profileStats.followers}</div>
                    <div className="text-xs text-[var(--foreground-secondary)]">{t.profile.followers || 'Seguidores'}</div>
                  </Link>
                ) : (
                  <div>
                    <div className="font-bold text-lg">{profileStats.followers}</div>
                    <div className="text-xs text-[var(--foreground-secondary)]">{t.profile.followers || 'Seguidores'}</div>
                  </div>
                )}
              </div>
              <div>
                {isFollowedByMe ? (
                  <Link href={`/profile/${profileId}/follows?tab=following`} className="block hover:opacity-80 transition-opacity">
                    <div className="font-bold text-lg">{profileStats.following}</div>
                    <div className="text-xs text-[var(--foreground-secondary)]">{t.profile.following || 'Seguidos'}</div>
                  </Link>
                ) : (
                  <div>
                    <div className="font-bold text-lg">{profileStats.following}</div>
                    <div className="text-xs text-[var(--foreground-secondary)]">{t.profile.following || 'Seguidos'}</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="pb-6 border-b border-[var(--border-color)]">
            <h2 className="font-bold text-sm">{profile.full_name || profile.username}</h2>
            {profile.bio && (
              <p className="text-sm text-[var(--foreground-secondary)] whitespace-pre-wrap mt-1">
                {profile.bio}
              </p>
            )}
            
            {/* Action Buttons - Follow + Report + Block */}
            <div className="flex flex-wrap gap-2 mt-4">
              {blockedUsers.some((u) => u.id === profile.id) ? (
                <button
                  type="button"
                  onClick={async () => {
                    try { haptics.tap(); } catch {}
                    await unblockUser(profile.id);
                    toast.success(`Has desbloqueado a @${profile.username}`);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--background-secondary)] border border-[var(--border-color)] text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--card-hover)] transition-colors cursor-pointer"
                >
                  Desbloquear usuario
                </button>
              ) : (
                <>
                  {followStatus === 'none' ? (
                    <button
                      onClick={handleFollow}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--brand-pink)] text-white font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      Seguir
                    </button>
                  ) : followStatus === 'pending' ? (
                    <button
                      onClick={handleUnfollow}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--background-secondary)] border border-[var(--border-color)] text-sm font-medium text-[var(--foreground)] hover:bg-[var(--card-hover)] transition-colors cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      Pendiente
                    </button>
                  ) : (
                    <button
                      onClick={handleUnfollow}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--background-secondary)] border border-[var(--border-color)] text-sm font-medium text-[var(--foreground)] hover:bg-[var(--card-hover)] transition-colors cursor-pointer"
                    >
                      Siguiendo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowReportModal(true)}
                    title="Reportar usuario"
                    aria-label="Reportar usuario"
                    className="px-3 py-2 rounded-lg bg-[var(--background-secondary)] border border-[var(--border-color)] text-[var(--foreground-secondary)] hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try { haptics.warning(); } catch {}
                      await blockUser({
                        id: profile.id,
                        username: profile.username || 'usuario',
                        name: profile.full_name || profile.username || 'Usuario',
                        avatar: profile.avatar_url || null,
                      });
                      setFollowStatus('none');
                      toast.success(`Has bloqueado a @${profile.username || 'usuario'}`);
                    }}
                    title="Bloquear usuario"
                    aria-label="Bloquear usuario"
                    className="px-3 py-2 rounded-lg bg-[var(--background-secondary)] border border-[var(--border-color)] text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <ReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          targetType="user"
          targetId={profile.id}
          reportedUserId={profile.id}
          reportedUsername={profile.username}
        />

        {/* Tabs - Exact Style with Spring Sliding Indicator */}
        <div className="sticky top-14 z-20 bg-[var(--background)] border-b border-[var(--border-color)]/50">
          <div className="flex">
            <button
              onClick={() => setActiveTab('posts')}
              className={`relative flex-1 flex items-center justify-center py-3 transition-colors ${activeTab === 'posts'
                ? 'text-[var(--foreground)]'
                : 'text-[var(--foreground-tertiary)]'
                }`}
            >
              <Grid3x3 className={`w-6 h-6 ${activeTab === 'posts' ? 'text-[var(--brand-pink)]' : ''}`} />
              {activeTab === 'posts' && (
                <motion.span
                  layoutId="public-profile-tab-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--brand-pink)]"
                />
              )}
            </button>
            <button
              onClick={() => setActiveTab('outfits')}
              className={`relative flex-1 flex items-center justify-center py-3 transition-colors ${activeTab === 'outfits'
                ? 'text-[var(--foreground)]'
                : 'text-[var(--foreground-tertiary)]'
                }`}
            >
              <Shirt className={`w-6 h-6 ${activeTab === 'outfits' ? 'text-[var(--brand-pink)]' : ''}`} />
              {activeTab === 'outfits' && (
                <motion.span
                  layoutId="public-profile-tab-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--brand-pink)]"
                />
              )}
            </button>
          </div>
        </div>

        {/* Content Grid - Exact Style */}
        <div className="min-h-[40vh] relative z-0 hover:z-40">
          {blockedUsers.some((u) => u.id === profile.id) ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center px-4">
              <div className="w-20 h-20 bg-[var(--background-secondary)] rounded-full flex items-center justify-center mb-5">
                <Ban className="w-9 h-9 text-red-500" />
              </div>
              <h3 className="text-lg font-bold mb-1.5">Usuario bloqueado</h3>
              <p className="text-sm text-[var(--foreground-secondary)] max-w-xs">
                No verás publicaciones ni actividad de @{profile.username}.
              </p>
            </div>
          ) : profile.is_private && !isFollowedByMe ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center px-4">
              <div className="w-20 h-20 bg-[var(--background-secondary)] rounded-full flex items-center justify-center mb-6">
                <Lock className="w-10 h-10 text-[var(--foreground-secondary)]" />
              </div>
              <h3 className="text-xl font-bold mb-2">Este perfil es privado</h3>
              <p className="text-[var(--foreground-secondary)] max-w-sm">
                Síguele para ver sus publicaciones y outfits.
              </p>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {activeTab === 'posts' ? (
              <motion.div
                key="posts"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="p-0.5"
              >
                {posts.length === 0 ? (
                  <EmptyState
                    icon={Grid3x3}
                    title="Aún no hay publicaciones"
                    description="Este usuario aún no ha compartido ninguna publicación."
                    fullHeight={false}
                    previewSlot={<KloeEmptyVisual variant="post" />}
                  />
                ) : (
                  <div className="p-2 md:p-4">
                    {/* Mobile 2-Column Parallel Layout: Guarantees column 1 & column 2 start at the exact same top height with varied natural Pinterest heights */}
                    <div className="grid grid-cols-2 gap-2.5 md:hidden items-start">
                      <div className="flex flex-col gap-2.5">
                        {posts.filter((_, i) => i % 2 === 0).map((post) => {
                          const postCardData: Post = {
                            id: post.id,
                            imageUrl: post.image_url || post.imageUrl,
                            title: post.caption || post.title || '',
                            author: {
                              name: profile.username || profile.full_name || 'usuario',
                              avatar: profile.avatar_url || ''
                            },
                            likes: post.likes_count || post.likes || 0,
                            comments: post.comments_count || post.comments || 0,
                            isLiked: post.isLiked ?? false,
                            isSaved: post.isSaved ?? false
                          };
                          return (
                            <div key={post.id} className="w-full">
                              <PostCard 
                                post={postCardData} 
                                hideSaveButton={true}
                                hideLikeButton={true}
                                hideAuthorOverlay={true}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-col gap-2.5">
                        {posts.filter((_, i) => i % 2 === 1).map((post) => {
                          const postCardData: Post = {
                            id: post.id,
                            imageUrl: post.image_url || post.imageUrl,
                            title: post.caption || post.title || '',
                            author: {
                              name: profile.username || profile.full_name || 'usuario',
                              avatar: profile.avatar_url || ''
                            },
                            likes: post.likes_count || post.likes || 0,
                            comments: post.comments_count || post.comments || 0,
                            isLiked: post.isLiked ?? false,
                            isSaved: post.isSaved ?? false
                          };
                          return (
                            <div key={post.id} className="w-full">
                              <PostCard 
                                post={postCardData} 
                                hideSaveButton={true}
                                hideLikeButton={true}
                                hideAuthorOverlay={true}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Desktop Masonry Grid (3 Columns) */}
                    <div className="hidden md:block profile-masonry-grid">
                      {posts.map((post) => {
                        const postCardData: Post = {
                          id: post.id,
                          imageUrl: post.image_url || post.imageUrl,
                          title: post.caption || post.title || '',
                          author: {
                            name: profile.username || profile.full_name || 'usuario',
                            avatar: profile.avatar_url || ''
                          },
                          likes: post.likes_count || post.likes || 0,
                          comments: post.comments_count || post.comments || 0,
                          isLiked: post.isLiked ?? false,
                          isSaved: post.isSaved ?? false
                        };
                        return (
                          <div key={post.id} className="break-inside-avoid mb-4">
                            <PostCard 
                              post={postCardData} 
                              hideSaveButton={true}
                              hideLikeButton={true}
                              hideAuthorOverlay={true}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="outfits"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="p-4"
              >
                {outfits.length === 0 ? (
                  <EmptyState
                    icon={Shirt}
                    title="No hay outfits"
                    description="Este usuario aún no ha creado ningún outfit público."
                    fullHeight={false}
                    previewSlot={<KloeEmptyVisual variant="outfit" />}
                  />
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {outfits.map((outfit) => (
                      <OutfitCard
                        key={outfit.id}
                        outfit={outfit}
                        index={0}
                        onClick={handleOutfitClick}
                      />
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          )}
        </div>
      </main>

      {/* Fullscreen Avatar Modal */}
      <AvatarModal
        isOpen={showAvatarModal}
        onClose={() => setShowAvatarModal(false)}
        src={profile.avatar_url}
        name={profile.full_name || undefined}
        username={profile.username || undefined}
      />
    </div>
  );
}

