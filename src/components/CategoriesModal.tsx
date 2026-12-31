import { ArrowRight, Grid3X3, ShoppingBag, Store, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';
import type { Category, Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface CategoriesModalProps {
  open: boolean;
  categories: Category[];
  products: Product[];
  onClose: () => void;
  onSelectCategory: (categoryId: number | null) => void;
  onJumpSection: (sectionId: 'featured-products' | 'shop-now-products') => void;
}

export function CategoriesModal({
  open,
  categories,
  products,
  onClose,
  onSelectCategory,
  onJumpSection,
}: CategoriesModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const productCatIds = new Set(
    products
      .map((p) => p.category_id)
      .filter((id): id is number => id !== null && id !== undefined)
  );
  const activeCategories = categories.filter(
    (c) => c.is_active !== false && productCatIds.has(c.id)
  );
  const orderNowCount = products.filter((p) => p.product_type !== 'external').length;
  const shopNowCount = products.filter(
    (p) => p.product_type === 'external' || isSafeHttpOrLocalUrl(p.external_url)
  ).length;

  const getCategoryStats = (catId: number) => {
    const items = products.filter((p) => p.category_id === catId);
    const thumb =
      items.find((p) => Array.isArray(p.images) && p.images[0])?.images[0] || '';
    const directCnt = items.filter((p) => p.product_type !== 'external').length;
    const shopCnt = items.filter(
      (p) => p.product_type === 'external' || isSafeHttpOrLocalUrl(p.external_url)
    ).length;
    return { count: items.length, thumb, directCnt, shopCnt };
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#003B24]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="All Product Categories"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[88vh] bg-white rounded-2xl shadow-2xl border border-[#003B24]/12 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#003B24]/10 flex items-center justify-between gap-4 bg-[#EAF7E8]/45">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#008A2E] text-white flex items-center justify-center shrink-0">
              <Grid3X3 className="w-4.5 h-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#003B24] leading-tight">
                All Categories
              </h2>
              <p className="text-xs text-[#003B24]/70 truncate">
                {activeCategories.length} categories · {products.length} products available
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close categories"
            className="w-9 h-9 rounded-lg border border-[#003B24]/15 bg-white text-[#003B24] hover:bg-[#EAF7E8] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4.5 h-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Section Jump Bar */}
        <div className="px-5 sm:px-6 py-3 border-b border-[#003B24]/10 bg-white flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectCategory(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#003B24] text-white text-xs font-semibold hover:bg-[#008A2E] transition-colors cursor-pointer"
          >
            <Grid3X3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All Products ({products.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onJumpSection('featured-products');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Order Now Products ({orderNowCount})</span>
          </button>

          {shopNowCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpSection('shop-now-products');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-semibold hover:bg-[#ffe066] transition-colors cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Shop Now Products ({shopNowCount})</span>
            </button>
          ) : null}
        </div>

        {/* Categories Grid */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {activeCategories.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#003B24]/20 rounded-xl">
              <p className="font-display font-semibold text-base text-[#003B24]">
                No categories added yet
              </p>
              <p className="text-xs text-[#003B24]/65 mt-1">
                Browse all products directly from the home page.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {activeCategories.map((cat) => {
                const { count, thumb, directCnt, shopCnt } = getCategoryStats(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectCategory(cat.id);
                    }}
                    className="group text-left bg-white border border-[#003B24]/12 rounded-xl overflow-hidden hover:border-[#008A2E] hover:shadow-md transition-all duration-200 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-[#008A2E]"
                  >
                    <div className="aspect-[16/10] w-full bg-[#EAF7E8]/60 overflow-hidden flex items-center justify-center">
                      {thumb ? (
                        <ResilientImage
                          src={thumb}
                          alt={cat.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          fallbackLabel={cat.name}
                        />
                      ) : (
                        <Grid3X3
                          className="w-7 h-7 text-[#008A2E]/60 group-hover:text-[#008A2E] transition-colors"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <h3 className="font-display font-semibold text-sm text-[#003B24] group-hover:text-[#008A2E] transition-colors line-clamp-2 leading-snug">
                          {cat.name}
                        </h3>
                        <p className="text-[11px] font-mono-num text-[#003B24]/60 mt-0.5">
                          {count} {count === 1 ? 'product' : 'products'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[#003B24]/8">
                        <span className="text-[10px] font-medium text-[#003B24]/65 truncate">
                          {directCnt > 0 && shopCnt > 0
                            ? 'Order & Shop'
                            : shopCnt > 0
                            ? 'Shop Now'
                            : directCnt > 0
                            ? 'Order Now'
                            : 'Explore'}
                        </span>
                        <ArrowRight
                          className="w-3.5 h-3.5 text-[#008A2E] shrink-0 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
