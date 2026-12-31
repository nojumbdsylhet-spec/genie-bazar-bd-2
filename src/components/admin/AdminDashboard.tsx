import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Box,
  Edit3,
  FolderTree,
  Film,
  Gamepad2,
  Gift,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Package,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Trash2,
  TrendingUp,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { DEFAULT_BRAND_LOGO, resolveBrandLogoUrl } from '../../lib/brand.ts';
import { formatDateTime, formatPrice, safeCurrencySymbol } from '../../lib/format.ts';
import {
  ORDER_STATUSES,
  type AdminAnalyticsPayload,
  type AdminSettings,
  type AdminStats,
  type Category,
  type CommunityFeatureFlags,
  type CustomerSummary,
  type EmailServiceStatus,
  type HeroSlide,
  type NewsletterSubscriber,
  type OrderRecord,
  type OrderStatus,
  type Product,
  type ProductEmailLogEntry,
  type ProductNotificationSummary,
  type PromoSlide,
  type PublicAnalyticsSummary,
  type RegisteredCustomer,
  type StorefrontPayload,
} from '../../types.ts';
import { ResilientImage } from '../ResilientImage.tsx';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel.tsx';
import { AdminCommunityPanel } from './AdminCommunityPanel.tsx';
import { AdminSearchAnalyticsPanel } from './AdminSearchAnalyticsPanel.tsx';
import { GrowthCenterTab } from './GrowthCenterTab.tsx';
import { ImageUploadField } from './ImageUploadField.tsx';
import { LoyaltyReferralTab } from './LoyaltyReferralTab.tsx';
import { ReelsManagerTab } from './ReelsManagerTab.tsx';
import { ReviewsModerationTab } from './ReviewsModerationTab.tsx';

interface AdminDashboardProps {
  token: string;
  adminEmail: string;
  onLogout: () => void;
  onTokenRotated: (token: string) => void;
  onBackToStore: () => void;
  onRefreshStorefront: () => void;
  onPatchStorefront?: (patch: Partial<StorefrontPayload>) => void;
  onFeatureFlagsUpdated?: (flags: CommunityFeatureFlags) => void;
}

type AdminTab =
  | 'overview'
  | 'growth-center'
  | 'analytics'
  | 'search-analytics'
  | 'reels'
  | 'reviews'
  | 'rewards'
  | 'features'
  | 'orders'
  | 'products'
  | 'stock'
  | 'categories'
  | 'hero'
  | 'promo'
  | 'customers'
  | 'newsletter'
  | 'settings'
  | 'security';

