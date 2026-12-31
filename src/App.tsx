import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnnouncementBar } from './components/AnnouncementBar.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { CustomerAuthAndAccountView } from './components/CustomerAuthAndAccountView.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type ActiveView } from './components/Header.tsx';
import { HeroAndCategories } from './components/HeroAndCategories.tsx';
import { ProductDetailsView } from './components/ProductDetailsView.tsx';
import { ProductGrid } from './components/ProductGrid.tsx';
import { PromoBanner } from './components/PromoBanner.tsx';
import { PromoVideoSection } from './components/PromoVideoSection.tsx';
import { AppUpdateBanner } from './components/AppUpdateBanner.tsx';
import { DownloadAppView } from './components/DownloadAppView.tsx';
import { NewsletterSubscribeSection } from './components/NewsletterSubscribeSection.tsx';
import { OfflineBanner } from './components/OfflineBanner.tsx';
import { PWAInstallBanner } from './components/PWAInstallBanner.tsx';
import { TrackOrderView } from './components/TrackOrderView.tsx';
import { UnsubscribeView } from './components/UnsubscribeView.tsx';
import { AdminAuthView } from './components/admin/AdminAuthView.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { DailyNewsView } from './components/features/DailyNewsView.tsx';
import { DailyQuizView } from './components/features/DailyQuizView.tsx';
import { PuzzleZoneView } from './components/features/PuzzleZoneView.tsx';
import { WeatherUpdateView } from './components/features/WeatherUpdateView.tsx';
import { GamingZoneView } from './components/gaming/GamingZoneView.tsx';
import { PrayerTimesView } from './components/PrayerTimesView.tsx';
import { ShoppingReelsView } from './components/ShoppingReelsView.tsx';
import { WishlistView } from './components/WishlistView.tsx';
import {
  postGamePlay,
  postHeartbeat,
  postPageView,
  sendOfflineBeacon,
} from './lib/analytics.ts';
import { isSafeHttpOrLocalUrl } from './lib/format.ts';
import { captureReferralCodeFromUrl, trackGrowthEvent } from './lib/growth.ts';
import { searchProductsSmart } from './lib/smartSearch.ts';
import {
  clearGuestWishlist,
  hydrateGuestWishlist,
  readGuestWishlist,
  toggleGuestWishlistItem,
  writeGuestWishlist,
} from './lib/wishlist.ts';
import type {
  CartItem,
  CommunityFeatureFlags,
  HydratedWishlistItem,
  NewsletterSubscriber,
  Product,
  PublicAnalyticsSummary,
  RegisteredCustomer,
  StorefrontPayload,
} from './types.ts';

const DEFAULT_FEATURE_FLAGS: CommunityFeatureFlags = {
  prayer_times_enabled: true,
  daily_quiz_enabled: true,
  weather_update_enabled: true,
  puzzle_zone_enabled: true,
  daily_news_enabled: true,
};

const CART_STORAGE_KEY = 'geniebazar_cart_v1';

