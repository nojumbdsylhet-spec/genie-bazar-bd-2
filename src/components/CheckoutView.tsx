import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatDateTime, formatPrice } from '../lib/format.ts';
import { clearStoredReferralCode, getStoredReferralCode } from '../lib/growth.ts';
import type {
  CartItem,
  LoyaltyAccountSummary,
  OrderCreationResponse,
  PublicSettings,
  RegisteredCustomer,
} from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface CheckoutViewProps {
  items: CartItem[];
  settings: PublicSettings;
  customer?: RegisteredCustomer | null;
  onUpdateQuantity: (productId: number, qty: number) => void;
  onRemoveItem: (productId: number) => void;
  onBackToShop: () => void;
  onOrderCreated: () => void;
  onTrackOrder: (orderCode: string, phone: string) => void;
}

export function CheckoutView({
  items,
  settings,
  customer,
  onUpdateQuantity,
  onRemoveItem,
  onBackToShop,
  onOrderCreated,
  onTrackOrder,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState(customer?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState(customer?.phone || '');
  const [deliveryAddress, setDeliveryAddress] = useState(customer?.delivery_address || '');
  const [orderNotes, setOrderNotes] = useState('');
  const [referralCode, setReferralCode] = useState(() => getStoredReferralCode());
  const [loyaltySummary, setLoyaltySummary] = useState<LoyaltyAccountSummary | null>(null);
  const [redeemPoints, setRedeemPoints] = useState<number>(0);
  const [redeemPreviewDiscount, setRedeemPreviewDiscount] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<OrderCreationResponse | null>(
    null
  );

  useEffect(() => {
    if (!customer) return;
    setCustomerName((prev) => prev || customer.full_name || '');
    setCustomerPhone((prev) => prev || customer.phone || '');
    setDeliveryAddress((prev) => prev || customer.delivery_address || '');
    fetch('/api/customer/rewards', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setLoyaltySummary(d as LoyaltyAccountSummary);
      })
      .catch(() => {});
  }, [customer]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const qualifiesFree =
    settings.free_delivery_threshold > 0 &&
    subtotal >= settings.free_delivery_threshold;
  const deliveryFee = items.length === 0 ? 0 : qualifiesFree ? 0 : settings.delivery_fee;

  useEffect(() => {
    if (!customer || redeemPoints <= 0 || subtotal <= 0) {
      setRedeemPreviewDiscount(0);
      return;
    }
    const timer = window.setTimeout(() => {
      fetch('/api/customer/rewards/preview', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ points: redeemPoints, subtotal }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          setRedeemPreviewDiscount(d?.eligible ? Number(d.discount_amount || 0) : 0);
        })
        .catch(() => setRedeemPreviewDiscount(0));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [customer, redeemPoints, subtotal]);

  const total = Math.max(0, subtotal + deliveryFee - redeemPreviewDiscount);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          delivery_address: deliveryAddress,
          order_notes: orderNotes,
          redeem_points: redeemPreviewDiscount > 0 ? redeemPoints : 0,
          referral_code: referralCode.trim().toUpperCase(),
          items: items.map((i) => ({
            product_id: i.product.id,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not complete checkout. Please check your details.');
        return;
      }
      clearStoredReferralCode();
      setConfirmation(data as OrderCreationResponse);
      onOrderCreated();
    } catch {
      setError('Network error while placing your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Post-Order Confirmation View (ONLY place where WhatsApp option is revealed!)
  if (confirmation) {
    const { order, whatsapp_number, whatsapp_url } = confirmation;
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white border border-[#003B24]/15 rounded-2xl p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-6 border-b border-[#003B24]/10">
            <div className="w-12 h-12 rounded-full bg-[#EAF7E8] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-7 h-7 text-[#008A2E]" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#003B24]">
                Order Confirmed
              </h1>
              <p className="text-sm text-[#003B24]/75 mt-1">
                Placed on {formatDateTime(order.created_at)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 rounded-xl bg-[#EAF7E8]/60 border border-[#008A2E]/20">
            <div>
              <span className="text-xs text-[#003B24]/65">Unique Order ID</span>
              <p className="font-mono-num text-xl font-bold text-[#003B24] mt-0.5">
                {order.order_code}
              </p>
              <span className="block text-[11px] text-[#008A2E] font-medium mt-1">
                Also unlocks 3 days of Gaming Zone access!
              </span>
            </div>
            <div>
              <span className="text-xs text-[#003B24]/65">Verification Phone</span>
              <p className="font-mono-num text-base font-semibold text-[#003B24] mt-0.5">
                {order.customer_phone}
              </p>
            </div>
          </div>

          {/* WhatsApp Ordering System — Revealed ONLY after successful order creation */}
          <div className="p-5 sm:p-6 rounded-xl bg-[#003B24] text-white space-y-4">
            <div className="flex items-start gap-3">
              <MessageCircle
                className="w-6 h-6 text-[#FFD43B] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Complete or Confirm via WhatsApp
                </h2>
                <p className="text-sm text-white/80 mt-1 leading-relaxed">
                  {whatsapp_url
                    ? `Send your Order ID (${order.order_code}) and delivery summary directly to our official WhatsApp desk (${whatsapp_number}) for fast dispatch confirmation.`
                    : 'Your order is confirmed in our system. You can track your order anytime using your Order ID and phone number.'}
                </p>
              </div>
            </div>

            {whatsapp_url ? (
              <a
                href={whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex flex-wrap items-center justify-center gap-2 px-4 sm:px-6 py-3 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm text-center hover:bg-[#ffe066] transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Send Order on WhatsApp ({whatsapp_number})</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {/* Order Items & Totals */}
          <div className="space-y-4">
            <h3 className="font-display font-semibold text-base text-[#003B24]">
              Order Summary
            </h3>
            <div className="divide-y divide-[#003B24]/10 border border-[#003B24]/10 rounded-xl">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 p-4 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#003B24]">{item.product_name}</p>
                    <p className="text-xs text-[#003B24]/65 font-mono-num">
                      {item.quantity} ×{' '}
                      {formatPrice(item.unit_price, settings.currency_symbol)}
                    </p>
                  </div>
                  <span className="font-mono-num font-semibold text-[#003B24]">
                    {formatPrice(item.line_total, settings.currency_symbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 text-sm pt-2">
              <div className="flex justify-between text-[#003B24]/75">
                <span>Subtotal</span>
                <span className="font-mono-num">
                  {formatPrice(order.subtotal, settings.currency_symbol)}
                </span>
              </div>
              {order.delivery_fee > 0 ? (
                <div className="flex justify-between text-[#003B24]/75">
                  <span>Delivery Fee</span>
                  <span className="font-mono-num">
                    {formatPrice(order.delivery_fee, settings.currency_symbol)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between font-bold text-base text-[#003B24] pt-2 border-t border-[#003B24]/10">
                <span>Total Amount</span>
                <span className="font-mono-num">
                  {formatPrice(order.total_amount, settings.currency_symbol)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#003B24]/10">
            <button
              type="button"
              onClick={() => onTrackOrder(order.order_code, order.customer_phone)}
              className="px-5 py-3 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              Track This Order
            </button>
            <button
              type="button"
              onClick={onBackToShop}
              className="px-5 py-3 rounded-lg border border-[#003B24]/20 text-[#003B24] font-semibold text-sm hover:bg-[#EAF7E8] transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <button
        type="button"
        onClick={onBackToShop}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#003B24] hover:text-[#008A2E] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Storefront</span>
      </button>

      <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#003B24] mb-8">
        Checkout
      </h1>

      {items.length === 0 ? (
        <div className="bg-[#EAF7E8]/50 border border-[#003B24]/10 rounded-xl p-10 text-center">
          <p className="font-display text-lg font-semibold text-[#003B24] mb-2">
            No items in your checkout cart
          </p>
          <p className="text-sm text-[#003B24]/70 mb-5">
            Select products from our catalog to proceed with an order.
          </p>
          <button
            type="button"
            onClick={onBackToShop}
            className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Customer Details Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-[#003B24]/12 rounded-xl p-6 sm:p-8 space-y-5"
          >
            <h2 className="font-display text-xl font-semibold text-[#003B24]">
              Delivery &amp; Customer Information
            </h2>

            {error ? (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {error}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="checkout-name"
                className="block text-sm font-medium text-[#003B24] mb-1.5"
              >
                Full Name *
              </label>
              <input
                id="checkout-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Tariqul Islam"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-phone"
                className="block text-sm font-medium text-[#003B24] mb-1.5"
              >
                Phone Number * (used for order verification &amp; tracking)
              </label>
              <input
                id="checkout-phone"
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 017XXXXXXXX"
                className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-address"
                className="block text-sm font-medium text-[#003B24] mb-1.5"
              >
                Full Delivery Address *
              </label>
              <textarea
                id="checkout-address"
                required
                rows={3}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House, road, area, and district across Bangladesh"
                className="w-full p-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-notes"
                className="block text-sm font-medium text-[#003B24] mb-1.5"
              >
                Order Details / Delivery Notes (Optional)
              </label>
              <textarea
                id="checkout-notes"
                rows={2}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Color preference, preferred delivery window, or landmark"
                className="w-full p-3.5 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="checkout-ref-code"
                  className="block text-sm font-medium text-[#003B24] mb-1.5"
                >
                  Referral Code (Optional)
                </label>
                <input
                  id="checkout-ref-code"
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="e.g. GB7K9M2P"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm font-mono-num focus:border-[#008A2E] focus:outline-none"
                />
              </div>

              {customer && loyaltySummary && loyaltySummary.config.enabled && loyaltySummary.balance_points >= loyaltySummary.config.min_redeem_points ? (
                <div>
                  <label
                    htmlFor="checkout-redeem-pts"
                    className="block text-sm font-medium text-[#003B24] mb-1.5"
                  >
                    Redeem Points (Avail: {loyaltySummary.balance_points} pts)
                  </label>
                  <input
                    id="checkout-redeem-pts"
                    type="number"
                    min={0}
                    max={loyaltySummary.balance_points}
                    value={redeemPoints || ''}
                    onChange={(e) => setRedeemPoints(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                    placeholder={`Min ${loyaltySummary.config.min_redeem_points} pts`}
                    className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 text-sm font-mono-num focus:border-[#008A2E] focus:outline-none"
                  />
                  {redeemPreviewDiscount > 0 ? (
                    <p className="text-[11px] font-semibold text-[#008A2E] mt-1">
                      Discount applied: -{formatPrice(redeemPreviewDiscount, settings.currency_symbol)}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-lg bg-[#008A2E] text-white font-semibold text-sm sm:text-base hover:bg-[#003B24] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Placing Order...</span>
                </>
              ) : (
                <span>
                  Complete Order ({formatPrice(total, settings.currency_symbol)})
                </span>
              )}
            </button>
          </form>

          {/* Order Review */}
          <aside className="lg:col-span-5 bg-[#EAF7E8]/45 border border-[#003B24]/12 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-[#003B24]">
              Review Your Order
            </h2>

            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.product.id}
                  className="flex items-center gap-3 pb-3 border-b border-[#003B24]/10"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-white shrink-0">
                    <ResilientImage
                      src={item.product.images[0] || ''}
                      alt={item.product.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-[#003B24] truncate">
                      {item.product.name}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="inline-flex items-center bg-white border border-[#003B24]/15 rounded">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.product.id, item.quantity - 1)
                          }
                          className="w-6 h-6 flex items-center justify-center cursor-pointer"
                          aria-label="Decrease"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center font-mono-num text-xs font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.product.stock}
                          onClick={() =>
                            onUpdateQuantity(item.product.id, item.quantity + 1)
                          }
                          className="w-6 h-6 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          aria-label="Increase"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.product.id)}
                        className="text-[#003B24]/50 hover:text-red-600 p-1 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-[#003B24]">
                    {formatPrice(
                      item.product.price * item.quantity,
                      settings.currency_symbol
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-sm pt-2">
              <div className="flex justify-between text-[#003B24]/75">
                <span>Subtotal</span>
                <span className="font-mono-num">
                  {formatPrice(subtotal, settings.currency_symbol)}
                </span>
              </div>
              {deliveryFee > 0 ? (
                <div className="flex justify-between text-[#003B24]/75">
                  <span>Delivery</span>
                  <span className="font-mono-num">
                    {formatPrice(deliveryFee, settings.currency_symbol)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between font-bold text-base text-[#003B24] pt-2 border-t border-[#003B24]/15">
                <span>Total</span>
                <span className="font-mono-num">
                  {formatPrice(total, settings.currency_symbol)}
                </span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
