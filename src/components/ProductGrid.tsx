import { ExternalLink, ShoppingBag } from 'lucide-react';
import { formatPrice, isSafeHttpOrLocalUrl } from '../lib/format.ts';
import type { Category, Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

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
        </div>
      </div>

      {products.length === 0 ? (
        <div className="bg-[#EAF7E8]/50 border border-[#003B24]/10 rounded-xl p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#003B24] mb-2">
            {selectedCategoryId !== null || searchQuery.trim()
              ? 'No matching products found'
              : 'No products added yet'}
          </p>
          <p className="text-sm text-[#003B24]/70 mb-5">
            {selectedCategoryId !== null || searchQuery.trim()
              ? 'Try clearing your search or selecting another category.'
              : 'Add your first product from the Admin Portal to display items in the store.'}
          </p>
          {selectedCategoryId !== null || searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => {
                onSelectCategory(null);
                onClearSearch();
              }}
              className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-medium hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              Show All Products
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {products.map((product) => {
            const primaryImage = product.images[0] || '';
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

                    {/* Strict Product Button Rule: External -> ONLY Shop Now; Direct -> ONLY Order Now */}
                    {product.product_type === 'external' ? (
                      hasSafeExternalUrl ? (
                        <a
                          href={product.external_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-xs sm:text-sm hover:bg-[#f7c824] transition-colors whitespace-nowrap shrink-0"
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
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-lg font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 ${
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
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
