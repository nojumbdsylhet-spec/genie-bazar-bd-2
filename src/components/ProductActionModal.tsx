import { ExternalLink, ShoppingBag, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatPrice, isSafeHttpOrLocalUrl } from '../lib/format.ts';
import type { Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductActionModalProps {
  product: Product | null;
  currencySymbol: string;
  onClose: () => void;
  onOrderNow: (product: Product) => void;
}

export function ProductActionModal({
  product,
  currencySymbol,
  onClose,
  onOrderNow,
}: ProductActionModalProps) {
  useEffect(() => {
    if (!product) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [product, onClose]);

  if (!product || typeof document === 'undefined') return null;

  const primaryImage = Array.isArray(product.images) ? product.images[0] || '' : '';
  const hasSafeExternalUrl = isSafeHttpOrLocalUrl(product.external_url);
  const canOrderDirect =
    product.is_active &&
    (product.stock > 0 || (product.product_type === 'external' && !hasSafeExternalUrl));
  const isOutOfStock = product.product_type === 'direct' && product.stock <= 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-[#003B24]/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Choose purchase option for ${product.name}`}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-[#003B24]/15 shadow-2xl p-5 space-y-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#EAF7E8]/50 border border-[#003B24]/10 shrink-0">
              <ResilientImage
                src={primaryImage}
                alt={product.name}
                className="w-full h-full object-cover"
                fallbackLabel={product.name}
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#008A2E]">
                কিভাবে কিনতে চান বেছে নিন
              </p>
              <h3 className="font-display font-bold text-sm sm:text-base text-[#003B24] line-clamp-2 mt-0.5">
                {product.name}
              </h3>
              <p className="font-mono-num font-bold text-sm text-[#003B24] mt-1">
                {formatPrice(product.price, currencySymbol)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#003B24]/15 text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer shrink-0"
            aria-label="Close purchase options"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Option 1 (TOP): Order Now — Direct GENIE BAZAR Product */}
        <div className="space-y-3">
          <button
            type="button"
            disabled={isOutOfStock || (!canOrderDirect && product.stock <= 0)}
            onClick={() => {
              onOrderNow(product);
              onClose();
            }}
            className={`w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-xl font-semibold text-sm sm:text-base transition-colors ${
              isOutOfStock || product.stock <= 0
                ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                : 'bg-[#008A2E] text-white hover:bg-[#003B24] cursor-pointer shadow-sm'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <ShoppingBag className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="text-left">
                <span className="block font-bold leading-tight">
                  {isOutOfStock || product.stock <= 0 ? 'Out of Stock' : 'Order Now'}
                </span>
                <span className="block text-[11px] font-normal opacity-90">
                  GENIE BAZAR থেকে সরাসরি অর্ডার করুন
                </span>
              </span>
            </span>
          </button>

          {/* Option 2 (BELOW): Shop Now — Partner / External Store Link */}
          {hasSafeExternalUrl ? (
            <a
              href={product.external_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-xl bg-[#FFD43B] text-[#003B24] font-semibold text-sm sm:text-base hover:bg-[#f7c824] transition-colors shadow-sm"
            >
              <span className="inline-flex items-center gap-2.5">
                <ExternalLink className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-left">
                  <span className="block font-bold leading-tight">Shop Now</span>
                  <span className="block text-[11px] font-normal text-[#003B24]/80">
                    পার্টনার স্টোর থেকে কিনুন
                  </span>
                </span>
              </span>
            </a>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
