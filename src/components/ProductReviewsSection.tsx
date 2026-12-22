import {
  CheckCircle2,
  Flag,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getVisitorId } from '../lib/analytics.ts';
import type {
  EligibleReviewOrder,
  ProductReview,
  ProductReviewSummary,
  RegisteredCustomer,
} from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductReviewsSectionProps {
  productId: number;
  customer: RegisteredCustomer | null;
  onRequireSignIn?: () => void;
}

const EMPTY_SUMMARY: ProductReviewSummary = {
  average_rating: 0,
  total_reviews: 0,
  breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
};

export function ProductReviewsSection({
  productId,
  customer,
  onRequireSignIn,
}: ProductReviewsSectionProps) {
  const [summary, setSummary] = useState<ProductReviewSummary>(EMPTY_SUMMARY);
  const [reviews, setReviews] = useState<Array<Omit<ProductReview, 'customer_id'>>>([]);
  const [eligibleOrders, setEligibleOrders] = useState<EligibleReviewOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedOrderId, setSelectedOrderId] = useState<number>(0);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [reportedIds, setReportedIds] = useState<Record<number, boolean>>({});

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/products/${productId}/reviews`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        summary: ProductReviewSummary;
        reviews: Array<Omit<ProductReview, 'customer_id'>>;
        eligible_orders: EligibleReviewOrder[];
      };
      setSummary(data.summary || EMPTY_SUMMARY);
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      const elig = Array.isArray(data.eligible_orders) ? data.eligible_orders : [];
      setEligibleOrders(elig);
      setSelectedOrderId(elig[0]?.order_id || 0);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews, customer?.id]);

  const handlePhotoUpload = async (file: File) => {
    if (photos.length >= 3) {
      setError('Maximum 3 photos allowed per review.');
      return;
    }
    setUploadingPhoto(true);
    setError('');
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await fetch('/api/customer/reviews/upload-photo', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        body: form,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Photo upload failed.');
      }
      setPhotos((prev) => [...prev, data.url!].slice(0, 3));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/products/${productId}/reviews`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          order_id: selectedOrderId,
          rating,
          title,
          comment,
          photos,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to submit review.');
      setTitle('');
      setComment('');
      setPhotos([]);
      setRating(5);
      setMessage('Thank you! Your Verified Purchase review is now published.');
      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async (reviewId: number) => {
    try {
      const res = await fetch(`/api/reviews/${reviewId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitor_id: getVisitorId(),
          reason: 'Suspicious or inappropriate content',
        }),
      });
      if (res.ok) {
        setReportedIds((prev) => ({ ...prev, [reviewId]: true }));
      }
    } catch {
      // ignore
    }
  };

  const renderStars = (val: number, size = 'w-4 h-4') => (
    <span className="inline-flex items-center gap-0.5" aria-label={`${val} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`${size} ${
            s <= Math.round(val)
              ? 'fill-[#FFD43B] text-[#d9a700]'
              : 'text-[#003B24]/20'
          }`}
          aria-hidden="true"
        />
      ))}
    </span>
  );

  return (
    <section
      id="product-reviews"
      aria-label="Verified Customer Reviews"
      className="mt-14 pt-10 border-t border-[#003B24]/12"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#003B24]">
            Verified Customer Reviews
          </h2>
          <p className="text-xs text-[#003B24]/65 mt-1">
            Only customers with delivered orders can submit Verified Purchase reviews.
          </p>
        </div>

        {/* Genuine Rating Summary */}
        <div className="bg-[#EAF7E8]/55 border border-[#003B24]/12 rounded-xl p-4 flex items-center gap-5 min-w-[280px]">
          <div className="text-center pr-4 border-r border-[#003B24]/12">
            <div className="font-mono-num text-3xl font-bold text-[#003B24]">
              {summary.total_reviews > 0 ? summary.average_rating.toFixed(1) : '—'}
            </div>
            <div className="mt-1">{renderStars(summary.average_rating, 'w-3.5 h-3.5')}</div>
            <div className="text-[11px] text-[#003B24]/65 mt-1">
              {summary.total_reviews} {summary.total_reviews === 1 ? 'review' : 'reviews'}
            </div>
          </div>

          <div className="flex-1 space-y-1">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = summary.breakdown[star] || 0;
              const pct =
                summary.total_reviews > 0 ? Math.round((count / summary.total_reviews) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-[11px]">
                  <span className="w-4 font-mono-num text-[#003B24]/80">{star}★</span>
                  <div className="flex-1 h-1.5 rounded-full bg-[#003B24]/10 overflow-hidden">
                    <div
                      className="h-full bg-[#008A2E] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-6 text-right font-mono-num text-[#003B24]/60">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Write Review Form (Eligible Verified Buyers Only) */}
      {customer && eligibleOrders.length > 0 ? (
        <form
          onSubmit={handleSubmit}
          className="mb-8 bg-white border border-[#008A2E]/25 rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-[#003B24] flex items-center gap-2">
              <CheckCircle2 className="w-4.5 h-4.5 text-[#008A2E]" aria-hidden="true" />
              <span>Write a Verified Purchase Review</span>
            </h3>
            {eligibleOrders.length > 1 ? (
              <select
                value={selectedOrderId}
                onChange={(e) => setSelectedOrderId(Number(e.target.value))}
                className="h-9 px-3 rounded-lg border border-[#003B24]/20 text-xs"
              >
                {eligibleOrders.map((o) => (
                  <option key={o.order_id} value={o.order_id}>
                    Order {o.order_code}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-mono-num text-[#008A2E] font-semibold">
                Order {eligibleOrders[0].order_code}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#003B24]">Your Rating:</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRating(s)}
                  className="p-0.5 cursor-pointer"
                  aria-label={`Rate ${s} stars`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      s <= rating
                        ? 'fill-[#FFD43B] text-[#d9a700]'
                        : 'text-[#003B24]/25'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            placeholder="Review headline (optional)"
            className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
          />

          <textarea
            required
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1500}
            placeholder="Share your honest experience with this product..."
            className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
          />

          <div className="flex flex-wrap items-center gap-3">
            {photos.map((url) => (
              <div key={url} className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#003B24]/15">
                <ResilientImage src={url} alt="Review upload" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((prev) => prev.filter((p) => p !== url))}
                  aria-label="Remove photo"
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            {photos.length < 3 ? (
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[#003B24]/25 text-xs font-medium text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer">
                {uploadingPhoto ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#008A2E]" />
                ) : (
                  <ImagePlus className="w-4 h-4 text-[#008A2E]" />
                )}
                <span>Add Photo ({photos.length}/3)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handlePhotoUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            ) : null}
          </div>

          {error ? <p className="text-xs text-red-700 font-medium">{error}</p> : null}
          {message ? <p className="text-xs text-[#008A2E] font-medium">{message}</p> : null}

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit Verified Review'}
          </button>
        </form>
      ) : !customer ? (
        <div className="mb-8 bg-[#EAF7E8]/40 border border-[#003B24]/12 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#003B24]/80">
            Purchased this product? Sign in to verify your delivered order and leave a review.
          </p>
          {onRequireSignIn ? (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
            >
              Sign In to Review
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Review List */}
      {loading ? (
        <div className="py-10 flex items-center justify-center text-[#003B24]/70 text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#008A2E]" />
          <span>Loading verified reviews...</span>
        </div>
      ) : reviews.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-[#003B24]/15 rounded-xl bg-white">
          <p className="font-display font-semibold text-sm text-[#003B24]">
            No verified reviews yet
          </p>
          <p className="text-xs text-[#003B24]/65 mt-1">
            Be the first verified buyer to share honest feedback after delivery.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="bg-white border border-[#003B24]/12 rounded-xl p-5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {renderStars(rev.rating, 'w-4 h-4')}
                  <span className="font-display font-semibold text-sm text-[#003B24]">
                    {rev.reviewer_name}
                  </span>
                  {rev.verified_purchase ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EAF7E8] text-[#008A2E] text-[11px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      <span>Verified Purchase</span>
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] text-[#003B24]/55">
                  {new Date(rev.created_at).toLocaleDateString()}
                </span>
              </div>

              {rev.title ? (
                <h4 className="font-display font-semibold text-sm text-[#003B24]">
                  {rev.title}
                </h4>
              ) : null}
              <p className="text-sm text-[#003B24]/85 leading-relaxed whitespace-pre-line">
                {rev.comment}
              </p>

              {Array.isArray(rev.photos) && rev.photos.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rev.photos.map((photoUrl) => (
                    <a
                      key={photoUrl}
                      href={photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-20 h-20 rounded-lg overflow-hidden border border-[#003B24]/12 block"
                    >
                      <ResilientImage
                        src={photoUrl}
                        alt={`Review photo by ${rev.reviewer_name}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              ) : null}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  disabled={Boolean(reportedIds[rev.id])}
                  onClick={() => handleReport(rev.id)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#003B24]/55 hover:text-red-700 cursor-pointer disabled:opacity-60"
                >
                  <Flag className="w-3 h-3" aria-hidden="true" />
                  <span>{reportedIds[rev.id] ? 'Reported for review' : 'Report'}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
