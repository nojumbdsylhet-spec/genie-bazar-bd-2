import {
  CheckCircle2,
  Loader2,
  MapPin,
  PackageCheck,
  Search,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatDateTime, formatPrice } from '../lib/format.ts';
import { buildShareUrl } from '../lib/share.ts';
import type { OrderRecord, OrderStatus, PublicSettings } from '../types.ts';
import { ShareModalTrigger } from './UniversalShare.tsx';

interface TrackOrderViewProps {
  settings: PublicSettings;
  initialOrderCode?: string;
  initialPhone?: string;
}

const PROGRESS_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
];

export function TrackOrderView({
  settings,
  initialOrderCode = '',
  initialPhone = '',
}: TrackOrderViewProps) {
  const [orderCode, setOrderCode] = useState(initialOrderCode);
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<OrderRecord | null>(null);

  const runLookup = async (code: string, phoneVal: string) => {
    if (!code.trim() || !phoneVal.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_code: code.trim(), phone: phoneVal.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || 'Order not found.');
        return;
      }
      setOrder(data.order as OrderRecord);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderCode && initialPhone) {
      setOrderCode(initialOrderCode);
      setPhone(initialPhone);
      runLookup(initialOrderCode, initialPhone);
    }
  }, [initialOrderCode, initialPhone]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runLookup(orderCode, phone);
  };

  const currentStepIdx = order ? PROGRESS_STEPS.indexOf(order.status) : -1;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#003B24]">
            Track Your Order
          </h1>
          <p className="text-sm text-[#003B24]/75 mt-1.5">
            Enter both your unique Order ID and the phone number used during checkout to verify and view live delivery progress.
          </p>
        </div>
        <ShareModalTrigger
          url={buildShareUrl({ view: 'track' })}
          title={`Order Tracking — ${settings.site_name}`}
          text={`${settings.site_name}-এ আপনার অর্ডার সহজেই ট্র্যাক করুন:`}
          label="Share"
          modalTag="অর্ডার ট্র্যাকিং পেজ শেয়ার"
          variant="outline"
          size="sm"
          ariaLabel="Share Order Tracking page"
        />
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#003B24]/12 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end mb-8"
      >
        <div>
          <label
            htmlFor="track-order-id"
            className="block text-xs font-semibold text-[#003B24] mb-1.5"
          >
            Order ID *
          </label>
          <input
            id="track-order-id"
            type="text"
            required
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value)}
            placeholder="e.g. GB-2612-1234"
            className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 font-mono-num text-sm focus:border-[#008A2E] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="track-phone"
            className="block text-xs font-semibold text-[#003B24] mb-1.5"
          >
            Checkout Phone Number *
          </label>
          <input
            id="track-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. 017XXXXXXXX"
            className="w-full h-11 px-3.5 rounded-lg border border-[#003B24]/20 font-mono-num text-sm focus:border-[#008A2E] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="h-11 px-5 rounded-lg bg-[#008A2E] text-white font-semibold text-sm hover:bg-[#003B24] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="w-4 h-4" aria-hidden="true" />
          )}
          <span>Verify &amp; Track</span>
        </button>
      </form>

      {error ? (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 mb-6"
        >
          {error}
        </div>
      ) : null}

      {order ? (
        <section className="bg-white border border-[#003B24]/12 rounded-xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#003B24]/10">
            <div>
              <span className="text-xs text-[#003B24]/60">Verified Order</span>
              <h2 className="font-mono-num text-2xl font-bold text-[#003B24]">
                {order.order_code}
              </h2>
              <p className="text-xs text-[#003B24]/70 mt-1">
                Ordered on {formatDateTime(order.created_at)}
              </p>
            </div>

            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#EAF7E8] text-[#003B24] font-semibold text-sm self-start sm:self-center">
              {order.status === 'Cancelled' ? (
                <XCircle className="w-4 h-4 text-red-600" aria-hidden="true" />
              ) : (
                <PackageCheck className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
              )}
              <span>Status: {order.status}</span>
            </div>
          </div>

          {/* 6-Stage Status Progress */}
          {order.status === 'Cancelled' ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              This order was marked as Cancelled. Please contact customer support if you need assistance.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {PROGRESS_STEPS.map((step, idx) => {
                const reached = idx <= currentStepIdx;
                return (
                  <div
                    key={step}
                    className={`p-3.5 rounded-lg border text-center transition-colors ${
                      reached
                        ? 'bg-[#EAF7E8] border-[#008A2E]/40 text-[#003B24]'
                        : 'bg-neutral-50 border-neutral-200 text-neutral-400'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-5 h-5 mx-auto mb-1.5 ${
                        reached ? 'text-[#008A2E]' : 'text-neutral-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold block">{step}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Delivery Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-xl bg-[#EAF7E8]/45 border border-[#003B24]/10 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#003B24]">
                <MapPin className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
                <span>Delivery Details</span>
              </div>
              <p className="text-sm font-medium text-[#003B24]">
                {order.customer_name}
              </p>
              <p className="text-sm text-[#003B24]/80">{order.customer_phone}</p>
              <p className="text-sm text-[#003B24]/80">{order.delivery_address}</p>
              {order.order_notes ? (
                <p className="text-xs text-[#003B24]/70 pt-2 border-t border-[#003B24]/10">
                  Note: {order.order_notes}
                </p>
              ) : null}
            </div>

            <div className="p-5 rounded-xl border border-[#003B24]/10 space-y-2">
              <h3 className="font-display font-semibold text-sm text-[#003B24]">
                Status History
              </h3>
              <ul className="space-y-2.5 text-xs">
                {order.history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 pb-2 border-b border-[#003B24]/10 last:border-b-0 last:pb-0"
                  >
                    <div>
                      <span className="font-semibold text-[#003B24]">
                        {entry.status}
                      </span>
                      {entry.note ? (
                        <p className="text-[#003B24]/70 mt-0.5">{entry.note}</p>
                      ) : null}
                    </div>
                    <span className="font-mono-num text-[#003B24]/60 shrink-0">
                      {formatDateTime(entry.changed_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Itemized Products */}
          <div>
            <h3 className="font-display font-semibold text-base text-[#003B24] mb-3">
              Ordered Items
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
                      Qty {item.quantity} ×{' '}
                      {formatPrice(item.unit_price, settings.currency_symbol)}
                    </p>
                  </div>
                  <span className="font-mono-num font-semibold text-[#003B24]">
                    {formatPrice(item.line_total, settings.currency_symbol)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-6 pt-4 text-sm font-bold text-[#003B24]">
              <span>Total Paid / Payable:</span>
              <span className="font-mono-num">
                {formatPrice(order.total_amount, settings.currency_symbol)}
              </span>
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
