import {
  BookOpen,
  ChevronDown,
  Clock,
  CloudSun,
  Film,
  Gamepad2,
  Heart,
  Menu,
  Newspaper,
  Puzzle,
  Search,
  ShoppingBag,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEFAULT_BRAND_LOGO, resolveBrandLogoUrl } from '../lib/brand.ts';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { buildShareUrl } from '../lib/share.ts';
import type {
  Category,
  CommunityFeatureFlags,
  Product,
  PublicSettings,
  RegisteredCustomer,
} from '../types.ts';
import { CategoriesModal } from './CategoriesModal.tsx';
import { PWAInstallButton } from './PWAInstallBanner.tsx';
import { SmartSearchBox } from './SmartSearchBox.tsx';
import { ShareModalTrigger } from './UniversalShare.tsx';

export type ActiveView =
  | 'home'
  | 'product'
  | 'checkout'
  | 'track'
  | 'account'
  | 'unsubscribe'
  | 'gaming'
  | 'prayer'
  | 'quiz'
  | 'weather'
  | 'puzzle'
  | 'news'
  | 'download'
  | 'reels'
  | 'wishlist'
  | 'admin';

interface HeaderProps {
  settings: PublicSettings;
  featureFlags: CommunityFeatureFlags;
  activeView: ActiveView;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit?: (q: string) => void;
  products?: Product[];
  categories?: Category[];
  onSelectProduct?: (product: Product) => void;
  onSelectCategory?: (categoryId: number | null) => void;
  onJumpToProductsSection?: (sectionId: 'featured-products' | 'shop-now-products') => void;
  onLogoClick: () => void;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
  cartCount: number;
  wishlistCount?: number;
  onOpenCart: () => void;
  isAdminLoggedIn: boolean;
  customer?: RegisteredCustomer | null;
}

