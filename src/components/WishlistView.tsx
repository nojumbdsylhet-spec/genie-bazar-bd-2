import { AlertCircle, ArrowLeft, Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { formatPrice, isSafeHttpOrLocalUrl } from '../lib/format.ts';
import type { HydratedWishlistItem, Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface WishlistViewProps {
  items: HydratedWishlistItem[];
  currencySymbol: string;
  isSignedIn: boolean;
  onBack?: () => void;
  onOpenProduct: (product: Product) => void;
  onOrderNow: (product: Product) => void;
  onRemove: (productId: number) => void;
  onSignInClick?: () => void;
  compact?: boolean;
}

export function WishlistView({
  items,
  currencySymbol,
  isSignedIn,
  onBack,
  onOpenProduct,
  onOrderNow,
  onRemove,
  onSignInClick,
  compact = false,
}: WishlistViewProps) {
  const alertCount = items.filter(
    (i) => i.price_dropped || i.became_unavailable || i.back_in_stock
  ).length;

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#003B24] flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-500 fill-red-500" aria-hidden="true" />
            <span>My Wishlist ({items.length})</span>
          </h2>
          <p className="text-xs text-[#003B24]/65 mt-0.5">
            {isSignedIn
              ? 'Synced across all your devices with live price & stock alerts.'
              : 'Saved on this device. Sign in to sync across devices.'}
          </p>
        </div>

        {!isSignedIn && onSignInClick ? (
          <button
            type="button"
            onClick={onSignInClick}
            className="px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            Sign In to Sync Wishlist
          </button>
        ) : null}
      </div>

      {alertCount > 0 ? (
        <div className="p-3.5 rounded-xl bg-[#FFD43B]/25 border border-[#d9a700]/40 flex items-center gap-2.5 text-xs sm:text-sm text-[#003B24]">
          <AlertCircle className="w-4.5 h-4.5 text-[#003B24] shrink-0" aria-hidden="true" />
          <span>
            <strong>{alertCount}</strong> saved {alertCount === 1 ? 'item has' : 'items have'} a price drop or stock availability update!
          </span>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="py-16 text-center bg-[#EAF7E8]/45 border border-dashed border-[#003B24]/20 rounded-2xl px-6">
          <Heart className="w-10 h-10 text-[#008A2E]/40 mx-auto mb-3" aria-hidden="true" />
          <p className="font-display font-bold text-base text-[#003B24]">
            Your wishlist is empty
          </p>
          <p className="text-xs text-[#003B24]/70 mt-1">
            Tap the heart icon on any product to save it here for later.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((item) => {
            const p = item.product;
            const outOfStock = !p || !p.is_active || p.stock <= 0;
            const hasExt = p ? isSafeHttpOrLocalUrl(p.external_url) : false;

            return (
              <article
                key={item.product_id}
                className="bg-white border border-[#003B24]/12 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-[#EAF7E8]/40 overflow-hidden">
                  {p ? (
                    <button
                      type="button"
                      onClick={() => onOpenProduct(p)}
                      className="w-full h-full block cursor-pointer"
                    >
                      <ResilientImage
                        src={p.images?.[0] || ''}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#003B24]/50">
                      Product unavailable
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemove(item.product_id)}
                    aria-label="Remove from wishlist"
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 text-red-600 hover:bg-red-50 flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    {item.alert_message ? (
                      <div
                        className={`text-[11px] font-semibold px-2 py-1 rounded mb-2 ${
                          item.price_dropped || item.back_in_stock
                            ? 'bg-[#EAF7E8] text-[#008A2E]'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {item.alert_message}
                      </div>
                    ) : null}

                    <h3 className="font-display font-semibold text-sm text-[#003B24] line-clamp-2">
                      {p ? p.name : `Product #${item.product_id}`}
                    </h3>

                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-mono-num font-bold text-base text-[#003B24]">
                        {formatPrice(p ? p.price : item.saved_price, currencySymbol)}
                      </span>
                      {item.price_dropped ? (
                        <span className="font-mono-num text-xs text-[#003B24]/45 line-through">
                          {formatPrice(item.saved_price, currencySymbol)}
                        </span>
                      ) : null}
                    </div>
                    <p
                      className={`text-[11px] font-medium mt-0.5 ${
                        outOfStock && !hasExt ? 'text-red-700' : 'text-[#008A2E]'
                      }`}
                    >
                      {!p || !p.is_active
                        ? 'Unavailable'
                        : p.stock > 0
                        ? `In Stock (${p.stock})`
                        : hasExt
                        ? 'Partner Store Available'
                        : 'Out of Stock'}
                    </p>
                  </div>

                  {p ? (
                    <button
                      type="button"
                      disabled={outOfStock && !hasExt}
                      onClick={() => onOrderNow(p)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        outOfStock && !hasExt
                          ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                          : 'bg-[#008A2E] text-white hover:bg-[#003B24] cursor-pointer'
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{outOfStock && !hasExt ? 'Out of Stock' : 'Order Now'}</span>
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  if (compact) return content;

  return (
    <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#003B24] hover:text-[#008A2E] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Store</span>
        </button>
      ) : null}
      {content}
    </main>
  );
}
