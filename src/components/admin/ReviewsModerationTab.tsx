import { CheckCircle2, Eye, EyeOff, Flag, Loader2, Star, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ProductReview, ReviewStatus } from '../../types.ts';

interface ReviewsModerationTabProps {
  token: string;
}

export function ReviewsModerationTab({ token }: ReviewsModerationTabProps) {
  const [reviews, setReviews] = useState<Array<ProductReview & { product_name: string }>>([]);
  const [filter, setFilter] = useState<'all' | 'reported' | 'hidden'>('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reviews', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        reviews?: Array<ProductReview & { product_name: string }>;
      };
      if (res.ok) setReviews(Array.isArray(json.reviews) ? json.reviews : []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (id: number, status: ReviewStatus | 'delete') => {
    await fetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const visible = reviews.filter((r) => {
    if (filter === 'reported') return r.reports_count > 0;
    if (filter === 'hidden') return r.status === 'hidden';
    return true;
  });

  return (
    <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#003B24] flex items-center gap-2">
            <Star className="w-5 h-5 text-[#008A2E]" />
            <span>Verified Reviews Moderation</span>
          </h1>
          <p className="text-xs text-[#003B24]/65">
            Every review is verified against a real delivered order. Moderate reported or inappropriate content here.
          </p>
        </div>

        <div className="flex gap-1.5">
          {(['all', 'reported', 'hidden'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                filter === f
                  ? 'bg-[#008A2E] text-white'
                  : 'bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#003B24]/65">
          <Loader2 className="w-4 h-4 animate-spin text-[#008A2E]" />
          <span>Loading reviews...</span>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-xs text-[#003B24]/60 py-10 text-center border border-dashed border-[#003B24]/15 rounded-xl">
          No reviews matching this filter.
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => (
            <article
              key={r.id}
              className="border border-[#003B24]/12 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#003B24]">{r.product_name}</span>
                  <span className="text-[#003B24]/50">·</span>
                  <span className="font-mono-num text-[#d9a700] font-bold">{r.rating}★</span>
                  <span className="text-[#003B24]/70">{r.reviewer_name}</span>
                  <span className="inline-flex items-center gap-1 text-[#008A2E] font-medium">
                    <CheckCircle2 className="w-3 h-3" /> {r.order_code}
                  </span>
                  {r.reports_count > 0 ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold">
                      <Flag className="w-3 h-3" /> {r.reports_count} report(s)
                    </span>
                  ) : null}
                  {r.status === 'hidden' ? (
                    <span className="px-2 py-0.5 rounded bg-neutral-200 text-neutral-700 font-semibold">
                      Hidden
                    </span>
                  ) : null}
                </div>
                {r.title ? <div className="font-semibold text-sm text-[#003B24]">{r.title}</div> : null}
                <p className="text-sm text-[#003B24]/85">{r.comment}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => act(r.id, r.status === 'hidden' ? 'published' : 'hidden')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
                >
                  {r.status === 'hidden' ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{r.status === 'hidden' ? 'Publish' : 'Hide'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => act(r.id, 'delete')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
