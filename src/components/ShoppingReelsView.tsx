import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Film,
  Heart,
  Loader2,
  Play,
  Share2,
  ShoppingBag,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getVisitorId } from '../lib/analytics.ts';
import { formatPrice, isSafeHttpOrLocalUrl } from '../lib/format.ts';
import { trackGrowthEvent } from '../lib/growth.ts';
import { buildShareUrl, copyShareText, triggerNativeShare } from '../lib/share.ts';
import type { Product, PublicSettings, ShoppingReel } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface ShoppingReelsViewProps {
  settings: PublicSettings;
  onBack: () => void;
  onViewProduct: (product: Product) => void;
}

export function ShoppingReelsView({
  settings,
  onBack,
  onViewProduct,
}: ShoppingReelsViewProps) {
  const [reels, setReels] = useState<ShoppingReel[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playingIds, setPlayingIds] = useState<Record<number, boolean>>({});
  const [shareToast, setShareToast] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/reels', {
          headers: { 'X-Visitor-Id': getVisitorId() },
        });
        const data = (await res.json()) as { reels?: ShoppingReel[] };
        if (alive) setReels(Array.isArray(data.reels) ? data.reels : []);
      } catch {
        if (alive) setReels([]);
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const active = reels[activeIndex];
    if (active) {
      trackGrowthEvent('reel_view', {
        productId: active.product_id,
        categoryName: 'Reels',
      });
    }
  }, [activeIndex, reels]);

  const handleLike = async (reel: ShoppingReel) => {
    try {
      const res = await fetch(`/api/reels/${reel.id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitor_id: getVisitorId() }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { liked: boolean; likes_count: number };
      setReels((prev) =>
        prev.map((r) =>
          r.id === reel.id
            ? { ...r, liked_by_me: data.liked, likes_count: data.likes_count }
            : r
        )
      );
    } catch {
      // ignore
    }
  };

  const handleShare = async (reel: ShoppingReel) => {
    const shareUrl = reel.product
      ? buildShareUrl({ productId: reel.product.id })
      : buildShareUrl({ view: 'reels' });
    const text = `${reel.title} — ${settings.site_name} Shopping Reels`;

    const shareStatus = await triggerNativeShare({
      title: reel.title,
      text,
      url: shareUrl,
    });
    if (shareStatus === 'unsupported') {
      try {
        await copyShareText(shareUrl);
        setShareToast('Share link copied!');
        window.setTimeout(() => setShareToast(''), 2200);
      } catch {
        // ignore clipboard denial
      }
    }

    try {
      const res = await fetch(`/api/reels/${reel.id}/share`, { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as { shares_count: number };
        setReels((prev) =>
          prev.map((r) => (r.id === reel.id ? { ...r, shares_count: data.shares_count } : r))
        );
      }
    } catch {
      // ignore
    }
  };

  return (
    <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#003B24] hover:text-[#008A2E] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Store</span>
        </button>

        <div className="text-right">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#003B24]">
            Shopping Reels
          </h1>
          <p className="text-xs text-[#003B24]/65">
            Short videos linked to verified {settings.site_name} products
          </p>
        </div>
      </div>

      {shareToast ? (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#003B24] text-white text-xs font-semibold shadow-lg">
          {shareToast}
        </div>
      ) : null}

      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center text-[#003B24]">
          <Loader2 className="w-7 h-7 animate-spin text-[#008A2E] mb-2" />
          <p className="text-sm font-medium">Loading Shopping Reels...</p>
        </div>
      ) : reels.length === 0 ? (
        <div className="py-20 text-center bg-[#EAF7E8]/45 border border-dashed border-[#003B24]/20 rounded-2xl px-6">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#003B24]/10 flex items-center justify-center mx-auto mb-3">
            <Film className="w-6 h-6 text-[#008A2E]" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#003B24]">
            No Shopping Reels published yet
          </h2>
          <p className="text-sm text-[#003B24]/70 max-w-md mx-auto mt-1">
            Add product videos or YouTube Shorts from Admin Dashboard → Shopping Reels to showcase them here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6">
          {/* Vertical Snap Feed */}
          <div className="w-full max-w-[440px] space-y-6 snap-y snap-mandatory">
            {reels.map((reel, idx) => {
              const isPlaying = Boolean(playingIds[reel.id]);
              const product = reel.product || null;
              const safeVideoUrl = isSafeHttpOrLocalUrl(reel.video_url) ? reel.video_url : '';
              const safeThumb = isSafeHttpOrLocalUrl(reel.thumbnail_url)
                ? reel.thumbnail_url
                : product?.images?.[0] || '';

              return (
                <article
                  key={reel.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className="snap-start bg-[#003B24] text-white rounded-2xl overflow-hidden shadow-xl border border-[#003B24]/20 relative"
                >
                  {/* Vertical 9:14 Media Viewport */}
                  <div className="relative aspect-[9/14] w-full bg-black overflow-hidden">
                    {isPlaying ? (
                      reel.source_type === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(reel.youtube_id) ? (
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${reel.youtube_id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                          title={reel.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : safeVideoUrl ? (
                        <video
                          src={safeVideoUrl}
                          poster={safeThumb || undefined}
                          controls
                          autoPlay
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : null
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveIndex(idx);
                          setPlayingIds((prev) => ({ ...prev, [reel.id]: true }));
                        }}
                        className="relative w-full h-full block cursor-pointer group"
                        aria-label={`Play reel: ${reel.title}`}
                      >
                        {safeThumb ? (
                          <ResilientImage
                            src={safeThumb}
                            alt={reel.title}
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                            fallbackLabel={reel.title}
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-b from-[#003B24] to-[#005828] flex items-center justify-center">
                            <Film className="w-12 h-12 text-white/40" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="w-16 h-16 rounded-full bg-[#FFD43B] text-[#003B24] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                            <Play className="w-7 h-7 fill-current ml-0.5" aria-hidden="true" />
                          </span>
                        </div>
                      </button>
                    )}

                    {/* Floating Right Engagement Actions */}
                    <div className="absolute right-3 bottom-28 z-20 flex flex-col items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleLike(reel)}
                        className="flex flex-col items-center gap-1 cursor-pointer"
                        aria-label={reel.liked_by_me ? 'Unlike reel' : 'Like reel'}
                      >
                        <span
                          className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-sm border transition-colors ${
                            reel.liked_by_me
                              ? 'bg-red-500 border-red-400 text-white'
                              : 'bg-black/45 border-white/25 text-white hover:bg-black/65'
                          }`}
                        >
                          <Heart
                            className={`w-5 h-5 ${reel.liked_by_me ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="text-[11px] font-mono-num font-semibold drop-shadow">
                          {reel.likes_count}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(reel)}
                        className="flex flex-col items-center gap-1 cursor-pointer"
                        aria-label={`Share ${reel.title}`}
                      >
                        <span className="w-11 h-11 rounded-full bg-black/45 border border-white/25 text-white hover:bg-black/65 flex items-center justify-center backdrop-blur-sm transition-colors">
                          <Share2 className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <span className="text-[11px] font-mono-num font-semibold drop-shadow">
                          {reel.shares_count || 'Share'}
                        </span>
                      </button>

                      {idx > 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveIndex(Math.max(0, idx - 1))}
                          aria-label="Previous reel"
                          className="hidden sm:flex w-9 h-9 rounded-full bg-black/40 border border-white/20 text-white items-center justify-center cursor-pointer"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                      ) : null}
                      {idx < reels.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setActiveIndex(Math.min(reels.length - 1, idx + 1))}
                          aria-label="Next reel"
                          className="hidden sm:flex w-9 h-9 rounded-full bg-black/40 border border-white/20 text-white items-center justify-center cursor-pointer"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      ) : null}
                    </div>

                    {/* Caption Overlay (when paused) */}
                    {!isPlaying ? (
                      <div className="pointer-events-none absolute left-4 right-16 bottom-4 z-10 space-y-1">
                        <h2 className="font-display font-bold text-base leading-snug drop-shadow">
                          {reel.title}
                        </h2>
                        {reel.description ? (
                          <p className="text-xs text-white/85 line-clamp-2 drop-shadow">
                            {reel.description}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {/* Linked Real Product Bar */}
                  <div className="bg-white text-[#003B24] p-3.5 flex items-center gap-3">
                    {product ? (
                      <>
                        <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#EAF7E8]/50 border border-[#003B24]/10 shrink-0">
                          <ResilientImage
                            src={product.images?.[0] || ''}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-display font-semibold text-sm text-[#003B24] truncate">
                            {product.name}
                          </p>
                          <p className="font-mono-num text-sm font-bold text-[#008A2E] mt-0.5">
                            {formatPrice(product.price, settings.currency_symbol)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onViewProduct(product)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] transition-colors cursor-pointer shrink-0"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View Product</span>
                        </button>
                      </>
                    ) : (
                      <div className="flex-1 min-w-0 py-1">
                        <p className="font-display font-semibold text-sm text-[#003B24] truncate">
                          {reel.title}
                        </p>
                        {reel.description ? (
                          <p className="text-xs text-[#003B24]/65 line-clamp-1">
                            {reel.description}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
