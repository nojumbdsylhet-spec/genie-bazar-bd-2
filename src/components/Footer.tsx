import { Clock, Globe, Mail, MapPin, Phone } from 'lucide-react';
import type { PublicSettings } from '../types.ts';
import type { ActiveView } from './Header.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface FooterProps {
  settings: PublicSettings;
  onLogoClick: () => void;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
}

export function Footer({ settings, onLogoClick, onNavigate }: FooterProps) {
  return (
    <footer
      id="site-footer"
      className="bg-[#003B24] text-white border-t border-[#008A2E]/40"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand & About */}
          <div className="space-y-4">
            <button
              type="button"
              onClick={onLogoClick}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              {settings.site_logo ? (
                <ResilientImage
                  src={settings.site_logo}
                  alt={settings.site_name}
                  className="h-9 w-auto max-w-[140px] object-contain bg-white rounded p-1"
                />
              ) : (
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#008A2E] text-white font-display font-bold text-lg">
                  G
                </span>
              )}
              <span className="font-display font-bold text-xl tracking-tight text-white">
                {settings.site_name}
              </span>
            </button>
            <p className="text-sm text-white/80 leading-relaxed">
              {settings.about_text}
            </p>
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
                  onClick={() => onNavigate('home')}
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
                  onClick={() => onNavigate('track')}
                  className="hover:text-[#FFD43B] transition-colors cursor-pointer"
                >
                  Track Your Order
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
                <a
                  href="https://genie-bazar-bd.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FFD43B] transition-colors break-all"
                >
                  https://genie-bazar-bd.vercel.app/
                </a>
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

        <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/70">
          <p>{settings.copyright_text}</p>
          <p>Nationwide Delivery Across Bangladesh</p>
        </div>
      </div>
    </footer>
  );
}
