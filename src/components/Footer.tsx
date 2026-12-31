import { Clock, Globe, Mail, MapPin, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEFAULT_BRAND_LOGO, resolveBrandLogoUrl } from '../lib/brand.ts';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { buildShareUrl } from '../lib/share.ts';
import type { PublicAnalyticsSummary, PublicSettings } from '../types.ts';
import type { ActiveView } from './Header.tsx';
import { ShareModalTrigger } from './UniversalShare.tsx';

interface FooterProps {
  settings: PublicSettings;
  onLogoClick: () => void;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
  analyticsSummary?: PublicAnalyticsSummary | null;
}

export function Footer({
  settings,
  onLogoClick,
  onNavigate,
  analyticsSummary,
}: FooterProps) {
  const [logoError, setLogoError] = useState(false);

  const resolvedLogo = resolveBrandLogoUrl(settings.site_logo);
  const validLogoSrc =
    resolvedLogo && isSafeHttpOrLocalUrl(resolvedLogo)
      ? resolvedLogo
      : DEFAULT_BRAND_LOGO;

  useEffect(() => {
    setLogoError(false);
  }, [validLogoSrc]);

  return (
    <footer
      id="site-footer"
      className="bg-[#003B24] text-white border-t border-[#008A2E]/40"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand & About */}
          <div className="space-y-4">
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onLogoClick();
                }
              }}
              className="inline-flex items-center gap-2.5 text-left cursor-pointer"
              aria-label={`${settings.site_name} home`}
            >
              {!logoError ? (
                <img
                  src={validLogoSrc}
                  alt={settings.site_name}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-12 sm:h-14 w-auto max-w-[210px] object-contain bg-white rounded-lg px-2.5 py-1.5 shadow-sm"
                />
              ) : (
                <>
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#008A2E] text-white font-display font-bold text-lg">
                    G
                  </span>
                  <span className="font-display font-bold text-xl tracking-tight text-white">
                    {settings.site_name}
                  </span>
                </>
              )}
            </a>
            <p className="text-sm text-white/80 leading-relaxed">
              {settings.about_text}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <ShareModalTrigger
                url={buildShareUrl({ view: 'home' })}
                title={`${settings.site_name} — Official Online Store`}
                text={`${settings.site_name} ওয়েবসাইটে ভিজিট করুন—সেরা পণ্য, অফার, গেমিং জোন ও Android App এক জায়গায়:`}
                label="Share Website"
                modalTag={`${settings.site_name} ওয়েবসাইট শেয়ার`}
                variant="dark-outline"
                size="sm"
                ariaLabel={`Share ${settings.site_name} website`}
              />
              <ShareModalTrigger
                url={buildShareUrl({ view: 'download' })}
                title={`${settings.site_name} Android App — Official Download`}
                text={`${settings.site_name}-এর অফিসিয়াল Android App ডাউনলোড করুন সরাসরি ওয়েবসাইট থেকে:`}
                label="Share App"
                modalTag={`${settings.site_name} অ্যাপ শেয়ার`}
                variant="dark-outline"
                size="sm"
                ariaLabel={`Share ${settings.site_name} Android App download page`}
              />
            </div>
          </div>

          {/* Important Links */}
          <div>
            <h3 className="font-display font-semibold text-base text-[#FFD43B] mb-4">
              Important Links
            </h3>
            <ul className="space-y-2.5 text-sm text-white/80">
              <li>
                <button
                  type="button"
                  onClick={onLogoClick}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'featured-products')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Featured Products
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('gaming')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Gaming Zone
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  My Account / Sign Up
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Track Your Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('download')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Download Android App
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Admin Dashboard
                </button>
              </li>
            </ul>
          </div>

          {/* Contact Information */}
          <div>
            <h3 className="font-display font-semibold text-base text-[#FFD43B] mb-4">
              Contact Information
            </h3>
            <ul className="space-y-3 text-sm text-white/80">
              {settings.contact_phone ? (
                <li className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{settings.contact_phone}</span>
                </li>
              ) : null}
              {settings.contact_email ? (
                <li className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{settings.contact_email}</span>
                </li>
              ) : null}
              {settings.contact_address ? (
                <li className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{settings.contact_address}</span>
                </li>
              ) : null}
              <li className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={onLogoClick}
                  className="hover:text-[#FFD43B] transition-colors text-left cursor-pointer"
                >
                  {settings.site_name} Official Storefront
                </button>
              </li>
            </ul>
          </div>

          {/* Customer Support */}
          <div>
            <h3 className="font-display font-semibold text-base text-[#FFD43B] mb-4">
              Customer Support
            </h3>
            <div className="space-y-3 text-sm text-white/80">
              {settings.support_hours ? (
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{settings.support_hours}</span>
                </div>
              ) : null}
              <p className="leading-relaxed">
                Need help with an existing order? Use our Order Tracking portal with your Order ID and checkout phone number for real-time status updates.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="inline-flex items-center px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#FFD43B] hover:text-[#003B24] transition-colors cursor-pointer"
              >
                Track Order Status
              </button>
            </div>
          </div>
        </div>

        {/* Live Store Visitor & Game Statistics Strip */}
        {analyticsSummary ? (
          <div className="mt-10 pt-6 border-t border-white/15">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-left">
              <div className="rounded-lg bg-white/6 border border-white/10 px-3.5 py-2.5">
                <span className="text-[11px] text-white/65 block">Live Online</span>
                <span className="font-mono-num text-base font-bold text-[#FFD43B] inline-flex items-center gap-1.5 mt-0.5">
                  <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" aria-hidden="true" />
                  {analyticsSummary.online_visitors}
                </span>
              </div>
              <div className="rounded-lg bg-white/6 border border-white/10 px-3.5 py-2.5">
                <span className="text-[11px] text-white/65 block">Today&apos;s Visitors</span>
                <span className="font-mono-num text-base font-bold text-white mt-0.5 block">
                  {analyticsSummary.today_visitors.toLocaleString('en-US')}
                </span>
              </div>
              <div className="rounded-lg bg-white/6 border border-white/10 px-3.5 py-2.5">
                <span className="text-[11px] text-white/65 block">Weekly Visitors</span>
                <span className="font-mono-num text-base font-bold text-white mt-0.5 block">
                  {analyticsSummary.weekly_visitors.toLocaleString('en-US')}
                </span>
              </div>
              <div className="rounded-lg bg-white/6 border border-white/10 px-3.5 py-2.5">
                <span className="text-[11px] text-white/65 block">Monthly Visitors</span>
                <span className="font-mono-num text-base font-bold text-white mt-0.5 block">
                  {analyticsSummary.monthly_visitors.toLocaleString('en-US')}
                </span>
              </div>
              <div className="rounded-lg bg-white/6 border border-white/10 px-3.5 py-2.5">
                <span className="text-[11px] text-white/65 block">Total Unique Visitors</span>
                <span className="font-mono-num text-base font-bold text-white mt-0.5 block">
                  {analyticsSummary.total_unique_visitors.toLocaleString('en-US')}
                </span>
              </div>
              <div className="rounded-lg bg-white/6 border border-white/10 px-3.5 py-2.5">
                <span className="text-[11px] text-white/65 block">Page Views · Games</span>
                <span className="font-mono-num text-base font-bold text-white mt-0.5 block">
                  {analyticsSummary.total_page_views.toLocaleString('en-US')} ·{' '}
                  {analyticsSummary.total_game_plays.toLocaleString('en-US')}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <div className="mt-8 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/70">
          <p>{settings.copyright_text}</p>
          <p>Nationwide Delivery Across Bangladesh</p>
        </div>
      </div>
    </footer>
  );
}
