import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnnouncementBar } from './components/AnnouncementBar.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type ActiveView } from './components/Header.tsx';
import { HeroAndCategories } from './components/HeroAndCategories.tsx';
import { ProductDetailsView } from './components/ProductDetailsView.tsx';
import { ProductGrid } from './components/ProductGrid.tsx';
import { PromoBanner } from './components/PromoBanner.tsx';
import { TrackOrderView } from './components/TrackOrderView.tsx';
import { AdminAuthView } from './components/admin/AdminAuthView.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { isSafeHttpOrLocalUrl } from './lib/format.ts';
import type { CartItem, Product, StorefrontPayload } from './types.ts';

const CART_STORAGE_KEY = 'geniebazar_cart_v1';

export default function App() {
  const [storefront, setStorefront] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [activeView, setActiveView] = useState<ActiveView>('home');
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

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  const fetchStorefront = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) throw new Error('Failed to load store data.');
      const data = (await res.json()) as StorefrontPayload;
      setStorefront(data);
      if (data.settings?.site_name) {
        document.title = `${data.settings.site_name} — Modern Everyday Essentials & Curated Retail`;
      }
    } catch {
      setLoadError('Unable to load GENIE BAZAR. Please retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStorefront();
  }, [fetchStorefront]);

  // Sync cart items with latest product stock/price when storefront reloads
  useEffect(() => {
    if (!storefront) return;
    setCart((prev) =>
      prev
        .map((item) => {
          const fresh = storefront.products.find((p) => p.id === item.product.id);
          if (!fresh || !fresh.is_active || fresh.product_type !== 'direct') {
            return null;
          }
          const clampedQty = Math.min(item.quantity, Math.max(1, fresh.stock));
          return { product: fresh, quantity: clampedQty };
        })
        .filter((i): i is CartItem => i !== null && i.product.stock > 0)
    );
  }, [storefront]);

  const handleNavigate = (view: ActiveView, sectionId?: string) => {
    setActiveView(view);
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Logo Click Rule:
  // - If on any other page: navigate to homepage
  // - If already on homepage: refresh the homepage
  const handleLogoClick = () => {
    if (activeView !== 'home') {
      setActiveView('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setSelectedCategoryId(null);
      setSearchQuery('');
      setSortBy('featured');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      fetchStorefront();
    }
  };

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
    if (product.product_type !== 'direct' || product.stock <= 0) return;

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

    if (openCheckoutDirectly) {
      setCartOpen(false);
      handleNavigate('checkout');
    } else {
      setCartOpen(true);
    }
  };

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
    const q = searchQuery.trim().toLowerCase();
    const list = storefront.products.filter((p) => {
      if (selectedCategoryId !== null && p.category_id !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [storefront, selectedCategoryId, searchQuery, sortBy]);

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
        <p className="font-display text-lg font-semibold text-[#003B24] mb-3">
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

  // Dedicated Admin Portal / Dashboard View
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
        onLogout={() => {
          setAdminToken('');
          setAdminEmail('');
        }}
        onTokenRotated={(nextToken) => setAdminToken(nextToken)}
        onBackToStore={() => {
          handleNavigate('home');
        }}
        onRefreshStorefront={fetchStorefront}
        onPatchStorefront={(patch) =>
          setStorefront((prev) => (prev ? { ...prev, ...patch } : prev))
        }
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#003B24]">
      {/* 1. Top Announcement Bar */}
      <AnnouncementBar
        enabled={storefront.settings.announcement_enabled}
        text={storefront.settings.announcement_text}
      />

      {/* 2 & 3. Header + Navigation Menu */}
      <Header
        settings={storefront.settings}
        activeView={activeView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLogoClick={handleLogoClick}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        isAdminLoggedIn={Boolean(adminToken)}
      />

      <div className="flex-1">
        {activeView === 'home' ? (
          <main>
            {/* 4 & 5. Category Section / Sidebar + Main Hero Slider */}
            <HeroAndCategories
              categories={storefront.categories}
              products={storefront.products}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={(id) => {
                setSelectedCategoryId(id);
                const el = document.getElementById('featured-products');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              heroSlides={storefront.heroSlides}
              onSlideLink={handleSlideLink}
            />

            {/* 6. Promotional Offer Banner (single wide unified banner) */}
            <PromoBanner
              promoSlides={storefront.promoSlides}
              onSlideLink={handleSlideLink}
            />

            {/* 7. Featured Products */}
            <ProductGrid
              products={filteredProducts}
              categories={storefront.categories}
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
          </main>
        ) : null}

        {activeView === 'product' && selectedProduct ? (
          <ProductDetailsView
            product={selectedProduct}
            relatedProducts={relatedProducts}
            settings={storefront.settings}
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
      </div>

      {/* 8. Footer */}
      <Footer
        settings={storefront.settings}
        onLogoClick={handleLogoClick}
        onNavigate={handleNavigate}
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
    </div>
  );
}
