import { ArrowRight, ChevronLeft, ChevronRight, Grid3X3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { buildShareUrl } from '../lib/share.ts';
import type { Category, HeroSlide, Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';
import { ShareModalTrigger } from './UniversalShare.tsx';

interface HeroAndCategoriesProps {
  categories: Category[];
  products: Product[];
  selectedCategoryId: number | null;
  onSelectCategory: (categoryId: number | null) => void;
  heroSlides: HeroSlide[];
  onSlideLink: (link: string) => void;
}

export function HeroAndCategories({
  categories,
  products,
  selectedCategoryId,
  onSelectCategory,
  heroSlides,
  onSlideLink,
}: HeroAndCategoriesProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slideCount = heroSlides.length;
  const safeIndex = slideCount > 0 ? currentIndex % slideCount : 0;

  useEffect(() => {
    if (slideCount <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slideCount);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [slideCount, isPaused]);

  const countForCategory = (catId: number | null): number => {
    if (catId === null) return products.length;
    return products.filter((p) => p.category_id === catId).length;
  };
  const visibleCategories = categories.filter((c) => countForCategory(c.id) > 0);

  return (
    <section
      id="categories-section"
      aria-label="Categories and Featured Showcase"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-stretch">
        {/* Category Section / Sidebar */}
        <aside
          aria-label="Product categories"
          className="bg-white border border-[#003B24]/12 rounded-xl p-4 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#003B24]/10">
              <div className="flex items-center gap-2">
                <Grid3X3 className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
                <h2 className="font-display font-semibold text-base text-[#003B24]">
                  Categories
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono-num text-[#003B24]/60">
                  {visibleCategories.length}
                </span>
                <ShareModalTrigger
                  url={buildShareUrl({
                    categoryId: selectedCategoryId,
                    section: 'featured-products',
                  })}
                  title="GENIE BAZAR Categories & Products"
                  text="GENIE BAZAR-এর সব ক্যাটাগরি ও পণ্য দেখুন:"
                  modalTag="ক্যাটাগরি শেয়ার"
                  variant="ghost"
                  size="icon"
                  className="w-7 h-7"
                  ariaLabel="Share GENIE BAZAR categories"
                />
              </div>
            </div>

            <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
              <button
                type="button"
                onClick={() => onSelectCategory(null)}
                className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryId === null
                    ? 'bg-[#008A2E] text-white'
                    : 'text-[#003B24] hover:bg-[#EAF7E8]'
                }`}
              >
                <span>All Products</span>
                <span
                  className={`text-xs font-mono-num ${
                    selectedCategoryId === null ? 'text-white/90' : 'text-[#003B24]/55'
                  }`}
                >
                  {countForCategory(null)}
                </span>
              </button>

              {visibleCategories.map((cat) => {
                const isSelected = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#008A2E] text-white'
                        : 'text-[#003B24] hover:bg-[#EAF7E8]'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span
                      className={`text-xs font-mono-num ${
                        isSelected ? 'text-white/90' : 'text-[#003B24]/55'
                      }`}
                    >
                      {countForCategory(cat.id)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden lg:block pt-4 mt-4 border-t border-[#003B24]/10 text-xs text-[#003B24]/70 leading-relaxed">
            Direct doorstep delivery across Bangladesh with verified live order tracking.
          </div>
        </aside>

        {/* Main Hero Slider */}
        {(() => {
          const allGraphicOnly =
            slideCount > 0 &&
            heroSlides.every(
              (s) => !s.description?.trim() && !s.button_text?.trim()
            );

          return (
            <div
              className={`relative rounded-xl overflow-hidden bg-[#003B24] ${
                allGraphicOnly
                  ? 'w-full aspect-[21/9.5] min-h-[170px] sm:min-h-[260px] lg:min-h-[360px]'
                  : 'min-h-[340px] sm:min-h-[410px] lg:min-h-[460px]'
              }`}
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
            >
              {slideCount > 0 ? (
                <div className="absolute top-3 right-3 z-20">
                  <ShareModalTrigger
                    url={buildShareUrl({ view: 'home' })}
                    title={heroSlides[safeIndex]?.title || 'GENIE BAZAR Featured Showcase'}
                    text={`${heroSlides[safeIndex]?.title || 'GENIE BAZAR'} — দেখুন আমাদের ওয়েবসাইটে:`}
                    label="Share"
                    modalTag="হিরো অফার শেয়ার"
                    variant="glass"
                    size="xs"
                    ariaLabel="Share featured showcase"
                  />
                </div>
              ) : null}
              {slideCount === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 sm:p-10 text-center text-white">
                  <h1 className="font-display text-2xl sm:text-4xl font-bold mb-3">
                    Welcome to GENIE BAZAR
                  </h1>
                  <p className="text-white/80 max-w-lg text-sm sm:text-base">
                    Add hero slides from the Admin Dashboard to showcase featured collections here.
                  </p>
                </div>
              ) : (
                <>
                  {heroSlides.map((slide, idx) => {
                    const isActive = idx === safeIndex;
                    const hasOverlayContent = Boolean(
                      slide.description?.trim() || slide.button_text?.trim()
                    );
                    const hasSafeLink =
                      Boolean(slide.button_link) &&
                      isSafeHttpOrLocalUrl(slide.button_link);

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
                              className="absolute inset-0 bg-gradient-to-r from-[#003B24]/92 via-[#003B24]/65 to-[#003B24]/20 sm:to-transparent"
                              aria-hidden="true"
                            />
                            <div className="absolute inset-0 flex items-center px-5 pt-6 pb-16 sm:px-14 sm:py-10 lg:px-16 lg:py-14">
                              <div className="max-w-xl text-white">
                                <h1 className="font-display text-2xl sm:text-4xl lg:text-[44px] font-bold leading-[1.15] tracking-tight text-balance mb-2.5 sm:mb-4">
                                  {slide.title}
                                </h1>
                                {slide.description ? (
                                  <p className="text-xs sm:text-base text-white/90 leading-relaxed mb-5 sm:mb-6 max-w-lg line-clamp-3 sm:line-clamp-none">
                                    {slide.description}
                                  </p>
                                ) : null}
                                {slide.button_text && hasSafeLink ? (
                                  <button
                                    type="button"
                                    onClick={() => onSlideLink(slide.button_link)}
                                    className="inline-flex items-center gap-2 px-5 py-2.5 sm:px-6 sm:py-3 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-xs sm:text-sm hover:bg-[#ffe066] transition-colors cursor-pointer"
                                  >
                                    <span>{slide.button_text}</span>
                                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          </>
                        ) : hasSafeLink ? (
                          <button
                            type="button"
                            onClick={() => onSlideLink(slide.button_link)}
                            aria-label={slide.title || 'Open featured banner'}
                            className="absolute inset-0 w-full h-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFD43B]"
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
                    className="absolute right-14 bottom-3 sm:bottom-auto sm:right-auto sm:left-4 sm:top-1/2 sm:-translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 text-[#003B24] hover:bg-[#FFD43B] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                    aria-label="Previous slide"
                  >
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((prev) => (prev + 1) % slideCount)
                    }
                    className="absolute right-3.5 bottom-3 sm:bottom-auto sm:right-4 sm:top-1/2 sm:-translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 text-[#003B24] hover:bg-[#FFD43B] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                    aria-label="Next slide"
                  >
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <div className="absolute bottom-4 left-5 sm:left-1/2 sm:-translate-x-1/2 z-20 flex items-center gap-2">
                    {heroSlides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        aria-label={`Go to slide ${idx + 1}`}
                        className={`h-2.5 rounded-full transition-all cursor-pointer ${
                          idx === safeIndex
                            ? 'w-7 bg-[#FFD43B]'
                            : 'w-2.5 bg-white/60 hover:bg-white'
                        }`}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
          );
        })()}
      </div>
    </section>
  );
}
