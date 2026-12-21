import { ExternalLink, ShoppingBag } from 'lucide-react';
import { formatPrice, isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { buildShareUrl } from '../lib/share.ts';
import type { Category, Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';
import { ProductQuickShareTrigger } from './ProductShareBar.tsx';
import { ShareModalTrigger } from './UniversalShare.tsx';

interface ProductGridProps {
  products: Product[];
  categories: Category[];
  selectedCategoryId: number | null;
  onSelectCategory: (id: number | null) => void;
  searchQuery: string;
  onClearSearch: () => void;
  sortBy: 'featured' | 'price-asc' | 'price-desc';
  onSortChange: (sort: 'featured' | 'price-asc' | 'price-desc') => void;
  currencySymbol: string;
  onOpenProduct: (product: Product) => void;
  onOrderNow: (product: Product) => void;
}

export function ProductGrid({
  products,
  categories,
  selectedCategoryId,
  onSelectCategory,
  searchQuery,
  onClearSearch,
  sortBy,
  onSortChange,
  currencySymbol,
  onOpenProduct,
  onOrderNow,
}: ProductGridProps) {
  const activeCategoryName =
    selectedCategoryId === null
      ? 'All Products'
      : categories.find((c) => c.id === selectedCategoryId)?.name || 'Products';

  return (
    <section
      id="featured-products"
      aria-label="Featured Products"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-16"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-[#003B24]/10">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#003B24] tracking-tight">
            {activeCategoryName}
          </h2>
          <p className="text-sm text-[#003B24]/70 mt-1">
            {products.length} {products.length === 1 ? 'item' : 'items'} available
            {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedCategoryId !== null || searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => {
                onSelectCategory(null);
                onClearSearch();
              }}
              className="px-3 py-2 text-xs font-medium text-[#003B24] bg-[#EAF7E8] hover:bg-[#d8f0d4] rounded-lg transition-colors cursor-pointer"
            >
              Reset filters
            </button>
          ) : null}

          <label htmlFor="gb-sort-select" className="sr-only">
            Sort products
          </label>
          <select
            id="gb-sort-select"
            value={sortBy}
            onChange={(e) =>
              onSortChange(e.target.value as 'featured' | 'price-asc' | 'price-desc')
            }
            className="h-10 px-3 text-sm bg-white border border-[#003B24]/15 rounded-lg text-[#003B24] focus:border-[#008A2E] focus:outline-none cursor-pointer"
          >
            <option value="featured">Featured First</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>

          <ShareModalTrigger
            url={buildShareUrl({
              categoryId: selectedCategoryId,
              section: 'featured-products',
            })}
            title={`${activeCategoryName} — GENIE BAZAR`}
            text={`GENIE BAZAR-এ "${activeCategoryName}" কালেকশন দেখুন:`}
            label="Share"
            modalTag={
              selectedCategoryId !== null
                ? 'ক্যাটাগরি শেয়ার করুন'
                : 'শপ শেয়ার করুন'
            }
            variant="outline"
            size="sm"
            className="h-10"
            ariaLabel={`Share ${activeCategoryName} collection`}
          />
        </div>
      </div>

      {products.length === 0 ? (
        <div className="bg-[#EAF7E8]/55 border border-[#003B24]/12 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#003B24]/12 flex items-center justify-center mx-auto shadow-sm">
            <ShoppingBag className="w-6 h-6 text-[#008A2E]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <p className="font-display text-xl font-bold text-[#003B24]">
              {searchQuery.trim()
                ? 'No Products Found'
                : selectedCategoryId !== null
                ? 'No products in this category'
                : 'No products added yet'}
            </p>
            <p className="text-sm text-[#003B24]/75 leading-relaxed">
              {searchQuery.trim()
                ? `We couldn't find any products matching "${searchQuery.trim()}". Try a different keyword in English or বাংলা, or browse categories below.`
                : selectedCategoryId !== null
                ? 'Try clearing your filter or selecting another category.'
                : 'Add your first product from the Admin Portal to display items in the store.'}
            </p>
          </div>
          {categories.length > 0 && (searchQuery.trim() || selectedCategoryId !== null) ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {categories
                .filter((c) => c.is_active)
                .slice(0, 6)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      onClearSearch();
                      onSelectCategory(cat.id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#003B24]/15 text-xs font-medium text-[#003B24] hover:border-[#008A2E] hover:text-[#008A2E] cursor-pointer transition-colors"
                  >
                    {cat.name}
                  </button>
                ))}
            </div>
          ) : null}
          {selectedCategoryId !== null || searchQuery.trim() ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  onSelectCategory(null);
                  onClearSearch();
                }}
                className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] transition-colors cursor-pointer"
              >
                Show All Products
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {products.map((product) => {
            const primaryImage = Array.isArray(product.images) ? product.images[0] || '' : '';
            const isOutOfStock = product.product_type === 'direct' && product.stock <= 0;
            const hasSafeExternalUrl =
              product.product_type === 'external' &&
              isSafeHttpOrLocalUrl(product.external_url);

            return (
              <article
                key={product.id}
                className="group bg-white border border-[#003B24]/12 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                {/* Product Image */}
                <button
                  type="button"
                  onClick={() => onOpenProduct(product)}
                  className="relative aspect-[4/3] w-full bg-[#EAF7E8]/45 overflow-hidden text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#008A2E]"
                  aria-label={`View details for ${product.name}`}
                >
                  <ResilientImage
                    src={primaryImage}
                    alt={product.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackLabel={product.name}
                  />
                </button>

                {/* Product Body */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    {/* Unboxed clean metadata */}
                    <div className="flex items-center gap-2 text-xs text-[#003B24]/65 mb-1.5">
                      <span className="truncate">
                        {product.category_name || 'General'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          isOutOfStock
                            ? 'text-red-700 font-medium'
                            : 'text-[#008A2E] font-medium'
                        }
                      >
                        {product.product_type === 'external'
                          ? 'Partner Store'
                          : isOutOfStock
                          ? 'Out of Stock'
                          : 'In Stock'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenProduct(product)}
                      className="text-left cursor-pointer"
                    >
                      <h3 className="font-display font-semibold text-base text-[#003B24] leading-snug line-clamp-2 group-hover:text-[#008A2E] transition-colors">
                        {product.name}
                      </h3>
                    </button>

                    {product.description ? (
                      <p className="text-xs text-[#003B24]/70 mt-1.5 line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="pt-3 border-t border-[#003B24]/10 flex items-center justify-between gap-2.5">
                    <div className="flex flex-col min-w-0">
                      <span className="font-mono-num font-bold text-base text-[#003B24] truncate">
                        {formatPrice(product.price, currencySymbol)}
                      </span>
                      {product.compare_at_price &&
                      product.compare_at_price > product.price ? (
                        <span className="font-mono-num text-xs text-[#003B24]/45 line-through truncate">
                          {formatPrice(product.compare_at_price, currencySymbol)}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <ProductQuickShareTrigger
                        product={product}
                        currencySymbol={currencySymbol}
                      />
                      {product.product_type === 'external' ? (
                        hasSafeExternalUrl ? (
                          <a
                            href={product.external_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-xs sm:text-sm hover:bg-[#f7c824] transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>Shop Now</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-xs text-[#003B24]/50">Unavailable</span>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => onOrderNow(product)}
                          className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 ${
                            isOutOfStock
                              ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                              : 'bg-[#008A2E] text-white hover:bg-[#003B24] cursor-pointer'
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isOutOfStock ? 'Out of Stock' : 'Order Now'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