export default function App() {
  const [storefront, setStorefront] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [featureFlags, setFeatureFlags] =
    useState<CommunityFeatureFlags>(DEFAULT_FEATURE_FLAGS);

  const [activeView, setActiveView] = useState<ActiveView>(() => {
    if (typeof window === 'undefined') return 'home';
    if (/^\/p\/\d+\/?$/i.test(window.location.pathname || '')) {
      return 'home';
    }
    if (/^\/news\/[a-zA-Z0-9_-]+\/?$/i.test(window.location.pathname || '')) {
      return 'news';
    }
    const params = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const hashParams = new URLSearchParams(hashRaw);
    const v = params.get('view');
    if (v === 'unsubscribe' && params.get('token')) {
      return 'unsubscribe';
    }
    if (
      params.get('verify_token') ||
      params.get('reset_token') ||
      params.get('token_hash') ||
      params.get('code') ||
      hashParams.get('access_token') ||
      hashParams.get('token_hash')
    ) {
      return 'account';
    }
    if (
      v === 'gaming' ||
      v === 'prayer' ||
      v === 'quiz' ||
      v === 'weather' ||
      v === 'puzzle' ||
      v === 'news' ||
      v === 'download' ||
      v === 'track' ||
      v === 'checkout' ||
      v === 'account' ||
      v === 'unsubscribe' ||
      v === 'reels' ||
      v === 'wishlist' ||
      v === 'admin'
    ) {
      return v;
    }
    return 'home';
  });
  const [initialAuthMode] = useState<'login' | 'signup'>(() => {
    if (typeof window === 'undefined') return 'login';
    const modeParam = new URLSearchParams(window.location.search).get('mode');
    return modeParam === 'signup' ? 'signup' : 'login';
  });
  const [unsubscribeToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('token') || '';
  });
  const [deepLinkProductId, setDeepLinkProductId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const pathMatch = /^\/p\/(\d+)\/?$/i.exec(window.location.pathname || '');
    if (pathMatch) {
      const id = Number(pathMatch[1]);
      if (Number.isInteger(id) && id > 0) return id;
    }
    const raw = Number(new URLSearchParams(window.location.search).get('product'));
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  });
  const [deepLinkCategoryId, setDeepLinkCategoryId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = Number(new URLSearchParams(window.location.search).get('category'));
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  });
  const [initialGameId, setInitialGameId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('game');
  });
  const [initialNewsArticleId, setInitialNewsArticleId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const pathMatch = /^\/news\/([a-zA-Z0-9_-]+)\/?$/i.exec(window.location.pathname || '');
    if (pathMatch?.[1]) return pathMatch[1];
    return new URLSearchParams(window.location.search).get('article');
  });
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>(
    'featured'
  );

  // Track Order prefill after checkout
  const [trackPrefill, setTrackPrefill] = useState<{
    orderCode: string;
    phone: string;
  }>({ orderCode: '', phone: '' });

  // Shopping Cart
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  // In-memory Admin Session (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string>('');
  const [adminEmail, setAdminEmail] = useState<string>('');

  // Public Customer Session (backed by HttpOnly cookie on /api/customer/me)
  const [customer, setCustomer] = useState<RegisteredCustomer | null>(null);
  const [customerSubscriber, setCustomerSubscriber] =
    useState<NewsletterSubscriber | null>(null);

  // Wishlist (synced for logged-in customers, localStorage for guests) & Genuine Review Ratings
  const [wishlistItems, setWishlistItems] = useState<HydratedWishlistItem[]>([]);
  const [ratingsMap, setRatingsMap] = useState<
    Record<number, { average_rating: number; total_reviews: number }>
  >({});
  const wishlistProductIds = useMemo(
    () => new Set(wishlistItems.map((i) => i.product_id)),
    [wishlistItems]
  );

  // Real-Time Visitor & Game Analytics State
  const [analyticsSummary, setAnalyticsSummary] =
    useState<PublicAnalyticsSummary | null>(null);
  const [activeGameName, setActiveGameName] = useState<string>('');
  const trackingRef = useRef({ view: 'home', game: '' });
  trackingRef.current = { view: activeView, game: activeGameName };

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  const updateAnalyticsIfChanged = useCallback((next?: PublicAnalyticsSummary | null) => {
    if (!next) return;
    setAnalyticsSummary((prev) => {
      if (
        prev &&
        prev.online_visitors === next.online_visitors &&
        prev.total_unique_visitors === next.total_unique_visitors &&
        prev.today_visitors === next.today_visitors &&
        prev.weekly_visitors === next.weekly_visitors &&
        prev.monthly_visitors === next.monthly_visitors &&
        prev.total_page_views === next.total_page_views &&
        prev.today_page_views === next.today_page_views &&
        prev.total_game_plays === next.total_game_plays
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  // Real-time visitor presence, SSE live stream (with serverless polling fallback)
  useEffect(() => {
    let pollTimer: number | null = null;
    let source: EventSource | null = null;

    const refreshPublicSummary = async () => {
      try {
        const res = await fetch('/api/analytics/public');
        if (res.ok) {
          const data = (await res.json()) as { summary?: PublicAnalyticsSummary };
          if (data.summary) updateAnalyticsIfChanged(data.summary);
        }
      } catch {
        // ignore transient network errors
      }
    };

    const startPollingFallback = () => {
      if (pollTimer !== null) return;
      pollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          refreshPublicSummary();
        }
      }, 15000);
    };

    refreshPublicSummary();

    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/analytics/stream');
      source.addEventListener('summary', (evt) => {
        try {
          const next = JSON.parse((evt as MessageEvent).data) as PublicAnalyticsSummary;
          updateAnalyticsIfChanged(next);
        } catch {
          // ignore malformed stream payload
        }
      });
      source.onerror = () => {
        source?.close();
        source = null;
        startPollingFallback();
      };
    } else {
      startPollingFallback();
    }

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        postHeartbeat({
          currentView: trackingRef.current.view,
          currentGame: trackingRef.current.game,
          isOnline: true,
        }).then((s) => {
          if (s) updateAnalyticsIfChanged(s);
        });
      }
    }, 20000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        postHeartbeat({
          currentView: trackingRef.current.view,
          currentGame: trackingRef.current.game,
          isOnline: true,
        }).then((s) => {
          if (s) updateAnalyticsIfChanged(s);
        });
      } else {
        sendOfflineBeacon(trackingRef.current.view, trackingRef.current.game);
      }
    };

    const handlePageHide = () => {
      sendOfflineBeacon(trackingRef.current.view, trackingRef.current.game);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      window.clearInterval(heartbeatTimer);
      source?.close();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [updateAnalyticsIfChanged]);

  // Track page view transitions across storefront, product pages, Gaming Zone, checkout, track & admin
  useEffect(() => {
    const detail =
      activeView === 'product' && selectedProductId
        ? `product-${selectedProductId}`
        : activeView === 'gaming' && trackingRef.current.game
        ? trackingRef.current.game
        : '';

    postPageView(activeView, detail).then((s) => {
      if (s) updateAnalyticsIfChanged(s);
    });
  }, [activeView, selectedProductId, updateAnalyticsIfChanged]);

  // Keep server aware of which HTML5 game is currently active
  useEffect(() => {
    if (activeView !== 'gaming') return;
    postHeartbeat({
      currentView: 'gaming',
      currentGame: activeGameName,
      isOnline: true,
    }).then((s) => {
      if (s) updateAnalyticsIfChanged(s);
    });
  }, [activeGameName, activeView, updateAnalyticsIfChanged]);

  const handleGameComplete = useCallback(
    (gameId: string, score: number, durationSeconds: number, completed: boolean) => {
      postGamePlay({
        gameId,
        score,
        durationSeconds,
        completed,
      }).then((s) => {
        if (s) updateAnalyticsIfChanged(s);
      });
    },
    [updateAnalyticsIfChanged]
  );

  const fetchStorefront = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) {
        let serverMsg = 'Unable to load GENIE BAZAR. Please retry.';
        try {
          const errData = (await res.json()) as { error?: string };
          if (errData?.error) serverMsg = errData.error;
        } catch {
          // ignore JSON parse fallback
        }
        throw new Error(serverMsg);
      }
      const data = (await res.json()) as StorefrontPayload;
      setStorefront(data);
      if (data.settings?.site_name) {
        document.title = `${data.settings.site_name} — Modern Everyday Essentials & Curated Retail`;
      }
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to load GENIE BAZAR. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchFeatureFlags = useCallback(async () => {
    try {
      const res = await fetch('/api/features/flags');
      if (res.ok) {
        const data = (await res.json()) as { flags?: CommunityFeatureFlags };
        if (data.flags) setFeatureFlags(data.flags);
      }
    } catch {
      // keep current feature flags if unreachable
    }
  }, []);

  const fetchCustomerSession = useCallback(async () => {
    try {
      const res = await fetch('/api/customer/me', {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated?: boolean;
        customer?: RegisteredCustomer | null;
        subscriber?: NewsletterSubscriber | null;
      };
      if (data.authenticated && data.customer) {
        setCustomer(data.customer);
        setCustomerSubscriber(data.subscriber || null);
      } else {
        setCustomer(null);
        setCustomerSubscriber(null);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    captureReferralCodeFromUrl();
    fetchStorefront();
    fetchFeatureFlags();
    fetchCustomerSession();
    fetch('/api/reviews/ratings-map')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ratings?: Record<number, { average_rating: number; total_reviews: number }> } | null) => {
        if (data?.ratings) setRatingsMap(data.ratings);
      })
      .catch(() => {});
  }, [fetchStorefront, fetchFeatureFlags, fetchCustomerSession]);

  // Synchronize Wishlist across guest localStorage and signed-in customer account
  useEffect(() => {
    let alive = true;
    const syncWishlist = async () => {
      if (customer) {
        const guestEntries = readGuestWishlist();
        try {
          if (guestEntries.length > 0) {
            const res = await fetch('/api/customer/wishlist/sync', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
              },
              body: JSON.stringify({
                product_ids: guestEntries.map((entry) => entry.product_id),
              }),
            });
            if (res.ok) {
              clearGuestWishlist();
              const data = (await res.json()) as { items?: HydratedWishlistItem[] };
              if (alive && Array.isArray(data.items)) setWishlistItems(data.items);
              return;
            }
          }
          const res = await fetch('/api/customer/wishlist', {
            credentials: 'include',
          });
          if (res.ok) {
            const data = (await res.json()) as { items?: HydratedWishlistItem[] };
            if (alive && Array.isArray(data.items)) setWishlistItems(data.items);
          }
        } catch {
          // keep current wishlist state if offline
        }
      } else if (storefront?.products) {
        const entries = readGuestWishlist();
        if (alive) setWishlistItems(hydrateGuestWishlist(entries, storefront.products));
      }
    };
    syncWishlist();
    return () => {
      alive = false;
    };
  }, [customer, storefront?.products]);

  // Open /p/<id> or ?product=<id> deep links (e.g. from shared links or Product Launch Notification emails)
  useEffect(() => {
    if (!storefront || deepLinkProductId === null) return;
    const matched = storefront.products.find((p) => p.id === deepLinkProductId);
    if (matched) {
      setSelectedProductId(matched.id);
      setActiveView('product');
    }
    setDeepLinkProductId(null);
  }, [storefront, deepLinkProductId]);

  // Keep browser address bar on canonical /p/<id> so copying the URL always shares rich product previews
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeView === 'product' && selectedProductId) {
      const targetPath = `/p/${selectedProductId}`;
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  }, [activeView, selectedProductId]);

  // Open ?category=<id> deep links and initial #<sectionId> anchors from shared links
  useEffect(() => {
    if (!storefront) return;
    if (deepLinkCategoryId !== null) {
      const exists = storefront.categories.some((c) => c.id === deepLinkCategoryId);
      if (exists) {
        setSelectedCategoryId(deepLinkCategoryId);
        setActiveView('home');
      }
      setDeepLinkCategoryId(null);
    }
    if (typeof window !== 'undefined' && window.location.hash) {
      const targetId = window.location.hash.slice(1);
      if (targetId && !targetId.includes('=')) {
        window.setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    }
  }, [storefront, deepLinkCategoryId]);

  // Sync cart items with latest product stock/price when storefront reloads
  useEffect(() => {
    if (!storefront) return;
    setCart((prev) =>
      prev
        .map((item) => {
          const fresh = storefront.products.find((p) => p.id === item.product.id);
          if (!fresh || !fresh.is_active) {
            return null;
          }
          const clampedQty = Math.min(item.quantity, Math.max(1, fresh.stock));
          return { product: fresh, quantity: clampedQty };
        })
        .filter((i): i is CartItem => i !== null && i.product.stock > 0)
    );
  }, [storefront]);

  const handleNavigate = useCallback(
    (view: ActiveView, sectionId?: string) => {
      setActiveView(view);
      if (view === 'gaming') {
        setInitialNewsArticleId(null);
        fetchStorefront();
      } else {
        setInitialGameId(null);
        if (view !== 'news') {
          setInitialNewsArticleId(null);
        }
        if (typeof window !== 'undefined') {
          if (
            view === 'download' ||
            view === 'prayer' ||
            view === 'quiz' ||
            view === 'weather' ||
            view === 'puzzle' ||
            view === 'news' ||
            view === 'track' ||
            view === 'reels' ||
            view === 'wishlist'
          ) {
            const params = new URLSearchParams();
            params.set('view', view);
            window.history.replaceState(null, '', `/?${params.toString()}`);
          } else if (view === 'home' && (window.location.search || window.location.pathname !== '/')) {
            window.history.replaceState(null, '', '/');
          }
        }
      }
      if (sectionId) {
        window.setTimeout(() => {
          const el = document.getElementById(sectionId);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [fetchStorefront]
  );

  const handleAdminLogout = useCallback(() => {
    setAdminToken('');
    setAdminEmail('');
  }, []);

  const handleCustomerLogout = useCallback(async () => {
    try {
      await fetch('/api/customer/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // ignore network error while clearing UI session
    }
    setCustomer(null);
    setCustomerSubscriber(null);
  }, []);

  const handleTokenRotated = useCallback((nextToken: string) => {
    setAdminToken(nextToken);
  }, []);

  const handleAdminBackToStore = useCallback(() => {
    handleNavigate('home');
  }, [handleNavigate]);

  const handlePatchStorefront = useCallback((patch: Partial<StorefrontPayload>) => {
    setStorefront((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const handleFeatureFlagsUpdated = useCallback((nextFlags: CommunityFeatureFlags) => {
    setFeatureFlags(nextFlags);
  }, []);

  // Logo Click Rule:
  // Always navigate directly to the current domain root homepage (/) with a fresh reload.
  const handleLogoClick = useCallback(() => {
    if (typeof window !== 'undefined') {
      if (window.location.pathname === '/' && !window.location.search && !window.location.hash) {
        window.location.reload();
      } else {
        window.location.assign('/');
      }
      return;
    }
    setInitialGameId(null);
    setInitialNewsArticleId(null);
    setSelectedProductId(null);
    setSelectedCategoryId(null);
    setSearchQuery('');
    setSortBy('featured');
    setActiveView('home');
  }, []);

  const handleSlideLink = (link: string) => {
    if (!isSafeHttpOrLocalUrl(link)) return;
    if (link.startsWith('#')) {
      handleNavigate('home', link.slice(1));
      return;
    }
    if (link === '/track') {
      handleNavigate('track');
      return;
    }
    if (link.startsWith('http://') || link.startsWith('https://')) {
      window.open(link, '_blank', 'noopener,noreferrer');
    }
  };

  const handleAddToCart = (
    product: Product,
    quantity: number,
    openCheckoutDirectly: boolean
  ) => {
    if (!product.is_active || product.stock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + quantity);
        return prev.map((i) =>
          i.product.id === product.id ? { product, quantity: nextQty } : i
        );
      }
      return [
        ...prev,
        { product, quantity: Math.min(product.stock, Math.max(1, quantity)) },
      ];
    });

    trackGrowthEvent('cart_add', {
      productId: product.id,
      categoryName: product.category_name || '',
    });

    if (openCheckoutDirectly) {
      setCartOpen(false);
      handleNavigate('checkout');
    } else {
      setCartOpen(true);
    }
  };

  const handleToggleWishlist = useCallback(
    async (product: Product) => {
      if (customer) {
        try {
          const res = await fetch('/api/customer/wishlist/toggle', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ product_id: product.id }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              saved?: boolean;
              items?: HydratedWishlistItem[];
            };
            if (Array.isArray(data.items)) setWishlistItems(data.items);
            if (data.saved) {
              trackGrowthEvent('wishlist_add', {
                productId: product.id,
                categoryName: product.category_name || '',
              });
            }
          }
        } catch {
          // ignore transient errors
        }
        return;
      }

      const result = toggleGuestWishlistItem(product);
      if (storefront?.products) {
        setWishlistItems(hydrateGuestWishlist(result.items, storefront.products));
      }
      if (result.saved) {
        trackGrowthEvent('wishlist_add', {
          productId: product.id,
          categoryName: product.category_name || '',
        });
      }
    },
    [customer, storefront?.products]
  );

  const handleRemoveWishlist = useCallback(
    async (productId: number) => {
      if (customer) {
        try {
          const res = await fetch(`/api/customer/wishlist/${productId}`, {
            method: 'DELETE',
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          });
          if (res.ok) {
            const data = (await res.json()) as { items?: HydratedWishlistItem[] };
            if (Array.isArray(data.items)) setWishlistItems(data.items);
          }
        } catch {
          // ignore transient errors
        }
        return;
      }

      const next = readGuestWishlist().filter((entry) => entry.product_id !== productId);
      writeGuestWishlist(next);
      if (storefront?.products) {
        setWishlistItems(hydrateGuestWishlist(next, storefront.products));
      }
    },
    [customer, storefront?.products]
  );

  const handleUpdateCartQuantity = (productId: number, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? { ...i, quantity: Math.min(i.product.stock, quantity) }
          : i
      )
    );
  };

  const handleRemoveCartItem = (productId: number) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const filteredProducts = useMemo(() => {
    if (!storefront) return [];
    return searchProductsSmart(storefront.products, searchQuery, {
      categoryId: selectedCategoryId,
      sortBy,
    }).results;
  }, [storefront, selectedCategoryId, searchQuery, sortBy]);

  const orderNowProducts = useMemo(
    () => filteredProducts.filter((p) => p.product_type !== 'external'),
    [filteredProducts]
  );

  const shopNowProducts = useMemo(
    () =>
      filteredProducts.filter(
        (p) => p.product_type === 'external' || isSafeHttpOrLocalUrl(p.external_url)
      ),
    [filteredProducts]
  );

  const visibleCategories = useMemo(() => {
    if (!storefront) return [];
    const productCatIds = new Set(
      storefront.products
        .map((p) => p.category_id)
        .filter((id): id is number => id !== null && id !== undefined)
    );
    return storefront.categories.filter(
      (c) => c.is_active !== false && productCatIds.has(c.id)
    );
  }, [storefront]);

  const selectedCategoryName = useMemo(() => {
    if (!storefront || selectedCategoryId === null) return null;
    return storefront.categories.find((c) => c.id === selectedCategoryId)?.name || null;
  }, [storefront, selectedCategoryId]);

  const scrollToProductsForCategory = (catId: number | null) => {
    if (!storefront) return;
    const pool =
      catId === null
        ? storefront.products
        : storefront.products.filter((p) => p.category_id === catId);
    const hasOrderNow = pool.some((p) => p.product_type !== 'external');
    const targetId = hasOrderNow || pool.length === 0 ? 'featured-products' : 'shop-now-products';
    window.setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const selectedProduct = useMemo(() => {
    if (!storefront || selectedProductId === null) return null;
    return storefront.products.find((p) => p.id === selectedProductId) || null;
  }, [storefront, selectedProductId]);

  const relatedProducts = useMemo(() => {
    if (!storefront || !selectedProduct) return [];
    return storefront.products
      .filter((p) => p.id !== selectedProduct.id)
      .sort((a, b) => {
        const aSame = a.category_id === selectedProduct.category_id ? 1 : 0;
        const bSame = b.category_id === selectedProduct.category_id ? 1 : 0;
        return bSame - aSame;
      })
      .slice(0, 4);
  }, [storefront, selectedProduct]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  // Dedicated Admin Portal / Dashboard View (accessible even before storefront schema setup)
  if (activeView === 'admin') {
    if (!adminToken) {
      return (
        <AdminAuthView
          onAuthenticated={(token, email) => {
            setAdminToken(token);
            setAdminEmail(email);
          }}
          onBackToStore={() => handleNavigate('home')}
        />
      );
    }

    return (
      <AdminDashboard
        token={adminToken}
        adminEmail={adminEmail}
        onLogout={handleAdminLogout}
        onTokenRotated={handleTokenRotated}
        onBackToStore={handleAdminBackToStore}
        onRefreshStorefront={fetchStorefront}
        onPatchStorefront={handlePatchStorefront}
        onFeatureFlagsUpdated={handleFeatureFlagsUpdated}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-[#003B24]">
        <Loader2 className="w-8 h-8 animate-spin text-[#008A2E] mb-3" />
        <p className="font-display font-semibold text-sm">Loading GENIE BAZAR...</p>
      </div>
    );
  }

  if (loadError || !storefront) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white p-6 text-center">
        <p className="font-display text-lg font-semibold text-[#003B24] mb-2">
          Unable to load GENIE BAZAR
        </p>
        <p className="max-w-md text-xs sm:text-sm text-[#003B24]/75 mb-4 leading-relaxed">
          {loadError || 'Unable to load store.'}
        </p>
        <button
          type="button"
          onClick={fetchStorefront}
          className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#003B24]">
      {/* 1. Top Announcement Bar (Online Visitor Counter + Free Delivery Offer) */}
      <AnnouncementBar
        enabled={storefront.settings.announcement_enabled}
        text={storefront.settings.announcement_text}
        analyticsSummary={analyticsSummary}
        freeDeliveryThreshold={storefront.settings.free_delivery_threshold}
      />

      {/* 2 & 3. Header + Navigation Menu */}
      <Header
        settings={storefront.settings}
        featureFlags={featureFlags}
        activeView={activeView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={(q) => {
          setSearchQuery(q);
          setSelectedCategoryId(null);
          handleNavigate('home', 'featured-products');
        }}
        products={storefront.products}
        categories={visibleCategories}
        onSelectProduct={(product) => {
          setSelectedProductId(product.id);
          handleNavigate('product');
        }}
        onSelectCategory={(catId) => {
          setSearchQuery('');
          setSelectedCategoryId(catId);
          handleNavigate('home');
          scrollToProductsForCategory(catId);
        }}
        onJumpToProductsSection={(sectionId) => {
          setSearchQuery('');
          setSelectedCategoryId(null);
          handleNavigate('home', sectionId);
        }}
        onLogoClick={handleLogoClick}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        wishlistCount={wishlistItems.length}
        onOpenCart={() => setCartOpen(true)}
        isAdminLoggedIn={Boolean(adminToken)}
        customer={customer}
      />

      <div className="flex-1">
        {activeView === 'home' ? (
          <main>
            {/* 4 & 5. Category Section / Sidebar + Main Hero Slider */}
            <HeroAndCategories
              categories={visibleCategories}
              products={storefront.products}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={(id) => {
                setSelectedCategoryId(id);
                scrollToProductsForCategory(id);
              }}
              heroSlides={storefront.heroSlides}
              onSlideLink={handleSlideLink}
            />

            {/* 6. Order Now Products (Directly Below Main Hero Slider) */}
            {filteredProducts.length === 0 ? (
              <ProductGrid
                sectionId="featured-products"
                products={[]}
                categories={visibleCategories}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                sortBy={sortBy}
                onSortChange={setSortBy}
                currencySymbol={storefront.settings.currency_symbol}
                onOpenProduct={(product) => {
                  setSelectedProductId(product.id);
                  handleNavigate('product');
                }}
                onOrderNow={(product) => handleAddToCart(product, 1, false)}
              />
            ) : (
              <ProductGrid
                sectionId="featured-products"
                eyebrow="Order Now"
                title={
                  selectedCategoryName
                    ? `${selectedCategoryName} — Order Now`
                    : 'Order Now Products'
                }
                subtitle="GENIE BAZAR Direct Delivery"
                accent="order"
                products={orderNowProducts}
                categories={visibleCategories}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                sortBy={sortBy}
                onSortChange={setSortBy}
                currencySymbol={storefront.settings.currency_symbol}
                onOpenProduct={(product) => {
                  setSelectedProductId(product.id);
                  handleNavigate('product');
                }}
                onOrderNow={(product) => handleAddToCart(product, 1, false)}
                showSortSelect={true}
                hideIfEmpty={shopNowProducts.length > 0}
                wishlistProductIds={wishlistProductIds}
                onToggleWishlist={handleToggleWishlist}
                ratingsMap={ratingsMap}
              />
            )}

            {/* 7. Separate Promotional Offer Slider Banner */}
            <PromoBanner
              promoSlides={storefront.promoSlides}
              onSlideLink={handleSlideLink}
            />

            {/* 8. Shop Now Products (Directly Below Promotional Offer Banner) */}
            {filteredProducts.length > 0 ? (
              <ProductGrid
                sectionId="shop-now-products"
                eyebrow="Shop Now"
                title={
                  selectedCategoryName
                    ? `${selectedCategoryName} — Shop Now`
                    : 'Shop Now Products'
                }
                subtitle="Partner Store & Direct Order Options"
                accent="shop"
                products={shopNowProducts}
                categories={visibleCategories}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                sortBy={sortBy}
                onSortChange={setSortBy}
                currencySymbol={storefront.settings.currency_symbol}
                onOpenProduct={(product) => {
                  setSelectedProductId(product.id);
                  handleNavigate('product');
                }}
                onOrderNow={(product) => handleAddToCart(product, 1, false)}
                showSortSelect={orderNowProducts.length === 0}
                hideIfEmpty={true}
                wishlistProductIds={wishlistProductIds}
                onToggleWishlist={handleToggleWishlist}
                ratingsMap={ratingsMap}
              />
            ) : null}

            {/* 9. Dedicated Advertisement Video Tab at Bottom Below Products */}
            <PromoVideoSection />

            {/* 10. Newsletter Subscribe Directly Below Advertisement */}
            <NewsletterSubscribeSection siteName={storefront.settings.site_name} />
          </main>
        ) : null}

        {activeView === 'product' && selectedProduct ? (
          <ProductDetailsView
            product={selectedProduct}
            relatedProducts={relatedProducts}
            settings={storefront.settings}
            customer={customer}
            isWishlisted={wishlistProductIds.has(selectedProduct.id)}
            onToggleWishlist={handleToggleWishlist}
            onRequireSignIn={() => handleNavigate('account')}
            onBack={() => handleNavigate('home', 'featured-products')}
            onSelectProduct={(p) => {
              setSelectedProductId(p.id);
              handleNavigate('product');
            }}
            onAddToCart={handleAddToCart}
          />
        ) : null}

        {activeView === 'checkout' ? (
          <CheckoutView
            items={cart}
            settings={storefront.settings}
            customer={customer}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveCartItem}
            onBackToShop={() => handleNavigate('home', 'featured-products')}
            onOrderCreated={() => {
              setCart([]);
              fetchStorefront();
            }}
            onTrackOrder={(orderCode, phone) => {
              setTrackPrefill({ orderCode, phone });
              handleNavigate('track');
            }}
          />
        ) : null}

        {activeView === 'track' ? (
          <TrackOrderView
            settings={storefront.settings}
            initialOrderCode={trackPrefill.orderCode}
            initialPhone={trackPrefill.phone}
          />
        ) : null}

        {activeView === 'account' ? (
          <CustomerAuthAndAccountView
            customer={customer}
            subscriber={customerSubscriber}
            settings={storefront.settings}
            initialMode={initialAuthMode}
            onAuthSuccess={(nextCustomer, nextSubscriber) => {
              setCustomer(nextCustomer);
              setCustomerSubscriber(nextSubscriber);
            }}
            onProfileUpdated={(nextCustomer, nextSubscriber) => {
              setCustomer(nextCustomer);
              setCustomerSubscriber(nextSubscriber);
            }}
            onLogout={handleCustomerLogout}
            onBackToStore={() => handleNavigate('home', 'featured-products')}
            onTrackOrder={(orderCode, phone) => {
              setTrackPrefill({ orderCode, phone });
              handleNavigate('track');
            }}
            wishlistItems={wishlistItems}
            onOpenProduct={(p) => {
              setSelectedProductId(p.id);
              handleNavigate('product');
            }}
            onOrderNow={(p) => handleAddToCart(p, 1, false)}
            onRemoveWishlist={handleRemoveWishlist}
          />
        ) : null}

        {activeView === 'unsubscribe' ? (
          <UnsubscribeView
            token={unsubscribeToken}
            settings={storefront.settings}
            onBackToStore={() => handleNavigate('home', 'featured-products')}
            onOpenAccount={() => handleNavigate('account')}
            onUnsubscribed={() => {
              fetchCustomerSession();
            }}
          />
        ) : null}

        {activeView === 'gaming' ? (
          <GamingZoneView
            analyticsSummary={analyticsSummary}
            initialGameId={initialGameId}
            siteName={storefront.settings.site_name}
            gamingZoneLocked={storefront.settings.gaming_zone_locked}
            onActiveGameChange={setActiveGameName}
            onGameComplete={handleGameComplete}
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'prayer' ? (
          <PrayerTimesView
            enabled={featureFlags.prayer_times_enabled}
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'quiz' ? (
          <DailyQuizView
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'weather' ? (
          <WeatherUpdateView
            enabled={featureFlags.weather_update_enabled}
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'puzzle' ? (
          <PuzzleZoneView
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'news' ? (
          <DailyNewsView
            initialArticleId={initialNewsArticleId}
            products={storefront.products}
            currencySymbol={storefront.settings.currency_symbol}
            onOpenProduct={(product) => {
              setSelectedProductId(product.id);
              handleNavigate('product');
            }}
            onOrderNow={(product) => handleAddToCart(product, 1, true)}
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'download' ? (
          <DownloadAppView
            onBackToStore={() => handleNavigate('home', 'featured-products')}
          />
        ) : null}

        {activeView === 'reels' ? (
          <ShoppingReelsView
            settings={storefront.settings}
            onBack={() => handleNavigate('home', 'featured-products')}
            onViewProduct={(p) => {
              setSelectedProductId(p.id);
              handleNavigate('product');
            }}
          />
        ) : null}

        {activeView === 'wishlist' ? (
          <WishlistView
            items={wishlistItems}
            currencySymbol={storefront.settings.currency_symbol}
            isSignedIn={Boolean(customer)}
            onBack={() => handleNavigate('home', 'featured-products')}
            onOpenProduct={(p) => {
              setSelectedProductId(p.id);
              handleNavigate('product');
            }}
            onOrderNow={(p) => handleAddToCart(p, 1, false)}
            onRemove={handleRemoveWishlist}
            onSignInClick={() => handleNavigate('account')}
          />
        ) : null}
      </div>

      {/* 8. Footer */}
      <Footer
        settings={storefront.settings}
        onLogoClick={handleLogoClick}
        onNavigate={handleNavigate}
        analyticsSummary={analyticsSummary}
      />

      {/* Slide-over Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        settings={storefront.settings}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onCheckout={() => {
          setCartOpen(false);
          handleNavigate('checkout');
        }}
      />

      <AppUpdateBanner
        onOpenDownloadPage={() => handleNavigate('download')}
      />
      <PWAInstallBanner />
      <OfflineBanner />
    </div>
  );
}
