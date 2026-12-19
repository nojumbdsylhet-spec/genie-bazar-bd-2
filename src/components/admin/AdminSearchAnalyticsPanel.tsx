import {
  AlertCircle,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FolderTree,
  History,
  Loader2,
  Package,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDateTime } from '../../lib/format.ts';
import type { AdminSearchAnalyticsPayload } from '../../types.ts';

interface AdminSearchAnalyticsPanelProps {
  token: string;
  onUnauthorized: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

type SearchSubTab = 'popular' | 'no-result' | 'history';
type ClearConfirmMode = null | 'no-result' | 'all';

export function AdminSearchAnalyticsPanel({
  token,
  onUnauthorized,
  onNotify,
}: AdminSearchAnalyticsPanelProps) {
  const [data, setData] = useState<AdminSearchAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copyingSchema, setCopyingSchema] = useState(false);
  const [schemaCopied, setSchemaCopied] = useState(false);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [keywordFilter, setKeywordFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Product Found' | 'No Product Found'>('all');

  const [subTab, setSubTab] = useState<SearchSubTab>('popular');
  const [deletingKeyId, setDeletingKeyId] = useState<number | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<number | null>(null);
  const [clearConfirm, setClearConfirm] = useState<ClearConfirmMode>(null);
  const [clearing, setClearing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const reqSeqRef = useRef(0);
  const filtersRef = useRef({
    from: fromDate,
    to: toDate,
    q: keywordFilter,
    status: statusFilter,
  });
  filtersRef.current = {
    from: fromDate,
    to: toDate,
    q: keywordFilter,
    status: statusFilter,
  };

  const buildQueryString = useCallback(
    (overrides?: { from?: string; to?: string; q?: string; status?: string }) => {
      const params = new URLSearchParams();
      const fromVal = overrides?.from ?? filtersRef.current.from;
      const toVal = overrides?.to ?? filtersRef.current.to;
      const qVal = overrides?.q ?? filtersRef.current.q;
      const statusVal = overrides?.status ?? filtersRef.current.status;

      if (fromVal) params.set('from', fromVal);
      if (toVal) params.set('to', toVal);
      if (qVal.trim()) params.set('q', qVal.trim());
      if (statusVal && statusVal !== 'all') params.set('status', statusVal);
      return params.toString();
    },
    []
  );

  const loadAnalytics = useCallback(
    async (
      isManualRefresh = false,
      overrides?: { from?: string; to?: string; q?: string; status?: string }
    ) => {
      const seq = ++reqSeqRef.current;
      setLoadError('');
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const qs = buildQueryString(overrides);
        const res = await fetch(`/api/admin/search-analytics${qs ? `?${qs}` : ''}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (seq !== reqSeqRef.current) return;
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (seq !== reqSeqRef.current) return;
        if (!res.ok) {
          throw new Error(json.error || 'Could not load search analytics.');
        }
        setData(json as AdminSearchAnalyticsPayload);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        const msg = err instanceof Error ? err.message : 'Failed to load search analytics.';
        setLoadError(msg);
        onNotify('err', msg);
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [buildQueryString, onNotify, onUnauthorized, token]
  );

  useEffect(() => {
    void loadAnalytics(false);
  }, [loadAnalytics]);

  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
    setKeywordFilter('');
    setStatusFilter('all');
    void loadAnalytics(true, { from: '', to: '', q: '', status: 'all' });
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/admin/search-analytics/export${qs ? `?${qs}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Could not export CSV.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `geniebazar-search-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      onNotify('ok', 'Search analytics CSV downloaded.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleCopySchemaSql = async () => {
    setCopyingSchema(true);
    try {
      const res = await fetch('/api/admin/supabase-schema', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.sql) {
        throw new Error(json.error || 'Could not load Supabase schema SQL.');
      }
      await navigator.clipboard.writeText(String(json.sql));
      setSchemaCopied(true);
      onNotify('ok', 'Schema SQL copied! Run it in Supabase Dashboard → SQL Editor.');
      window.setTimeout(() => setSchemaCopied(false), 3000);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to copy schema SQL.');
    } finally {
      setCopyingSchema(false);
    }
  };

  const handleDeleteKeyword = async (id: number) => {
    setDeletingKeyId(id);
    try {
      const res = await fetch(`/api/admin/search-analytics/keyword/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to delete keyword.');
      }
      onNotify('ok', 'Search keyword removed.');
      await loadAnalytics(true);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not delete keyword.');
    } finally {
      setDeletingKeyId(null);
    }
  };

  const handleDeleteEvent = async (id: number) => {
    setDeletingEventId(id);
    try {
      const res = await fetch(`/api/admin/search-analytics/event/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to delete search entry.');
      }
      onNotify('ok', 'Search history entry deleted.');
      await loadAnalytics(true);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not delete search entry.');
    } finally {
      setDeletingEventId(null);
    }
  };

  const handleConfirmClear = async () => {
    if (!clearConfirm) return;
    setClearing(true);
    try {
      const res = await fetch('/api/admin/search-analytics/clear', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mode: clearConfirm }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Could not clear search analytics.');
      }
      onNotify(
        'ok',
        clearConfirm === 'no-result'
          ? 'No-result search records cleared.'
          : 'All search analytics data cleared.'
      );
      setClearConfirm(null);
      await loadAnalytics(true);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Clear action failed.');
    } finally {
      setClearing(false);
    }
  };

  const summary = data?.summary ?? {
    total_searches: 0,
    successful_searches: 0,
    no_result_searches: 0,
    unique_keywords: 0,
    success_rate: 0,
  };

  const popularKeywords = data?.popular_keywords ?? [];
  const noResultKeywords = data?.no_result_keywords ?? [];
  const trendingSearches = data?.trending_searches ?? [];
  const topProducts = data?.top_products ?? [];
  const topCategories = data?.top_categories ?? [];
  const events = data?.events ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#EAF7E8] text-[#008A2E] flex items-center justify-center shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#003B24]">
                Search Analytics
              </h1>
              <p className="text-xs sm:text-sm text-[#003B24]/65">
                Track customer searches (Bangla & English), popular demand, and missing products. No personal customer data is stored.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAnalytics(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-[#003B24]/20 text-[#003B24] hover:bg-[#EAF7E8] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#008A2E] text-white hover:bg-[#006F25] transition-colors disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Export CSV
          </button>
        </div>
      </div>

      {/* Supabase schema readiness banner */}
      {data && data.storageMode === 'supabase-compat' ? (
        <div className="bg-amber-50 border border-amber-300/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-900">
            <Database className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            <div className="text-xs sm:text-sm leading-relaxed">
              <p className="font-semibold">
                Running in Supabase Compatibility Storage
              </p>
              <p className="text-amber-800/90">
                Real search records are saving safely right now. For dedicated{' '}
                <code className="px-1 py-0.5 bg-amber-100 rounded text-[11px]">search_keywords</code> and{' '}
                <code className="px-1 py-0.5 bg-amber-100 rounded text-[11px]">search_events</code>{' '}
                tables with strict Admin-only RLS policies, run the updated schema SQL in your Supabase SQL Editor.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopySchemaSql()}
            disabled={copyingSchema}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 transition-colors shrink-0 disabled:opacity-60"
          >
            {schemaCopied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copied SQL
              </>
            ) : copyingSchema ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading...
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Schema SQL
              </>
            )}
          </button>
        </div>
      ) : null}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <div className="flex items-center justify-between text-[#003B24]/60 text-xs font-medium mb-1.5">
            <span>Total Searches</span>
            <BarChart3 className="w-4 h-4 text-[#008A2E]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#003B24]">
            {summary.total_searches.toLocaleString()}
          </p>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <div className="flex items-center justify-between text-[#003B24]/60 text-xs font-medium mb-1.5">
            <span>Successful Searches</span>
            <CheckCircle2 className="w-4 h-4 text-[#008A2E]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#008A2E]">
            {summary.successful_searches.toLocaleString()}
          </p>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <div className="flex items-center justify-between text-[#003B24]/60 text-xs font-medium mb-1.5">
            <span>No Result Searches</span>
            <SearchX className="w-4 h-4 text-rose-600" />
          </div>
          <p className="font-display text-2xl font-bold text-rose-600">
            {summary.no_result_searches.toLocaleString()}
          </p>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <div className="flex items-center justify-between text-[#003B24]/60 text-xs font-medium mb-1.5">
            <span>Unique Keywords</span>
            <Search className="w-4 h-4 text-[#003B24]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#003B24]">
            {summary.unique_keywords.toLocaleString()}
          </p>
        </div>

        <div className="bg-[#EAF7E8] border border-[#008A2E]/25 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[#003B24]/75 text-xs font-medium mb-1.5">
            <span>Success Rate</span>
            <TrendingUp className="w-4 h-4 text-[#008A2E]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#003B24]">
            {summary.success_rate}%
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-[#003B24]/70 uppercase tracking-wide mb-1">
              From Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#003B24]/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-[#003B24]/20 text-xs sm:text-sm text-[#003B24] focus:outline-none focus:ring-2 focus:ring-[#008A2E]/30 focus:border-[#008A2E]"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-[#003B24]/70 uppercase tracking-wide mb-1">
              To Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#003B24]/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-[#003B24]/20 text-xs sm:text-sm text-[#003B24] focus:outline-none focus:ring-2 focus:ring-[#008A2E]/30 focus:border-[#008A2E]"
              />
            </div>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-[11px] font-semibold text-[#003B24]/70 uppercase tracking-wide mb-1">
              Keyword Filter
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#003B24]/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={keywordFilter}
                onChange={(e) => setKeywordFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void loadAnalytics(true);
                  }
                }}
                placeholder="Search keyword (Bangla or English)..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#003B24]/20 text-xs sm:text-sm text-[#003B24] focus:outline-none focus:ring-2 focus:ring-[#008A2E]/30 focus:border-[#008A2E]"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-[#003B24]/70 uppercase tracking-wide mb-1">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                const nextStatus = e.target.value as 'all' | 'Product Found' | 'No Product Found';
                setStatusFilter(nextStatus);
                void loadAnalytics(true, { status: nextStatus });
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-[#003B24]/20 text-xs sm:text-sm text-[#003B24] bg-white focus:outline-none focus:ring-2 focus:ring-[#008A2E]/30 focus:border-[#008A2E]"
            >
              <option value="all">All Statuses</option>
              <option value="Product Found">Product Found</option>
              <option value="No Product Found">No Product Found</option>
            </select>
          </div>

          <div className="lg:col-span-2 flex gap-2">
            <button
              type="button"
              onClick={() => void loadAnalytics(true)}
              className="flex-1 h-9 px-3 rounded-lg bg-[#003B24] text-white text-xs font-semibold hover:bg-[#005232] transition-colors"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 px-3 rounded-lg border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-rose-900 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 shrink-0"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="bg-white border border-[#003B24]/12 rounded-xl py-16 flex flex-col items-center justify-center text-[#003B24]/60 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#008A2E]" />
          <p className="text-sm font-medium">Loading search analytics...</p>
        </div>
      ) : (
        <>
          {/* Insights Row: Trending, Top Products, Top Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Trending Searches (7 days) */}
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-bold text-sm sm:text-base text-[#003B24] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#008A2E]" />
                  Trending Searches
                </h2>
                <span className="text-[11px] font-medium text-[#003B24]/55">Last 7 days</span>
              </div>
              {trendingSearches.length === 0 ? (
                <p className="text-xs text-[#003B24]/55 py-6 text-center">
                  No trending searches recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#003B24]/8">
                  {trendingSearches.slice(0, 6).map((item, idx) => (
                    <li key={`${item.keyword_normalized}-${idx}`} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#003B24] truncate">
                          {item.keyword}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              item.status === 'Product Found'
                                ? 'bg-[#EAF7E8] text-[#008A2E]'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {item.status}
                          </span>
                          {item.category_name ? (
                            <span className="text-[11px] text-[#003B24]/55 truncate">
                              {item.category_name}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-[#008A2E]">{item.recent_count}×</p>
                        <p className="text-[10px] text-[#003B24]/50">Total {item.total_count}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Top Searched Products */}
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-bold text-sm sm:text-base text-[#003B24] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#008A2E]" />
                  Top Searched Products
                </h2>
                <span className="text-[11px] font-medium text-[#003B24]/55">Top matches</span>
              </div>
              {topProducts.length === 0 ? (
                <p className="text-xs text-[#003B24]/55 py-6 text-center">
                  No matched products searched yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#003B24]/8">
                  {topProducts.slice(0, 6).map((prod, idx) => (
                    <li key={`${prod.product_id ?? prod.product_name}-${idx}`} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#003B24] truncate">
                          {prod.product_name}
                        </p>
                        <p className="text-[11px] text-[#003B24]/55 truncate">
                          {prod.category_name || 'Uncategorized'}
                        </p>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded-md bg-[#EAF7E8] text-[#003B24] shrink-0">
                        {prod.search_count} searches
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Top Searched Categories */}
            <div className="bg-white border border-[#003B24]/12 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-bold text-sm sm:text-base text-[#003B24] flex items-center gap-2">
                  <FolderTree className="w-4 h-4 text-[#008A2E]" />
                  Top Searched Categories
                </h2>
                <span className="text-[11px] font-medium text-[#003B24]/55">Demand</span>
              </div>
              {topCategories.length === 0 ? (
                <p className="text-xs text-[#003B24]/55 py-6 text-center">
                  No category searches recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#003B24]/8">
                  {topCategories.slice(0, 6).map((cat, idx) => (
                    <li key={`${cat.category_name}-${idx}`} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#003B24] truncate">
                          {cat.category_name}
                        </p>
                        <p className="text-[11px] text-[#003B24]/55">
                          {cat.unique_keywords} unique keyword{cat.unique_keywords === 1 ? '' : 's'}
                        </p>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded-md bg-[#003B24]/8 text-[#003B24] shrink-0">
                        {cat.search_count}×
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Detailed Management Table Card */}
          <div className="bg-white border border-[#003B24]/12 rounded-xl overflow-hidden">
            {/* Sub-tabs & clear controls */}
            <div className="p-4 sm:p-5 border-b border-[#003B24]/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSubTab('popular')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                    subTab === 'popular'
                      ? 'bg-[#003B24] text-white'
                      : 'bg-[#EAF7E8]/60 text-[#003B24] hover:bg-[#EAF7E8]'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  Popular Searches ({popularKeywords.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('no-result')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                    subTab === 'no-result'
                      ? 'bg-rose-700 text-white'
                      : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  <SearchX className="w-4 h-4" />
                  No Result Searches ({noResultKeywords.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('history')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                    subTab === 'history'
                      ? 'bg-[#008A2E] text-white'
                      : 'bg-[#EAF7E8]/60 text-[#003B24] hover:bg-[#EAF7E8]'
                  }`}
                >
                  <History className="w-4 h-4" />
                  Search History ({events.length})
                </button>
              </div>

              {/* Inline 2-step Clear Controls (no window.confirm) */}
              <div className="flex flex-wrap items-center gap-2">
                {clearConfirm ? (
                  <div className="inline-flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="text-xs font-semibold text-rose-900">
                      {clearConfirm === 'no-result'
                        ? 'Clear all no-result searches?'
                        : 'Clear ALL search analytics?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleConfirmClear()}
                      disabled={clearing}
                      className="px-2.5 py-1 rounded bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-60"
                    >
                      {clearing ? 'Clearing...' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setClearConfirm(null)}
                      disabled={clearing}
                      className="px-2 py-1 rounded border border-rose-300 text-rose-800 text-xs font-medium hover:bg-rose-100"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setClearConfirm('no-result')}
                      disabled={noResultKeywords.length === 0}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition-colors disabled:opacity-45"
                    >
                      Clear No-Result
                    </button>
                    <button
                      type="button"
                      onClick={() => setClearConfirm('all')}
                      disabled={summary.total_searches === 0 && popularKeywords.length === 0}
                      className="px-3 py-1.5 rounded-lg border border-[#003B24]/20 text-[#003B24]/80 text-xs font-semibold hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors disabled:opacity-45"
                    >
                      Clear All Data
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Missing Demand Helper Strip when on No Result tab */}
            {subTab === 'no-result' ? (
              <div className="px-5 py-3 bg-rose-50/70 border-b border-rose-100 text-xs sm:text-sm text-rose-900 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Missing Demand:</strong> Customers searched for these keywords but found no matching products. Consider adding these items to your store.
                </span>
              </div>
            ) : null}

            {/* Sub-tab tables */}
            {subTab === 'popular' ? (
              popularKeywords.length === 0 ? (
                <div className="py-14 px-6 text-center">
                  <Search className="w-8 h-8 text-[#003B24]/25 mx-auto mb-2" />
                  <p className="font-semibold text-[#003B24]">No searches recorded yet</p>
                  <p className="text-xs sm:text-sm text-[#003B24]/60 mt-1">
                    When customers search on GENIE BAZAR, keywords, frequency, and matched categories will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#EAF7E8]/55 text-[#003B24]/75 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Keyword</th>
                        <th className="text-center px-3 py-3 font-semibold">Frequency</th>
                        <th className="text-center px-3 py-3 font-semibold">Results</th>
                        <th className="text-left px-3 py-3 font-semibold">Status</th>
                        <th className="text-left px-3 py-3 font-semibold">Category</th>
                        <th className="text-left px-3 py-3 font-semibold">Top Matched Product</th>
                        <th className="text-left px-3 py-3 font-semibold">Last Searched</th>
                        <th className="text-right px-4 py-3 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#003B24]/8">
                      {popularKeywords.map((item) => (
                        <tr key={item.id} className="hover:bg-[#EAF7E8]/25 transition-colors">
                          <td className="px-4 py-3 font-semibold text-[#003B24]">
                            {item.keyword}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2 py-0.5 rounded-md bg-[#003B24] text-white text-xs font-bold">
                              {item.search_count}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-medium text-[#003B24]/80">
                            {item.last_result_count}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                                item.status === 'Product Found'
                                  ? 'bg-[#EAF7E8] text-[#008A2E]'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-[#003B24]/75">
                            {item.category_name || '—'}
                          </td>
                          <td className="px-3 py-3 text-[#003B24]/75 max-w-[200px] truncate">
                            {item.top_product_name || '—'}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#003B24]/65 whitespace-nowrap">
                            {formatDateTime(item.last_searched_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteKeyword(item.id)}
                              disabled={item.id <= 0 || deletingKeyId === item.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition-colors disabled:opacity-50"
                              title={item.id <= 0 ? 'Clear date filter to remove' : 'Delete keyword'}
                            >
                              {deletingKeyId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}

            {subTab === 'no-result' ? (
              noResultKeywords.length === 0 ? (
                <div className="py-14 px-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-[#008A2E]/40 mx-auto mb-2" />
                  <p className="font-semibold text-[#003B24]">No missing-product searches</p>
                  <p className="text-xs sm:text-sm text-[#003B24]/60 mt-1">
                    Every tracked search so far matched products in your store.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-rose-50/80 text-rose-900/80 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Missing Keyword</th>
                        <th className="text-center px-3 py-3 font-semibold">Search Frequency</th>
                        <th className="text-left px-3 py-3 font-semibold">Status</th>
                        <th className="text-left px-3 py-3 font-semibold">First Searched</th>
                        <th className="text-left px-3 py-3 font-semibold">Last Searched</th>
                        <th className="text-right px-4 py-3 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#003B24]/8">
                      {noResultKeywords.map((item) => (
                        <tr key={item.id} className="hover:bg-rose-50/35 transition-colors">
                          <td className="px-4 py-3 font-semibold text-rose-900">
                            {item.keyword}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2 py-0.5 rounded-md bg-rose-700 text-white text-xs font-bold">
                              {item.search_count}
                            </span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-100 text-rose-800">
                              {item.status}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-xs text-[#003B24]/65 whitespace-nowrap">
                            {formatDateTime(item.first_searched_at)}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#003B24]/65 whitespace-nowrap">
                            {formatDateTime(item.last_searched_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteKeyword(item.id)}
                              disabled={item.id <= 0 || deletingKeyId === item.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition-colors disabled:opacity-50"
                              title={item.id <= 0 ? 'Clear date filter to remove' : 'Delete keyword'}
                            >
                              {deletingKeyId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}

            {subTab === 'history' ? (
              events.length === 0 ? (
                <div className="py-14 px-6 text-center">
                  <History className="w-8 h-8 text-[#003B24]/25 mx-auto mb-2" />
                  <p className="font-semibold text-[#003B24]">No search history in this view</p>
                  <p className="text-xs sm:text-sm text-[#003B24]/60 mt-1">
                    Try adjusting your date or status filters, or check back after customers search.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#EAF7E8]/55 text-[#003B24]/75 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Date & Time</th>
                        <th className="text-left px-3 py-3 font-semibold">Keyword</th>
                        <th className="text-center px-3 py-3 font-semibold">Result Count</th>
                        <th className="text-left px-3 py-3 font-semibold">Status</th>
                        <th className="text-left px-3 py-3 font-semibold">Category</th>
                        <th className="text-left px-3 py-3 font-semibold">Top Match</th>
                        <th className="text-right px-4 py-3 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#003B24]/8">
                      {events.map((ev) => (
                        <tr key={ev.id} className="hover:bg-[#EAF7E8]/25 transition-colors">
                          <td className="px-4 py-3 text-xs text-[#003B24]/70 whitespace-nowrap">
                            {formatDateTime(ev.searched_at)}
                          </td>
                          <td className="px-3 py-3 font-semibold text-[#003B24]">
                            {ev.keyword}
                          </td>
                          <td className="px-3 py-3 text-center font-medium text-[#003B24]/80">
                            {ev.result_count}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                                ev.status === 'Product Found'
                                  ? 'bg-[#EAF7E8] text-[#008A2E]'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {ev.status}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-[#003B24]/75">
                            {ev.category_name || '—'}
                          </td>
                          <td className="px-3 py-3 text-[#003B24]/75 max-w-[200px] truncate">
                            {ev.top_product_name || '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteEvent(ev.id)}
                              disabled={deletingEventId === ev.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition-colors disabled:opacity-50"
                              title="Delete history entry"
                            >
                              {deletingEventId === ev.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
