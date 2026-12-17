import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatPrice } from '../lib/format.ts';
import type { CartItem, PublicSettings } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  settings: PublicSettings;
  onClose: () => void;
  onUpdateQuantity: (productId: number, quantity: number) => void;
  onRemoveItem: (productId: number) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  settings,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const qualifiesFree =
    settings.free_delivery_threshold > 0 &&
    subtotal >= settings.free_delivery_threshold;
  const deliveryFee = items.length === 0 ? 0 : qualifiesFree ? 0 : settings.delivery_fee;
  const total = subtotal + deliveryFee;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#003B24]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#003B24]/10">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
            <h2 className="font-display font-bold text-lg text-[#003B24]">
              Shopping Cart
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {settings.free_delivery_threshold > 0 && items.length > 0 ? (
          <div className="px-6 py-2.5 bg-[#EAF7E8] text-xs font-medium text-[#003B24]">
            {qualifiesFree ? (
              <span>You unlocked FREE nationwide delivery.</span>
            ) : (
              <span>
                Add{' '}
                <strong className="font-mono-num">
                  {formatPrice(
                    settings.free_delivery_threshold - subtotal,
                    settings.currency_symbol
                  )}
                </strong>{' '}
                more for free delivery.
              </span>
            )}
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag
                className="w-12 h-12 text-[#008A2E]/35 mb-3"
                aria-hidden="true"
              />
              <p className="font-display font-semibold text-base text-[#003B24] mb-1">
                Your cart is empty
              </p>
              <p className="text-sm text-[#003B24]/65">
                Browse featured products to add items to your order.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.product.id}
                className="flex gap-4 pb-4 border-b border-[#003B24]/10"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#EAF7E8]/40 shrink-0">
                  <ResilientImage
                    src={item.product.images[0] || ''}
                    alt={item.product.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-semibold text-sm text-[#003B24] line-clamp-2">
                      {item.product.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id)}
                      className="text-[#003B24]/45 hover:text-red-600 p-1 cursor-pointer"
                      aria-label={`Remove ${item.product.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="font-mono-num text-sm font-bold text-[#008A2E] mt-1">
                    {formatPrice(item.product.price, settings.currency_symbol)}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#003B24]/15 rounded-md">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(item.product.id, item.quantity - 1)
                        }
                        className="w-7 h-7 flex items-center justify-center hover:bg-[#EAF7E8] cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono-num text-xs font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.product.stock}
                        onClick={() =>
                          onUpdateQuantity(item.product.id, item.quantity + 1)
                        }
                        className="w-7 h-7 flex items-center justify-center hover:bg-[#EAF7E8] disabled:opacity-40 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-mono-num text-sm font-semibold text-[#003B24]">
                      {formatPrice(
                        item.product.price * item.quantity,
                        settings.currency_symbol
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 ? (
          <div className="p-6 border-t border-[#003B24]/10 bg-[#EAF7E8]/35 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#003B24]/75">
                <span>Subtotal</span>
                <span className="font-mono-num font-medium">
                  {formatPrice(subtotal, settings.currency_symbol)}
                </span>
              </div>
              {deliveryFee > 0 ? (
                <div className="flex justify-between text-[#003B24]/75">
                  <span>Delivery</span>
                  <span className="font-mono-num font-medium">
                    {formatPrice(deliveryFee, settings.currency_symbol)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold text-[#003B24] pt-2 border-t border-[#003B24]/10">
                <span>Total</span>
                <span className="font-mono-num">
                  {formatPrice(total, settings.currency_symbol)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3.5 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
