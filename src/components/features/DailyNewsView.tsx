import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  ImageOff,
  Loader2,
  MessageCircle,
  Newspaper,
  RefreshCw,
  Share2,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { navigateHomeWithReload } from '../../lib/brand.ts';
import { formatDateTime, formatPrice, isSafeHttpOrLocalUrl } from '../../lib/format.ts';
import { buildShareUrl, getShareOrigin } from '../../lib/share.ts';
import type { Product, PublicDailyNewsPayload, PublicNewsArticle } from '../../types.ts';
import { ResilientImage } from '../ResilientImage.tsx';
import { ShareModalTrigger } from '../UniversalShare.tsx';
import { NewsVoicePlayer } from './NewsVoicePlayer.tsx';

interface DailyNewsViewProps {
  initialArticleId?: string | null;
  onBackToStore: () => void;
  products?: Product[];
  currencySymbol?: string;
  onOpenProduct?: (product: Product) => void;
  onOrderNow?: (product: Product) => void;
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

function buildNewsShareUrl(articleId: string): string {
  return `${getShareOrigin()}/news/${encodeURIComponent(articleId)}`;
}

function isSafeHttpsImageUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function NewsFeaturedImage({
  article,
  variant = 'card',
  priority = false,
}: {
  article: PublicNewsArticle;
  variant?: 'card' | 'modal';
  priority?: boolean;
}) {
  const safeSrc = isSafeHttpsImageUrl(article.image_url);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const showMissing = !safeSrc || failed;
  const wrapperClass =
    variant === 'modal'
      ? 'relative w-full aspect-[16/9] rounded-xl overflow-hidden bg-[#F1F5F2] border border-[#003B24]/12'
      : 'relative w-full aspect-[16/9] overflow-hidden bg-[#F1F5F2] border-b border-[#003B24]/10';

  if (showMissing) {
    return (
      <div className={`${wrapperClass} flex flex-col items-center justify-center gap-1.5 text-[#003B24]/55 px-4 text-center`}>
        <ImageOff className="w-6 h-6 text-[#003B24]/35" aria-hidden="true" />
        <span className="text-[11px] font-medium">
          মূল সংবাদ সূত্র থেকে ছবি পাওয়া যায়নি
        </span>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <img
        src={safeSrc}
        alt={article.image_alt || article.title}
        loading={variant === 'modal' || priority ? 'eager' : 'lazy'}
        fetchPriority={priority || variant === 'modal' ? 'high' : 'auto'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
      {article.source_credit ? (
        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-medium backdrop-blur-xs">
          ছবি সূত্র: {article.source_credit}
        </span>
      ) : null}
    </div>
  );
}

const NEWS_CLIENT_CACHE_KEY = 'geniebazar_news_cache_v1';

function readCachedNews(): PublicDailyNewsPayload | null {
  try {
    const raw = window.sessionStorage.getItem(NEWS_CLIENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicDailyNewsPayload;
    if (!parsed || !Array.isArray(parsed.latest)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function DailyNewsView({
  initialArticleId,
  onBackToStore,
  products = [],
  currencySymbol = '৳',
  onOpenProduct,
  onOrderNow,
}: DailyNewsViewProps) {
  const [payload, setPayload] = useState<PublicDailyNewsPayload | null>(() => readCachedNews());
  const [loading, setLoading] = useState<boolean>(() => readCachedNews() === null);
  const [error, setError] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<PublicNewsArticle | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedArticleId, setCopiedArticleId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<{ id: string; text: string } | null>(null);
  const [missingSharedNotice, setMissingSharedNotice] = useState(false);
  const handledDeepLinkRef = useRef<string | null>(null);

  const loadNews = useCallback(async (forceSpinner = false) => {
    const hasCache = readCachedNews() !== null;
    if (forceSpinner || !hasCache) {
      setLoading(true);
    }
    setError('');
    try {
      const res = await fetch('/api/features/news');
      const data = (await res.json()) as PublicDailyNewsPayload & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to load Daily News.');
      setPayload(data);
      setNowMs(Date.now());
      try {
        window.sessionStorage.setItem(NEWS_CLIENT_CACHE_KEY, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
    } catch (err) {
      if (!hasCache || forceSpinner) {
        setError(err instanceof Error ? err.message : 'Unable to load Daily News.');
      }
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

  // Strictly direct GENIE BAZAR ("Order Now") products only — exclude affiliate/external link items
  const directProducts = useMemo(() => {
    if (!products || products.length === 0) return [];
    return products
      .filter(
        (p) =>
          p.is_active !== false &&
          p.stock > 0 &&
          p.product_type !== 'external' &&
          !isSafeHttpOrLocalUrl(p.external_url)
      )
      .sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)));
  }, [products]);

  // Automatically open a shared /news/<id> or ?view=news&article=<id> post (with single-article fallback lookup)
  useEffect(() => {
    if (!payload || !initialArticleId) return;
    if (handledDeepLinkRef.current === initialArticleId) return;
    handledDeepLinkRef.current = initialArticleId;

    const match = activeArticles.find((a) => a.id === initialArticleId);
    if (match) {
      setSelectedArticle(match);
      setMissingSharedNotice(false);
      return;
    }

    let alive = true;
    fetch(`/api/features/news/${encodeURIComponent(initialArticleId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { article?: PublicNewsArticle } | null) => {
        if (!alive) return;
        if (data?.article) {
          setSelectedArticle(data.article);
          setMissingSharedNotice(false);
        } else {
          setMissingSharedNotice(true);
        }
      })
      .catch(() => {
        if (alive) setMissingSharedNotice(true);
      });
    return () => {
      alive = false;
    };
  }, [payload, initialArticleId, activeArticles]);

  // Keep browser address bar and Open Graph / canonical tags synced with open news article
  useEffect(() => {
    if (typeof window === 'undefined') return;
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
    const removeMeta = (attr: 'property' | 'name', key: string) => {
      const el = document.head.querySelector(`meta[${attr}="${key}"]`);
      if (el) el.remove();
    };
    const setCanonical = (href: string) => {
      let el = document.head.querySelector('link[rel="canonical"]');
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', 'canonical');
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    if (selectedArticle) {
      const url = buildNewsShareUrl(selectedArticle.id);
      const title = `${selectedArticle.title} | GENIE BAZAR News`;
      const desc = (selectedArticle.summary || selectedArticle.body || selectedArticle.title)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160);
      const safeImg = isSafeHttpsImageUrl(selectedArticle.image_url);

      if (window.location.pathname !== `/news/${encodeURIComponent(selectedArticle.id)}`) {
        window.history.replaceState(null, '', `/news/${encodeURIComponent(selectedArticle.id)}`);
      }
      document.title = title;
      setCanonical(url);
      setMeta('name', 'description', desc);
      setMeta('property', 'og:type', 'article');
      setMeta('property', 'og:title', title);
      setMeta('property', 'og:description', desc);
      setMeta('property', 'og:url', url);
      setMeta('name', 'twitter:card', safeImg ? 'summary_large_image' : 'summary');
      setMeta('name', 'twitter:title', title);
      setMeta('name', 'twitter:description', desc);
      if (safeImg) {
        setMeta('property', 'og:image', safeImg);
        setMeta('property', 'og:image:secure_url', safeImg);
        setMeta('name', 'twitter:image', safeImg);
      } else {
        removeMeta('property', 'og:image');
        removeMeta('property', 'og:image:secure_url');
        removeMeta('name', 'twitter:image');
      }
    } else if (window.location.pathname.startsWith('/news/')) {
      window.history.replaceState(null, '', '/?view=news');
    }

    return () => {
      document.title = prevTitle;
    };
  }, [selectedArticle]);

  useEffect(() => {
    if (selectedArticle) {
      const exp = Date.parse(selectedArticle.expires_at);
      if (!Number.isNaN(exp) && exp <= nowMs) {
        setSelectedArticle(null);
      }
    }
  }, [selectedArticle, nowMs]);

  const showArticleToast = useCallback((id: string, text: string) => {
    setShareToast({ id, text });
    window.setTimeout(() => {
      setShareToast((prev) => (prev?.id === id && prev?.text === text ? null : prev));
    }, 2800);
  }, []);

  const copyNewsLink = useCallback(
    async (article: PublicNewsArticle, customMsg?: string) => {
      const shareUrl = buildNewsShareUrl(article.id);
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(shareUrl);
        } else {
          const input = document.createElement('input');
          input.value = shareUrl;
          document.body.appendChild(input);
          input.select();
          document.execCommand('copy');
          document.body.removeChild(input);
        }
        setCopiedArticleId(article.id);
        showArticleToast(article.id, customMsg || 'News link copied!');
        window.setTimeout(() => {
          setCopiedArticleId((prev) => (prev === article.id ? null : prev));
        }, 2500);
      } catch {
        showArticleToast(article.id, 'Unable to copy automatically.');
      }
    },
    [showArticleToast]
  );

  const handleSupportedAppsShare = useCallback(
    async (article: PublicNewsArticle) => {
      const shareUrl = buildNewsShareUrl(article.id);
      const shareTitle = `${article.title} | GENIE BAZAR News`;
      const summary = (article.summary || article.body || article.title)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
      const shareText = `${article.title}\n${summary}`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: shareUrl,
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
      await copyNewsLink(article, 'Link copied! Paste in any supported app.');
    },
    [copyNewsLink]
  );

  const renderShareButtons = (article: PublicNewsArticle, compact = false) => {
    const shareUrl = buildNewsShareUrl(article.id);
    const shareMessage = `${article.title} — GENIE BAZAR Daily News\n${shareUrl}`;
    const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
      shareUrl
    )}&quote=${encodeURIComponent(article.title)}`;
    const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    const isCopied = copiedArticleId === article.id;
    const toastForThis = shareToast?.id === article.id ? shareToast.text : '';

    return (
      <div
        className="space-y-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#003B24]/70">
            <Share2 className="w-3 h-3 text-[#008A2E] shrink-0" aria-hidden="true" />
            <span>Share News</span>
          </span>
          {toastForThis ? (
            <span
              role="status"
              className="text-[10px] font-semibold text-[#008A2E] bg-[#EAF7E8] px-2 py-0.5 rounded"
            >
              {toastForThis}
            </span>
          ) : null}
        </div>

        <div className={`grid ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:flex sm:flex-wrap'} gap-1.5`}>
          <a
            href={facebookHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#003B24] text-white text-[11px] font-semibold hover:bg-[#008A2E] transition-colors touch-manipulation"
            aria-label={`Share "${article.title}" on Facebook`}
          >
            <span>Facebook</span>
            <ExternalLink className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
          </a>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#008A2E] text-white text-[11px] font-semibold hover:bg-[#003B24] transition-colors touch-manipulation"
            aria-label={`Share "${article.title}" on WhatsApp`}
          >
            <MessageCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSupportedAppsShare(article);
            }}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFD43B]/90 text-[#003B24] text-[11px] font-bold hover:bg-[#FFD43B] transition-colors cursor-pointer touch-manipulation"
            title="ডিভাইসের Share মেনু দিয়ে শেয়ার করুন"
            aria-label={`Share "${article.title}"`}
          >
            <Share2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Share · শেয়ার</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              copyNewsLink(article);
            }}
            className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation ${
              isCopied
                ? 'bg-[#EAF7E8] border-[#008A2E] text-[#008A2E]'
                : 'bg-white border-[#003B24]/20 text-[#003B24] hover:bg-[#EAF7E8]'
            }`}
            aria-label={`Copy news link for "${article.title}"`}
          >
            {isCopied ? (
              <Check className="w-3 h-3 text-[#008A2E] shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="w-3 h-3 text-[#008A2E] shrink-0" aria-hidden="true" />
            )}
            <span>{isCopied ? 'Copied' : 'Copy News Link'}</span>
          </button>
        </div>
      </div>
    );
  };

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
          onClick={() => loadNews(true)}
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

  const expiryHours = payload.expiryHours || 24;

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  navigateHomeWithReload();
                }
              }}
              aria-label="GENIE BAZAR home"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B] hover:bg-[#FFD43B]/25 transition-colors cursor-pointer"
            >
              <Newspaper className="w-3.5 h-3.5 shrink-0" />
              <span>GENIE BAZAR News Desk · {expiryHours}-Hour Live Window</span>
            </a>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Daily News
            </h1>
            <p className="text-xs sm:text-sm text-white/85">
              সর্বশেষ সংবাদ সরাসরি GENIE BAZAR ওয়েবসাইটেই পড়ুন এবং বন্ধুদের সাথে শেয়ার করুন। প্রতিটি খবর সর্বোচ্চ {expiryHours} ঘণ্টা পর্যন্ত দৃশ্যমান থাকে এবং সময় শেষ হলে স্বয়ংক্রিয়ভাবে মুছে যায়।
            </p>
            <div className="pt-1">
              <ShareModalTrigger
                url={buildShareUrl({ view: 'news' })}
                title="Daily News — GENIE BAZAR"
                text="GENIE BAZAR Daily News-এর সর্বশেষ সংবাদ পড়ুন সরাসরি আমাদের ওয়েবসাইটে:"
                label="Share Daily News"
                modalTag="ডেইলি নিউজ শেয়ার করুন"
                variant="glass"
                size="sm"
                ariaLabel="Share Daily News page"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="rounded-xl bg-white/12 border border-white/15 px-5 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Live News</span>
              <span className="font-mono-num text-xl font-bold text-[#FFD43B]">
                {activeArticles.length}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 px-5 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Max Visible</span>
              <span className="font-mono-num text-xl font-bold text-[#4ADE80]">
                {expiryHours}h
              </span>
            </div>
          </div>
        </div>
      </section>

      {missingSharedNotice ? (
        <div
          role="status"
          className="bg-[#EAF7E8] border border-[#008A2E]/30 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-[#003B24]"
        >
          <span>
            শেয়ার করা খবরটির {expiryHours} ঘণ্টার সময়সীমা শেষ হওয়ায় এটি স্বয়ংক্রিয়ভাবে মুছে গেছে। নিচে সাম্প্রতিক লাইভ খবরগুলো দেখুন।
          </span>
          <button
            type="button"
            onClick={() => setMissingSharedNotice(false)}
            className="p-1 rounded hover:bg-white text-[#003B24] shrink-0 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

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
            onClick={() => loadNews(true)}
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
          {activeArticles.map((article, idx) => {
            const remaining = formatRemainingTime(article.expires_at, nowMs);
            return (
              <article
                key={article.id}
                onClick={() => setSelectedArticle(article)}
                className="group bg-white border border-[#003B24]/15 rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm hover:border-[#008A2E]/55 hover:shadow-md transition-all cursor-pointer"
              >
                <div>
                  <NewsFeaturedImage article={article} variant="card" priority={idx < 3} />

                  <div className="p-5 pb-3 space-y-2.5">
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
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-[#003B24]/10 space-y-3">
                  {/* Female Bengali Voice Reader */}
                  <NewsVoicePlayer
                    articleId={article.id}
                    headline={article.title}
                    bodyText={article.body || article.summary || ''}
                    compact
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#003B24]/60 truncate">
                      {article.source_credit || 'GENIE BAZAR News'}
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

                  {/* Share Options per News Card */}
                  <div className="pt-2.5 border-t border-[#003B24]/10">
                    {renderShareButtons(article, true)}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Direct GENIE BAZAR Products (Non-Affiliate / Order Now Only) */}
      {directProducts.length > 0 ? (
        <section
          aria-label="GENIE BAZAR Direct Products"
          className="bg-white border border-[#003B24]/15 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-[#003B24]/10">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#008A2E]">
                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>GENIE BAZAR Direct Store</span>
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#003B24]">
                সরাসরি অর্ডার করুন
              </h2>
              <p className="text-xs text-[#003B24]/65">
                খবর পড়ার পাশাপাশি আমাদের নিজস্ব স্টকের জনপ্রিয় প্রোডাক্টগুলো সরাসরি অর্ডার করতে পারেন।
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF7E8] hover:bg-[#d8f0d4] text-[#003B24] text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <span>সব প্রোডাক্ট দেখুন</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {directProducts.slice(0, 8).map((product) => {
              const hasDiscount =
                typeof product.compare_at_price === 'number' &&
                product.compare_at_price > product.price;
              const discountPct = hasDiscount
                ? Math.round(
                    ((product.compare_at_price! - product.price) /
                      product.compare_at_price!) *
                      100
                  )
                : 0;
              return (
                <article
                  key={product.id}
                  onClick={() => onOpenProduct?.(product)}
                  className="group rounded-xl border border-[#003B24]/12 bg-white overflow-hidden flex flex-col justify-between hover:border-[#008A2E]/50 hover:shadow-md transition-all cursor-pointer"
                >
                  <div>
                    <div className="relative aspect-square bg-[#EAF7E8]/40 overflow-hidden">
                      <ResilientImage
                        src={product.images?.[0]}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      {discountPct > 0 ? (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#FFD43B] text-[#003B24] text-[10px] font-bold">
                          -{discountPct}%
                        </span>
                      ) : null}
                    </div>
                    <div className="p-3 space-y-1.5">
                      <h3 className="text-xs sm:text-sm font-semibold text-[#003B24] line-clamp-2 leading-snug group-hover:text-[#008A2E] transition-colors">
                        {product.name}
                      </h3>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="font-mono-num text-sm font-bold text-[#008A2E]">
                          {formatPrice(product.price, currencySymbol)}
                        </span>
                        {hasDiscount ? (
                          <span className="font-mono-num text-[11px] text-[#003B24]/45 line-through">
                            {formatPrice(product.compare_at_price!, currencySymbol)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="px-3 pb-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onOrderNow) {
                          onOrderNow(product);
                        } else {
                          onOpenProduct?.(product);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#008A2E] hover:bg-[#003B24] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Order Now</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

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
                <a
                  href="/"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      navigateHomeWithReload();
                    }
                  }}
                  aria-label="GENIE BAZAR home"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#008A2E] text-white font-bold hover:bg-[#003B24] transition-colors cursor-pointer"
                >
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>GENIE BAZAR News</span>
                </a>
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
              <NewsFeaturedImage article={selectedArticle} variant="modal" />

              <p className="text-xs font-mono-num text-[#003B24]/60">
                প্রকাশিত: {formatDateTime(selectedArticle.published_at)}
                {selectedArticle.source_credit ? ` · সূত্র: ${selectedArticle.source_credit}` : ''}
              </p>
              <h2
                id="gb-news-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-[#003B24] leading-snug"
              >
                {selectedArticle.title}
              </h2>

              <NewsVoicePlayer
                articleId={`${selectedArticle.id}-modal`}
                headline={selectedArticle.title}
                bodyText={selectedArticle.body || selectedArticle.summary || ''}
              />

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

              {/* Direct Products Shown After Reading Article (Order Now Only) */}
              {directProducts.length > 0 ? (
                <div className="pt-4 mt-2 border-t border-[#003B24]/12 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#003B24]">
                      <ShoppingBag className="w-3.5 h-3.5 text-[#008A2E]" aria-hidden="true" />
                      <span>GENIE BAZAR সরাসরি অর্ডার</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedArticle(null);
                        onBackToStore();
                      }}
                      className="text-[11px] font-semibold text-[#008A2E] hover:text-[#003B24] cursor-pointer"
                    >
                      সব দেখুন →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {directProducts.slice(0, 4).map((product) => (
                      <div
                        key={product.id}
                        onClick={() => {
                          setSelectedArticle(null);
                          onOpenProduct?.(product);
                        }}
                        className="rounded-xl border border-[#003B24]/12 bg-[#EAF7E8]/25 p-2 flex flex-col justify-between gap-2 hover:border-[#008A2E]/50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-white shrink-0 border border-[#003B24]/10">
                            <ResilientImage
                              src={product.images?.[0]}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[11px] sm:text-xs font-semibold text-[#003B24] line-clamp-2 leading-snug">
                              {product.name}
                            </p>
                            <p className="font-mono-num text-xs font-bold text-[#008A2E]">
                              {formatPrice(product.price, currencySymbol)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedArticle(null);
                            if (onOrderNow) {
                              onOrderNow(product);
                            } else {
                              onOpenProduct?.(product);
                            }
                          }}
                          className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#008A2E] hover:bg-[#003B24] text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <ShoppingBag className="w-3 h-3" aria-hidden="true" />
                          <span>Order Now</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="px-5 py-4 bg-[#EAF7E8]/45 border-t border-[#003B24]/10 space-y-3">
              {renderShareButtons(selectedArticle)}
              <div className="pt-2 border-t border-[#003B24]/10 flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#003B24]/65">
                  সর্বোচ্চ {expiryHours} ঘণ্টা পর পোস্টটি স্বয়ংক্রিয়ভাবে মুছে যাবে।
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
        </div>
      ) : null}
    </main>
  );
}
