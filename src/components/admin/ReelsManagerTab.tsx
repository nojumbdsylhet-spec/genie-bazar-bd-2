import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { Product, ReelSourceType, ShoppingReel } from '../../types.ts';
import { ResilientImage } from '../ResilientImage.tsx';

interface ReelsManagerTabProps {
  token: string;
  products: Product[];
}

export function ReelsManagerTab({ token, products }: ReelsManagerTabProps) {
  const [reels, setReels] = useState<ShoppingReel[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sourceType, setSourceType] = useState<ReelSourceType>('youtube');
  const [videoUrl, setVideoUrl] = useState('');
  const [productId, setProductId] = useState<string>('');
  const [isPublished, setIsPublished] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reels', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as { reels?: ShoppingReel[] };
      if (res.ok) setReels(Array.isArray(json.reels) ? json.reels : []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const handleVideoFile = async (file: File) => {
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('video', file);
      const res = await fetch('/api/admin/reels/upload-video', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error || 'Video upload failed.');
      setSourceType('upload');
      setVideoUrl(json.url);
      setNotice('Video uploaded! Click "Add Reel" to publish.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/reels', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          description,
          source_type: sourceType,
          video_url: videoUrl,
          product_id: productId ? Number(productId) : null,
          is_published: isPublished,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Unable to create reel.');
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setProductId('');
      setNotice('Shopping Reel created successfully!');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create reel.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (reel: ShoppingReel) => {
    await fetch(`/api/admin/reels/${reel.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_published: !reel.is_published }),
    });
    await load();
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= reels.length) return;
    const a = reels[idx];
    const b = reels[swapIdx];
    await Promise.all([
      fetch(`/api/admin/reels/${a.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sort_order: swapIdx }),
      }),
      fetch(`/api/admin/reels/${b.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sort_order: idx }),
      }),
    ]);
    await load();
  };

  const handleDelete = async (id: number) => {
    await fetch(`/api/admin/reels/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
        <div>
          <h1 className="font-display text-xl font-bold text-[#003B24] flex items-center gap-2">
            <Film className="w-5 h-5 text-[#008A2E]" />
            <span>Shopping Reels Manager</span>
          </h1>
          <p className="text-xs text-[#003B24]/65">
            Attach YouTube Shorts/videos or upload MP4/WebM videos (max 25 MB) and link them to your real Supabase products.
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold mb-1">Reel Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Unboxing our bestselling item"
              className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Link Real Product</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm bg-white"
            >
              <option value="">No product linked (video only)</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.id} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Source Type</label>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={sourceType === 'youtube'}
                  onChange={() => setSourceType('youtube')}
                  className="accent-[#008A2E]"
                />
                <span>YouTube / YouTube Shorts URL</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={sourceType === 'upload'}
                  onChange={() => setSourceType('upload')}
                  className="accent-[#008A2E]"
                />
                <span>Upload Video File (MP4 / WebM)</span>
              </label>
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col sm:flex-row gap-3">
            <input
              required
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder={
                sourceType === 'youtube'
                  ? 'https://www.youtube.com/shorts/... or https://youtu.be/...'
                  : 'Upload video or paste https:// video URL'
              }
              className="flex-1 h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
            />
            {sourceType === 'upload' ? (
              <label className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer shrink-0">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{uploading ? 'Uploading...' : 'Upload Video'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/ogg,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleVideoFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            ) : null}
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Short Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#003B24]/20 text-sm"
            />
          </div>

          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#003B24] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="accent-[#008A2E]"
              />
              <span>Publish immediately</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Add Reel'}</span>
            </button>
          </div>

          {error ? <p className="md:col-span-2 text-xs text-red-700 font-medium">{error}</p> : null}
          {notice ? <p className="md:col-span-2 text-xs text-[#008A2E] font-medium">{notice}</p> : null}
        </form>
      </div>

      <div className="bg-white border border-[#003B24]/12 rounded-xl p-6">
        <h2 className="font-display font-bold text-base text-[#003B24] mb-4">
          Published &amp; Draft Reels ({reels.length})
        </h2>
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#003B24]/60">
            <Loader2 className="w-4 h-4 animate-spin text-[#008A2E]" />
            <span>Loading reels...</span>
          </div>
        ) : reels.length === 0 ? (
          <p className="text-xs text-[#003B24]/60 py-8 text-center border border-dashed border-[#003B24]/15 rounded-xl">
            No shopping reels created yet.
          </p>
        ) : (
          <div className="space-y-3">
            {reels.map((reel, idx) => (
              <div
                key={reel.id}
                className="border border-[#003B24]/12 rounded-xl p-3.5 flex flex-wrap items-center gap-4"
              >
                <div className="w-16 h-20 rounded-lg overflow-hidden bg-[#003B24] shrink-0">
                  <ResilientImage
                    src={reel.thumbnail_url || reel.product?.images?.[0] || ''}
                    alt={reel.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <div className="text-[11px] font-medium text-[#003B24]/60 uppercase">
                    {reel.source_type} · {reel.is_published ? 'Published' : 'Hidden'} ·{' '}
                    {reel.likes_count} likes · {reel.shares_count} shares
                  </div>
                  <h3 className="font-display font-semibold text-sm text-[#003B24]">
                    {reel.title}
                  </h3>
                  <p className="text-xs text-[#008A2E]">
                    {reel.product ? `Linked: ${reel.product.name}` : 'No product linked'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    className="p-2 rounded border border-[#003B24]/15 hover:bg-[#EAF7E8] cursor-pointer disabled:opacity-40"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === reels.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    className="p-2 rounded border border-[#003B24]/15 hover:bg-[#EAF7E8] cursor-pointer disabled:opacity-40"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(reel)}
                    className="p-2 rounded bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1] cursor-pointer"
                    aria-label={reel.is_published ? 'Hide reel' : 'Publish reel'}
                  >
                    {reel.is_published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(reel.id)}
                    className="p-2 rounded bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                    aria-label="Delete reel"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
