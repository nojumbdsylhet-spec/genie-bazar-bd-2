import {
  Eye,
  Film,
  Gift,
  Heart,
  Loader2,
  RefreshCw,
  Search,
  ShoppingCart,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatPrice } from '../../lib/format.ts';
import type { AdminGrowthCenterPayload } from '../../types.ts';
import { ResilientImage } from '../ResilientImage.tsx';

interface GrowthCenterTabProps {
  token: string;
  currencySymbol: string;
}

export function GrowthCenterTab({ token, currencySymbol }: GrowthCenterTabProps) {
  const [data, setData] = useState<AdminGrowthCenterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/growth-center', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Unable to load Growth Center.');
      setData(json as AdminGrowthCenterPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Growth Center.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-[#003B24]/70">
        <Loader2 className="w-5 h-5 animate-spin text-[#008A2E]" />
        <span>Loading Growth Center Analytics...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-700">
        {error || 'No analytics data available.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#003B24]/12 rounded-xl p-5">
        <div>
          <h1 className="font-display text-xl font-bold text-[#003B24] flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
            <span>Growth Center</span>
          </h1>
          <p className="text-xs text-[#003B24]/65 mt-0.5">
            Live store performance from real visitors, orders, searches, wishlists, and engagement.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d6f0d2] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard icon={Users} label="Total Visitors" value={data.visitors.total_unique_visitors} sub={`${data.visitors.online_visitors} online now`} />
        <KpiCard icon={Users} label="New Visitors (7d)" value={data.visitors.new_visitors_7d} sub={`${data.visitors.returning_visitors_7d} returning`} />
        <KpiCard icon={Eye} label="Product Views" value={data.products.total_product_views} sub={`${data.visitors.total_page_views} total page views`} />
        <KpiCard icon={ShoppingCart} label="Cart Additions" value={data.products.total_cart_additions} sub={`${data.products.total_wishlist_saves} wishlist saves`} />
      </div>

      {/* Engagement KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard icon={Heart} label="Wishlist Saves" value={data.products.total_wishlist_saves} sub="Aggregate, no PII" />
        <KpiCard icon={Film} label="Shopping Reels" value={data.engagement.published_reels} sub={`${data.engagement.total_reel_likes} likes · ${data.engagement.total_reel_shares} shares`} />
        <KpiCard icon={Star} label="Verified Reviews" value={data.engagement.total_published_reviews} sub={data.engagement.avg_store_rating > 0 ? `${data.engagement.avg_store_rating.toFixed(1)}★ avg · ${data.engagement.reported_reviews_count} reported` : 'No ratings yet'} />
        <KpiCard icon={Gift} label="Rewards & Referrals" value={data.engagement.total_loyalty_points_outstanding} sub={`${data.engagement.rewarded_referrals}/${data.engagement.total_referrals} referrals rewarded`} />
      </div>

      {/* Product Intelligence Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TopProductsPanel
          title="Most Viewed Products"
          metricLabel="Views"
          items={data.products.most_viewed_products}
          currencySymbol={currencySymbol}
          emptyText="Product view events will populate automatically as customers browse."
        />
        <TopProductsPanel
          title="Best-Selling Products"
          metricLabel="Units Sold"
          items={data.products.best_selling_products}
          currencySymbol={currencySymbol}
          showRevenue
          emptyText="Non-cancelled orders will populate your best-selling products here."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TopProductsPanel
          title="Most Added to Cart"
          metricLabel="Adds"
          items={data.products.top_cart_added_products}
          currencySymbol={currencySymbol}
          emptyText="Cart additions will appear here as customers add items."
        />

        {/* Most Wishlisted */}
        <section className="bg-white border border-[#003B24]/12 rounded-xl p-5">
          <h2 className="font-display font-bold text-base text-[#003B24] mb-3 flex items-center gap-2">
            <Heart className="w-4 h-4 text-red-500" />
            <span>Most Wishlisted Products</span>
          </h2>
          {data.products.most_wishlisted_products.length === 0 ? (
            <p className="text-xs text-[#003B24]/60 py-6 text-center border border-dashed border-[#003B24]/15 rounded-lg">
              No wishlist saves yet.
            </p>
          ) : (
            <div className="divide-y divide-[#003B24]/8">
              {data.products.most_wishlisted_products.map((item) => (
                <div key={item.product_id} className="py-2.5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#EAF7E8]/50 shrink-0">
                    <ResilientImage src={item.image_url} alt={item.product_name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-[#003B24] truncate">{item.product_name}</div>
                    <div className="text-[11px] text-[#003B24]/60">
                      {formatPrice(item.current_price, currencySymbol)} · Stock: {item.stock}
                    </div>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#008A2E] bg-[#EAF7E8] px-2.5 py-1 rounded-full shrink-0">
                    {item.wishlist_count} saves
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Search Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#003B24]/12 rounded-xl p-5">
          <h2 className="font-display font-bold text-base text-[#003B24] mb-3 flex items-center gap-2">
            <Search className="w-4 h-4 text-[#008A2E]" />
            <span>Top Search Keywords</span>
          </h2>
          {data.search.popular_keywords.length === 0 ? (
            <p className="text-xs text-[#003B24]/60 py-6 text-center border border-dashed border-[#003B24]/15 rounded-lg">
              No searches logged yet.
            </p>
          ) : (
            <div className="divide-y divide-[#003B24]/8">
              {data.search.popular_keywords.slice(0, 10).map((k) => (
                <div key={k.keyword_normalized} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-[#003B24] font-medium truncate">{k.keyword}</span>
                  <span className="font-mono-num text-xs font-bold text-[#008A2E] shrink-0">
                    {k.search_count} searches
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#003B24]/12 rounded-xl p-5">
          <h2 className="font-display font-bold text-base text-[#003B24] mb-3">
            Searches With No Matching Products
          </h2>
          {data.search.no_result_keywords.length === 0 ? (
            <p className="text-xs text-[#003B24]/60 py-6 text-center border border-dashed border-[#003B24]/15 rounded-lg">
              No zero-result searches recorded!
            </p>
          ) : (
            <div className="divide-y divide-[#003B24]/8">
              {data.search.no_result_keywords.slice(0, 10).map((k) => (
                <div key={k.keyword_normalized} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-red-700 font-medium truncate">{k.keyword}</span>
                  <span className="font-mono-num text-xs font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded shrink-0">
                    {k.search_count}x missed
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  sub: string;
}) {
  return (
    <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
      <div className="flex items-center gap-2 text-xs text-[#003B24]/65 font-medium mb-1">
        <Icon className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <div className="font-mono-num text-2xl font-bold text-[#003B24]">
        {Number(value || 0).toLocaleString()}
      </div>
      <div className="text-[11px] text-[#003B24]/60 mt-0.5 truncate">{sub}</div>
    </div>
  );
}

function TopProductsPanel({
  title,
  metricLabel,
  items,
  currencySymbol,
  showRevenue = false,
  emptyText,
}: {
  title: string;
  metricLabel: string;
  items: AdminGrowthCenterPayload['products']['most_viewed_products'];
  currencySymbol: string;
  showRevenue?: boolean;
  emptyText: string;
}) {
  return (
    <section className="bg-white border border-[#003B24]/12 rounded-xl p-5">
      <h2 className="font-display font-bold text-base text-[#003B24] mb-3">{title}</h2>
      {items.length === 0 ? (
        <p className="text-xs text-[#003B24]/60 py-6 text-center border border-dashed border-[#003B24]/15 rounded-lg">
          {emptyText}
        </p>
      ) : (
        <div className="divide-y divide-[#003B24]/8">
          {items.map((item) => (
            <div key={item.product_id} className="py-2.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#EAF7E8]/50 shrink-0">
                <ResilientImage src={item.image_url} alt={item.product_name} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-[#003B24] truncate">{item.product_name}</div>
                <div className="text-[11px] text-[#003B24]/60">
                  {formatPrice(item.price, currencySymbol)}
                  {showRevenue && item.revenue !== undefined
                    ? ` · Revenue: ${formatPrice(item.revenue, currencySymbol)}`
                    : ''}
                </div>
              </div>
              <span className="font-mono-num text-xs font-bold text-[#003B24] bg-[#EAF7E8] px-2.5 py-1 rounded-full shrink-0">
                {item.count} {metricLabel}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
