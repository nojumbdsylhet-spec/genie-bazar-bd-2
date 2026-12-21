import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { buildShareUrl } from '../lib/share.ts';
import type { PromoSlide } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';
import { ShareModalTrigger } from './UniversalShare.tsx';

interface PromoBannerProps {
  promoSlides: PromoSlide[];
  onSlideLink: (link: string) => void;
}

const DEFAULT_PROMO_LINK = '#featured-products';

export function PromoBanner({ promoSlides, onSlideLink }: PromoBannerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slideCount = promoSlides.length;
  const safeIndex = slideCount > 0 ? currentIndex % slideCount : 0;

  useEffect(() => {
    if (slideCount <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slideCount);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [slideCount, isPaused]);

  const renderSlideAction = (rawLink: string, rawText: string) => {
    const href =
      rawLink && isSafeHttpOrLocalUrl(rawLink.trim())
        ? rawLink.trim()
        : DEFAULT_PROMO_LINK;
    const label = rawText.trim() || 'Explore Offer';
    const isInternal =
      href.startsWith('#') || (href.startsWith('/') && !href.startsWith('//'));

    if (isInternal) {
      return (
        <button
          type="button"
          onClick={() => onSlideLink(href)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-xs sm:text-sm hover:bg-[#ffe066] transition-colors cursor-pointer shrink-0"
        >
          <span>{label}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      );
    }

    return (
      <a
        href={href}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-xs sm:text-sm hover:bg-[#ffe066] transition-colors shrink-0"
      >
        <span>{label}</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </a>
    );
  };

  const allGraphicOnly =
    slideCount > 0 &&
    promoSlides.every((s) => !s.subtitle?.trim() && !s.link_text?.trim());

  return (
    <section
      aria-label="Promotional Offer Slider Banner"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-10"
    >
      <div
        className={`relative rounded-xl overflow-hidden bg-[#003B24] border border-[#003B24]/15 ${
          allGraphicOnly
            ? 'w-full aspect-[21/6.5] min-h-[140px] sm:min-h-[210px] lg:min-h-[260px]'
            : 'min-h-[190px] sm:min-h-[230px] lg:min-h-[250px]'
        }`}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div className="absolute top-3 right-3 z-20">
          <ShareModalTrigger
            url={buildShareUrl({ section: 'featured-products' })}
            title={
              slideCount > 0 && promoSlides[safeIndex]?.title
                ? `${promoSlides[safeIndex].title} — GENIE BAZAR`
                : 'GENIE BAZAR Special Deals & Offers'
            }
            text={
              slideCount > 0 && promoSlides[safeIndex]?.title
                ? `${promoSlides[safeIndex].title} — GENIE BAZAR-এর স্পেশাল অফার দেখুন:`
                : 'GENIE BAZAR-এর স্পেশাল ডিল ও অফার দেখুন:'
            }
            label="Share"
            modalTag="অফার শেয়ার করুন"
            variant="glass"
            size="xs"
            ariaLabel="Share promotional offer"
          />
        </div>
        {slideCount === 0 ? (
          <div className="w-full h-full min-h-[190px] sm:min-h-[230px] lg:min-h-[250px] bg-gradient-to-r from-[#003B24] via-[#005828] to-[#008A2E] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 px-6 py-8 sm:px-12">
            <div className="max-w-2xl text-white">
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#FFD43B] mb-2">
                Promotional Slider Banner
              </span>
              <h2 className="font-display text-xl sm:text-3xl font-bold leading-tight mb-2">
                Special Deals &amp; Storewide Offers
              </h2>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-xl">
                Add promotional slides from Admin Dashboard &rarr; Promo Banner to display rotating offer banners separately from the Main Hero Slider.
              </p>
            </div>
            {renderSlideAction('#featured-products', 'Browse Products')}
          </div>
        ) : (
          <>
            {promoSlides.map((slide, idx) => {
              const isActive = idx === safeIndex;
              const hasOverlayContent = Boolean(
                slide.subtitle?.trim() || slide.link_text?.trim()
              );
              return (
                <div
                  key={slide.id}
                  aria-hidden={!isActive}
                  className={`absolute inset-0 transition-all duration-700 ease-out ${
                    isActive
                      ? 'opacity-100 translate-x-0 z-10 pointer-events-auto'
                      : 'opacity-0 translate-x-4 z-0 pointer-events-none'
                  }`}
                >
                  <ResilientImage
                    src={slide.image_url}
                    alt={slide.title}
                    className={`w-full h-full ${
                      hasOverlayContent
                        ? 'object-cover'
                        : 'object-contain bg-[#003B24]'
                    }`}
                    fallbackLabel={slide.title}
                  />
                  {hasOverlayContent ? (
                    <>
                      <div
                        className="absolute inset-0 bg-gradient-to-r from-[#003B24]/92 via-[#003B24]/65 to-[#003B24]/20"
                        aria-hidden="true"
                      />
                      <div className="absolute inset-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-6 sm:px-14">
                        <div className="max-w-xl text-white">
                          <h2 className="font-display text-xl sm:text-3xl font-bold leading-tight mb-1.5 sm:mb-2">
                            {slide.title}
                          </h2>
                          {slide.subtitle ? (
                            <p className="text-xs sm:text-sm text-white/90 leading-relaxed line-clamp-2 sm:line-clamp-none">
                              {slide.subtitle}
                            </p>
                          ) : null}
                        </div>
                        <div>{renderSlideAction(slide.link_url, slide.link_text)}</div>
                      </div>
                    </>
                  ) : slide.link_url && isSafeHttpOrLocalUrl(slide.link_url) ? (
                    <button
                      type="button"
                      onClick={() => onSlideLink(slide.link_url)}
                      aria-label={slide.title || 'Explore promotional banner'}
                      className="absolute inset-0 w-full h-full cursor-pointer"
                    />
                  ) : null}
                </div>
              );
            })}

            {slideCount > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((prev) => (prev - 1 + slideCount) % slideCount)
                  }
                  className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/90 text-[#003B24] hover:bg-[#FFD43B] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                  aria-label="Previous promotional slide"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((prev) => (prev + 1) % slideCount)
                  }
                  className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/90 text-[#003B24] hover:bg-[#FFD43B] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                  aria-label="Next promotional slide"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
                  {promoSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Go to promotional slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === safeIndex
                          ? 'w-6 bg-[#FFD43B]'
                          : 'w-2 bg-white/60 hover:bg-white'
                      }`}
                    />
                  ))}
                </div>
              </>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