export function AdminDashboard({
  token,
  adminEmail,
  onLogout,
  onTokenRotated,
  onBackToStore,
  onRefreshStorefront: _onRefreshStorefront,
  onPatchStorefront,
  onFeatureFlagsUpdated,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [persistenceMode, setPersistenceMode] = useState<'persistent' | 'ephemeral'>(
    'persistent'
  );
  const [schemaPending, setSchemaPending] = useState(false);
  const [schemaDiagnostic, setSchemaDiagnostic] = useState('');
  const [copiedSchemaSql, setCopiedSchemaSql] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([]);
  const [promoSlides, setPromoSlides] = useState<PromoSlide[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [registeredCustomers, setRegisteredCustomers] = useState<RegisteredCustomer[]>([]);
  const [newsletterSubscribers, setNewsletterSubscribers] = useState<
    NewsletterSubscriber[]
  >([]);
  const [emailLogs, setEmailLogs] = useState<ProductEmailLogEntry[]>([]);
  const [emailService, setEmailService] = useState<EmailServiceStatus | null>(null);
  const [customerSchemaTablesReady, setCustomerSchemaTablesReady] = useState(true);
  const [refreshingRegistry, setRefreshingRegistry] = useState(false);
  const [selectedRegCustomerOrders, setSelectedRegCustomerOrders] = useState<{
    customer: RegisteredCustomer;
    orders: OrderRecord[];
  } | null>(null);
  const [loadingCustomerOrders, setLoadingCustomerOrders] = useState(false);
  const [analyticsSummary, setAnalyticsSummary] =
    useState<PublicAnalyticsSummary | null>(null);
  const [analyticsData, setAnalyticsData] =
    useState<AdminAnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [resettingViews, setResettingViews] = useState(false);

  // Order filters & selected detail
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('All');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [orderStatusNote, setOrderStatusNote] = useState('');

  // Product editor modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [productDetailsText, setProductDetailsText] = useState('');
  const [productImages, setProductImages] = useState<string[]>([]);
  const [savingProduct, setSavingProduct] = useState(false);

  // Category editor
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);

  // Hero Slide editor
  const [editingHero, setEditingHero] = useState<Partial<HeroSlide> | null>(null);

  // Promo Slide editor
  const [editingPromo, setEditingPromo] = useState<Partial<PromoSlide> | null>(null);

  // Security inputs
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [rotatedKey, setRotatedKey] = useState('');
  const [togglingGamingLock, setTogglingGamingLock] = useState(false);

  const showMsg = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      if (res.status === 401) {
        onLogoutRef.current();
        throw new Error('Session expired. Please sign in again.');
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Request failed.');
      }
      return data;
    },
    [token]
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/overview');
      setStats(data.stats);
      setSettings(data.settings);
      setCategories(data.categories);
      setHeroSlides(data.heroSlides);
      setPromoSlides(data.promoSlides);
      setProducts(data.products);
      setOrders(data.orders);
      setCustomers(data.customers);
      if (Array.isArray(data.registeredCustomers)) {
        setRegisteredCustomers(data.registeredCustomers);
      }
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (Array.isArray(data.emailLogs)) {
        setEmailLogs(data.emailLogs);
      }
      if (data.emailService) {
        setEmailService(data.emailService as EmailServiceStatus);
      }
      if (typeof data.customerSchemaTablesReady === 'boolean') {
        setCustomerSchemaTablesReady(data.customerSchemaTablesReady);
      }
      if (data.analyticsSummary) {
        setAnalyticsSummary(data.analyticsSummary as PublicAnalyticsSummary);
      }
      if (data.persistenceMode === 'ephemeral' || data.persistenceMode === 'persistent') {
        setPersistenceMode(data.persistenceMode);
      }
      setSchemaPending(Boolean(data.schemaPending));
      setSchemaDiagnostic(String(data.schemaDiagnostic || ''));
      return data;
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to load dashboard.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  const loadCustomerRegistry = useCallback(async () => {
    setRefreshingRegistry(true);
    try {
      const data = await apiFetch('/api/admin/registered-customers');
      if (Array.isArray(data.registeredCustomers)) {
        setRegisteredCustomers(data.registeredCustomers);
      }
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (Array.isArray(data.emailLogs)) {
        setEmailLogs(data.emailLogs);
      }
      if (data.emailService) {
        setEmailService(data.emailService as EmailServiceStatus);
      }
      if (typeof data.customerSchemaTablesReady === 'boolean') {
        setCustomerSchemaTablesReady(data.customerSchemaTablesReady);
      }
    } catch (err) {
      showMsg(
        'err',
        err instanceof Error ? err.message : 'Failed to refresh customer registry.'
      );
    } finally {
      setRefreshingRegistry(false);
    }
  }, [apiFetch, showMsg]);

  const handleInspectCustomerOrders = async (regCustomer: RegisteredCustomer) => {
    setLoadingCustomerOrders(true);
    try {
      const data = await apiFetch(
        `/api/admin/registered-customers/${regCustomer.id}/orders`
      );
      setSelectedRegCustomerOrders({
        customer: data.customer || regCustomer,
        orders: Array.isArray(data.orders) ? data.orders : [],
      });
    } catch (err) {
      showMsg(
        'err',
        err instanceof Error ? err.message : 'Could not load customer orders.'
      );
    } finally {
      setLoadingCustomerOrders(false);
    }
  };

  const loadAnalytics = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setAnalyticsLoading(true);
      try {
        const data = (await apiFetch('/api/admin/analytics')) as AdminAnalyticsPayload;
        setAnalyticsData(data);
        setAnalyticsSummary(data.summary);
      } catch (err) {
        if (showSpinner) {
          showMsg('err', err instanceof Error ? err.message : 'Failed to load analytics.');
        }
      } finally {
        if (showSpinner) setAnalyticsLoading(false);
      }
    },
    [apiFetch]
  );

  const handleResetViews = async () => {
    setResettingViews(true);
    try {
      const data = (await apiFetch('/api/admin/analytics/reset-views', {
        method: 'POST',
      })) as { reset_at: string; analytics: AdminAnalyticsPayload };
      if (data.analytics) {
        setAnalyticsData(data.analytics);
        setAnalyticsSummary(data.analytics.summary);
      }
      showMsg('ok', 'ভিউ কাউন্টার রিসেট হয়েছে — এখন থেকে ১ থেকে শুরু হবে।');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to reset view counter.');
    } finally {
      setResettingViews(false);
    }
  };

  const loadedTokenRef = useRef<string>('');
  useEffect(() => {
    if (!token || loadedTokenRef.current === token) return;
    loadedTokenRef.current = token;
    loadOverview();
  }, [token, loadOverview]);

  useEffect(() => {
    if (tab !== 'analytics') return;
    loadAnalytics(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadAnalytics(false);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [tab, loadAnalytics]);

  const currency = safeCurrencySymbol(settings?.currency_symbol);

  // Filtered Orders
  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'All' && o.status !== orderStatusFilter) return false;
    if (!orderSearch.trim()) return true;
    const q = orderSearch.trim().toLowerCase();
    return (
      o.order_code.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.customer_phone.toLowerCase().includes(q) ||
      o.delivery_address.toLowerCase().includes(q)
    );
  });

  const handleUpdateOrderStatus = async (orderId: number, status: OrderStatus) => {
    try {
      const data = await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: orderStatusNote }),
      });
      setOrders(data.orders);
      setStats(data.stats);
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(data.order);
      }
      setOrderStatusNote('');
      showMsg('ok', `Order status updated to ${status}.`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  // Product Save / Delete
  const openProductEditor = (prod?: Product) => {
    if (prod) {
      setEditingProduct({ ...prod });
      setProductDetailsText(prod.details.join('\n'));
      setProductImages(prod.images.length ? [...prod.images] : ['']);
    } else {
      setEditingProduct({
        name: '',
        category_id: categories[0]?.id ?? null,
        price: 0,
        compare_at_price: null,
        description: '',
        stock: 10,
        product_type: 'direct',
        external_url: '',
        is_featured: true,
        is_active: true,
      });
      setProductDetailsText('');
      setProductImages(['']);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingProduct(true);
    try {
      const payload = {
        ...editingProduct,
        details: productDetailsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        images: productImages.map((i) => i.trim()).filter(Boolean),
      };
      const isEdit = Boolean(editingProduct.id);
      const data = await apiFetch(
        isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      setProducts(data.products);
      if (data.stats) setStats(data.stats);
      setEditingProduct(null);
      onPatchStorefront?.({
        products: (data.products as Product[]).filter((p) => p.is_active),
      });
      const notif = data.emailNotification as ProductNotificationSummary | undefined;
      if (notif && notif.sent > 0) {
        showMsg(
          'ok',
          `${isEdit ? 'Product updated' : 'Product created'}. Launch email sent to ${notif.sent} subscriber(s).`
        );
        loadCustomerRegistry();
      } else if (notif && notif.attempted > 0 && !notif.providerConfigured) {
        showMsg(
          'ok',
          `${isEdit ? 'Product updated' : 'Product created'}. Configure RESEND_API_KEY or BREVO_API_KEY to send automatic product emails.`
        );
      } else {
        showMsg('ok', isEdit ? 'Product updated.' : 'Product created.');
      }
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    try {
      const data = await apiFetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
      });
      setProducts(data.products);
      if (data.stats) setStats(data.stats);
      onPatchStorefront?.({
        products: (data.products as Product[]).filter((p) => p.is_active),
      });
      showMsg('ok', 'Product deleted.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to delete product.');
    }
  };

  const handleQuickStockUpdate = async (id: number, stock: number) => {
    try {
      const data = await apiFetch(`/api/admin/products/${id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stock }),
      });
      setProducts(data.products);
      if (data.stats) setStats(data.stats);
      onPatchStorefront?.({
        products: (data.products as Product[]).filter((p) => p.is_active),
      });
      showMsg('ok', 'Stock updated.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to update stock.');
    }
  };

  // Category Save / Delete
  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    try {
      const isEdit = Boolean(editingCategory.id);
      const data = await apiFetch(
        isEdit
          ? `/api/admin/categories/${editingCategory.id}`
          : '/api/admin/categories',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(editingCategory),
        }
      );
      setCategories(data.categories);
      setEditingCategory(null);
      onPatchStorefront?.({
        categories: (data.categories as Category[]).filter((c) => c.is_active),
      });
      showMsg('ok', 'Category saved.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to save category.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      const data = await apiFetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
      });
      setCategories(data.categories);
      onPatchStorefront?.({
        categories: (data.categories as Category[]).filter((c) => c.is_active),
      });
      showMsg('ok', 'Category removed.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to remove category.');
    }
  };

  // Hero Slides Save / Reorder / Delete
  const handleSaveHero = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingHero) return;
    try {
      const isEdit = Boolean(editingHero.id);
      const data = await apiFetch(
        isEdit
          ? `/api/admin/hero-slides/${editingHero.id}`
          : '/api/admin/hero-slides',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(editingHero),
        }
      );
      setHeroSlides(data.heroSlides);
      setEditingHero(null);
      onPatchStorefront?.({
        heroSlides: (data.heroSlides as HeroSlide[]).filter((s) => s.is_active),
      });
      showMsg('ok', 'Hero slide saved.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to save slide.');
    }
  };

  const handleMoveHero = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= heroSlides.length) return;
    const copy = [...heroSlides];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setHeroSlides(copy);
    try {
      const data = await apiFetch('/api/admin/hero-slides/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: copy.map((s) => s.id) }),
      });
      setHeroSlides(data.heroSlides);
      onPatchStorefront?.({
        heroSlides: (data.heroSlides as HeroSlide[]).filter((s) => s.is_active),
      });
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Reorder failed.');
    }
  };

  const handleToggleHeroActive = async (slide: HeroSlide) => {
    try {
      const data = await apiFetch(`/api/admin/hero-slides/${slide.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...slide, is_active: !slide.is_active }),
      });
      setHeroSlides(data.heroSlides);
      onPatchStorefront?.({
        heroSlides: (data.heroSlides as HeroSlide[]).filter((s) => s.is_active),
      });
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to update slide.');
    }
  };

  const handleDeleteHero = async (id: number) => {
    try {
      const data = await apiFetch(`/api/admin/hero-slides/${id}`, {
        method: 'DELETE',
      });
      setHeroSlides(data.heroSlides);
      onPatchStorefront?.({
        heroSlides: (data.heroSlides as HeroSlide[]).filter((s) => s.is_active),
      });
      showMsg('ok', 'Hero slide deleted.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to delete slide.');
    }
  };

  // Promo Slides Save / Reorder / Delete
  const handleSavePromo = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPromo) return;
    try {
      const isEdit = Boolean(editingPromo.id);
      const data = await apiFetch(
        isEdit
          ? `/api/admin/promo-slides/${editingPromo.id}`
          : '/api/admin/promo-slides',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(editingPromo),
        }
      );
      setPromoSlides(data.promoSlides);
      setEditingPromo(null);
      onPatchStorefront?.({
        promoSlides: (data.promoSlides as PromoSlide[]).filter((s) => s.is_active),
      });
      showMsg('ok', 'Promotional slide saved.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to save promo slide.');
    }
  };

  const handleMovePromo = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= promoSlides.length) return;
    const copy = [...promoSlides];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setPromoSlides(copy);
    try {
      const data = await apiFetch('/api/admin/promo-slides/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: copy.map((s) => s.id) }),
      });
      setPromoSlides(data.promoSlides);
      onPatchStorefront?.({
        promoSlides: (data.promoSlides as PromoSlide[]).filter((s) => s.is_active),
      });
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Reorder failed.');
    }
  };

  const handleTogglePromoActive = async (slide: PromoSlide) => {
    try {
      const data = await apiFetch(`/api/admin/promo-slides/${slide.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...slide, is_active: !slide.is_active }),
      });
      setPromoSlides(data.promoSlides);
      onPatchStorefront?.({
        promoSlides: (data.promoSlides as PromoSlide[]).filter((s) => s.is_active),
      });
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to update promo.');
    }
  };

  const handleDeletePromo = async (id: number) => {
    try {
      const data = await apiFetch(`/api/admin/promo-slides/${id}`, {
        method: 'DELETE',
      });
      setPromoSlides(data.promoSlides);
      onPatchStorefront?.({
        promoSlides: (data.promoSlides as PromoSlide[]).filter((s) => s.is_active),
      });
      showMsg('ok', 'Promotional slide deleted.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to delete promo.');
    }
  };

  // Settings Save
  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const data = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(data.settings);
      if (data.publicSettings) {
        onPatchStorefront?.({ settings: data.publicSettings });
      }
      showMsg('ok', 'Website & WhatsApp settings saved.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  // One-Tap Gaming Zone Lock / Unlock Toggle
  const handleToggleGamingZoneLock = async (locked: boolean) => {
    if (togglingGamingLock) return;
    setTogglingGamingLock(true);
    try {
      const data = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ gaming_zone_locked: locked }),
      });
      setSettings(data.settings);
      if (data.publicSettings) {
        onPatchStorefront?.({ settings: data.publicSettings });
      }
      showMsg(
        'ok',
        locked
          ? 'Gaming Zone LOCKED — Visitors now need an Ordered Product / Order ID to unlock games.'
          : 'Gaming Zone UNLOCKED — All games are now open & free to play.'
      );
    } catch (err) {
      showMsg(
        'err',
        err instanceof Error ? err.message : 'Failed to update Gaming Zone lock.'
      );
    } finally {
      setTogglingGamingLock(false);
    }
  };

  // Security Actions
  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const data = await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      if (data.token) onTokenRotated(data.token);
      setCurrentPassword('');
      setNewPassword('');
      showMsg('ok', 'Admin password changed successfully.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleRotateRecoveryKey = async () => {
    try {
      const data = await apiFetch('/api/admin/rotate-recovery-key', {
        method: 'POST',
      });
      setRotatedKey(data.recoveryKey);
      showMsg('ok', 'New Master Recovery Key generated. Save it safely.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Could not rotate key.');
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'growth-center', label: 'Growth Center', icon: TrendingUp },
    { id: 'analytics', label: 'Analytics', icon: Activity },
    { id: 'search-analytics', label: 'Search Analytics', icon: Search },
    { id: 'reels', label: 'Shopping Reels', icon: Film },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'rewards', label: 'Rewards & Refer', icon: Gift },
    { id: 'features', label: 'Daily Features', icon: Sparkles },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'stock', label: 'Stock Levels', icon: Box },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'hero', label: 'Hero Slider', icon: ImageIcon },
    { id: 'promo', label: 'Promo Banner', icon: Megaphone },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'newsletter', label: 'Newsletter', icon: Mail },
    { id: 'settings', label: 'Site & WhatsApp', icon: Settings },
    { id: 'security', label: 'Security', icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-[#EAF7E8]/25 flex flex-col">
      {/* Admin Top Bar */}
      <header className="bg-[#003B24] text-white border-b border-[#008A2E]/40">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <img
              src={resolveBrandLogoUrl(settings?.site_logo)}
              alt={settings?.site_name || 'GENIE BAZAR'}
              className="h-8 sm:h-9 w-auto max-w-[130px] object-contain bg-white rounded-md px-1.5 py-0.5 shrink-0"
            />
            <span className="font-display font-bold text-sm sm:text-base tracking-tight truncate">
              Admin
            </span>
            <span className="hidden md:inline text-xs text-white/65 truncate">
              / {adminEmail}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="hidden sm:inline">View </span>Storefront
              </span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] hover:bg-[#ffe066] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
        {/* Sidebar */}
        <aside className="bg-white border border-[#003B24]/12 rounded-xl p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#008A2E] text-white'
                    : 'text-[#003B24] hover:bg-[#EAF7E8]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Workspace */}
        <main className="space-y-6 min-w-0">
          {!loading && schemaPending ? (
            <div className="p-4 rounded-xl border border-[#FFD43B] bg-[#FFD43B]/20 text-[#003B24] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#008A2E] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs leading-relaxed space-y-1">
                  <p className="font-semibold text-sm">
                    Supabase Connected — Final Step: Run SQL Schema
                  </p>
                  <p>
                    Your Supabase URL and keys are configured, but the PostgreSQL tables are not created in Supabase yet. Copy the schema below, paste &amp; click <strong>Run</strong> in your <strong>Supabase Dashboard → SQL Editor</strong>, then click <strong>Verify Connection</strong>.
                  </p>
                  {schemaDiagnostic ? (
                    <p className="font-mono-num text-[11px] text-[#003B24]/75">
                      Status detail: {schemaDiagnostic}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const data = await apiFetch('/api/admin/supabase-schema');
                      await navigator.clipboard.writeText(String(data.sql || ''));
                      setCopiedSchemaSql(true);
                      showMsg('ok', 'supabase/schema.sql copied to clipboard.');
                      window.setTimeout(() => setCopiedSchemaSql(false), 3000);
                    } catch (err) {
                      showMsg('err', err instanceof Error ? err.message : 'Unable to copy schema SQL.');
                    }
                  }}
                  className="px-3 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  {copiedSchemaSql ? 'SQL Copied!' : 'Copy Schema SQL'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const fresh = await loadOverview();
                    _onRefreshStorefront();
                    if (fresh && !fresh.schemaPending) {
                      showMsg('ok', 'Supabase PostgreSQL is connected and active!');
                    } else if (fresh?.schemaDiagnostic) {
                      showMsg('err', `Still waiting for tables: ${fresh.schemaDiagnostic}`);
                    }
                  }}
                  className="px-3 py-2 rounded-lg border border-[#003B24]/25 bg-white text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] cursor-pointer"
                >
                  Verify Connection
                </button>
              </div>
            </div>
          ) : null}

          {!loading && !schemaPending && persistenceMode === 'ephemeral' ? (
            <div className="p-4 rounded-xl border border-[#FFD43B] bg-[#FFD43B]/15 text-[#003B24] flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#008A2E] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed space-y-1">
                <p className="font-semibold text-sm">
                  Permanent Supabase Database Not Connected Yet (Vercel Temporary Mode)
                </p>
                <p>
                  To permanently save products, orders, customers, uploaded images, and store settings across deployments on Vercel, run <code className="font-mono-num">supabase/schema.sql</code> in your Supabase SQL Editor and add <code className="font-mono-num">SUPABASE_URL</code>, <code className="font-mono-num">SUPABASE_ANON_KEY</code>, and <code className="font-mono-num">SUPABASE_SERVICE_ROLE_KEY</code> in Vercel Environment Variables.
                </p>
              </div>
            </div>
          ) : null}

          {feedback ? (
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-sm font-medium ${
                feedback.type === 'ok'
                  ? 'bg-[#EAF7E8] border-[#008A2E]/35 text-[#003B24]'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.text}
            </div>
          ) : null}

          {loading ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-12 flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#008A2E]" />
            </div>
          ) : null}

          {/* OVERVIEW TAB */}
          {!loading && tab === 'overview' && stats ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-[#003B24]/12 rounded-xl p-5">
                  <span className="text-xs text-[#003B24]/65">Total Orders</span>
                  <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                    {stats.total_orders}
                  </p>
                  <span className="text-xs text-[#008A2E]">
                    {stats.pending_orders} Pending · {stats.delivered_orders} Delivered
                  </span>
                </div>

                <div className="bg-white border border-[#003B24]/12 rounded-xl p-5">
                  <span className="text-xs text-[#003B24]/65">Total Revenue</span>
                  <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                    {formatPrice(stats.total_revenue, currency)}
                  </p>
                  <span className="text-xs text-[#003B24]/60">
                    Excludes cancelled orders
                  </span>
                </div>

                <div className="bg-white border border-[#003B24]/12 rounded-xl p-5">
                  <span className="text-xs text-[#003B24]/65">Total Products</span>
                  <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                    {stats.total_products}
                  </p>
                  <span className="text-xs text-[#003B24]/60">
                    {stats.low_stock_products} low stock (≤ 5)
                  </span>
                </div>

                <div className="bg-white border border-[#003B24]/12 rounded-xl p-5">
                  <span className="text-xs text-[#003B24]/65">Total Customers</span>
                  <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
                    {stats.total_customers}
                  </p>
                  <span className="text-xs text-[#003B24]/60">
                    Unique verified buyers
                  </span>
                </div>
              </div>

              {analyticsSummary ? (
                <div className="bg-white border border-[#003B24]/12 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 flex-1">
                    <div>
                      <span className="text-xs text-[#003B24]/65">Live Online</span>
                      <p className="font-mono-num text-lg font-bold text-[#008A2E]">
                        {analyticsSummary.online_visitors}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#003B24]/65">Today&apos;s Visitors</span>
                      <p className="font-mono-num text-lg font-bold text-[#003B24]">
                        {analyticsSummary.today_visitors}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#003B24]/65">Total Unique</span>
                      <p className="font-mono-num text-lg font-bold text-[#003B24]">
                        {analyticsSummary.total_unique_visitors}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#003B24]/65">Page Views</span>
                      <p className="font-mono-num text-lg font-bold text-[#003B24]">
                        {analyticsSummary.total_page_views}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-[#003B24]/65">Game Plays</span>
                      <p className="font-mono-num text-lg font-bold text-[#003B24]">
                        {analyticsSummary.total_game_plays}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('analytics')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer shrink-0"
                  >
                    <Activity className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
                    <span>Open Full Analytics</span>
                  </button>
                </div>
              ) : null}

              {/* Gaming Zone Quick Lock / Unlock Card */}
              {settings ? (
                <div className="bg-white border border-[#003B24]/15 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Gamepad2 className="w-4 h-4 text-[#008A2E]" />
                      <h2 className="font-display font-bold text-base text-[#003B24]">
                        Gaming Zone Lock / Unlock
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          settings.gaming_zone_locked
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        }`}
                      >
                        {settings.gaming_zone_locked
                          ? 'Locked (Order ID Required)'
                          : 'Unlocked (Open Now)'}
                      </span>
                    </div>
                    <p className="text-xs text-[#003B24]/70">
                      Tap <strong>Unlock Games</strong> for free open access, or <strong>Lock (Order ID)</strong> so players must order a product and use their Order ID to play for 3 days.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={togglingGamingLock || !settings.gaming_zone_locked}
                      onClick={() => handleToggleGamingZoneLock(false)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        !settings.gaming_zone_locked
                          ? 'bg-[#008A2E] text-white shadow-sm'
                          : 'bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1]'
                      } disabled:opacity-75`}
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Unlock Games</span>
                    </button>
                    <button
                      type="button"
                      disabled={togglingGamingLock || settings.gaming_zone_locked}
                      onClick={() => handleToggleGamingZoneLock(true)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        settings.gaming_zone_locked
                          ? 'bg-amber-500 text-[#003B24] shadow-sm'
                          : 'bg-amber-100 text-amber-950 hover:bg-amber-200'
                      } disabled:opacity-75`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Lock (Order ID)</span>
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="bg-white border border-[#003B24]/12 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display font-bold text-lg text-[#003B24]">
                    Recent Orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-semibold text-[#008A2E] hover:underline cursor-pointer"
                  >
                    Manage All Orders
                  </button>
                </div>

                {orders.length === 0 ? (
                  <p className="text-sm text-[#003B24]/65 py-6 text-center">
                    No customer orders placed yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                          <th className="py-2.5 pr-4">Order ID</th>
                          <th className="py-2.5 pr-4">Customer</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4 text-right">Total</th>
                          <th className="py-2.5 text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#003B24]/10">
                        {orders.slice(0, 6).map((o) => (
                          <tr key={o.id} className="hover:bg-[#EAF7E8]/35">
                            <td className="py-3 pr-4 font-mono-num font-semibold">
                              {o.order_code}
                            </td>
                            <td className="py-3 pr-4">
                              {o.customer_name} · {o.customer_phone}
                            </td>
                            <td className="py-3 pr-4 font-medium text-[#008A2E]">
                              {o.status}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono-num font-semibold">
                              {formatPrice(o.total_amount, currency)}
                            </td>
                            <td className="py-3 text-right font-mono-num text-xs text-[#003B24]/65">
                              {formatDateTime(o.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* ANALYTICS TAB */}
          {!loading && tab === 'analytics' ? (
            <AdminAnalyticsPanel
              analytics={analyticsData}
              loading={analyticsLoading}
              onRefresh={() => loadAnalytics(true)}
              gamingZoneLocked={Boolean(settings?.gaming_zone_locked)}
              togglingGamingLock={togglingGamingLock}
              onToggleGamingLock={handleToggleGamingZoneLock}
              resettingViews={resettingViews}
              onResetViews={handleResetViews}
            />
          ) : null}

          {/* SEARCH ANALYTICS TAB */}
          {!loading && tab === 'search-analytics' ? (
            <AdminSearchAnalyticsPanel
              token={token}
              onUnauthorized={onLogout}
              onNotify={showMsg}
            />
          ) : null}

          {/* GROWTH CENTER TAB */}
          {!loading && tab === 'growth-center' ? (
            <GrowthCenterTab token={token} currencySymbol={currency} />
          ) : null}

          {/* SHOPPING REELS TAB */}
          {!loading && tab === 'reels' ? (
            <ReelsManagerTab token={token} products={products} />
          ) : null}

          {/* VERIFIED REVIEWS MODERATION TAB */}
          {!loading && tab === 'reviews' ? (
            <ReviewsModerationTab token={token} />
          ) : null}

          {/* REWARDS, REFERRALS & WISHLIST ANALYTICS TAB */}
          {!loading && tab === 'rewards' ? (
            <LoyaltyReferralTab token={token} currencySymbol={currency} />
          ) : null}

          {/* ORDERS TAB */}
          {!loading && tab === 'orders' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h1 className="font-display text-xl font-bold text-[#003B24]">
                  Order Management
                </h1>
                <div className="flex flex-wrap gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#003B24]/45 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Order ID, name, phone..."
                      className="h-9 pl-9 pr-3 rounded-lg border border-[#003B24]/20 text-xs focus:border-[#008A2E] focus:outline-none"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-[#003B24]/20 text-xs bg-white"
                  >
                    <option value="All">All Statuses</option>
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <p className="text-sm text-[#003B24]/65 py-8 text-center">
                  No matching orders found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                        <th className="py-2.5 pr-4">Order ID</th>
                        <th className="py-2.5 pr-4">Customer</th>
                        <th className="py-2.5 pr-4">Items</th>
                        <th className="py-2.5 pr-4">Total</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#003B24]/10">
                      {filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-[#EAF7E8]/35">
                          <td className="py-3 pr-4 font-mono-num font-semibold">
                            {o.order_code}
                            <div className="text-[11px] font-normal text-[#003B24]/60">
                              {formatDateTime(o.created_at)}
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium">{o.customer_name}</div>
                            <div className="text-xs text-[#003B24]/65 font-mono-num">
                              {o.customer_phone}
                            </div>
                          </td>
                          <td className="py-3 pr-4 font-mono-num">
                            {o.items.reduce((s, i) => s + i.quantity, 0)}
                          </td>
                          <td className="py-3 pr-4 font-mono-num font-semibold">
                            {formatPrice(o.total_amount, currency)}
                          </td>
                          <td className="py-3 pr-4">
                            <select
                              value={o.status}
                              onChange={(e) =>
                                handleUpdateOrderStatus(
                                  o.id,
                                  e.target.value as OrderStatus
                                )
                              }
                              className="h-8 px-2.5 rounded-md border border-[#003B24]/20 text-xs font-semibold bg-white cursor-pointer"
                            >
                              {ORDER_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(o)}
                              className="px-3 py-1.5 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {/* PRODUCTS TAB */}
          {!loading && tab === 'products' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-xl font-bold text-[#003B24]">
                    Products
                  </h1>
                  <p className="text-xs text-[#003B24]/65">
                    Every product shows "Order Now" on top for direct GENIE BAZAR orders. Add an optional partner URL to show a "Shop Now" button below it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openProductEditor()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Product</span>
                </button>
              </div>

              {products.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-[#003B24]/20 rounded-xl">
                  <p className="text-sm text-[#003B24]/70 mb-3">
                    No products in your store yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => openProductEditor()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add First Product</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className="border border-[#003B24]/12 rounded-xl p-4 flex gap-4 items-start"
                    >
                      <div className="w-24 h-20 rounded-lg overflow-hidden bg-[#EAF7E8]/40 shrink-0">
                        <ResilientImage
                          src={p.images[0] || ''}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-[#003B24]/60">
                          {p.category_name || 'Uncategorized'} ·{' '}
                          {p.external_url
                            ? `Order Now + Shop Now (Stock: ${p.stock})`
                            : `Direct (Stock: ${p.stock})`}
                          {!p.is_active ? ' · Hidden' : ''}
                        </div>
                        <h3 className="font-display font-semibold text-sm text-[#003B24] truncate mt-0.5">
                          {p.name}
                        </h3>
                        <p className="font-mono-num text-sm font-bold text-[#008A2E] mt-1">
                          {formatPrice(p.price, currency)}
                        </p>
                        <div className="flex items-center gap-2 mt-3">
                          <button
                            type="button"
                            onClick={() => openProductEditor(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* STOCK TAB */}
          {!loading && tab === 'stock' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Stock Management
              </h1>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                      <th className="py-2.5 pr-4">Product</th>
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Current Stock</th>
                      <th className="py-2.5 text-right">Adjust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#003B24]/10">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-medium text-[#003B24]">
                          {p.name}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#003B24]/70">
                          {p.external_url ? 'Order + Shop' : 'Direct'}
                        </td>
                        <td className="py-3 pr-4 font-mono-num font-bold">
                          {p.stock}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickStockUpdate(p.id, Math.max(0, p.stock - 1))
                              }
                              className="px-2.5 py-1 rounded border border-[#003B24]/20 text-xs font-mono-num hover:bg-[#EAF7E8] cursor-pointer"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickStockUpdate(p.id, p.stock + 5)
                              }
                              className="px-2.5 py-1 rounded bg-[#EAF7E8] text-[#003B24] text-xs font-mono-num font-semibold hover:bg-[#d5efd1] cursor-pointer"
                            >
                              +5
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickStockUpdate(p.id, p.stock + 20)
                              }
                              className="px-2.5 py-1 rounded bg-[#008A2E] text-white text-xs font-mono-num font-semibold hover:bg-[#003B24] cursor-pointer"
                            >
                              +20
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* CATEGORIES TAB */}
          {!loading && tab === 'categories' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-xl font-bold text-[#003B24]">
                  Categories
                </h1>
                <button
                  type="button"
                  onClick={() =>
                    setEditingCategory({ name: '', description: '', is_active: true })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Category</span>
                </button>
              </div>

              <div className="divide-y divide-[#003B24]/10 border border-[#003B24]/10 rounded-xl">
                {categories.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <h3 className="font-semibold text-sm text-[#003B24]">
                        {c.name} {!c.is_active ? '(Hidden)' : ''}
                      </h3>
                      <p className="text-xs text-[#003B24]/65">{c.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCategory({ ...c })}
                        className="px-3 py-1.5 rounded bg-[#EAF7E8] text-xs font-semibold text-[#003B24] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(c.id)}
                        className="px-3 py-1.5 rounded bg-red-50 text-xs font-semibold text-red-700 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* HERO SLIDER TAB */}
          {!loading && tab === 'hero' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="font-display text-xl font-bold text-[#003B24]">
                    Main Hero Slider
                  </h1>
                  <p className="text-xs text-[#003B24]/65">
                    Slides auto-advance every 3 seconds on the homepage. Reorder, activate/deactivate, or upload new banners anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingHero({
                      title: '',
                      description: '',
                      image_url: '',
                      button_text: 'Shop Collection',
                      button_link: '#featured-products',
                      is_active: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Slide</span>
                </button>
              </div>

              <div className="space-y-4">
                {heroSlides.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className="border border-[#003B24]/12 rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center"
                  >
                    <div className="w-full sm:w-44 aspect-[16/9] rounded-lg overflow-hidden bg-[#EAF7E8] shrink-0">
                      <ResilientImage
                        src={slide.image_url}
                        alt={slide.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[#003B24]/60 mb-1">
                        Slide {idx + 1} · {slide.is_active ? 'Active' : 'Inactive'}
                      </div>
                      <h3 className="font-display font-semibold text-base text-[#003B24]">
                        {slide.title}
                      </h3>
                      <p className="text-xs text-[#003B24]/70 line-clamp-2 mt-0.5">
                        {slide.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveHero(idx, -1)}
                        className="p-2 rounded border border-[#003B24]/15 disabled:opacity-35 cursor-pointer"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === heroSlides.length - 1}
                        onClick={() => handleMoveHero(idx, 1)}
                        className="p-2 rounded border border-[#003B24]/15 disabled:opacity-35 cursor-pointer"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHeroActive(slide)}
                        className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                          slide.is_active
                            ? 'bg-[#EAF7E8] text-[#003B24]'
                            : 'bg-neutral-200 text-neutral-700'
                        }`}
                      >
                        {slide.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingHero({ ...slide })}
                        className="px-3 py-1.5 rounded bg-[#EAF7E8] text-xs font-semibold text-[#003B24] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHero(slide.id)}
                        className="px-3 py-1.5 rounded bg-red-50 text-xs font-semibold text-red-700 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* PROMO BANNER TAB */}
          {!loading && tab === 'promo' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="font-display text-xl font-bold text-[#003B24]">
                    Promotional Offer Banner
                  </h1>
                  <p className="text-xs text-[#003B24]/65">
                    Manage slides shown inside the wide promotional banner below the hero slider.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingPromo({
                      title: '',
                      subtitle: '',
                      image_url: '',
                      link_url: '#featured-products',
                      link_text: 'Explore Offer',
                      is_active: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Promo Slide</span>
                </button>
              </div>

              <div className="space-y-4">
                {promoSlides.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className="border border-[#003B24]/12 rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center"
                  >
                    <div className="w-full sm:w-44 aspect-[16/9] rounded-lg overflow-hidden bg-[#EAF7E8] shrink-0">
                      <ResilientImage
                        src={slide.image_url}
                        alt={slide.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[#003B24]/60 mb-1">
                        Promo {idx + 1} · {slide.is_active ? 'Visible' : 'Hidden'}
                      </div>
                      <h3 className="font-display font-semibold text-base text-[#003B24]">
                        {slide.title}
                      </h3>
                      <p className="text-xs text-[#003B24]/70 line-clamp-2 mt-0.5">
                        {slide.subtitle}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMovePromo(idx, -1)}
                        className="p-2 rounded border border-[#003B24]/15 disabled:opacity-35 cursor-pointer"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === promoSlides.length - 1}
                        onClick={() => handleMovePromo(idx, 1)}
                        className="p-2 rounded border border-[#003B24]/15 disabled:opacity-35 cursor-pointer"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePromoActive(slide)}
                        className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                          slide.is_active
                            ? 'bg-[#EAF7E8] text-[#003B24]'
                            : 'bg-neutral-200 text-neutral-700'
                        }`}
                      >
                        {slide.is_active ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPromo({ ...slide })}
                        className="px-3 py-1.5 rounded bg-[#EAF7E8] text-xs font-semibold text-[#003B24] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePromo(slide.id)}
                        className="px-3 py-1.5 rounded bg-red-50 text-xs font-semibold text-red-700 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* CUSTOMERS TAB */}
          {!loading && tab === 'customers' ? (
            <div className="space-y-6">
              {/* Registered Customers Section */}
              <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="font-display text-xl font-bold text-[#003B24]">
                      Registered Customers
                    </h1>
                    <p className="text-xs text-[#003B24]/65 mt-0.5">
                      Public customer accounts registered on {settings?.site_name || 'GENIE BAZAR'} with email verification and linked order history.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadCustomerRegistry}
                    disabled={refreshingRegistry}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer disabled:opacity-60 self-start sm:self-auto"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${refreshingRegistry ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {registeredCustomers.length === 0 ? (
                  <p className="text-sm text-[#003B24]/65 py-8 text-center">
                    No registered customer accounts yet. Public visitors can sign up from the header Sign In / Sign Up button.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                          <th className="py-2.5 pr-4">Customer Name</th>
                          <th className="py-2.5 pr-4">Email Address</th>
                          <th className="py-2.5 pr-4">Registration Date</th>
                          <th className="py-2.5 pr-4">Verification</th>
                          <th className="py-2.5 pr-4">Account Status</th>
                          <th className="py-2.5 pr-4 text-right">Orders</th>
                          <th className="py-2.5 text-right">Order History</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#003B24]/10">
                        {registeredCustomers.map((rc) => (
                          <tr key={rc.id} className="hover:bg-[#EAF7E8]/30">
                            <td className="py-3 pr-4">
                              <div className="font-medium text-[#003B24]">{rc.full_name}</div>
                              {rc.phone ? (
                                <div className="text-xs font-mono-num text-[#003B24]/65">
                                  {rc.phone}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-3 pr-4 text-xs font-mono-num text-[#003B24]">
                              {rc.email}
                            </td>
                            <td className="py-3 pr-4 text-xs font-mono-num text-[#003B24]/70">
                              {formatDateTime(rc.created_at)}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded text-xs font-semibold ${
                                  rc.email_verified
                                    ? 'bg-[#EAF7E8] text-[#008A2E]'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {rc.email_verified ? 'Verified' : 'Unverified'}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded text-xs font-semibold ${
                                  rc.account_status === 'Active'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : rc.account_status === 'Suspended'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {rc.account_status}
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-right font-mono-num">
                              <div className="font-semibold">{rc.order_count ?? 0}</div>
                              {typeof rc.total_spent === 'number' && rc.total_spent > 0 ? (
                                <div className="text-[11px] text-[#003B24]/65">
                                  {formatPrice(rc.total_spent, currency)}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                disabled={loadingCustomerOrders}
                                onClick={() => handleInspectCustomerOrders(rc)}
                                className="px-3 py-1.5 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer disabled:opacity-60"
                              >
                                View Orders
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Guest Checkout Phone Directory (Preserved) */}
              <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#003B24]">
                  Checkout Phone Directory
                </h2>
                {customers.length === 0 ? (
                  <p className="text-sm text-[#003B24]/65 py-6 text-center">
                    Guest and checkout customer summaries appear here automatically after orders.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                          <th className="py-2.5 pr-4">Customer Name</th>
                          <th className="py-2.5 pr-4">Phone</th>
                          <th className="py-2.5 pr-4">Latest Address</th>
                          <th className="py-2.5 pr-4 text-right">Orders</th>
                          <th className="py-2.5 text-right">Total Spent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#003B24]/10">
                        {customers.map((c) => (
                          <tr key={c.customer_phone}>
                            <td className="py-3 pr-4 font-medium">{c.customer_name}</td>
                            <td className="py-3 pr-4 font-mono-num">{c.customer_phone}</td>
                            <td className="py-3 pr-4 text-xs text-[#003B24]/75">
                              {c.delivery_address}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono-num">
                              {c.order_count}
                            </td>
                            <td className="py-3 text-right font-mono-num font-semibold">
                              {formatPrice(c.total_spent, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* NEWSLETTER SUBSCRIBERS TAB */}
          {!loading && tab === 'newsletter' ? (
            <div className="space-y-6">
              {/* Email Provider & Schema Status */}
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  emailService?.configured
                    ? 'bg-[#EAF7E8]/70 border-[#008A2E]/30 text-[#003B24]'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="text-xs leading-relaxed space-y-1">
                  <p className="font-semibold text-sm flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
                    <span>
                      {emailService?.configured
                        ? `Transactional & Product Email Service Active (${emailService.provider.toUpperCase()})`
                        : 'Email Provider Not Configured Yet for Product Launch Broadcasts'}
                    </span>
                  </p>
                  <p>
                    {emailService?.configured
                      ? `Sender identity: ${emailService.fromEmail || 'Configured'}. Every active newsletter subscriber automatically receives a branded product email whenever you publish an active product.`
                      : 'Supabase Auth handles verification/password reset up to its default rate limits, while automatic Product Launch emails require RESEND_API_KEY (or BREVO_API_KEY) and EMAIL_FROM in server environment variables.'}
                  </p>
                  {!customerSchemaTablesReady ? (
                    <p className="font-medium text-amber-900">
                      Note: Normalized Supabase tables (registered_customers, newsletter_subscribers, product_email_logs) are running in resilient compatibility mode until you run the updated supabase/schema.sql in Supabase SQL Editor.
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!customerSchemaTablesReady ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const data = await apiFetch('/api/admin/supabase-schema');
                          await navigator.clipboard.writeText(String(data.sql || ''));
                          showMsg('ok', 'Updated supabase/schema.sql copied to clipboard.');
                        } catch (err) {
                          showMsg(
                            'err',
                            err instanceof Error ? err.message : 'Unable to copy schema SQL.'
                          );
                        }
                      }}
                      className="px-3 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                    >
                      Copy Schema SQL
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={loadCustomerRegistry}
                    disabled={refreshingRegistry}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${refreshingRegistry ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* Newsletter Subscribers Table */}
              <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h1 className="font-display text-xl font-bold text-[#003B24]">
                      Newsletter Subscribers
                    </h1>
                    <p className="text-xs text-[#003B24]/65 mt-0.5">
                      Verified customers are automatically subscribed to receive new product launch alerts with one-click unsubscribe links.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono-num">
                    <span className="px-2.5 py-1 rounded bg-[#EAF7E8] text-[#008A2E] font-semibold">
                      Active:{' '}
                      {newsletterSubscribers.filter((s) => s.status === 'Active').length}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-neutral-100 text-[#003B24]/75 font-semibold">
                      Unsubscribed:{' '}
                      {
                        newsletterSubscribers.filter((s) => s.status === 'Unsubscribed')
                          .length
                      }
                    </span>
                  </div>
                </div>

                {newsletterSubscribers.length === 0 ? (
                  <p className="text-sm text-[#003B24]/65 py-8 text-center">
                    No newsletter subscribers yet. Subscribers are automatically added when customers verify their sign-up email.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                          <th className="py-2.5 pr-4">Subscriber Email</th>
                          <th className="py-2.5 pr-4">Subscriber Name</th>
                          <th className="py-2.5 pr-4">Subscription Date</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4">Verification</th>
                          <th className="py-2.5 text-right">Unsubscribe Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#003B24]/10">
                        {newsletterSubscribers.map((sub) => (
                          <tr key={sub.id} className="hover:bg-[#EAF7E8]/30">
                            <td className="py-3 pr-4 text-xs font-mono-num font-medium text-[#003B24]">
                              {sub.email}
                            </td>
                            <td className="py-3 pr-4 font-medium text-[#003B24]">
                              {sub.subscriber_name}
                            </td>
                            <td className="py-3 pr-4 text-xs font-mono-num text-[#003B24]/70">
                              {sub.subscribed_at
                                ? formatDateTime(sub.subscribed_at)
                                : formatDateTime(sub.created_at)}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded text-xs font-semibold ${
                                  sub.status === 'Active'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : sub.status === 'Unsubscribed'
                                    ? 'bg-neutral-200 text-neutral-700'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {sub.status}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded text-xs font-semibold ${
                                  sub.verification_status
                                    ? 'bg-[#EAF7E8] text-[#008A2E]'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {sub.verification_status ? 'Verified' : 'Pending'}
                              </span>
                            </td>
                            <td className="py-3 text-right text-xs font-mono-num text-[#003B24]/70">
                              {sub.unsubscribed_at
                                ? formatDateTime(sub.unsubscribed_at)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Product Notification Email Logs */}
              <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#003B24]">
                    Product Launch Email Logs
                  </h2>
                  <p className="text-xs text-[#003B24]/65 mt-0.5">
                    Tracks product launch notification deliveries so the same product never emails the same subscriber twice.
                  </p>
                </div>

                {emailLogs.length === 0 ? (
                  <p className="text-sm text-[#003B24]/65 py-6 text-center">
                    No product notification logs recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                          <th className="py-2.5 pr-4">Product</th>
                          <th className="py-2.5 pr-4">Subscriber Email</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4">Provider</th>
                          <th className="py-2.5 text-right">Sent At / Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#003B24]/10">
                        {emailLogs.slice(0, 50).map((log) => (
                          <tr key={log.id} className="hover:bg-[#EAF7E8]/30">
                            <td className="py-2.5 pr-4 font-medium text-[#003B24]">
                              {log.product_name || `Product #${log.product_id}`}
                            </td>
                            <td className="py-2.5 pr-4 text-xs font-mono-num">
                              {log.subscriber_email}
                            </td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${
                                  log.status === 'sent'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : log.status === 'failed'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-neutral-200 text-neutral-700'
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-[#003B24]/75">
                              {log.provider}
                            </td>
                            <td className="py-2.5 text-right text-xs font-mono-num text-[#003B24]/70">
                              <div>{formatDateTime(log.sent_at)}</div>
                              {log.error_message ? (
                                <div className="text-[11px] text-red-700">
                                  {log.error_message}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* SETTINGS TAB */}
          {!loading && tab === 'settings' && settings ? (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-6"
            >
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Website, Announcement &amp; WhatsApp Settings
              </h1>

              {/* Announcement Bar */}
              <div className="p-4 rounded-xl bg-[#EAF7E8]/50 border border-[#008A2E]/20 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-semibold text-base text-[#003B24]">
                    Top Announcement Bar
                  </h2>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.announcement_enabled}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          announcement_enabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#008A2E]"
                    />
                    <span>Enabled</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={settings.announcement_text}
                  onChange={(e) =>
                    setSettings({ ...settings, announcement_text: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 bg-white text-sm"
                />
              </div>

              {/* Gaming Zone Access Lock / Unlock Control */}
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-300/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold text-base text-[#003B24] flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4 text-[#008A2E]" />
                    <span>Gaming Zone Lock / Unlock Mode</span>
                  </h2>
                  <p className="text-xs text-[#003B24]/75 mt-0.5">
                    When locked, visitors must place a product order and enter their Order ID to unlock games for 3 days.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={togglingGamingLock || !settings.gaming_zone_locked}
                    onClick={() => handleToggleGamingZoneLock(false)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      !settings.gaming_zone_locked
                        ? 'bg-[#008A2E] text-white'
                        : 'bg-white border border-[#003B24]/20 text-[#003B24] hover:bg-[#EAF7E8]'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Unlock All</span>
                  </button>
                  <button
                    type="button"
                    disabled={togglingGamingLock || settings.gaming_zone_locked}
                    onClick={() => handleToggleGamingZoneLock(true)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      settings.gaming_zone_locked
                        ? 'bg-amber-500 text-[#003B24]'
                        : 'bg-white border border-[#003B24]/20 text-[#003B24] hover:bg-amber-100'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock (Order ID)</span>
                  </button>
                </div>
              </div>

              {/* WhatsApp Ordering Settings */}
              <div className="p-4 rounded-xl border border-[#003B24]/15 space-y-2">
                <h2 className="font-display font-semibold text-base text-[#003B24]">
                  WhatsApp Ordering Number (Post-Checkout Only)
                </h2>
                <p className="text-xs text-[#003B24]/70">
                  Hidden on the public storefront before purchase. Only shown to customers with an order summary link after they successfully create an order.
                </p>
                <input
                  type="text"
                  value={settings.whatsapp_number}
                  onChange={(e) =>
                    setSettings({ ...settings, whatsapp_number: e.target.value })
                  }
                  placeholder="e.g. +8801700000000"
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 font-mono-num text-sm"
                />
              </div>

              {/* Brand & Logo */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Website Name
                  </label>
                  <input
                    type="text"
                    value={settings.site_name}
                    onChange={(e) =>
                      setSettings({ ...settings, site_name: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Currency Symbol (e.g. ৳ — NOT a number)
                  </label>
                  <input
                    type="text"
                    placeholder="৳"
                    value={settings.currency_symbol}
                    onChange={(e) =>
                      setSettings({ ...settings, currency_symbol: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <ImageUploadField
                  label="Website & App Logo Image (default: official GENIE BAZAR logo)"
                  value={resolveBrandLogoUrl(settings.site_logo)}
                  onChange={(url) => setSettings({ ...settings, site_logo: url })}
                  token={token}
                />
                {settings.site_logo !== DEFAULT_BRAND_LOGO ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, site_logo: DEFAULT_BRAND_LOGO })
                    }
                    className="text-xs font-semibold text-[#008A2E] hover:underline cursor-pointer"
                  >
                    Use Official New GENIE BAZAR Logo
                  </button>
                ) : null}
              </div>

              {/* Delivery Settings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Standard Delivery Fee ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.delivery_fee}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        delivery_fee: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 font-mono-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Free Delivery Threshold ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.free_delivery_threshold}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        free_delivery_threshold: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 font-mono-num text-sm"
                  />
                </div>
              </div>

              {/* Contact & Footer Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={settings.contact_email}
                    onChange={(e) =>
                      setSettings({ ...settings, contact_email: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Support Phone
                  </label>
                  <input
                    type="text"
                    value={settings.contact_phone}
                    onChange={(e) =>
                      setSettings({ ...settings, contact_phone: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Business Address
                  </label>
                  <input
                    type="text"
                    value={settings.contact_address}
                    onChange={(e) =>
                      setSettings({ ...settings, contact_address: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#003B24] mb-1">
                    Support Hours
                  </label>
                  <input
                    type="text"
                    value={settings.support_hours}
                    onChange={(e) =>
                      setSettings({ ...settings, support_hours: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#003B24] mb-1">
                  Footer About Text
                </label>
                <textarea
                  rows={3}
                  value={settings.about_text}
                  onChange={(e) =>
                    setSettings({ ...settings, about_text: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#003B24] mb-1">
                  Copyright Text
                </label>
                <input
                  type="text"
                  value={settings.copyright_text}
                  onChange={(e) =>
                    setSettings({ ...settings, copyright_text: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>

              <div className="rounded-xl border border-[#008A2E]/25 bg-[#EAF7E8]/45 p-4 space-y-2">
                <label className="block text-xs font-semibold text-[#003B24]">
                  Official Android App — GitHub Releases Repository
                </label>
                <input
                  type="text"
                  placeholder="owner/repo (e.g. hakim404bd/genie-bazar-app)"
                  value={settings.github_releases_repo || ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      github_releases_repo: e.target.value,
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 bg-white font-mono-num text-sm"
                />
                <p className="text-[11px] text-[#003B24]/70 leading-relaxed">
                  Paste your GitHub repository (<code className="font-mono-num">owner/repo</code>) where signed <code className="font-mono-num">.apk</code> releases are uploaded. Leave blank until ready—the website Download App button stays safely disabled until a real APK release is published.
                </p>
              </div>

              <button
                type="submit"
                className="px-6 py-3 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] cursor-pointer"
              >
                Save All Settings
              </button>
            </form>
          ) : null}

          {/* SECURITY TAB */}
          {!loading && tab === 'security' ? (
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-6">
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Admin Account Security
              </h1>

              <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
                <h2 className="font-display font-semibold text-base text-[#003B24]">
                  Change Password
                </h2>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    New Password (min. 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  Update Password
                </button>
              </form>

              <div className="pt-6 border-t border-[#003B24]/10 space-y-3">
                <h2 className="font-display font-semibold text-base text-[#003B24]">
                  Master Recovery Key
                </h2>
                <p className="text-xs text-[#003B24]/70 max-w-lg">
                  Generate a fresh Master Recovery Key for native Forgot Password resets. Generating a new key invalidates any previous key.
                </p>
                {rotatedKey ? (
                  <div className="p-3 rounded-lg bg-[#EAF7E8] border border-[#008A2E]/30 font-mono-num text-sm font-bold text-[#003B24] max-w-md">
                    {rotatedKey}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={handleRotateRecoveryKey}
                  className="px-4 py-2 rounded-lg border border-[#003B24]/25 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
                >
                  Generate New Recovery Key
                </button>
              </div>
            </div>
          ) : null}

          {/* DAILY FEATURES TAB */}
          {!loading && tab === 'features' ? (
            <AdminCommunityPanel
              apiFetch={apiFetch}
              showMsg={showMsg}
              onFeatureFlagsUpdated={onFeatureFlagsUpdated}
            />
          ) : null}
        </main>
      </div>

      {/* ORDER DETAIL MODAL */}
      {selectedOrder ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B24]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#003B24]/10 pb-3">
              <h2 className="font-mono-num text-lg font-bold text-[#003B24]">
                Order {selectedOrder.order_code}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded hover:bg-[#EAF7E8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-[#003B24]/60">Customer</span>
                <p className="font-semibold">{selectedOrder.customer_name}</p>
                <p className="font-mono-num text-xs">{selectedOrder.customer_phone}</p>
              </div>
              <div>
                <span className="text-xs text-[#003B24]/60">Delivery Address</span>
                <p>{selectedOrder.delivery_address}</p>
                {selectedOrder.order_notes ? (
                  <p className="text-xs text-[#003B24]/70 mt-1">
                    Note: {selectedOrder.order_notes}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="border border-[#003B24]/10 rounded-xl divide-y divide-[#003B24]/10">
              {selectedOrder.items.map((i) => (
                <div
                  key={i.id}
                  className="p-3 flex items-center justify-between text-sm"
                >
                  <span>
                    {i.product_name} × {i.quantity}
                  </span>
                  <span className="font-mono-num font-semibold">
                    {formatPrice(i.line_total, currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-[#EAF7E8]/50 space-y-3">
              <label className="block text-xs font-semibold text-[#003B24]">
                Update Order Status (Synced with Customer Order Tracking)
              </label>
              <input
                type="text"
                value={orderStatusNote}
                onChange={(e) => setOrderStatusNote(e.target.value)}
                placeholder="Optional note (e.g. Dispatched via Steadfast)"
                className="w-full h-9 px-3 rounded-lg border border-[#003B24]/20 bg-white text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {ORDER_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleUpdateOrderStatus(selectedOrder.id, s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      selectedOrder.status === s
                        ? 'bg-[#008A2E] text-white'
                        : 'bg-white border border-[#003B24]/20 text-[#003B24] hover:bg-[#EAF7E8]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#003B24] mb-2">
                Status History
              </h3>
              <ul className="space-y-1.5 text-xs">
                {selectedOrder.history.map((h) => (
                  <li key={h.id} className="flex justify-between gap-2">
                    <span>
                      <strong>{h.status}</strong> — {h.note}
                    </span>
                    <span className="font-mono-num text-[#003B24]/60">
                      {formatDateTime(h.changed_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}

      {/* REGISTERED CUSTOMER ORDER HISTORY MODAL */}
      {selectedRegCustomerOrders ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B24]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#003B24]/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#003B24]">
                  {selectedRegCustomerOrders.customer.full_name} — Order History
                </h2>
                <p className="text-xs font-mono-num text-[#003B24]/65 mt-0.5">
                  {selectedRegCustomerOrders.customer.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRegCustomerOrders(null)}
                className="p-1.5 rounded hover:bg-[#EAF7E8] cursor-pointer"
                aria-label="Close customer orders"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedRegCustomerOrders.orders.length === 0 ? (
              <p className="text-sm text-[#003B24]/65 py-8 text-center">
                No orders linked to this customer account yet.
              </p>
            ) : (
              <div className="space-y-3">
                {selectedRegCustomerOrders.orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-xl border border-[#003B24]/12 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-num font-bold text-sm text-[#003B24]">
                        {ord.order_code}
                      </span>
                      <span className="px-2.5 py-0.5 rounded bg-[#EAF7E8] text-[#008A2E] text-xs font-semibold">
                        {ord.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#003B24]/70">
                      {formatDateTime(ord.created_at)} · {ord.delivery_address}
                    </p>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-[#003B24]/10">
                      <span className="text-[#003B24]/70">
                        {ord.items.map((i) => `${i.product_name} × ${i.quantity}`).join(', ')}
                      </span>
                      <span className="font-mono-num font-bold text-[#003B24]">
                        {formatPrice(ord.total_amount, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* PRODUCT MODAL */}
      {editingProduct ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B24]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#003B24]/10 pb-3">
              <h2 className="font-display text-lg font-bold text-[#003B24]">
                {editingProduct.id ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded hover:bg-[#EAF7E8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={editingProduct.name || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, name: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Category
                </label>
                <select
                  value={editingProduct.category_id ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      category_id: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm bg-white"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Price ({currency}) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={editingProduct.price ?? 0}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      price: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 font-mono-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Compare-at Price
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingProduct.compare_at_price ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      compare_at_price: e.target.value
                        ? Number(e.target.value)
                        : null,
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 font-mono-num text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Stock Quantity
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.stock ?? 0}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      stock: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 font-mono-num text-sm"
                />
              </div>
            </div>

            {/* Product Type Rule */}
            <div className="p-4 rounded-xl bg-[#EAF7E8]/50 border border-[#003B24]/10 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#003B24]">
                  Button Options (Order Now on Top, Shop Now Below)
                </label>
                <p className="text-[11px] text-[#003B24]/65 mt-0.5">
                  "Order Now" always appears first for direct GENIE BAZAR checkout. Add a partner link below to also offer "Shop Now".
                </p>
              </div>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="product_type"
                    checked={editingProduct.product_type !== 'external'}
                    onChange={() =>
                      setEditingProduct({
                        ...editingProduct,
                        product_type: 'direct',
                      })
                    }
                    className="accent-[#008A2E]"
                  />
                  <span>Direct Product (Optional "Shop Now" Link)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="product_type"
                    checked={editingProduct.product_type === 'external'}
                    onChange={() =>
                      setEditingProduct({
                        ...editingProduct,
                        product_type: 'external',
                      })
                    }
                    className="accent-[#008A2E]"
                  />
                  <span>Dual Button Product (Required "Shop Now" Link)</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Shop Now Partner URL (https://...){editingProduct.product_type === 'external' ? ' *' : ' — optional'}
                </label>
                <input
                  type="url"
                  required={editingProduct.product_type === 'external'}
                  value={editingProduct.external_url || ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      external_url: e.target.value,
                    })
                  }
                  placeholder="https://partner-store.com/product"
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 bg-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={editingProduct.description || ''}
                onChange={(e) =>
                  setEditingProduct({
                    ...editingProduct,
                    description: e.target.value,
                  })
                }
                className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Key Highlights / Specs (one per line)
              </label>
              <textarea
                rows={3}
                value={productDetailsText}
                onChange={(e) => setProductDetailsText(e.target.value)}
                placeholder="40-hour battery life&#10;1-year official warranty"
                className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>

            {/* Multi-image upload */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#003B24]">
                  Product Images
                </span>
                <button
                  type="button"
                  onClick={() => setProductImages((prev) => [...prev, ''])}
                  className="text-xs font-semibold text-[#008A2E] hover:underline cursor-pointer"
                >
                  + Add Gallery Image
                </button>
              </div>
              {productImages.map((imgUrl, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#003B24]/60">
                      Image {idx + 1}
                    </span>
                    {productImages.length > 1 || imgUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setProductImages((prev) =>
                            prev.length > 1
                              ? prev.filter((_, i) => i !== idx)
                              : ['']
                          )
                        }
                        className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        {productImages.length > 1 ? 'Remove Image' : 'Clear Image'}
                      </button>
                    ) : null}
                  </div>
                  <ImageUploadField
                    label=""
                    value={imgUrl}
                    onChange={(nextUrl) =>
                      setProductImages((prev) =>
                        prev.map((u, i) => (i === idx ? nextUrl : u))
                      )
                    }
                    token={token}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center gap-6 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.is_active !== false}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      is_active: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#008A2E]"
                />
                <span>Visible on Storefront</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.is_featured !== false}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      is_featured: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#008A2E]"
                />
                <span>Featured</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#003B24]/10">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="px-5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
              >
                {savingProduct ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* CATEGORY MODAL */}
      {editingCategory ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B24]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveCategory}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#003B24]">
              {editingCategory.id ? 'Edit Category' : 'Add Category'}
            </h2>
            <div>
              <label className="block text-xs font-semibold mb-1">Name *</label>
              <input
                type="text"
                required
                value={editingCategory.name || ''}
                onChange={(e) =>
                  setEditingCategory({ ...editingCategory, name: e.target.value })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input
                type="text"
                value={editingCategory.description || ''}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    description: e.target.value,
                  })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={editingCategory.is_active !== false}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    is_active: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#008A2E]"
              />
              <span>Active</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* HERO SLIDE MODAL */}
      {editingHero ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B24]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveHero}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#003B24]">
              {editingHero.id ? 'Edit Hero Slide' : 'Add Hero Slide'}
            </h2>
            <p className="text-[11px] text-[#003B24]/70 bg-[#EAF7E8] px-3 py-2 rounded-lg">
              Tip: If your uploaded banner image already contains text, price &amp; buttons, leave Description and Optional Button Label blank — the banner will appear cleanly at 100% brightness with no overlaid text.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Heading / Alt Name *</label>
              <input
                type="text"
                required
                value={editingHero.title || ''}
                onChange={(e) =>
                  setEditingHero({ ...editingHero, title: e.target.value })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={editingHero.description || ''}
                onChange={(e) =>
                  setEditingHero({ ...editingHero, description: e.target.value })
                }
                className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>
            <ImageUploadField
              label="Slide Banner Image *"
              value={editingHero.image_url || ''}
              onChange={(url) => setEditingHero({ ...editingHero, image_url: url })}
              token={token}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Optional Button Label
                </label>
                <input
                  type="text"
                  value={editingHero.button_text || ''}
                  onChange={(e) =>
                    setEditingHero({ ...editingHero, button_text: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Destination Link
                </label>
                <input
                  type="text"
                  value={editingHero.button_link || ''}
                  onChange={(e) =>
                    setEditingHero({ ...editingHero, button_link: e.target.value })
                  }
                  placeholder="#featured-products or https://..."
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={editingHero.is_active !== false}
                onChange={(e) =>
                  setEditingHero({ ...editingHero, is_active: e.target.checked })
                }
                className="w-4 h-4 accent-[#008A2E]"
              />
              <span>Active on Homepage</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingHero(null)}
                className="px-4 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Slide
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* PROMO SLIDE MODAL */}
      {editingPromo ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B24]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSavePromo}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#003B24]">
              {editingPromo.id ? 'Edit Promotional Slide' : 'Add Promotional Slide'}
            </h2>
            <p className="text-[11px] text-[#003B24]/70 bg-[#EAF7E8] px-3 py-2 rounded-lg">
              Tip: Leave Subtitle and Button Label blank if your uploaded banner image already includes text and buttons.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Title / Alt Name *</label>
              <input
                type="text"
                required
                value={editingPromo.title || ''}
                onChange={(e) =>
                  setEditingPromo({ ...editingPromo, title: e.target.value })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Subtitle</label>
              <textarea
                rows={2}
                value={editingPromo.subtitle || ''}
                onChange={(e) =>
                  setEditingPromo({ ...editingPromo, subtitle: e.target.value })
                }
                className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
              />
            </div>
            <ImageUploadField
              label="Banner Image *"
              value={editingPromo.image_url || ''}
              onChange={(url) => setEditingPromo({ ...editingPromo, image_url: url })}
              token={token}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Button Label
                </label>
                <input
                  type="text"
                  value={editingPromo.link_text || ''}
                  onChange={(e) =>
                    setEditingPromo({ ...editingPromo, link_text: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Link URL
                </label>
                <input
                  type="text"
                  value={editingPromo.link_url || ''}
                  onChange={(e) =>
                    setEditingPromo({ ...editingPromo, link_url: e.target.value })
                  }
                  placeholder="#featured-products or https://..."
                  className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={editingPromo.is_active !== false}
                onChange={(e) =>
                  setEditingPromo({ ...editingPromo, is_active: e.target.checked })
                }
                className="w-4 h-4 accent-[#008A2E]"
              />
              <span>Visible</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPromo(null)}
                className="px-4 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Promo
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
