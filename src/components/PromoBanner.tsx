import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import type { PromoSlide } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface PromoBannerProps {
  promoSlides: PromoSlide[];
  onSlideLink: (link: string) => void;
}

export function PromoBanner({ promoSlides, onSlideLink }: PromoBannerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = promoSlides.length;
  const safeIndex = count > 0 ? currentIndex % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % count);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  return (
    <section
      aria-label="Promotional Offers"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-10"
    >
      <div
        className="relative w-full h-[210px] sm:h-[240px] lg:h-[260px] rounded-xl overflow-hidden bg-[#EAF7E8] border border-[#003B24]/10"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {promoSlides.map((slide, idx) => {
          const active = idx === safeIndex;
          return (
            <div
              key={slide.id}
              aria-hidden={!active}
              className={`absolute inset-0 transition-all duration-700 ease-out ${
                active
                  ? 'opacity-100 translate-x-0 z-10 pointer-events-auto'
                  : 'opacity-0 translate-x-4 z-0 pointer-events-none'
              }`}
            >
              <ResilientImage
                src={slide.image_url}
                alt={slide.title}
                className="w-full h-full object-cover"
                fallbackLabel={slide.title}
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#003B24]/88 via-[#003B24]/60 to-[#003B24]/15"
                aria-hidden="true"
              />
              <div className="absolute inset-0 flex items-center justify-between px-6 sm:px-10 lg:px-14">
                <div className="max-w-2xl text-white">
                  <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold leading-tight text-balance mb-2">
                    {slide.title}
                  </h2>
                  {slide.subtitle ? (
                    <p className="text-xs sm:text-sm lg:text-base text-white/85 max-w-xl mb-4 line-clamp-2">
                      {slide.subtitle}
                    </p>
                  ) : null}
                  {slide.link_url && isSafeHttpOrLocalUrl(slide.link_url) ? (
                    <button
                      type="button"
                      onClick={() => onSlideLink(slide.link_url)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-xs sm:text-sm hover:bg-[#ffe066] transition-colors cursor-pointer"
                    >
                      <span>{slide.link_text || 'Explore Offer'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}

        {count > 1 ? (
          <>
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => (prev - 1 + count) % count)}
              className="hidden sm:flex absolute right-14 bottom-4 z-20 w-8 h-8 rounded-full bg-white/90 text-[#003B24] hover:bg-[#FFD43B] items-center justify-center transition-colors cursor-pointer"
              aria-label="Previous promotional slide"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => (prev + 1) % count)}
              className="hidden sm:flex absolute right-4 bottom-4 z-20 w-8 h-8 rounded-full bg-white/90 text-[#003B24] hover:bg-[#FFD43B] items-center justify-center transition-colors cursor-pointer"
              aria-label="Next promotional slide"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="absolute bottom-4 left-6 sm:left-10 lg:left-14 z-20 flex items-center gap-2">
              {promoSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Promo slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === safeIndex ? 'w-6 bg-[#FFD43B]' : 'w-2 bg-white/55 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
