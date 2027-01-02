'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Send, 
  ArrowLeft, 
  Shirt, 
  Check, 
  Plus, 
  Layers, 
  Loader2, 
  History, 
  Trash2, 
  X, 
  MessageSquare,
  Search,
  Crown,
  Bookmark,
  User,
  Camera,
  Share2,
  Lock,
  Plane,
  CalendarDays,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useUser } from '@/store/userStore';
import { useTourStore } from '@/store/tourStore';
import { useUiStore } from '@/store/uiStore';
import KloeInlineTourPill from '@/components/GuidedTour/KloeInlineTourPill';
import { supabase } from '@/lib/supabase/client';
import { toast } from 'sonner';
import ExportStoryModal from '@/components/ExportStoryModal';
import { haptics } from '@/lib/haptic';
import ProductModal from '@/components/ProductModal';
import KloeProModal from '@/components/KloeProModal';
import AvatarCalibrationModal from '@/components/AvatarCalibrationModal';
import CameraModal from '@/components/CameraModal';
import KloeMascot from '@/components/KloeMascot';
import { NavProfileIcon } from '@/components/NavIcons';
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock';
import { resolveImageUrl } from '@/lib/imageUtils';
import { MAX_PER_DAY_FREE } from '@/lib/closy/rateLimiter';
import { loadUserTrips, saveUserTrips, type UserTrip } from '@/lib/trips/userTrips';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  recommended_outfit?: {
    name: string;
    occasion?: string;
    items: Array<any>;
    avatar_url?: string;
    avatar_loading?: boolean;
    avatar_error?: string | null;
  } | null;
  trip_plan?: {
    destination: string;
    startDate: string;
    endDate: string;
    reusePieces?: boolean;
    days: Array<{
      date: string;
      outfitName: string;
      existingOutfitId?: string | null;
      items: Array<any>;
    }>;
  } | null;
  tripAddedToCalendar?: boolean;
  highlighted_items?: Array<any>;
  follow_up_suggestions?: string[];
  attached_items?: Array<any>;
  attached_item?: any;
  attached_post?: any;
  attached_custom_image?: string;
  timestamp: Date | string;
  savedOutfitId?: string;
}

interface AttachedItem {
  id: string;
  name: string;
  category?: string;
  color?: string;
  brand?: string;
  fabric?: string;
  imageUrl?: string;
  image_url?: string;
}

interface AttachedPost {
  id: string;
  caption?: string;
  imageUrl?: string;
  image_url?: string;
  style_ids?: string[];
  outfit_id?: string;
  items?: any[];
}

interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

const getStorageKey = (userId?: string) => userId ? `kloe_conversations_${userId}` : null;
const MAX_CONVERSATIONS = 5;
const MAX_TRIAL_MESSAGES = MAX_PER_DAY_FREE;

/**
 * Robust thumbnail component that gracefully displays "Prenda borrada"
 * if the image fails loading or the garment was deleted.
 */
