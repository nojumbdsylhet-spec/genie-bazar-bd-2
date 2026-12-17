import {
  Gamepad2,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import type { PublicAnalyticsSummary, PublicSettings } from '../types.ts';

export type ActiveView =
  | 'home'
  | 'product'
  | 'checkout'
  | 'track'
  | 'gaming'
  | 'admin';

interface HeaderProps {
  settings: PublicSettings;
  activeView: ActiveView;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onLogoClick: () => void;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  isAdminLoggedIn: boolean;
  analyticsSummary?: PublicAnalyticsSummary | null;
}

export function Header({
  settings,
  activeView,
  searchQuery,
  onSearchChange,
  onLogoClick,
  onNavigate,
  cartCount,
  onOpenCart,
  isAdminLoggedIn,
  analyticsSummary,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const validLogoSrc =
    settings.site_logo && isSafeHttpOrLocalUrl(settings.site_logo)
      ? settings.site_logo
      : '';

  useEffect(() => {
    setLogoError(false);
  }, [validLogoSrc]);

  const handleNavClick = (view: ActiveView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#003B24]/10">
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-14 sm:h-16">
          {/* Logo (navigates and replaces current location with domain home) */}
          <a
            href="https://genie-bazar-bd.vercel.app/"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              window.location.replace('https://genie-bazar-bd.vercel.app/');
            }}
            className="flex items-center gap-2 text-left min-w-0 shrink group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#008A2E] rounded-md"
            aria-label={`${settings.site_name} home`}
          >
            {validLogoSrc && !logoError ? (
              <img
                src={validLogoSrc}
                alt={settings.site_name}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-9 sm:h-11 w-auto max-w-[160px] sm:max-w-[200px] object-contain shrink-0"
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
          <div className="hidden md:flex flex-1 max-w-sm lg:max-w-md mx-2 lg:mx-4">
            <label htmlFor="gb-desktop-search" className="sr-only">
              Search products
            </label>
            <div className="relative w-full">
              <Search
                className="w-4 h-4 text-[#003B24]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="gb-desktop-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (activeView !== 'home') {
                    onNavigate('home', 'featured-products');
                  }
                }}
                placeholder="Search products, categories..."
                className="w-full h-10 pl-10 pr-4 text-sm bg-[#EAF7E8]/55 border border-[#003B24]/15 rounded-lg text-[#003B24] placeholder:text-[#003B24]/45 focus:bg-white focus:border-[#008A2E] focus:outline-none transition-colors"
              />
            </div>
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

            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-2 sm:px-3 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] hover:text-[#008A2E] transition-colors cursor-pointer"
              aria-label={isAdminLoggedIn ? 'Open Admin Dashboard' : 'Admin Account'}
              title={isAdminLoggedIn ? 'Admin Dashboard' : 'Admin Login'}
            >
              <User className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap">
                {isAdminLoggedIn ? 'Dashboard' : 'Account'}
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

        {/* Mobile Search Bar + Live Online Readout */}
        <div className="md:hidden pb-2.5 space-y-1.5">
          <div className="relative w-full">
            <Search
              className="w-4 h-4 text-[#003B24]/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeView !== 'home') {
                  onNavigate('home', 'featured-products');
                }
              }}
              placeholder="Search products..."
              className="w-full h-9 pl-9 pr-3 text-sm bg-[#EAF7E8]/55 border border-[#003B24]/15 rounded-lg text-[#003B24] placeholder:text-[#003B24]/45 focus:bg-white focus:border-[#008A2E] focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#003B24]/80 font-mono-num px-0.5">
            {analyticsSummary ? (
              <span className="inline-flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-[#008A2E] animate-pulse shrink-0" aria-hidden="true" />
                Online: {analyticsSummary.online_visitors} · Today:{' '}
                {analyticsSummary.today_visitors.toLocaleString('en-US')}
              </span>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => handleNavClick('gaming')}
              className="inline-flex items-center gap-1 font-sans font-semibold text-[#008A2E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Gaming Zone</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tablet & Desktop Navigation Menu Row */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:block bg-[#EAF7E8]/60 border-t border-[#003B24]/10"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4">
          <div className="flex items-center md:gap-4 lg:gap-6 text-[13px] lg:text-sm font-medium text-[#003B24]">
            <a
              href="https://genie-bazar-bd.vercel.app/"
              onClick={() => setMobileMenuOpen(false)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'home'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              Home
            </a>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'featured-products')}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#008A2E] transition-colors cursor-pointer"
            >
              Shop Products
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
              onClick={() => handleNavClick('admin')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeView === 'admin'
                  ? 'border-[#008A2E] text-[#008A2E] font-semibold'
                  : 'border-transparent hover:text-[#008A2E]'
              }`}
            >
              Admin Portal
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#003B24]/75 whitespace-nowrap shrink-0">
            {analyticsSummary ? (
              <span
                className="inline-flex items-center gap-1.5 font-mono-num text-[#003B24]"
                title={`Online: ${analyticsSummary.online_visitors} | Unique Visitors: ${analyticsSummary.total_unique_visitors} | Page Views: ${analyticsSummary.total_page_views}`}
              >
                <span className="w-2 h-2 rounded-full bg-[#008A2E] animate-pulse" aria-hidden="true" />
                <span>Online: {analyticsSummary.online_visitors}</span>
                <span className="hidden lg:inline">
                  · Visitors: {analyticsSummary.total_unique_visitors.toLocaleString('en-US')}
                </span>
              </span>
            ) : null}
            <span className="hidden xl:inline text-[#003B24]/65">
              Free delivery over {settings.currency_symbol}
              {settings.free_delivery_threshold.toLocaleString('en-US')}
            </span>
          </div>
        </div>
      </nav>

      {/* Mobile Dropdown Navigation Menu */}
      {mobileMenuOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden bg-white border-t border-[#003B24]/10 px-4 py-3 space-y-1 shadow-lg"
        >
          <a
            href="https://genie-bazar-bd.vercel.app/"
            onClick={() => setMobileMenuOpen(false)}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            Home
          </a>
          <button
            type="button"
            onClick={() => handleNavClick('home', 'featured-products')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            Shop Products
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('gaming')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] flex items-center gap-2 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4" aria-hidden="true" />
            <span>Gaming Zone</span>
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
          <button
            type="button"
            onClick={() => handleNavClick('admin')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#008A2E] hover:bg-[#EAF7E8] cursor-pointer"
          >
            {isAdminLoggedIn ? 'Admin Dashboard' : 'Admin Portal'}
          </button>
        </nav>
      ) : null}
    </header>
  );
}