export function Header({
  settings,
  featureFlags,
  activeView,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  products = [],
  categories = [],
  onSelectProduct,
  onSelectCategory,
  onJumpToProductsSection,
  onLogoClick,
  onNavigate,
  cartCount,
  wishlistCount = 0,
  onOpenCart,
  isAdminLoggedIn,
  customer,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const resolvedLogo = resolveBrandLogoUrl(settings.site_logo);
  const validLogoSrc =
    resolvedLogo && isSafeHttpOrLocalUrl(resolvedLogo)
      ? resolvedLogo
      : DEFAULT_BRAND_LOGO;

  useEffect(() => {
    setLogoError(false);
  }, [validLogoSrc]);

  const handleNavClick = (view: ActiveView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  const currentShareTarget =
    activeView === 'download' ||
    activeView === 'gaming' ||
    activeView === 'prayer' ||
    activeView === 'quiz' ||
    activeView === 'weather' ||
    activeView === 'puzzle' ||
    activeView === 'news' ||
    activeView === 'track'
      ? { view: activeView }
      : { view: 'home' as const };
  const currentShareUrl = buildShareUrl(currentShareTarget);
  const currentShareTitle = `${settings.site_name} — Smart Shopping & More`;
  const currentShareText = `${settings.site_name} ওয়েবসাইটটি দেখুন—শপিং, অফার, গেমিং জোন, নামাজের সময়সূচি, ডেইলি নিউজ ও অফিসিয়াল Android App!`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#003B24]/10">
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-14 sm:h-16">
          {/* Logo navigates directly to root domain homepage with a fresh reload */}
          <a
            href="/"
            onClick={(e) => {
              setMobileMenuOpen(false);
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                onLogoClick();
              }
            }}
            className="flex items-center gap-2 text-left min-w-0 shrink group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#008A2E] rounded-md"
            aria-label={`${settings.site_name} home`}
          >
            {!logoError ? (
              <img
                src={validLogoSrc}
                alt={settings.site_name}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-10 sm:h-12 w-auto max-w-[168px] sm:max-w-[215px] object-contain shrink-0"
              />
            ) : (
              <>
                <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#008A2E] text-white font-display font-bold text-base sm:text-lg tracking-tight group-hover:bg-[#003B24] transition-colors shrink-0">
                  G
                </span>
                <span className="font-display font-bold text-base sm:text-xl tracking-tight text-[#003B24] truncate">
                  {settings.site_name}
                </span>
              </>
            )}
          </a>

          {/* Search Bar (Tablet & Desktop) */}
          <div className="hidden md:flex flex-1 max-w-sm lg:max-w-lg mx-2 lg:mx-4">
            <SmartSearchBox
              id="gb-desktop-search"
              value={searchQuery}
              products={products}
              categories={categories}
              currencySymbol={settings.currency_symbol}
              placeholder="Search products, brands, categories... (বাংলা / English)"
              onChange={(val) => {
                onSearchChange(val);
              }}
              onSubmitSearch={(q) => {
                if (onSearchSubmit) {
                  onSearchSubmit(q);
                } else {
                  onSearchChange(q);
                  onNavigate('home', 'featured-products');
                }
              }}
              onSelectProduct={(p) => {
                if (onSelectProduct) onSelectProduct(p);
                else onNavigate('home', 'featured-products');
              }}
              onSelectCategory={(cid) => {
                if (onSelectCategory) onSelectCategory(cid);
                else onNavigate('home', 'featured-products');
              }}
            />
          </div>

          {/* Account + Cart + Mobile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('track')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-2 text-xs lg:text-sm font-medium text-[#003B24] hover:text-[#008A2E] rounded-lg hover:bg-[#EAF7E8] transition-colors whitespace-nowrap cursor-pointer"
            >
              Track Order
            </button>

            <ShareModalTrigger
              url={currentShareUrl}
              title={currentShareTitle}
              text={currentShareText}
              label="Share"
              modalTag={`${settings.site_name} শেয়ার করুন`}
              variant="outline"
              size="sm"
              ariaLabel="Share GENIE BAZAR website"
              className="w-9 px-0 sm:w-auto sm:h-10 sm:px-2.5 [&_span]:hidden sm:[&_span]:inline"
            />

            <button
              type="button"
              onClick={() => handleNavClick('account')}
              className={`inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2 sm:px-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeView === 'account'
                  ? 'bg-[#EAF7E8] text-[#008A2E]'
                  : 'text-[#003B24] hover:bg-[#EAF7E8] hover:text-[#008A2E]'
              }`}
              aria-label={customer ? `My Account (${customer.full_name})` : 'Sign In or Sign Up'}
              title={customer ? `My Account (${customer.full_name})` : 'Customer Sign In / Sign Up'}
            >
              <User className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap max-w-[130px] truncate">
                {customer ? customer.full_name.split(' ')[0] || 'My Account' : 'Sign In / Sign Up'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="relative inline-flex items-center justify-center gap-1.5 sm:gap-2 h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg bg-[#008A2E] text-white hover:bg-[#003B24] transition-colors cursor-pointer"
              aria-label={`Shopping cart with ${cartCount} items`}
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span className="text-sm font-medium hidden sm:inline">Cart</span>
              <span className="min-w-[18px] sm:min-w-[20px] h-5 px-1 inline-flex items-center justify-center rounded bg-[#FFD43B] text-[#003B24] font-mono-num text-xs font-bold">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar + Quick Feature Strip */}
        <div className="md:hidden pb-2.5 space-y-1.5">
          <SmartSearchBox
            id="gb-mobile-search"
            compact
            value={searchQuery}
            products={products}
            categories={categories}
            currencySymbol={settings.currency_symbol}
            placeholder="Search products (বাংলা / English)..."
            onChange={(val) => {
              onSearchChange(val);
            }}
            onSubmitSearch={(q) => {
              if (onSearchSubmit) {
                onSearchSubmit(q);
              } else {
                onSearchChange(q);
                onNavigate('home', 'featured-products');
              }
            }}
            onSelectProduct={(p) => {
              if (onSelectProduct) onSelectProduct(p);
              else onNavigate('home', 'featured-products');
            }}
            onSelectCategory={(cid) => {
              if (onSelectCategory) onSelectCategory(cid);
              else onNavigate('home', 'featured-products');
            }}
          />
          <div className="flex items-center gap-3 text-[11px] text-[#003B24]/80 px-0.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => handleNavClick('gaming')}
                className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Gaming Zone</span>
              </button>
              {featureFlags.prayer_times_enabled ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('prayer')}
                  className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prayer Times</span>
                </button>
              ) : null}
              {featureFlags.daily_quiz_enabled ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('quiz')}
                  className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Daily Quiz</span>
                </button>
              ) : null}
              {featureFlags.weather_update_enabled ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('weather')}
                  className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CloudSun className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Weather Update</span>
                </button>
              ) : null}
              {featureFlags.puzzle_zone_enabled ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('puzzle')}
                  className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Puzzle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Puzzle Zone</span>
                </button>
              ) : null}
              {featureFlags.daily_news_enabled ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('news')}
                  className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Daily News</span>
                </button>
              ) : null}
          </div>
        </div>
      </div>

      {/* Tablet & Desktop Navigation Menu Row */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:block bg-[#EAF7E8]/60 border-t border-[#003B24]/10"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4">
          <div className="flex items-center md:gap-4 lg:gap-5 text-[13px] lg:text-sm font-medium text-[#003B24] overflow-x-auto flex-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLogoClick();
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'home'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setCategoriesOpen(true)}
              aria-expanded={categoriesOpen}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#008A2E] transition-colors cursor-pointer"
            >
              <span>Shop Products</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  categoriesOpen ? 'rotate-180 text-[#008A2E]' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('reels')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'reels'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              <Film className="w-4 h-4" aria-hidden="true" />
              <span>Reels</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('wishlist')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'wishlist'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              <Heart className="w-4 h-4" aria-hidden="true" />
              <span>Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('gaming')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'gaming'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              <Gamepad2 className="w-4 h-4" aria-hidden="true" />
              <span>Gaming Zone</span>
            </button>
            {featureFlags.prayer_times_enabled ? (
              <button
                type="button"
                onClick={() => handleNavClick('prayer')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeView === 'prayer'
                    ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                    : 'border-transparent hover:text-[#008A2E]'
                }`}
              >
                <Clock className="w-4 h-4" aria-hidden="true" />
                <span>Prayer Times</span>
              </button>
            ) : null}
            {featureFlags.daily_quiz_enabled ? (
              <button
                type="button"
                onClick={() => handleNavClick('quiz')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeView === 'quiz'
                    ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                    : 'border-transparent hover:text-[#008A2E]'
                }`}
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>Daily Quiz</span>
              </button>
            ) : null}
            {featureFlags.weather_update_enabled ? (
              <button
                type="button"
                onClick={() => handleNavClick('weather')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeView === 'weather'
                    ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                    : 'border-transparent hover:text-[#008A2E]'
                }`}
              >
                <CloudSun className="w-4 h-4" aria-hidden="true" />
                <span>Weather Update</span>
              </button>
            ) : null}
            {featureFlags.puzzle_zone_enabled ? (
              <button
                type="button"
                onClick={() => handleNavClick('puzzle')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeView === 'puzzle'
                    ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                    : 'border-transparent hover:text-[#008A2E]'
                }`}
              >
                <Puzzle className="w-4 h-4" aria-hidden="true" />
                <span>Puzzle Zone</span>
              </button>
            ) : null}
            {featureFlags.daily_news_enabled ? (
              <button
                type="button"
                onClick={() => handleNavClick('news')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeView === 'news'
                    ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                    : 'border-transparent hover:text-[#008A2E]'
                }`}
              >
                <Newspaper className="w-4 h-4" aria-hidden="true" />
                <span>Daily News</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => handleNavClick('track')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'track'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              Order Tracking
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'site-footer')}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#008A2E] transition-colors cursor-pointer"
            >
              Contact &amp; Support
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('download')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'download'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              <Smartphone className="w-4 h-4" aria-hidden="true" />
              <span>Download App</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'admin'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              {isAdminLoggedIn ? 'Admin Dashboard' : 'Admin Portal'}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Dropdown Navigation Menu */}
      {mobileMenuOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden bg-white border-t border-[#003B24]/10 px-4 py-3 space-y-1 shadow-lg"
        >
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onLogoClick();
            }}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setCategoriesOpen(true);
            }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] flex items-center justify-between cursor-pointer"
          >
            <span>Shop Products</span>
            <ChevronDown className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('reels')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
          >
            <Film className="w-4 h-4" aria-hidden="true" />
            <span>Shopping Reels</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('wishlist')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
          >
            <Heart className="w-4 h-4 text-red-500" aria-hidden="true" />
            <span>Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('gaming')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4" aria-hidden="true" />
            <span>Gaming Zone</span>
          </button>
          {featureFlags.prayer_times_enabled ? (
            <button
              type="button"
              onClick={() => handleNavClick('prayer')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Prayer Times</span>
            </button>
          ) : null}
          {featureFlags.daily_quiz_enabled ? (
            <button
              type="button"
              onClick={() => handleNavClick('quiz')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Daily Quiz</span>
            </button>
          ) : null}
          {featureFlags.weather_update_enabled ? (
            <button
              type="button"
              onClick={() => handleNavClick('weather')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
            >
              <CloudSun className="w-4 h-4" aria-hidden="true" />
              <span>Weather Update</span>
            </button>
          ) : null}
          {featureFlags.puzzle_zone_enabled ? (
            <button
              type="button"
              onClick={() => handleNavClick('puzzle')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
            >
              <Puzzle className="w-4 h-4" aria-hidden="true" />
              <span>Puzzle Zone</span>
            </button>
          ) : null}
          {featureFlags.daily_news_enabled ? (
            <button
              type="button"
              onClick={() => handleNavClick('news')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
            >
              <Newspaper className="w-4 h-4" aria-hidden="true" />
              <span>Daily News</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => handleNavClick('account')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] cursor-pointer"
          >
            {customer ? `My Account (${customer.full_name})` : 'Sign In / Sign Up'}
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('track')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            Order Tracking
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('home', 'site-footer')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            Contact &amp; Support
          </button>
          <PWAInstallButton compact className="w-full" />
          <button
            type="button"
            onClick={() => handleNavClick('download')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
          >
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Download App</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('admin')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            {isAdminLoggedIn ? 'Admin Dashboard' : 'Admin Portal'}
          </button>
        </nav>
      ) : null}
      <CategoriesModal
        open={categoriesOpen}
        categories={categories}
        products={products}
        onClose={() => setCategoriesOpen(false)}
        onSelectCategory={(categoryId) => {
          if (onSelectCategory) {
            onSelectCategory(categoryId);
          } else {
            handleNavClick('home', 'featured-products');
          }
        }}
        onJumpSection={(sectionId) => {
          if (onJumpToProductsSection) {
            onJumpToProductsSection(sectionId);
          } else {
            onSearchChange('');
            if (onSelectCategory) onSelectCategory(null);
            handleNavClick('home', sectionId);
          }
        }}
      />
    </header>
  );
}