function GarmentThumbnail({
  item,
  className = '',
  imgClassName = '',
  showLabel = true,
  onClick
}: {
  item: any;
  className?: string;
  imgClassName?: string;
  showLabel?: boolean;
  onClick?: () => void;
}) {
  const [imageError, setImageError] = useState(false);
  const rawUrl = item?.image_url || item?.imageUrl || item?.original_image_url || item?.original_image;
  const imgSrc = resolveImageUrl(rawUrl);
  const isDeleted = !rawUrl || imageError || item?.is_deleted;
  const name = item?.name || (isDeleted ? 'Prenda borrada' : 'Prenda');

  if (isDeleted) {
    return (
      <div
        onClick={onClick}
        className={`relative flex flex-col items-center justify-center p-2 text-center bg-[var(--background-secondary)] dark:bg-[#18181f] border border-dashed border-[var(--border-color)] select-none overflow-hidden ${className}`}
      >
        <div className="w-6 h-6 rounded-full bg-[var(--foreground-tertiary)]/10 flex items-center justify-center mb-1">
          <Shirt className="w-3.5 h-3.5 text-[var(--foreground-tertiary)] opacity-50" />
        </div>
        <span className="text-[9px] font-semibold text-[var(--foreground-tertiary)] leading-tight line-clamp-1">
          Prenda borrada
        </span>
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center overflow-hidden w-full ${className}`}
    >
      <div className="relative w-full aspect-square flex items-center justify-center">
        <img
          src={imgSrc}
          alt={name}
          className={imgClassName || 'w-full h-full object-contain p-1.5 group-hover:scale-105 transition-transform'}
          loading="lazy"
          onError={() => setImageError(true)}
        />
      </div>
      {showLabel && (
        <div className="w-full px-1 pb-1 pt-0.5 text-center">
          <p className="text-[10px] font-bold text-[var(--foreground)] truncate" title={name}>
            {name}
          </p>
        </div>
      )}
    </div>
  );
}

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content: '¡Hola! Soy Kloe, tu estilista personal. Puedo analizar las prendas de tu armario y tus looks guardados para crear cualquier outfit o explicarte qué lleva una publicación.',
  follow_up_suggestions: [
    'Arma un look casual con mis prendas',
    'Recomiéndame un outfit para una cena',
    'Outfit formal para el trabajo o reunión',
    'Recrear uno de mis looks guardados'
  ],
  timestamp: new Date()
};

function FormattedMessageText({ content, isUser }: { content: string; isUser?: boolean }) {
  const cleaned = (content || '')
    .replace(/(?:^|\n)\s*[•\-\*]\s*\n\s*/g, '\n• ')
    .replace(/\s+,\s+\*\*/g, ', **')
    .replace(/\s+,\s+/g, ', ')
    .trim();

  const paragraphs = cleaned.split(/\n\n+/);

  return (
    <div className="space-y-3 text-[14px] leading-relaxed">
      {paragraphs.map((para, pIdx) => {
        const lines = para.split(/\n/);
        return (
          <div key={pIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;

              const headerMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
              const isHeader = !!headerMatch;

              const isBullet = !isHeader && (
                trimmed.startsWith('- ') || 
                trimmed.startsWith('* ') || 
                trimmed.startsWith('• ') || 
                trimmed.startsWith('+ ')
              );

              let textContent = trimmed;
              if (isHeader && headerMatch) {
                textContent = headerMatch[1];
              } else if (isBullet) {
                textContent = trimmed.replace(/^[\-\*\•\+]\s+/, '');
              }

              const parts = textContent.split(/(\*\*[^*]+\*\*)/g);

              const formattedParts = parts.map((part, partIdx) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                  const boldText = part.slice(2, -2);
                  return (
                    <strong 
                      key={partIdx} 
                      className={`font-bold ${isUser ? 'text-white' : 'text-[var(--foreground)]'}`}
                    >
                      {boldText}
                    </strong>
                  );
                }
                return <span key={partIdx}>{part}</span>;
              });

              if (isHeader) {
                return (
                  <div 
                    key={lIdx} 
                    className={`font-bold text-[14.5px] tracking-tight pt-1.5 pb-0.5 ${isUser ? 'text-white' : 'text-[var(--foreground)]'}`}
                  >
                    {formattedParts}
                  </div>
                );
              }

              if (isBullet) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1 py-0.5">
                    <span className="text-[var(--brand-pink)] text-xs mt-1 shrink-0 font-bold">•</span>
                    <span className="flex-1 text-[13.5px] leading-relaxed">{formattedParts}</span>
                  </div>
                );
              }

              return <p key={lIdx} className="text-[13.5px] leading-relaxed">{formattedParts}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function KloeAnimatedLogo() {
  return (
    <div className="relative h-10 flex items-center justify-center select-none">
      <div className="relative w-24 md:w-28 h-7 md:h-8 flex items-center justify-center">
        <Image
          src="/kloe-logo-large.png"
          alt="Kloe"
          fill
          className="object-contain"
          priority
        />
      </div>
    </div>
  );
}


export default function KloePage() {
  const router = useRouter();
  const { user, isPremium, refreshProfile } = useUser();
  const { setTabBarHidden } = useUiStore();

  useEffect(() => {
    setTabBarHidden(true);
    return () => setTabBarHidden(false);
  }, [setTabBarHidden]);

  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [typingStep, setTypingStep] = useState(0);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>('default');
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showWardrobeDrawer, setShowWardrobeDrawer] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [wardrobeClothes, setWardrobeClothes] = useState<any[]>([]);
  const [wardrobeSearch, setWardrobeSearch] = useState('');
  const [loadingWardrobe, setLoadingWardrobe] = useState(false);
  const [savedPosts, setSavedPosts] = useState<any[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [attachedItems, setAttachedItems] = useState<AttachedItem[]>([]);
  const [attachedPost, setAttachedPost] = useState<AttachedPost | null>(null);
  const [showKloeCamera, setShowKloeCamera] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [savingOutfitKey, setSavingOutfitKey] = useState<string | null>(null);
  const [publishingOutfitKey, setPublishingOutfitKey] = useState<string | null>(null);
  const [savedOutfitKeys, setSavedOutfitKeys] = useState<Set<string>>(new Set());
  const [savedOutfitIdMap, setSavedOutfitIdMap] = useState<Map<string, string>>(new Map());
  const [exportModalOutfit, setExportModalOutfit] = useState<any | null>(null);

  const getOutfitSignature = (outfit: any) => {
    if (!outfit || !outfit.items) return '';
    return outfit.items.map((i: any) => i.id || i).sort().join('_');
  };

  const handleSaveOutfitToCloset = async (outfit: any): Promise<string | null> => {
    if (!outfit || !outfit.items || outfit.items.length === 0) return null;
    const outfitKey = getOutfitSignature(outfit);
    if (savedOutfitKeys.has(outfitKey) && savedOutfitIdMap.has(outfitKey)) {
      return savedOutfitIdMap.get(outfitKey) || null;
    }
    setSavingOutfitKey(outfitKey);
    try {
      const res = await fetch('/api/closy/save-outfit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: outfit.name || 'Look Kloe',
          occasion: outfit.occasion,
          items: outfit.items
        })
      });
      if (res.ok) {
        const data = await res.json();
        const createdId = data.outfit_id || data.outfit?.id;
        setSavedOutfitKeys(prev => new Set(prev).add(outfitKey));
        if (createdId) {
          setSavedOutfitIdMap(prev => new Map(prev).set(outfitKey, createdId));
        }
        return createdId || null;
      } else {
        toast.error('No se pudo guardar el outfit');
        return null;
      }
    } catch (err) {
      console.error('[KloeChat] Error saving outfit:', err);
      toast.error('Error al guardar el look');
      return null;
    } finally {
      setSavingOutfitKey(null);
    }
  };

  const handlePublishOutfit = async (outfit: any) => {
    if (!outfit || !outfit.items || outfit.items.length === 0) return;
    const outfitKey = getOutfitSignature(outfit);
    setPublishingOutfitKey(outfitKey);
    try {
      let outfitId = savedOutfitIdMap.get(outfitKey);
      if (!outfitId) {
        outfitId = (await handleSaveOutfitToCloset(outfit)) || undefined;
      }
      if (outfitId) {
        router.push(`/create-post?outfitId=${outfitId}&fromKloe=true`);
      } else {
        const itemIds = (outfit.items || []).map((i: any) => i.id).join(',');
        router.push(`/create-post?itemIds=${itemIds}&title=${encodeURIComponent(outfit.name || 'Look Kloe')}&fromKloe=true`);
      }
    } catch (err) {
      console.error('[KloeChat] Error publishing outfit:', err);
      toast.error('Error al preparar el look para publicar');
    } finally {
      setPublishingOutfitKey(null);
    }
  };

  const [showProModal, setShowProModal] = useState(false);
  const [quotaInfo, setQuotaInfo] = useState<{
    isPremium: boolean;
    dailyLimit: number;
    usedToday: number;
    remainingDay: number;
    limitReached: boolean;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchQuota = async () => {
    try {
      const res = await fetch('/api/closy/chat');
      if (res.ok) {
        const data = await res.json();
        setQuotaInfo(data);
      }
    } catch (err) {
      console.warn('[Kloe] Error fetching quota status:', err);
    }
  };

  useEffect(() => {
    fetchQuota();
  }, [user?.id]);

  // Handle return from Stripe checkout
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const subscribed = params.get('subscribed');
    const sessionId = params.get('session_id');

    if (subscribed === 'success') {
      if (sessionId) {
        fetch('/api/stripe/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        })
          .then(async (res) => {
            if (res.ok) {
              await refreshProfile();
              fetchQuota();
              toast.success('¡Bienvenido a Klozet Pro! Tu suscripción ya está activa.');
            }
          })
          .catch(() => {
            refreshProfile();
            fetchQuota();
            toast.success('¡Bienvenido a Klozet Pro!');
          })
          .finally(() => {
            window.history.replaceState({}, '', window.location.pathname);
          });
      } else {
        refreshProfile();
        fetchQuota();
        toast.success('¡Bienvenido a Klozet Pro! Tu suscripción ya está activa.');
        window.history.replaceState({}, '', window.location.pathname);
      }
    } else if (subscribed === 'cancelled') {
      toast.info('Suscripción cancelada.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [refreshProfile]);

  const maxDay = quotaInfo?.dailyLimit ?? (isPremium() ? 35 : MAX_TRIAL_MESSAGES);
  const remainingToday = quotaInfo?.remainingDay ?? maxDay;
  const isInputUnlocked = quotaInfo ? quotaInfo.remainingDay > 0 : true;

  const persistConversations = async (updated: Conversation[]) => {
    setConversations(updated);
    if (user?.id) {
      const userKey = getStorageKey(user.id);
      if (userKey) {
        try {
          localStorage.setItem(userKey, JSON.stringify(updated));
        } catch {}
      }

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        await fetch('/api/closy/conversations', {
          method: 'POST',
          headers,
          body: JSON.stringify({ conversations: updated })
        });
      } catch (err) {
        console.warn('[Kloe] Error saving remote conversations:', err);
      }
    }
  };

  // Scroll hide/show for mobile header
  const [showHeader, setShowHeader] = useState(true);
  const lastScrollY = useRef(0);

  const handleMessagesScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;
    if (currentScrollY > lastScrollY.current + 8 && currentScrollY > 30) {
      setShowHeader(false);
    } else if (currentScrollY < lastScrollY.current - 8) {
      setShowHeader(true);
    }
    lastScrollY.current = currentScrollY;
  };
  
  // User Physical Profile ("Dinos cómo eres") Modal
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);

  // Custom Image Upload for AI Vision Styling Advice
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement>(null);

  const setHasKloeAttachments = useUiStore((s) => s.setHasKloeAttachments);
  const attachmentRowRef = useRef<HTMLDivElement>(null);
  const attachmentCardsInnerRef = useRef<HTMLDivElement>(null);
  const [tourFitsFullBesideAttachments, setTourFitsFullBesideAttachments] = useState(false);

  const hasAttachments = attachedItems.length > 0 || Boolean(attachedPost) || Boolean(attachedImage);

  useEffect(() => {
    setHasKloeAttachments(hasAttachments);
    return () => setHasKloeAttachments(false);
  }, [hasAttachments, setHasKloeAttachments]);

  useEffect(() => {
    if (!hasAttachments) return;
    const measure = () => {
      const rowW = attachmentRowRef.current?.clientWidth || 0;
      const cardsW = attachmentCardsInnerRef.current?.scrollWidth || 0;
      if (rowW > 0) {
        setTourFitsFullBesideAttachments(rowW - cardsW - 8 >= 200);
      }
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      if (attachmentRowRef.current) ro.observe(attachmentRowRef.current);
      if (attachmentCardsInnerRef.current) ro.observe(attachmentCardsInnerRef.current);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [hasAttachments, attachedItems.length, attachedPost, attachedImage]);

  const handleChatImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isPremium()) {
      if (chatImageInputRef.current) chatImageInputRef.current.value = '';
      setShowProModal(true);
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('La imagen no puede superar los 10MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
        haptics.selection();
      }
    };
    reader.readAsDataURL(file);
    if (chatImageInputRef.current) chatImageInputRef.current.value = '';
  };

  const handleKloeCameraCapture = (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('La imagen no puede superar los 10MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
        haptics.selection();
      }
    };
    reader.readAsDataURL(file);
  };

  // Cycling thinking messages with realistic AI Stylist reasoning stages
  const thinkingMessages = [
    'Buscando combinaciones en tu armario...',
    'Equilibrando colores, tejidos y proporciones...',
    'Preparando el look ideal para ti...',
    'Ultimando tu recomendación...'
  ];

  useEffect(() => {
    let interval: any;
    if (isTyping) {
      interval = setInterval(() => {
        setTypingStep((prev) => (prev + 1) % thinkingMessages.length);
      }, 1600);
    } else {
      setTypingStep(0);
    }
    return () => clearInterval(interval);
  }, [isTyping]);

  // KloePage already locks html/body scroll natively; avoid double body-scroll-lock mutations on iOS WKWebView

  // Load conversations scoped strictly to current user ID
  useEffect(() => {
    try {
      localStorage.removeItem('kloe_conversations_v1');
      localStorage.removeItem('klosy_conversations_v1');
    } catch {}

    if (!user?.id) {
      setConversations([]);
      setActiveConversationId('default');
      setMessages([INITIAL_MESSAGE]);
      return;
    }

    const userKey = getStorageKey(user.id);
    let hasLoadedLocal = false;

    if (userKey) {
      try {
        const stored = localStorage.getItem(userKey);
        if (stored) {
          const parsed: Conversation[] = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setConversations(parsed);
            setActiveConversationId(parsed[0].id);
            setMessages(parsed[0].messages || [INITIAL_MESSAGE]);
            hasLoadedLocal = true;
          }
        }
      } catch (e) {
        console.warn('[Kloe] Could not load stored conversations:', e);
      }
    }

    if (!hasLoadedLocal) {
      setConversations([]);
      setActiveConversationId('default');
      setMessages([INITIAL_MESSAGE]);
    }

    const fetchRemoteConvs = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch('/api/closy/conversations', { headers });
        if (res.ok) {
          const data = await res.json();
          const remoteConvs: Conversation[] = data.conversations || [];
          if (remoteConvs.length > 0) {
            setConversations(prev => {
              const map = new Map<string, Conversation>();
              remoteConvs.forEach(c => map.set(c.id, c));
              prev.forEach(c => {
                const remote = map.get(c.id);
                if (!remote || (c.updatedAt && c.updatedAt > (remote.updatedAt || 0))) {
                  map.set(c.id, c);
                }
              });
              const merged = Array.from(map.values())
                .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
                .slice(0, MAX_CONVERSATIONS);

              if (userKey) {
                try {
                  localStorage.setItem(userKey, JSON.stringify(merged));
                } catch {}
              }

              const currentActive = merged.find(c => c.id === activeConversationId) || merged[0];
              if (currentActive) {
                setActiveConversationId(currentActive.id);
                setMessages(currentActive.messages || [INITIAL_MESSAGE]);
              }

              return merged;
            });
          } else if (!hasLoadedLocal) {
            setConversations([]);
            setActiveConversationId('default');
            setMessages([INITIAL_MESSAGE]);
          }
        }
      } catch (err) {
        console.warn('[Kloe] Error fetching remote conversations:', err);
      }
    };

    fetchRemoteConvs();
  }, [user?.id]);

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
    }
  };

  useEffect(() => {
    scrollToBottom('auto');
    const timer = setTimeout(() => scrollToBottom('auto'), 150);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages, isTyping]);


  // Fetch user wardrobe for drawer (hydrate from localStorage cache first for offline support)
  const fetchWardrobe = async () => {
    if (!user?.id) return;
    let hydrated = false;
    try {
      const raw = localStorage.getItem(`klozet_wardrobe_items_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setWardrobeClothes(parsed);
          hydrated = true;
        }
      }
    } catch {}
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadingWardrobe(false);
      return;
    }
    if (!hydrated) setLoadingWardrobe(true);
    try {
      const { data, error } = await supabase
        .from('clothing_items')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (!error && data) {
        setWardrobeClothes(data);
      }
    } catch (err) {
      console.error('[Kloe] Error fetching wardrobe:', err);
    } finally {
      setLoadingWardrobe(false);
    }
  };

  // Fetch user's saved items for drawer (hydrate from profile cache first for offline support)
  const fetchSavedPosts = async () => {
    if (!user?.id) return;
    let hydrated = false;
    try {
      const raw = localStorage.getItem('klozet_profile_cache');
      if (raw) {
        const parsed = JSON.parse(raw);
        const cachedSaved = parsed?.state?.savedPosts;
        if (Array.isArray(cachedSaved) && cachedSaved.length > 0) {
          setSavedPosts(cachedSaved);
          hydrated = true;
        }
      }
    } catch {}
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadingSaved(false);
      return;
    }
    if (!hydrated) setLoadingSaved(true);
    try {
      const { data, error } = await supabase
        .from('saves')
        .select(`
          id,
          post_id,
          posts (
            id,
            caption,
            image_url,
            style_ids,
            outfit_id,
            created_at
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        const mapped = data
          .map((s: any) => s.posts)
          .filter(Boolean);
        setSavedPosts(mapped);
      }
    } catch (err) {
      console.error('[Kloe] Error fetching saved posts:', err);
    } finally {
      setLoadingSaved(false);
    }
  };

  const openWardrobe = () => {
    haptics.selection();
    if (!isPremium()) {
      setShowProModal(true);
      return;
    }
    setShowWardrobeDrawer(true);
    fetchWardrobe();
  };

  const openSaved = () => {
    haptics.selection();
    if (!isPremium()) {
      setShowProModal(true);
      return;
    }
    setShowSavedDrawer(true);
    fetchSavedPosts();
  };

  // Toggle garment selection to attach multiple items to input
  const handleToggleWardrobeItem = (item: any) => {
    haptics.selection();
    setAttachedItems(prev => {
      const exists = prev.some(i => i.id === item.id);
      if (exists) {
        return prev.filter(i => i.id !== item.id);
      } else {
        const newItem = {
          id: item.id,
          name: item.name || 'Prenda',
          category: item.category,
          color: item.color,
          brand: item.brand,
          fabric: item.fabric,
          imageUrl: item.image_url || item.original_image || item.imageUrl,
          image_url: item.image_url || item.original_image || item.imageUrl
        };
        return [...prev, newItem];
      }
    });
  };

  // Select saved post instantaneously (0ms) and enrich outfit items in background when online
  const selectedPostIdRef = useRef<string | null>(null);
  const handleSelectSavedPost = async (post: any) => {
    haptics.selection();
    if (attachedPost?.id === post.id) {
      selectedPostIdRef.current = null;
      setAttachedPost(null);
      setShowSavedDrawer(false);
      return;
    }

    selectedPostIdRef.current = post.id;
    setAttachedPost({
      id: post.id,
      caption: post.caption || 'Look Guardado',
      image_url: post.image_url,
      imageUrl: post.image_url,
      style_ids: post.style_ids,
      outfit_id: post.outfit_id,
      items: []
    });
    setShowSavedDrawer(false);
    setTimeout(() => inputRef.current?.focus(), 150);

    if (post.outfit_id && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const { data: oi } = await supabase
          .from('outfit_items')
          .select('clothing_item_id')
          .eq('outfit_id', post.outfit_id);
        if (selectedPostIdRef.current !== post.id) return;
        if (oi && oi.length > 0) {
          const itemIds = oi.map((x: any) => x.clothing_item_id).filter(Boolean);
          if (itemIds.length > 0) {
            const { data: clothes } = await supabase
              .from('clothing_items')
              .select('id, name, category, color, brand, fabric, image_url')
              .in('id', itemIds);
            if (clothes && selectedPostIdRef.current === post.id) {
              setAttachedPost((prev: any) =>
                prev && prev.id === post.id ? { ...prev, items: clothes } : prev
              );
            }
          }
        }
      } catch (e) {
        console.warn('[Kloe] Error fetching outfit items for saved post:', e);
      }
    }
  };

  // Create a new conversation
  const handleNewConversation = () => {
    haptics.selection();
    const newId = `conv_${Date.now()}`;
    const newConv: Conversation = {
      id: newId,
      title: 'Nueva conversación',
      updatedAt: Date.now(),
      messages: [INITIAL_MESSAGE]
    };

    const updated = [newConv, ...conversations.filter(c => c.id !== 'default')].slice(0, MAX_CONVERSATIONS);
    persistConversations(updated);
    setActiveConversationId(newId);
    setMessages([INITIAL_MESSAGE]);
    setShowHistoryDrawer(false);
  };

  // Switch active conversation
  const handleSelectConversation = (conv: Conversation) => {
    haptics.selection();
    setActiveConversationId(conv.id);
    setMessages(conv.messages || [INITIAL_MESSAGE]);
    setShowHistoryDrawer(false);
  };

  // Delete conversation
  const handleDeleteConversation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    haptics.tap();
    const filtered = conversations.filter(c => c.id !== id);
    persistConversations(filtered);
    if (activeConversationId === id) {
      if (filtered.length > 0) {
        setActiveConversationId(filtered[0].id);
        setMessages(filtered[0].messages);
      } else {
        setActiveConversationId('default');
        setMessages([INITIAL_MESSAGE]);
      }
    }
  };

  // Send message handler
  const handleSend = async (customMessage?: string) => {
    if (quotaInfo && quotaInfo.remainingDay <= 0) {
      if (!isPremium()) {
        setShowProModal(true);
        toast.info('Has completado tus 2 consultas gratuitas de hoy');
      } else {
        toast.info('Has alcanzado tus 35 consultas diarias. Se recarga a las 00:00.');
      }
      return;
    }

    if (!isPremium() && (attachedItems.length > 0 || Boolean(attachedPost) || Boolean(attachedImage))) {
      setAttachedItems([]);
      setAttachedPost(null);
      setAttachedImage(null);
      setShowProModal(true);
      return;
    }

    const text = (customMessage || inputMessage).trim();
    if (!text && attachedItems.length === 0 && !attachedPost && !attachedImage) return;
    if (isTyping) return;

    const currentAttachedItems = [...attachedItems];
    const currentAttachedPost = attachedPost;
    const currentAttachedImage = attachedImage;

    let defaultPrompt = '';
    if (!text) {
      if (currentAttachedImage) {
        defaultPrompt = `¿Qué opinas de esta prenda o look que he fotografiado y cómo puedo combinarla con mi ropa?`;
      } else if (currentAttachedItems.length > 0 && currentAttachedPost) {
        defaultPrompt = `¿Cómo puedo recrear o adaptar este look guardado usando ${currentAttachedItems.map(i => i.name).join(', ')}?`;
      } else if (currentAttachedItems.length === 1) {
        defaultPrompt = `¿Cómo puedo combinar mi ${currentAttachedItems[0].name}?`;
      } else if (currentAttachedItems.length > 1) {
        defaultPrompt = `¿Cómo puedo combinar estas ${currentAttachedItems.length} prendas (${currentAttachedItems.map(i => i.name).join(', ')}) juntas en un outfit?`;
      } else if (currentAttachedPost) {
        defaultPrompt = `¿Qué lleva la persona en este outfit y cómo puedo recrearlo con mi armario?`;
      }
    }

    const messageToSend = text || defaultPrompt;

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: messageToSend,
      attached_items: currentAttachedItems.length > 0 ? currentAttachedItems : undefined,
      attached_item: currentAttachedItems.length === 1 ? currentAttachedItems[0] : undefined,
      attached_post: currentAttachedPost || undefined,
      attached_custom_image: currentAttachedImage || undefined,
      timestamp: new Date()
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.error('Sin conexión. Conéctate para hablar con Kloe.');
      return;
    }

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInputMessage('');
    setAttachedItems([]);
    setAttachedPost(null);
    setAttachedImage(null);
    setIsTyping(true);

    try {
      const historyPayload = updatedMessages
        .filter(m => m.id !== 'welcome')
        .map(m => ({ role: m.role, content: m.content }));

      let weatherPayload: { city?: string; days?: Record<string, any> } | undefined;
      try {
        const rawWeather = localStorage.getItem('klozet_calendar_weather');
        if (rawWeather) {
          const parsed = JSON.parse(rawWeather);
          if (parsed?.days && Object.keys(parsed.days).length > 0) {
            weatherPayload = { city: parsed.city, days: parsed.days };
          }
        }
        if (!weatherPayload) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 1600);
          const wRes = await fetch('/api/weather?auto=1', { signal: ctrl.signal }).catch(() => null);
          clearTimeout(timer);
          if (wRes && wRes.ok) {
            const wJson = await wRes.json();
            if (wJson?.days && Object.keys(wJson.days).length > 0) {
              weatherPayload = { city: wJson.city, days: wJson.days };
              localStorage.setItem('klozet_calendar_weather', JSON.stringify({ ...wJson, savedAt: Date.now() }));
            }
          }
        }
      } catch {
        // Non-blocking fallback
      }

      const chatCtrl = new AbortController();
      const chatTimer = setTimeout(() => chatCtrl.abort(), 35_000);
      let res: Response;
      try {
        res = await fetch('/api/closy/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: chatCtrl.signal,
          body: JSON.stringify({
            message: messageToSend,
            history: historyPayload,
            attached_items: currentAttachedItems.length > 0 ? currentAttachedItems : undefined,
            attached_post: currentAttachedPost || undefined,
            attached_custom_image: currentAttachedImage || undefined,
            weather: weatherPayload,
          })
        });
      } finally {
        clearTimeout(chatTimer);
      }

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 403 && data?.requiresPremium) {
          setMessages(prev => prev.filter(m => m.id !== userMsg.id));
          setShowProModal(true);
          return;
        }
        if (data.isModerationViolation) {
          toast.error(data.error || 'Esta imagen no se ha podido subir por infringir las normas comunitarias de la aplicación.');
          setMessages(prev => prev.filter(m => m.id !== userMsg.id));
          return;
        }
        if (res.status === 429) {
          const hitPremium = Boolean(data.isPremium ?? isPremium());
          setQuotaInfo({
            isPremium: hitPremium,
            dailyLimit: data.dailyLimit ?? (hitPremium ? 35 : MAX_TRIAL_MESSAGES),
            usedToday: data.usedToday ?? (hitPremium ? 35 : MAX_TRIAL_MESSAGES),
            remainingDay: 0,
            limitReached: true
          });

          const limitMsg = data.message || (hitPremium
            ? 'Has alcanzado tus 35 consultas diarias con Kloe. Tu límite se restablecerá hoy a las 00:00 (hora peninsular).'
            : 'Has completado tus 2 consultas gratuitas de hoy. Tu límite se restablecerá hoy a las 00:00 (hora peninsular) o desbloquea Kloe Pro para 35 consultas diarias.');

          const botMsg: ChatMessage = {
            id: `kloe_${Date.now()}`,
            role: 'assistant',
            content: limitMsg,
            timestamp: new Date()
          };
          setMessages(prev => [...prev, botMsg]);
          if (!hitPremium) {
            setShowProModal(true);
          }
          toast.info('Límite de consultas diarias alcanzado');
          return;
        }
        throw new Error(data.error || 'Error en la respuesta');
      }

      if (typeof data.remainingDay === 'number') {
        const hitPremium = Boolean(data.isPremium ?? isPremium());
        setQuotaInfo({
          isPremium: hitPremium,
          dailyLimit: data.dailyLimit ?? (hitPremium ? 35 : MAX_TRIAL_MESSAGES),
          usedToday: data.usedToday ?? 1,
          remainingDay: data.remainingDay,
          limitReached: data.remainingDay <= 0
        });
        if (data.remainingDay <= 0 && !hitPremium) {
          setShowProModal(true);
        }
      }

      const botMsg: ChatMessage = {
        id: `kloe_${Date.now()}`,
        role: 'assistant',
        content: data.message || 'Aquí tienes mi recomendación de look.',
        recommended_outfit: data.recommended_outfit || null,
        trip_plan: data.trip_plan || null,
        highlighted_items: data.highlighted_items || [],
        follow_up_suggestions: data.follow_up_suggestions || [],
        timestamp: new Date()
      };

      const finalMessages = [...updatedMessages, botMsg];
      setMessages(finalMessages);

      let title = text.slice(0, 30);
      if (text.length > 30) title += '...';

      let currentConvs = [...conversations];
      const activeIdx = currentConvs.findIndex(c => c.id === activeConversationId);

      if (activeIdx >= 0) {
        currentConvs[activeIdx] = {
          ...currentConvs[activeIdx],
          title: currentConvs[activeIdx].title === 'Nueva conversación' ? title : currentConvs[activeIdx].title,
          updatedAt: Date.now(),
          messages: finalMessages
        };
      } else {
        const newConv: Conversation = {
          id: activeConversationId === 'default' ? `conv_${Date.now()}` : activeConversationId,
          title,
          updatedAt: Date.now(),
          messages: finalMessages
        };
        currentConvs = [newConv, ...currentConvs].slice(0, MAX_CONVERSATIONS);
        setActiveConversationId(newConv.id);
      }

      persistConversations(currentConvs);

      try {
        useTourStore.getState().markStepComplete('talk_to_kloe', '¡Has completado tu primera consulta de estilo con Kloe!', true);
      } catch (tourErr) {
        console.warn('[Kloe] Error updating tour step:', tourErr);
      }

    } catch (err: any) {
      console.error('[Kloe] Chat error:', err);
      // Roll back the unsent user message and restore draft input/attachments
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setInputMessage((prev) => (prev ? prev : (userMsg.content || '')));
      if (currentAttachedItems.length > 0) setAttachedItems(currentAttachedItems);
      if (currentAttachedPost) setAttachedPost(currentAttachedPost);
      if (currentAttachedImage) setAttachedImage(currentAttachedImage);
      toast.error('No se pudo conectar con Kloe. Revisa tu conexión.');
    } finally {
      setIsTyping(false);
    }
  };

  const filteredWardrobe = wardrobeClothes.filter(c => {
    if (!wardrobeSearch) return true;
    const q = wardrobeSearch.toLowerCase();
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q) ||
      (c.color || '').toLowerCase().includes(q)
    );
  });

  // Lock document scroll while Kloe is mounted so iOS WKWebView NEVER drifts/slides when keyboard opens
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlScrollBehavior = html.style.scrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyInset = body.style.inset;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    html.style.scrollBehavior = 'auto';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.inset = '0';
    body.style.width = '100%';
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });

    const resetWindowScroll = () => {
      if (window.scrollY !== 0 || html.scrollTop !== 0 || body.scrollTop !== 0) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        html.scrollTop = 0;
        body.scrollTop = 0;
      }
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
    };
    const vv = window.visualViewport;
    vv?.addEventListener('resize', resetWindowScroll);
    vv?.addEventListener('scroll', resetWindowScroll);
    window.addEventListener('scroll', resetWindowScroll, { passive: true });
    return () => {
      vv?.removeEventListener('resize', resetWindowScroll);
      vv?.removeEventListener('scroll', resetWindowScroll);
      window.removeEventListener('scroll', resetWindowScroll);
      html.style.overflow = prevHtmlOverflow;
      html.style.scrollBehavior = prevHtmlScrollBehavior;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.inset = prevBodyInset;
      body.style.width = prevBodyWidth;
    };
  }, []);

  const [addingTripMsgId, setAddingTripMsgId] = useState<string | null>(null);

  const handleAddTripPlanToCalendar = async (
    msgId: string,
    tripPlan: NonNullable<ChatMessage['trip_plan']>
  ) => {
    if (!user?.id || addingTripMsgId) return;
    if (!isPremium()) {
      setShowProModal(true);
      return;
    }

    setAddingTripMsgId(msgId);
    try {
      haptics.tap();
      let resolvedDest = tripPlan.destination;
      let lat: number | undefined;
      let lon: number | undefined;

      try {
        const geoRes = await fetch(`/api/weather?city=${encodeURIComponent(tripPlan.destination)}`);
        if (geoRes.ok) {
          const geo = await geoRes.json();
          if (geo?.city) resolvedDest = geo.city;
          if (typeof geo?.lat === 'number') lat = geo.lat;
          if (typeof geo?.lon === 'number') lon = geo.lon;
        }
      } catch {}

      const existingTrips = await loadUserTrips(user.id);
      const newTrip: UserTrip = {
        id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        destination: resolvedDest,
        lat,
        lon,
        startDate: tripPlan.startDate,
        endDate: tripPlan.endDate,
        createdAt: new Date().toISOString(),
      };
      await saveUserTrips(user.id, [...existingTrips, newTrip]);

      for (const day of tripPlan.days) {
        let outfitIdToAssign = day.existingOutfitId || null;

        if (!outfitIdToAssign && Array.isArray(day.items) && day.items.length > 0) {
          const firstImg = day.items[0]?.image_url || day.items[0]?.imageUrl || null;
          const { data: createdOutfit } = await (supabase as any)
            .from('outfits')
            .insert({
              user_id: user.id,
              name: day.outfitName || `Look ${resolvedDest}`,
              occasion: 'travel',
              season: 'all-season',
              image_url: firstImg,
              is_public: false,
            })
            .select('id')
            .single();

          if (createdOutfit?.id) {
            outfitIdToAssign = createdOutfit.id;
            const payloadItems = day.items.map((it: any, idx: number) => ({
              outfit_id: createdOutfit.id,
              clothing_item_id: it.id,
              position_x: 50,
              position_y: 25 + idx * 18,
              scale: 1,
              rotation: 0,
              layer_order: idx + 1,
            }));
            await (supabase as any).from('outfit_items').insert(payloadItems);
          }
        }

        if (outfitIdToAssign) {
          await (supabase as any).from('calendar_outfits').insert({
            user_id: user.id,
            outfit_id: outfitIdToAssign,
            date: day.date,
          });
        }
      }

      setMessages((prev) => {
        const nextMsgs = prev.map((m) =>
          m.id === msgId ? { ...m, tripAddedToCalendar: true } : m
        );
        const updatedConvs = conversations.map((c) =>
          c.id === activeConversationId
            ? { ...c, messages: nextMsgs, updatedAt: Date.now() }
            : c
        );
        persistConversations(updatedConvs);
        return nextMsgs;
      });
      window.dispatchEvent(new CustomEvent('klozet:streak_updated', { detail: { addedToday: false } }));
      haptics.success();
    } catch (err: any) {
      console.error('[Kloe] Add trip plan error:', err);
      toast.error('No se pudo añadir el viaje al calendario.');
    } finally {
      setAddingTripMsgId(null);
    }
  };

  return (
    <div
      className="fixed top-0 left-0 right-0 md:left-[72px] overflow-hidden bg-[var(--background)] flex flex-col"
      style={{ bottom: 'var(--kb-height, 0px)' }}
    >
      
      {/* DESKTOP HEADER — 3 Floating Apple Glass Pills */}
      <header className="hidden md:flex absolute top-0 left-0 right-0 z-30 px-6 py-3 items-center justify-between pointer-events-none">
        {/* Left Pill: Back */}
        <button
          onClick={() => router.push('/closet')}
          className="pointer-events-auto w-12 h-12 rounded-full apple-glass-bar flex items-center justify-center text-[var(--foreground)] hover:text-[var(--brand-pink)] active:scale-95 transition-all cursor-pointer"
          title="Volver a Armario"
          aria-label="Volver a Armario"
        >
          <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
        </button>

        {/* Center Pill: Kloe Logo */}
        <div className="absolute left-1/2 -translate-x-1/2 h-12 px-6 rounded-full apple-glass-bar flex items-center justify-center pointer-events-none">
          <KloeAnimatedLogo />
        </div>

        {/* Right Pill: History + Physical Profile */}
        <div className="pointer-events-auto h-12 px-1.5 rounded-full apple-glass-bar flex items-center gap-1">
          <button
            onClick={() => {
              haptics.selection();
              setShowHistoryDrawer(true);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--foreground)] hover:text-[var(--brand-pink)] active:scale-95 transition-all relative cursor-pointer"
            title="Conversaciones guardadas"
            aria-label="Historial de conversaciones"
          >
            <History className="w-[22px] h-[22px] stroke-[2]" />
            {conversations.length > 1 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--brand-pink)]" />
            )}
          </button>

          <button
            onClick={() => {
              haptics.selection();
              setShowCalibrationModal(true);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--foreground)] hover:text-[var(--brand-pink)] active:scale-95 transition-all cursor-pointer"
            title="Dinos cómo eres (Perfil físico)"
            aria-label="Dinos cómo eres"
          >
            <NavProfileIcon active={false} className="w-[25px] h-[25px]" />
          </button>
        </div>
      </header>

      {/* MOBILE HEADER — 3 Floating Apple Glass Pills */}
      <header className="absolute top-0 left-0 right-0 z-30 px-4 pb-2 pt-[max(env(safe-area-inset-top,0px),10px)] flex items-center justify-between md:hidden pointer-events-none">
        {/* Left Pill: Back */}
        <button
          onClick={() => router.push('/closet')}
          className="pointer-events-auto w-11 h-11 rounded-full apple-glass-bar flex items-center justify-center text-[var(--foreground)] hover:text-[var(--brand-pink)] active:scale-95 transition-all cursor-pointer"
          aria-label="Volver a Armario"
          title="Volver a Armario"
        >
          <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
        </button>

        {/* Center Pill: Kloe Logo */}
        <div className="absolute left-1/2 -translate-x-1/2 h-11 px-5 rounded-full apple-glass-bar flex items-center justify-center pointer-events-none">
          <KloeAnimatedLogo />
        </div>

        {/* Right Pill: History + Physical Profile */}
        <div className="pointer-events-auto h-11 px-1.5 rounded-full apple-glass-bar flex items-center gap-0.5">
          <button
            onClick={() => {
              haptics.selection();
              setShowHistoryDrawer(true);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--foreground)] hover:text-[var(--brand-pink)] active:scale-95 transition-all relative cursor-pointer"
            title="Historial"
            aria-label="Historial de conversaciones"
          >
            <History className="w-[22px] h-[22px] stroke-[2]" />
            {conversations.length > 1 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--brand-pink)]" />
            )}
          </button>

          <button
            onClick={() => {
              haptics.selection();
              setShowCalibrationModal(true);
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--foreground)] hover:text-[var(--brand-pink)] active:scale-95 transition-all cursor-pointer"
            title="Dinos cómo eres"
            aria-label="Dinos cómo eres"
          >
            <NavProfileIcon active={false} className="w-[24px] h-[24px]" />
          </button>
        </div>
      </header>

      {/* Messages Container */}
      <div 
        ref={messagesContainerRef}
        onScroll={handleMessagesScroll}
        className="flex-1 min-h-0 overflow-y-auto px-4 md:px-6 pt-[calc(4.5rem+env(safe-area-inset-top,0px))] md:pt-20 pb-6 space-y-6 no-scrollbar w-full max-w-5xl mx-auto"
      >
        {messages.map((msg, msgIndex) => {
          const isLatestAssistant =
            msg.role === 'assistant' &&
            !messages.slice(msgIndex + 1).some((m) => m.role === 'assistant');
          const showActiveMascotHere = isLatestAssistant && !isTyping;

          return (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 15, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              showActiveMascotHere ? (
                <div className="mt-1 shrink-0">
                  <KloeMascot
                    mood={msg.recommended_outfit ? 'excited' : 'happy'}
                    size="sm"
                    interactive
                  />
                </div>
              ) : (
                <div className="mt-1 w-8 shrink-0" aria-hidden="true" />
              )
            )}

            <div className={`max-w-[85%] sm:max-w-[78%] flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              
              {/* Attached Item/Post/Custom Image Preview inside User Message */}
              {msg.role === 'user' && ((msg.attached_items && msg.attached_items.length > 0) || msg.attached_item || msg.attached_post || msg.attached_custom_image) && (
                <div className="mb-2.5 flex flex-wrap gap-2 max-w-full justify-end">
                  {msg.attached_custom_image && (
                    <div className="flex items-center gap-2 bg-black/30 backdrop-blur-md rounded-2xl p-2 border border-white/20 max-w-xs shadow-xs">
                      <div className="relative w-12 h-12 rounded-xl bg-white/10 overflow-hidden shrink-0 border border-white/15">
                        <img
                          src={msg.attached_custom_image}
                          alt="Foto adjunta"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex flex-col text-left pr-1">
                        <span className="text-[9px] font-bold text-white/80 uppercase tracking-wider">
                          Foto para Asesoría
                        </span>
                        <p className="text-xs font-bold text-white truncate max-w-[130px]">
                          Foto adjunta
                        </p>
                      </div>
                    </div>
                  )}

                  {msg.attached_post && (
                    <div className="flex items-center gap-2 bg-black/30 backdrop-blur-md rounded-2xl p-2 border border-white/20 max-w-xs shadow-xs">
                      <div className="relative w-10 h-10 rounded-xl bg-white/10 overflow-hidden shrink-0 border border-white/15">
                        {msg.attached_post.imageUrl || msg.attached_post.image_url ? (
                          <img
                            src={resolveImageUrl(msg.attached_post.imageUrl || msg.attached_post.image_url)}
                            alt={msg.attached_post.caption || 'Look guardado'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white">
                            <Bookmark className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex flex-col text-left pr-1">
                        <span className="text-[9px] font-bold text-white/80 uppercase tracking-wider">
                          Look Guardado
                        </span>
                        <p className="text-xs font-bold text-white truncate max-w-[150px]">
                          {msg.attached_post.caption || 'Look de referencia'}
                        </p>
                      </div>
                    </div>
                  )}

                  {(msg.attached_items || (msg.attached_item ? [msg.attached_item] : [])).map((it: any, itIdx: number) => (
                    <div
                      key={it.id || itIdx}
                      onClick={() => setSelectedProduct(it)}
                      className="flex items-center gap-2 bg-black/30 hover:bg-black/40 backdrop-blur-md rounded-2xl p-2 border border-white/20 transition-all cursor-pointer group max-w-xs shadow-xs"
                    >
                      <div className="relative w-10 h-10 rounded-xl bg-white/10 overflow-hidden shrink-0 flex items-center justify-center p-0.5 border border-white/15">
                        <GarmentThumbnail
                          item={it}
                          showLabel={false}
                          className="w-full h-full rounded-lg"
                          imgClassName="w-full h-full object-contain group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <div className="min-w-0 flex flex-col text-left pr-1">
                        <span className="text-[9px] font-bold text-white/80 uppercase tracking-wider">
                          Prenda
                        </span>
                        <p className="text-xs font-bold text-white truncate max-w-[130px]">
                          {it.name}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Message Bubble */}
              <div
                className={`p-4 rounded-3xl ${
                  msg.role === 'user'
                    ? 'bg-[var(--brand-pink)] text-white rounded-tr-sm shadow-md shadow-[var(--brand-pink)]/20'
                    : 'bg-[var(--card-bg)] text-[var(--foreground)] border border-[var(--border-color)] rounded-tl-sm shadow-xs'
                }`}
              >
                <FormattedMessageText content={msg.content} isUser={msg.role === 'user'} />
              </div>

              {/* Recommended Outfit Card */}
              {msg.recommended_outfit && msg.recommended_outfit.items && msg.recommended_outfit.items.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 }}
                  className="w-full mt-3.5 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl p-4 shadow-sm space-y-3.5"
                >
                  {/* Outfit Info Header */}
                  <div className="border-b border-[var(--border-color)]/60 pb-2.5">
                    <h4 className="text-sm font-bold text-[var(--foreground)]">
                      {msg.recommended_outfit.name || 'Outfit Recomendado'}
                    </h4>
                  </div>

                  {/* Garments Preview Grid */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {msg.recommended_outfit.items.map((item: any) => (
                      <div
                        key={item.id}
                        onClick={() => setSelectedProduct(item)}
                        className="group relative bg-[var(--background-secondary)] rounded-2xl overflow-hidden border border-[var(--border-color)] hover:border-[var(--brand-pink)] cursor-pointer transition-all flex flex-col items-center justify-center p-1 shadow-xs"
                      >
                        <GarmentThumbnail
                          item={item}
                          showLabel={true}
                          className="w-full rounded-xl"
                          imgClassName="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Direct Action Buttons (Lienzo, Publicar look, Generar sticker) */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1.5">
                    {/* 1. Editar en el Lienzo (Negro / Blanco) */}
                    <Link
                      href={`/create?itemIds=${(msg.recommended_outfit.items || []).map((i: any) => i.id).join(',')}&name=${encodeURIComponent(msg.recommended_outfit.name || 'Look Kloe')}&occasion=${encodeURIComponent(msg.recommended_outfit.occasion || '')}&fromKloe=true`}
                      className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-bold transition-all hover:opacity-90 active:scale-[0.97] cursor-pointer shadow-sm"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span className="truncate">Lienzo</span>
                    </Link>

                    {/* 2. Publicar en el Feed */}
                    <button
                      onClick={() => handlePublishOutfit(msg.recommended_outfit)}
                      disabled={publishingOutfitKey === getOutfitSignature(msg.recommended_outfit)}
                      className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[var(--card-bg)] hover:bg-[var(--background-secondary)] text-[var(--foreground)] text-xs font-bold border border-[var(--border-color)] transition-all hover:scale-[1.02] active:scale-[0.97] cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                      {publishingOutfitKey === getOutfitSignature(msg.recommended_outfit) ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span className="truncate">Preparando...</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 text-[var(--foreground)]" />
                          <span className="truncate">Publicar look</span>
                        </>
                      )}
                    </button>

                    {/* 3. Exportar a Instagram Story (Generar sticker) */}
                    <button
                      onClick={() => setExportModalOutfit(msg.recommended_outfit)}
                      className="col-span-2 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[var(--brand-pink)]/10 hover:bg-[var(--brand-pink)]/20 text-[var(--brand-pink)] text-xs font-bold border border-[var(--brand-pink)]/30 transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span className="truncate">Generar sticker</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Trip Plan Card with "Añadir al calendario" */}
              {msg.trip_plan && msg.trip_plan.days && msg.trip_plan.days.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 }}
                  className="w-full mt-3.5 bg-[var(--card-bg)] border border-sky-500/30 rounded-2xl p-4 shadow-sm space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-color)]/60 pb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                        <Plane className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-[var(--foreground)] truncate">
                          Viaje a {msg.trip_plan.destination}
                        </h4>
                        <p className="text-[11px] text-[var(--foreground-secondary)]">
                          {msg.trip_plan.days.length} {msg.trip_plan.days.length === 1 ? 'día' : 'días'}
                          {msg.trip_plan.reusePieces ? ' · Maleta ligera' : ' · Prendas distintas'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {msg.trip_plan.days.map((day, dIdx) => (
                      <div
                        key={`${msg.id}-day-${day.date}-${dIdx}`}
                        className="rounded-xl bg-[var(--background-secondary)]/70 border border-[var(--border-color)]/70 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--foreground)] truncate">
                            {day.outfitName}
                          </span>
                          <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 shrink-0 tabular-nums">
                            {new Date(`${day.date}T12:00:00`).toLocaleDateString('es-ES', {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                        </div>
                        {day.items && day.items.length > 0 && (
                          <div className="grid grid-cols-4 gap-1.5">
                            {day.items.slice(0, 4).map((item: any) => (
                              <div
                                key={`${day.date}-${item.id}`}
                                onClick={() => setSelectedProduct(item)}
                                className="bg-[var(--card-bg)] rounded-xl overflow-hidden border border-[var(--border-color)] p-1 cursor-pointer"
                              >
                                <GarmentThumbnail
                                  item={item}
                                  showLabel={false}
                                  className="w-full rounded-lg"
                                  imgClassName="w-full h-full object-contain"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-1 flex items-center gap-2">
                    {msg.tripAddedToCalendar ? (
                      <Link
                        href="/closet?tab=calendar"
                        className="w-full py-2.5 px-4 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                        <span>Añadido · Ver en calendario</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={addingTripMsgId === msg.id}
                        onClick={() => handleAddTripPlanToCalendar(msg.id, msg.trip_plan!)}
                        className="w-full py-2.5 px-4 rounded-full bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98] disabled:opacity-60"
                      >
                        {addingTripMsgId === msg.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Añadiendo al calendario...</span>
                          </>
                        ) : (
                          <>
                            <CalendarDays className="w-3.5 h-3.5" />
                            <span>Añadir al calendario</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </motion.div>
              )}

              {/* Highlighted Garments Row */}
              {msg.highlighted_items && msg.highlighted_items.length > 0 && !msg.recommended_outfit && (
                <div className="flex items-center gap-2 overflow-x-auto py-2.5 max-w-full no-scrollbar">
                  {msg.highlighted_items.map((item: any) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedProduct(item)}
                      className="group relative w-16 h-16 shrink-0 bg-[var(--background-secondary)] rounded-2xl overflow-hidden border border-[var(--border-color)] hover:border-[var(--brand-pink)] cursor-pointer transition-all flex items-center justify-center shadow-xs"
                      title={item.name}
                    >
                      <GarmentThumbnail
                        item={item}
                        showLabel={false}
                        className="w-full h-full rounded-2xl"
                        imgClassName="w-full h-full object-contain p-1.5 group-hover:scale-105 transition-transform"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Follow-up Quick Suggestions */}
              {msg.follow_up_suggestions && msg.follow_up_suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {msg.follow_up_suggestions.map((sug, sIdx) => (
                    <button
                      key={sIdx}
                      onClick={() => handleSend(sug)}
                      className="text-xs px-3 py-1.5 rounded-full bg-[var(--background-secondary)] hover:bg-[var(--brand-pink)]/15 text-[var(--foreground-secondary)] hover:text-[var(--brand-pink)] border border-[var(--border-color)] transition-all cursor-pointer text-left"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}

            </div>
          </motion.div>
          );
        })}

        {/* Animated Thinking & Typing Indicator */}
        <AnimatePresence>
          {isTyping && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.92, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
              transition={{ type: 'spring', damping: 22, stiffness: 340 }}
              className="flex gap-3 items-center justify-start"
            >
              <div className="shrink-0">
                <KloeMascot mood="thinking" size="sm" interactive />
              </div>

              <div className="bg-[var(--card-bg)] border border-[var(--border-color)] px-4 py-3 rounded-2xl rounded-tl-xs shadow-xs flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      key={dot}
                      animate={{ y: [0, -6, 0], opacity: [0.4, 1, 0.4] }}
                      transition={{
                        duration: 0.9,
                        repeat: Infinity,
                        delay: dot * 0.18,
                        ease: 'easeInOut'
                      }}
                      className="w-2 h-2 rounded-full bg-[var(--brand-pink)]"
                    />
                  ))}
                </div>

                <div className="overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={typingStep}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
                      transition={{ duration: 0.18 }}
                      className="block text-xs text-[var(--foreground-secondary)] font-medium"
                    >
                      {thinkingMessages[typingStep]}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Input Bar - Flush to bottom & keyboard (TabBar hidden on Kloe) */}
      <div
        className="shrink-0 w-full px-3 sm:px-4 md:px-6 pt-2 md:pb-5 z-30 flex flex-col items-center bg-[var(--background)]/95 backdrop-blur-xl border-t border-[var(--border-color)]/30"
        style={{ paddingBottom: 'max(var(--kb-safe-bottom, env(safe-area-inset-bottom, 0px)), 8px)' }}
      >
        
        {/* Floating Attachment Cards Strip */}
        <AnimatePresence>
          {(attachedItems.length > 0 || attachedPost || attachedImage) && (
            <motion.div
              ref={attachmentRowRef}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              className="mb-2.5 w-full max-w-sm md:max-w-2xl pointer-events-auto flex items-center gap-2"
            >
              <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
                <div ref={attachmentCardsInnerRef} className="w-max flex items-center gap-2 py-1 px-1">
                {/* Attached Custom Image Card */}
                {attachedImage && (
                  <div className="flex items-center gap-2.5 bg-[var(--card-bg)]/95 dark:bg-[#18181f]/95 backdrop-blur-2xl border border-[var(--brand-pink)]/50 rounded-2xl p-2 shadow-lg shrink-0 max-w-[240px]">
                    <div className="relative w-10 h-10 rounded-xl bg-[var(--background-secondary)] overflow-hidden shrink-0 border border-[var(--border-color)]">
                      <img
                        src={attachedImage}
                        alt="Foto adjunta"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col">
                      <span className="text-[9px] font-bold text-[var(--brand-pink)] uppercase tracking-wider">
                        Tu Foto
                      </span>
                      <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                        Foto para analizar
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setAttachedImage(null);
                      }}
                      className="p-1 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground-tertiary)] hover:text-red-500 transition-colors cursor-pointer"
                      title="Quitar foto"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Attached Saved Post Card */}
                {attachedPost && (
                  <div className="flex items-center gap-2.5 bg-[var(--card-bg)]/95 dark:bg-[#18181f]/95 backdrop-blur-2xl border border-[var(--brand-pink)]/50 rounded-2xl p-2 shadow-lg shrink-0 max-w-[240px]">
                    <div className="relative w-10 h-10 rounded-xl bg-[var(--background-secondary)] overflow-hidden shrink-0 border border-[var(--border-color)]">
                      {attachedPost.imageUrl || attachedPost.image_url ? (
                        <Image
                          src={attachedPost.imageUrl || attachedPost.image_url || ''}
                          alt={attachedPost.caption || 'Look guardado'}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--brand-pink)]">
                          <Bookmark className="w-4 h-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col">
                      <span className="text-[9px] font-bold text-[var(--brand-pink)] uppercase tracking-wider">
                        Look Guardado
                      </span>
                      <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                        {attachedPost.caption || 'Look de referencia'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setAttachedPost(null);
                      }}
                      className="p-1 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground-tertiary)] hover:text-red-500 transition-colors cursor-pointer"
                      title="Desadjuntar look"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {attachedItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center gap-2.5 bg-[var(--card-bg)]/95 dark:bg-[#18181f]/95 backdrop-blur-2xl border border-[var(--brand-pink)]/40 rounded-2xl p-2 shadow-lg shrink-0 max-w-[210px]"
                  >
                    <div className="relative w-10 h-10 rounded-xl bg-[var(--background-secondary)] overflow-hidden shrink-0 border border-[var(--border-color)] flex items-center justify-center p-0.5">
                      <GarmentThumbnail
                        item={it}
                        showLabel={false}
                        className="w-full h-full rounded-lg"
                        imgClassName="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col">
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-bold text-[var(--brand-pink)] uppercase tracking-wider">
                          Prenda
                        </span>
                        {it.color && (
                          <span className="text-[9px] text-[var(--foreground-tertiary)] truncate">
                            · {it.color}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                        {it.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setAttachedItems(prev => prev.filter(item => item.id !== it.id));
                      }}
                      className="p-1 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground-tertiary)] hover:text-red-500 transition-colors cursor-pointer"
                      title="Desadjuntar prenda"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                </div>
              </div>
              <KloeInlineTourPill compact={!tourFitsFullBesideAttachments} />
            </motion.div>
          )}
        </AnimatePresence>

        {isInputUnlocked ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="pointer-events-auto flex items-center gap-1.5 bg-white/90 dark:bg-[#131317]/90 backdrop-blur-2xl rounded-full pl-2 pr-1.5 py-1.5 min-h-[48px] border border-black/[0.08] dark:border-white/[0.12] shadow-[0_8px_28px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.5)] focus-within:border-[var(--brand-pink)]/60 focus-within:ring-2 focus-within:ring-[var(--brand-pink)]/15 transition-all w-full max-w-sm md:max-w-2xl"
          >
            {/* Hidden file input for custom image upload */}
            <input
              ref={chatImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleChatImageSelect}
            />

            {/* Quick Attach Buttons (Klozet Pro) */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!isPremium()) {
                    haptics.selection();
                    setShowProModal(true);
                    return;
                  }
                  setShowKloeCamera(true);
                }}
                className="relative p-2 rounded-full text-zinc-700 dark:text-zinc-200 hover:text-[var(--brand-pink)] dark:hover:text-[var(--brand-pink)] transition-colors cursor-pointer"
                title={isPremium() ? 'Subir foto para que Kloe la analice' : 'Subir foto (Klozet Pro)'}
                aria-label="Subir foto"
              >
                <Camera className={`w-[18px] h-[18px] ${!isPremium() ? 'opacity-65' : ''}`} />
                {!isPremium() ? (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-zinc-900/80 dark:bg-white/90 text-white dark:text-zinc-900 flex items-center justify-center">
                    <Lock className="w-2 h-2" />
                  </span>
                ) : attachedImage ? (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[var(--brand-pink)]" />
                ) : null}
              </button>
              <button
                type="button"
                onClick={openWardrobe}
                className="relative p-2 rounded-full text-zinc-700 dark:text-zinc-200 hover:text-[var(--brand-pink)] dark:hover:text-[var(--brand-pink)] transition-colors cursor-pointer group"
                title={isPremium() ? 'Adjuntar prendas de tu armario' : 'Adjuntar prendas (Klozet Pro)'}
                aria-label="Adjuntar prendas"
              >
                <Shirt className={`w-[18px] h-[18px] ${!isPremium() ? 'opacity-65' : ''}`} />
                {!isPremium() ? (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-zinc-900/80 dark:bg-white/90 text-white dark:text-zinc-900 flex items-center justify-center">
                    <Lock className="w-2 h-2" />
                  </span>
                ) : attachedItems.length > 0 ? (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[var(--brand-pink)] text-white text-[9px] font-bold flex items-center justify-center">
                    {attachedItems.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={openSaved}
                className="relative p-2 rounded-full text-zinc-700 dark:text-zinc-200 hover:text-[var(--brand-pink)] dark:hover:text-[var(--brand-pink)] transition-colors cursor-pointer group"
                title={isPremium() ? 'Adjuntar look o post guardado' : 'Adjuntar look guardado (Klozet Pro)'}
                aria-label="Adjuntar look guardado"
              >
                <Bookmark className={`w-[18px] h-[18px] ${!isPremium() ? 'opacity-65' : ''}`} />
                {!isPremium() ? (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-zinc-900/80 dark:bg-white/90 text-white dark:text-zinc-900 flex items-center justify-center">
                    <Lock className="w-2 h-2" />
                  </span>
                ) : attachedPost ? (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[var(--brand-pink)]" />
                ) : null}
              </button>
            </div>

            <input
              ref={inputRef}
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              onFocus={() => {
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
                if (messagesContainerRef.current) {
                  messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
                }
              }}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder={
                attachedImage
                  ? `Pregúntale a Kloe sobre tu foto...`
                  : (attachedItems.length > 0 && attachedPost
                    ? `Pregúntale sobre este look y tus ${attachedItems.length} prenda${attachedItems.length === 1 ? '' : 's'}...`
                    : (attachedItems.length === 1
                      ? `Pregúntale sobre "${attachedItems[0].name}"...`
                      : (attachedItems.length > 1
                        ? `Pregúntale sobre estas ${attachedItems.length} prendas...`
                        : (attachedPost 
                          ? `Pregúntale sobre este look...` 
                          : `Pregúntale a Kloe...`))))
              }
              disabled={isTyping || !isInputUnlocked}
              className="min-w-0 w-full flex-1 bg-transparent text-base sm:text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--foreground-tertiary)] px-1"
            />
            <motion.button
              type="submit"
              whileTap={(inputMessage.trim() || attachedItems.length > 0 || attachedPost || attachedImage) && !isTyping && isInputUnlocked ? { scaleX: 1.08, scaleY: 0.9 } : undefined}
              transition={{ duration: 0.09 }}
              disabled={(!inputMessage.trim() && attachedItems.length === 0 && !attachedPost && !attachedImage) || isTyping || !isInputUnlocked}
              className={`w-9 h-9 flex items-center justify-center rounded-full transition-all shrink-0 ${
                (inputMessage.trim() || attachedItems.length > 0 || attachedPost || attachedImage) && !isTyping && isInputUnlocked
                  ? 'kz-pink-surface border border-white/25 text-white hover:scale-105 cursor-pointer'
                  : 'text-[var(--foreground-tertiary)] opacity-40 cursor-not-allowed'
              }`}
              aria-label="Enviar mensaje"
            >
              <Send className="w-4 h-4" />
            </motion.button>
          </form>
        ) : (
          <div
            onClick={() => { if (!isPremium()) setShowProModal(true); }}
            className={`pointer-events-auto flex items-center justify-between gap-3 bg-white/95 dark:bg-[#131317]/95 backdrop-blur-2xl border border-[var(--brand-pink)]/40 rounded-3xl p-3.5 shadow-xl w-full max-w-sm md:max-w-2xl ${!isPremium() ? 'cursor-pointer' : ''}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[var(--brand-pink)] text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[var(--foreground)] font-semibold truncate">
                  {isPremium()
                    ? 'Has completado tus 35 consultas diarias.'
                    : 'Has completado tus 2 consultas gratuitas de hoy.'}
                </p>
                <p className="text-[10px] text-[var(--foreground-secondary)] truncate">
                  Se recargan automáticamente a las 00:00.
                </p>
              </div>
            </div>
            {!isPremium() && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowProModal(true);
                }}
                className="px-4 py-2 kz-pink-surface border border-white/25 text-white font-bold text-xs rounded-full hover:scale-[1.03] active:scale-[0.97] transition-all flex-shrink-0 cursor-pointer"
              >
                Kloe Pro (desde 2,08 €/mes)
              </button>
            )}
          </div>
        )}
      </div>

      {/* History Drawer */}
      <AnimatePresence>
        {showHistoryDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowHistoryDrawer(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[55] md:left-[72px]"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 md:left-[72px] w-full max-w-xs sm:max-w-sm bg-[var(--card-bg)] border-r border-[var(--border-color)] z-[60] p-5 pt-[max(env(safe-area-inset-top,0px),1.5rem)] pb-[max(env(safe-area-inset-bottom,0px),1rem)] flex flex-col justify-between shadow-2xl"
            >
              <div className="space-y-4 overflow-y-auto no-scrollbar">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2">
                    <History className="w-5 h-5 text-[var(--brand-pink)]" />
                    <h3 className="font-bold text-base text-[var(--foreground)]">Conversaciones</h3>
                  </div>
                  <button
                    onClick={() => setShowHistoryDrawer(false)}
                    className="p-1 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground-secondary)]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <button
                  onClick={handleNewConversation}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-full kz-pink-surface border border-white/25 text-white font-bold text-sm hover:scale-[1.02] active:scale-[0.97] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nueva conversación
                </button>

                <div className="space-y-2 mt-4">
                  {conversations.map(conv => (
                    <div
                      key={conv.id}
                      onClick={() => handleSelectConversation(conv)}
                      className={`group flex items-center justify-between p-3.5 rounded-2xl cursor-pointer border transition-all ${
                        activeConversationId === conv.id
                          ? 'bg-[var(--brand-pink)]/10 border-[var(--brand-pink)]/40 text-[var(--foreground)]'
                          : 'bg-[var(--background-secondary)] border-transparent text-[var(--foreground-secondary)] hover:border-[var(--border-color)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <MessageSquare className="w-4 h-4 text-[var(--brand-pink)] flex-shrink-0" />
                        <span className="text-xs font-semibold truncate">{conv.title}</span>
                      </div>
                      <button
                        onClick={(e) => handleDeleteConversation(conv.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 transition-opacity"
                        title="Borrar conversación"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Saved Inspo Drawer */}
      <AnimatePresence>
        {showSavedDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowSavedDrawer(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[99999]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 right-0 w-[85%] max-w-sm bg-[var(--card-bg)] border-l border-[var(--border-color)] z-[100000] p-5 pt-[max(env(safe-area-inset-top,0px),1.5rem)] pb-[max(env(safe-area-inset-bottom,0px),1rem)] flex flex-col justify-between shadow-2xl"
            >
              <div className="space-y-4 overflow-y-auto flex-1 no-scrollbar">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2">
                    <Bookmark className="w-5 h-5 text-[var(--brand-pink)]" />
                    <h3 className="font-bold text-base text-[var(--foreground)]">Looks Guardados ({savedPosts.length})</h3>
                  </div>
                  <button
                    onClick={() => setShowSavedDrawer(false)}
                    className="p-1 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground-secondary)]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-[var(--foreground-secondary)]">
                  Toca cualquier publicación guardada para adjuntarla y preguntarle a Kloe qué lleva esa persona o cómo recrear el outfit.
                </p>

                {loadingSaved ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-pink)]" />
                  </div>
                ) : savedPosts.length === 0 ? (
                  <p className="text-center text-xs text-[var(--foreground-tertiary)] py-10">
                    No tienes publicaciones guardadas todavía. Guarda looks en la pestaña de Búsqueda o Feed.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {savedPosts.map(post => {
                      const img = post.image_url;
                      const postLabel = post.caption || 'Look Guardado';
                      const isSelected = attachedPost?.id === post.id;
                      return (
                        <div
                          key={post.id}
                          onClick={() => handleSelectSavedPost(post)}
                          className={`group relative aspect-[3/4] bg-[var(--background-secondary)] rounded-2xl overflow-hidden border cursor-pointer transition-all p-1 flex flex-col justify-between ${
                            isSelected
                              ? 'border-[var(--brand-pink)] ring-2 ring-[var(--brand-pink)]/40 shadow-md'
                              : 'border-[var(--border-color)] hover:border-[var(--brand-pink)]/60'
                          }`}
                        >
                          {isSelected && (
                            <div className="absolute top-2 right-2 z-10 w-5 h-5 rounded-full bg-[var(--brand-pink)] text-white text-xs font-bold flex items-center justify-center shadow-md">
                              ✓
                            </div>
                          )}
                          {img ? (
                            <div className="relative w-full h-full">
                              <Image
                                src={img}
                                alt={postLabel}
                                fill
                                className="object-cover rounded-xl group-hover:scale-105 transition-transform"
                              />
                            </div>
                          ) : (
                            <div className="flex-1 flex items-center justify-center text-[var(--foreground-tertiary)] text-xs">
                              Sin imagen
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1.5">
                            <p className="text-[10px] font-semibold text-white truncate text-center">
                              {postLabel}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Wardrobe Drawer */}
      <AnimatePresence>
        {showWardrobeDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowWardrobeDrawer(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[99999]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 right-0 w-[85%] max-w-sm bg-[var(--card-bg)] border-l border-[var(--border-color)] z-[100000] p-5 pt-[max(env(safe-area-inset-top,0px),1.5rem)] pb-[max(env(safe-area-inset-bottom,0px),1rem)] flex flex-col justify-between shadow-2xl"
            >
              <div className="space-y-4 overflow-y-auto flex-1 no-scrollbar">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2">
                    <Shirt className="w-5 h-5 text-[var(--brand-pink)]" />
                    <h3 className="font-bold text-base text-[var(--foreground)]">Tu Armario ({wardrobeClothes.length})</h3>
                  </div>
                  <button
                    onClick={() => setShowWardrobeDrawer(false)}
                    className="p-1 rounded-full hover:bg-[var(--background-secondary)] text-[var(--foreground-secondary)]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-tertiary)]" />
                  <input
                    type="text"
                    value={wardrobeSearch}
                    onChange={(e) => setWardrobeSearch(e.target.value)}
                    placeholder="Buscar prenda o color..."
                    className="w-full pl-9 pr-3 py-2 bg-[var(--background-secondary)] text-xs rounded-xl border border-[var(--border-color)] outline-none text-[var(--foreground)]"
                  />
                </div>

                <p className="text-xs text-[var(--foreground-secondary)]">
                  Selecciona una o varias prendas para combinarlas o pedirle asesoría a Kloe.
                </p>

                {loadingWardrobe ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-pink)]" />
                  </div>
                ) : filteredWardrobe.length === 0 ? (
                  <p className="text-center text-xs text-[var(--foreground-tertiary)] py-10">
                    No se encontraron prendas.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {filteredWardrobe.map(item => {
                      const isSelected = attachedItems.some(i => i.id === item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleToggleWardrobeItem(item)}
                          className={`group relative aspect-square bg-[var(--background-secondary)] rounded-2xl overflow-hidden border cursor-pointer transition-all p-2 flex flex-col justify-between ${
                            isSelected
                              ? 'border-[var(--brand-pink)] ring-2 ring-[var(--brand-pink)]/40 shadow-md'
                              : 'border-[var(--border-color)] hover:border-[var(--brand-pink)]/60'
                          }`}
                        >
                          {isSelected && (
                            <div className="absolute top-2 right-2 z-10 w-5 h-5 rounded-full bg-[var(--brand-pink)] text-white text-xs font-bold flex items-center justify-center shadow-md">
                              ✓
                            </div>
                          )}
                          <div className="relative w-full h-full flex items-center justify-center">
                            <GarmentThumbnail
                              item={item}
                              showLabel={false}
                              className="w-full h-full"
                              imgClassName="w-full h-full object-contain group-hover:scale-105 transition-transform"
                            />
                          </div>
                          <p className="text-[10px] font-semibold text-[var(--foreground)] truncate mt-1">
                            {item.name || item.category}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom confirmation footer */}
              <div className="pt-3 border-t border-[var(--border-color)] mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowWardrobeDrawer(false);
                    setTimeout(() => inputRef.current?.focus(), 150);
                  }}
                  className="w-full py-2.5 px-4 rounded-full kz-pink-surface border border-white/25 text-white font-bold text-xs hover:scale-[1.02] active:scale-[0.97] transition-all cursor-pointer"
                >
                  {attachedItems.length > 0 
                    ? `Listo (${attachedItems.length} seleccionada${attachedItems.length === 1 ? '' : 's'})`
                    : 'Cerrar'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Product Modal */}
      {selectedProduct && (
        <ProductModal
          isOpen={!!selectedProduct}
          onClose={() => setSelectedProduct(null)}
          item={selectedProduct}
        />
      )}

      {/* Klozet Premium Modal */}
      <KloeProModal
        isOpen={showProModal}
        onClose={() => setShowProModal(false)}
        redirectBackToCloset={false}
      />

      {/* Physical Profile Modal ("Tu perfil físico") */}
      <AvatarCalibrationModal
        isOpen={showCalibrationModal}
        onClose={() => setShowCalibrationModal(false)}
        onCalibrationComplete={() => {
          setShowCalibrationModal(false);
        }}
      />

      {/* Creator Instagram Export Modal */}
      {exportModalOutfit && (
        <ExportStoryModal
          isOpen={!!exportModalOutfit}
          onClose={() => setExportModalOutfit(null)}
          title={exportModalOutfit.name || 'Look Kloe'}
          items={exportModalOutfit.items || []}
          occasion={exportModalOutfit.occasion}
        />
      )}

      {/* Live Floating Camera Modal */}
      <CameraModal
        isOpen={showKloeCamera}
        onClose={() => setShowKloeCamera(false)}
        onCapture={handleKloeCameraCapture}
      />
    </div>
  );
}
