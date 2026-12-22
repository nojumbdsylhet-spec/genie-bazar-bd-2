import {
  ArrowLeft,
  Check,
  ExternalLink,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatPrice, isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { trackGrowthEvent } from '../lib/growth.ts';
import { getShareOrigin } from '../lib/share.ts';
import type { Product, PublicSettings, RegisteredCustomer } from '../types.ts';
import { ProductActionModal } from './ProductActionModal.tsx';
import { ProductReviewsSection } from './ProductReviewsSection.tsx';
import { ResilientImage } from './ResilientImage.tsx';
import { ProductShareBar } from './ProductShareBar.tsx';

interface ProductDetailsViewProps {
  product: Product;
  relatedProducts: Product[];
  settings: PublicSettings;
  customer?: RegisteredCustomer | null;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onRequireSignIn?: () => void;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number, openCheckout: boolean) => void;
}

export function ProductDetailsView({
  product,
  relatedProducts,
  settings,
  customer = null,
  isWishlisted = false,
  onToggleWishlist,
  onRequireSignIn,
  onBack,
  onSelectProduct,
  onAddToCart,
}: ProductDetailsViewProps) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [actionProduct, setActionProduct] = useState<Product | null>(null);

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    trackGrowthEvent('product_view', {
      productId: product.id,
      categoryName: product.category_name || '',
    });
  }, [product.id, product.category_name]);

  // Keep browser document title & OpenGraph tags synced with the active product
  useEffect(() => {
    const prevTitle = document.title;
    const setMeta = (attr: 'property' | 'name', key: string, content: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const origin = getShareOrigin();
    const rawImg = Array.isArray(product.images)
      ? product.images.find((u) => typeof u === 'string' && u.trim().length > 0) || ''
      : '';
    const absImg = rawImg
      ? rawImg.startsWith('/') && !rawImg.startsWith('//')
        ? `${origin}${rawImg}`
        : rawImg
      : `${origin}/brand/genie-bazar-logo.png`;
    const priceLabel = formatPrice(product.price, settings.currency_symbol);
    const shortName = product.name.replace(/\s+/g, ' ').trim().slice(0, 90);
    const title = `${shortName} — ${priceLabel} | ${settings.site_name}`;
    const desc = (product.description || `${shortName} (${priceLabel}) — ${settings.site_name}`)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    const shareUrl = `${origin}/p/${product.id}`;

    const setCanonical = (href: string) => {
      let el = document.head.querySelector('link[rel="canonical"]');
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', 'canonical');
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    document.title = title;
    setCanonical(shareUrl);
    setMeta('name', 'description', desc);
    setMeta('property', 'og:type', 'product');
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:image', absImg);
    setMeta('property', 'og:image:secure_url', absImg);
    setMeta('property', 'og:url', shareUrl);
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', desc);
    setMeta('name', 'twitter:image', absImg);

    return () => {
      const homeUrl = `${origin}/`;
      const defaultDesc = `${settings.site_name} — Curated modern e-commerce storefront with seamless checkout, live order tracking, and nationwide delivery.`;
      document.title = prevTitle;
      setCanonical(homeUrl);
      setMeta('name', 'description', defaultDesc);
      setMeta('property', 'og:type', 'website');
      setMeta('property', 'og:title', prevTitle);
      setMeta('property', 'og:description', defaultDesc);
      setMeta('property', 'og:url', homeUrl);
      setMeta('property', 'og:image', `${origin}/brand/genie-bazar-logo.png`);
      setMeta('property', 'og:image:secure_url', `${origin}/brand/genie-bazar-logo.png`);
      setMeta('name', 'twitter:title', prevTitle);
      setMeta('name', 'twitter:description', defaultDesc);
      setMeta('name', 'twitter:image', `${origin}/brand/genie-bazar-logo.png`);
    };
  }, [product, settings.currency_symbol, settings.site_name]);

  const images = product.images.length > 0 ? product.images : [''];
  const activeImage = images[selectedImageIdx] || images[0] || '';
  const isOutOfStock = product.stock <= 0;
  const maxQty = Math.max(1, product.stock);
  const hasSafeExternalUrl = isSafeHttpOrLocalUrl(product.external_url);

  return (
    <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      {/* Breadcrumb & Back */}
      <div className="flex items-center justify-between gap-4 pb-6 mb-8 border-b border-[#003B24]/10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#003B24] hover:text-[#008A2E] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Products</span>
        </button>

        <div className="hidden sm:flex items-center gap-2 text-xs text-[#003B24]/65">
          <button
            type="button"
            onClick={onBack}
            className="hover:text-[#008A2E] transition-colors cursor-pointer"
          >
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span>{product.category_name || 'Catalog'}</span>
          <span aria-hidden="true">/</span>
          <span className="text-[#003B24] font-medium truncate max-w-[240px]">
            {product.name}
          </span>
        </div>
      </div>

      {/* Contiguous PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Image Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#EAF7E8]/40 border border-[#003B24]/10">
            <ResilientImage
              src={activeImage}
              alt={product.name}
              className="w-full h-full object-cover"
              fallbackLabel={product.name}
            />
          </div>

          {images.length > 1 ? (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                  className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    idx === selectedImageIdx
                      ? 'border-[#008A2E]'
                      : 'border-transparent hover:border-[#003B24]/25'
                  }`}
                >
                  <ResilientImage
                    src={imgUrl}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5 bg-white border border-[#003B24]/12 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#003B24]/65 mb-2">
              <span>{product.category_name || 'General'}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  isOutOfStock
                    ? 'text-red-700 font-semibold'
                    : 'text-[#008A2E] font-semibold'
                }
              >
                {isOutOfStock
                  ? hasSafeExternalUrl
                    ? 'Partner Store Product'
                    : 'Out of Stock'
                  : `In Stock (${product.stock} available)`}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#003B24] leading-tight text-balance">
              {product.name}
            </h1>

            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-mono-num text-2xl sm:text-3xl font-bold text-[#003B24]">
                {formatPrice(product.price, settings.currency_symbol)}
              </span>
              {product.compare_at_price &&
              product.compare_at_price > product.price ? (
                <span className="font-mono-num text-base text-[#003B24]/45 line-through">
                  {formatPrice(product.compare_at_price, settings.currency_symbol)}
                </span>
              ) : null}
            </div>
          </div>

          {product.description ? (
            <p className="text-sm sm:text-base text-[#003B24]/80 leading-relaxed">
              {product.description}
            </p>
          ) : null}

          {product.details.length > 0 ? (
            <div className="pt-4 border-t border-[#003B24]/10">
              <h2 className="font-display font-semibold text-sm text-[#003B24] mb-3">
                Product Highlights
              </h2>
              <ul className="space-y-2">
                {product.details.map((detail, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-[#003B24]/80"
                  >
                    <Check
                      className="w-4 h-4 text-[#008A2E] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Purchase Controls: Order Now ALWAYS on top, Shop Now BELOW */}
          <div className="pt-5 border-t border-[#003B24]/10 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-[#003B24]">
                Quantity
              </span>
              <div className="inline-flex items-center border border-[#003B24]/20 rounded-lg bg-white">
                <button
                  type="button"
                  disabled={quantity <= 1 || isOutOfStock}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 flex items-center justify-center text-[#003B24] hover:bg-[#EAF7E8] disabled:opacity-40 cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-12 text-center font-mono-num text-sm font-semibold text-[#003B24]">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={quantity >= maxQty || isOutOfStock}
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  className="w-10 h-10 flex items-center justify-center text-[#003B24] hover:bg-[#EAF7E8] disabled:opacity-40 cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Primary TOP Row: Order Now (Direct GENIE BAZAR Product) + Add to Cart */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => onAddToCart(product, quantity, true)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg font-bold text-sm sm:text-base transition-colors ${
                    isOutOfStock
                      ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                      : 'bg-[#008A2E] text-white hover:bg-[#003B24] cursor-pointer shadow-sm'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  <span>{isOutOfStock ? 'Out of Stock' : 'Order Now'}</span>
                </button>

                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => onAddToCart(product, quantity, false)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg font-semibold text-sm border transition-colors ${
                    isOutOfStock
                      ? 'border-neutral-200 text-neutral-400 cursor-not-allowed'
                      : 'border-[#008A2E] text-[#008A2E] hover:bg-[#EAF7E8] cursor-pointer'
                  }`}
                >
                  <span>Add to Cart</span>
                </button>
              </div>

              {/* Secondary BELOW: Shop Now (Partner / External Store Link) */}
              {hasSafeExternalUrl ? (
                <a
                  href={product.external_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm sm:text-base hover:bg-[#f7c824] transition-colors shadow-sm"
                >
                  <span>Shop Now</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              ) : null}
            </div>

            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#EAF7E8]/70 text-xs text-[#003B24]/85">
              <Truck className="w-4 h-4 text-[#008A2E] shrink-0 mt-0.5" aria-hidden="true" />
              {settings.free_delivery_threshold > 0 &&
              product.price * quantity >= settings.free_delivery_threshold ? (
                <span>
                  Free delivery unlocked — no delivery fee will be added for this order.
                </span>
              ) : (
                <span>
                  Standard delivery fee{' '}
                  {formatPrice(settings.delivery_fee, settings.currency_symbol)}.
                  {settings.free_delivery_threshold > 0
                    ? ` Free delivery on orders above ${formatPrice(
                        settings.free_delivery_threshold,
                        settings.currency_symbol
                      )}.`
                    : ''}
                </span>
              )}
            </div>
          </div>

          <ProductShareBar
            product={product}
            currencySymbol={settings.currency_symbol}
            siteName={settings.site_name}
          />
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 ? (
        <section aria-label="Related products" className="mt-16 pt-10 border-t border-[#003B24]/10">
          <h2 className="font-display text-2xl font-bold text-[#003B24] mb-6">
            Related Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((rel) => {
              const relOut = rel.stock <= 0;
              const relExternal = isSafeHttpOrLocalUrl(rel.external_url);

              return (
                <article
                  key={rel.id}
                  className="bg-white border border-[#003B24]/12 rounded-xl overflow-hidden flex flex-col hover:shadow-md transition-all"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProduct(rel)}
                    className="aspect-[4/3] w-full bg-[#EAF7E8]/40 overflow-hidden cursor-pointer"
                  >
                    <ResilientImage
                      src={rel.images[0] || ''}
                      alt={rel.name}
                      className="w-full h-full object-cover"
                      fallbackLabel={rel.name}
                    />
                  </button>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#003B24]/60 mb-1">
                        {rel.category_name || 'General'}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(rel)}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="font-display font-semibold text-sm text-[#003B24] line-clamp-2 hover:text-[#008A2E]">
                          {rel.name}
                        </h3>
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#003B24]/10">
                      <span className="font-mono-num font-bold text-sm text-[#003B24]">
                        {formatPrice(rel.price, settings.currency_symbol)}
                      </span>
                      <button
                        type="button"
                        disabled={relOut && !relExternal}
                        onClick={() => {
                          if (relExternal) {
                            setActionProduct(rel);
                          } else {
                            onAddToCart(rel, 1, true);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg font-semibold text-xs ${
                          relOut && !relExternal
                            ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                            : 'bg-[#008A2E] text-white hover:bg-[#003B24] cursor-pointer'
                        }`}
                      >
                        {relOut && !relExternal ? 'Out of Stock' : 'Order Now'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        {onToggleWishlist ? (
          <button
            type="button"
            onClick={() => onToggleWishlist(product)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
              isWishlisted
                ? 'border-red-200 bg-red-50 text-red-600'
                : 'border-[#003B24]/15 bg-white text-[#003B24] hover:bg-[#EAF7E8]'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`}
              aria-hidden="true"
            />
            <span>{isWishlisted ? 'Saved in Wishlist' : 'Save to Wishlist'}</span>
          </button>
        ) : null}
      </div>

      <ProductReviewsSection
        productId={product.id}
        customer={customer}
        onRequireSignIn={onRequireSignIn}
      />

      <ProductActionModal
        product={actionProduct}
        currencySymbol={settings.currency_symbol}
        onClose={() => setActionProduct(null)}
        onOrderNow={(p) => onAddToCart(p, 1, true)}
      />
    </main>
  );
}
