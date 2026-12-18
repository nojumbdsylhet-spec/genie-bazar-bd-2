import { Eye, Truck, Users } from 'lucide-react';
import type { PublicAnalyticsSummary } from '../types.ts';

interface AnnouncementBarProps {
  enabled: boolean;
  text: string;
  analyticsSummary?: PublicAnalyticsSummary | null;
  freeDeliveryThreshold?: number;
}

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function toBengaliNumber(value: number): string {
  return value
    .toLocaleString('en-US')
    .replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function AnnouncementBar({
  enabled,
  text,
  analyticsSummary,
  freeDeliveryThreshold = 2500,
}: AnnouncementBarProps) {
  const showVisitorCounter = Boolean(analyticsSummary);
  const threshold = Number.isFinite(freeDeliveryThreshold) ? freeDeliveryThreshold : 2500;
  const offerText =
    threshold > 0
      ? `৳${toBengaliNumber(threshold)}-এর বেশি অর্ডারে সারা বাংলাদেশে ফ্রি ডেলিভারি।`
      : text.trim();

  if (!enabled && !showVisitorCounter && !offerText) return null;

  return (
    <div
      className="w-full bg-[#003B24] text-[#FFFFFF] border-b border-[#008A2E]/40"
      role="region"
      aria-label="Store announcement and live visitor counter"
    >
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-1.5 sm:py-2 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-5 text-[11px] sm:text-xs">
        {/* Left: Live Online Visitor Counter & Visit Stats */}
        <div className="shrink-0 flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 font-mono-num">
          {analyticsSummary ? (
            <>
              <span
                className="inline-flex items-center gap-1.5 text-white font-semibold"
                title={`Online: ${analyticsSummary.online_visitors} | Unique Visitors: ${analyticsSummary.total_unique_visitors} | Total Visits: ${analyticsSummary.total_page_views}`}
              >
                <span
                  className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse shrink-0"
                  aria-hidden="true"
                />
                <span>Online: {analyticsSummary.online_visitors.toLocaleString('en-US')}</span>
              </span>
              <span className="text-white/35" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1 text-white/95">
                <Users className="w-3.5 h-3.5 text-[#FFD43B] shrink-0" aria-hidden="true" />
                <span>
                  Visitors: {analyticsSummary.total_unique_visitors.toLocaleString('en-US')}
                </span>
              </span>
              <span className="text-white/35" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1 text-white/90">
                <Eye className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" aria-hidden="true" />
                <span>
                  Visits: {analyticsSummary.total_page_views.toLocaleString('en-US')}
                </span>
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-white/85">
              <span
                className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span>Online: 1</span>
            </span>
          )}
        </div>

        {/* Right: Continuously Sliding Free Delivery Offer */}
        {offerText ? (
          <div className="w-full sm:flex-1 sm:min-w-0 overflow-hidden gb-marquee-wrapper">
            <div className="gb-marquee-track">
              <span className="inline-flex items-center gap-1.5 text-[#FFD43B] font-medium tracking-wide leading-snug">
                <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{offerText}</span>
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
