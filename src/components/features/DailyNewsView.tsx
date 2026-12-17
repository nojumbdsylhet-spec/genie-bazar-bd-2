import {
  ArrowLeft,
  BookOpen,
  Clock,
  Globe,
  Loader2,
  Newspaper,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatDateTime } from '../../lib/format.ts';
import type { PublicDailyNewsPayload, PublicNewsArticle } from '../../types.ts';

interface DailyNewsViewProps {
  onBackToStore: () => void;
}

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diffMs = Date.parse(expiresAtIso) - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Expiring';
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m left`;
  if (hours > 0) return `${hours}h left`;
  return `${minutes}m left`;
}

export function DailyNewsView({ onBackToStore }: DailyNewsViewProps) {
  const [payload, setPayload] = useState<PublicDailyNewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<PublicNewsArticle | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/features/news');
      const data = (await res.json()) as PublicDailyNewsPayload & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to load Daily News.');
      setPayload(data);
      setNowMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Daily News.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  // Keep expiry countdown accurate and remove expired stories on-screen immediately
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedArticle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedArticle(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedArticle]);

  const activeArticles = useMemo(() => {
    if (!payload) return [];
    return payload.latest.filter((item) => {
      const exp = Date.parse(item.expires_at);
      return Number.isNaN(exp) || exp > nowMs;
    });
  }, [payload, nowMs]);

  useEffect(() => {
    if (selectedArticle) {
      const exp = Date.parse(selectedArticle.expires_at);
      if (!Number.isNaN(exp) && exp <= nowMs) {
        setSelectedArticle(null);
      }
    }
  }, [selectedArticle, nowMs]);

  if (loading && !payload) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 flex flex-col items-center justify-center text-[#003B24]">
        <Loader2 className="w-8 h-8 animate-spin text-[#008A2E] mb-3" />
        <p className="font-display font-semibold text-sm">Loading Daily News...</p>
      </main>
    );
  }

  if (error || !payload) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-red-700">{error || 'Daily News unavailable.'}</p>
        <button
          type="button"
          onClick={loadNews}
          className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold cursor-pointer"
        >
          Retry
        </button>
      </main>
    );
  }

  if (!payload.enabled) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#003B24]">Daily News</h1>
        <p className="text-sm text-[#003B24]/70">
          Daily News is currently turned off by Admin.
        </p>
        <button
          type="button"
          onClick={onBackToStore}
          className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold cursor-pointer"
        >
          Back to Shop
        </button>
      </main>
    );
  }

  const expiryHours = payload.expiryHours || 3;

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Newspaper className="w-3.5 h-3.5 shrink-0" />
              <span>GENIE BAZAR News Desk · {expiryHours}-Hour Live Window</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Daily News
            </h1>
            <p className="text-xs sm:text-sm text-white/85">
              সর্বশেষ সংবাদ সরাসরি GENIE BAZAR ওয়েবসাইটেই পড়ুন। প্রতিটি খবর {expiryHours} ঘণ্টা পর্যন্ত লাইভ থাকে এবং সময় শেষ হলে স্বয়ংক্রিয়ভাবে মুছে যায়।
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-xl bg-white/12 border border-white/15 px-5 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Live News</span>
              <span className="font-mono-num text-xl font-bold text-[#FFD43B]">
                {activeArticles.length}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 px-5 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Auto-Delete</span>
              <span className="font-mono-num text-xl font-bold text-[#4ADE80]">
                {expiryHours}h
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <section className="bg-white border border-[#003B24]/15 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold">
            <Newspaper className="w-3.5 h-3.5" />
            <span>Latest Updates ({activeArticles.length})</span>
          </span>
          {payload.lastUpdatedAt ? (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#003B24]/65 font-mono-num px-2">
              <Clock className="w-3.5 h-3.5 text-[#008A2E]" />
              <span>Updated {formatDateTime(payload.lastUpdatedAt)}</span>
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadNews}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Shop</span>
          </button>
        </div>
      </section>

      {/* Articles Grid (Strictly In-Site, Zero External Source/Links) */}
      {activeArticles.length === 0 ? (
        <section className="bg-white border border-[#003B24]/15 rounded-2xl p-8 text-center space-y-2 shadow-sm">
          <Globe className="w-10 h-10 text-[#008A2E]/60 mx-auto" />
          <h2 className="font-display font-bold text-base text-[#003B24]">
            No Live News in the Last {expiryHours} Hours
          </h2>
          <p className="text-xs sm:text-sm text-[#003B24]/70 max-w-lg mx-auto">
            সাম্প্রতিক {expiryHours} ঘণ্টার মধ্যে নতুন কোনো খবর প্রকাশিত হয়নি অথবা সময় শেষ হওয়ায় স্বয়ংক্রিয়ভাবে মুছে গেছে। কিছুক্ষণ পর আবার রিফ্রেশ করুন।
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {activeArticles.map((article) => {
            const remaining = formatRemainingTime(article.expires_at, nowMs);
            return (
              <article
                key={article.id}
                onClick={() => setSelectedArticle(article)}
                className="bg-white border border-[#003B24]/15 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-[#008A2E]/55 hover:shadow-md transition-all cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#EAF7E8] text-[#008A2E] font-bold">
                      <Clock className="w-3 h-3" />
                      <span>{remaining}</span>
                    </span>
                    <span className="font-mono-num text-[#003B24]/60">
                      {formatDateTime(article.published_at)}
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-base text-[#003B24] leading-snug">
                    {article.title}
                  </h2>

                  {article.summary ? (
                    <p className="text-xs text-[#003B24]/75 leading-relaxed line-clamp-3">
                      {article.summary}
                    </p>
                  ) : null}
                </div>

                <div className="pt-3 border-t border-[#003B24]/10 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#003B24]/60">
                    GENIE BAZAR News
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedArticle(article);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#008A2E] hover:text-[#003B24] cursor-pointer shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>বিস্তারিত পড়ুন</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* In-Site News Reader Modal (Never navigates off-site) */}
      {selectedArticle ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gb-news-modal-title"
          onClick={() => setSelectedArticle(null)}
          className="fixed inset-0 z-50 bg-[#003B24]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#003B24]/20 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#EAF7E8] border-b border-[#003B24]/12 flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#008A2E] text-white font-bold">
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>GENIE BAZAR News</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#003B24]/75 font-mono-num">
                  <Clock className="w-3.5 h-3.5 text-[#008A2E]" />
                  <span>{formatRemainingTime(selectedArticle.expires_at, nowMs)}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label="Close article"
                className="p-1.5 rounded-lg text-[#003B24] hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              <p className="text-xs font-mono-num text-[#003B24]/60">
                প্রকাশিত: {formatDateTime(selectedArticle.published_at)}
              </p>
              <h2
                id="gb-news-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-[#003B24] leading-snug"
              >
                {selectedArticle.title}
              </h2>

              <div className="space-y-3 text-sm text-[#003B24]/85 leading-relaxed">
                {(selectedArticle.body || selectedArticle.summary) ? (
                  (selectedArticle.body || selectedArticle.summary)
                    .split(/\n{2,}/)
                    .filter(Boolean)
                    .map((para, idx) => <p key={idx}>{para}</p>)
                ) : (
                  <p className="text-[#003B24]/75">
                    {selectedArticle.title}
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#EAF7E8]/45 border-t border-[#003B24]/10 flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#003B24]/65">
                সময় শেষ হলে পোস্টটি স্বয়ংক্রিয়ভাবে মুছে যাবে।
              </span>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
