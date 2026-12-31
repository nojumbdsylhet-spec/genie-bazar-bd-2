import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  FileArchive,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  Package,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_BRAND_LOGO } from '../lib/brand.ts';
import { buildShareUrl } from '../lib/share.ts';
import type { AppReleaseInfo } from '../types.ts';
import { ShareBar, ShareModalTrigger } from './UniversalShare.tsx';

interface DownloadAppViewProps {
  onBackToStore: () => void;
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Not available';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatReleaseDate(iso: string | null | undefined): string {
  if (!iso) return 'Not published yet';
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function DownloadAppView({ onBackToStore }: DownloadAppViewProps) {
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Live download progress state
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState<number | null>(null);
  const [downloadComplete, setDownloadComplete] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const fetchRelease = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError('');

    try {
      const res = await fetch(
        forceRefresh ? '/api/app/release?refresh=1' : '/api/app/release',
        { cache: 'no-store' }
      );
      if (!res.ok) {
        throw new Error('Unable to check release information right now.');
      }
      const data = (await res.json()) as AppReleaseInfo;
      setRelease(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Could not load official Android app release info.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchRelease(false);
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [fetchRelease]);

  const handleDownloadApk = async () => {
    if (!release?.available || downloading) return;

    setDownloadError('');
    setDownloadComplete(false);
    setDownloading(true);
    setProgressPct(0);
    setLoadedBytes(0);
    setTotalBytes(release.fileSizeBytes || null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/app/download', {
        signal: controller.signal,
        cache: 'no-store',
      });

      if (!res.ok) {
        let msg = 'Unable to download the APK right now. Please try again.';
        try {
          const payload = (await res.json()) as { error?: string };
          if (payload.error) msg = payload.error;
        } catch {
          // ignore json parse failure
        }
        throw new Error(msg);
      }

      const contentLenHeader = res.headers.get('content-length');
      const expectedTotal =
        contentLenHeader && Number(contentLenHeader) > 0
          ? Number(contentLenHeader)
          : release.fileSizeBytes || null;
      setTotalBytes(expectedTotal);

      let blob: Blob;
      if (res.body) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            setLoadedBytes(received);
            if (expectedTotal && expectedTotal > 0) {
              setProgressPct(Math.min(100, Math.round((received / expectedTotal) * 100)));
            } else {
              setProgressPct(null);
            }
          }
        }

        const mergedChunks: BlobPart[] = chunks.map(
          (chunk) => new Uint8Array(chunk)
        );
        blob = new Blob(mergedChunks, {
          type: 'application/vnd.android.package-archive',
        });
      } else {
        blob = await res.blob();
        setLoadedBytes(blob.size);
        setProgressPct(100);
      }

      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = release.apkName || 'genie-bazar.apk';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1500);

      setProgressPct(100);
      setDownloadComplete(true);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setDownloadError('Download cancelled.');
      } else {
        setDownloadError(
          err instanceof Error
            ? err.message
            : 'Download failed. Please check your internet connection and retry.'
        );
      }
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleCancelDownload = () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
  };

  const releaseLines = release?.releaseNotes
    ? release.releaseNotes
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : [];

  const downloadShareUrl = buildShareUrl({ view: 'download' });
  const downloadShareTitle = release?.version
    ? `GENIE BAZAR Android App (v${release.version}) — Official Download`
    : 'GENIE BAZAR Official Android App — Download';
  const downloadShareText = release?.version
    ? `GENIE BAZAR Android App (v${release.version}) ডাউনলোড করুন সরাসরি আমাদের ওয়েবসাইট থেকে:`
    : 'GENIE BAZAR-এর অফিসিয়াল Android App ডাউনলোড করুন সরাসরি আমাদের ওয়েবসাইট থেকে:';

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToStore}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#003B24]/80 hover:text-[#008A2E] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to GENIE BAZAR Storefront</span>
        </button>

        <button
          type="button"
          onClick={() => void fetchRelease(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#003B24]/15 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] transition-colors disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{refreshing ? 'Checking...' : 'Check Latest Release'}</span>
        </button>
      </div>

      {/* Hero Card */}
      <section className="rounded-2xl border border-[#003B24]/12 bg-gradient-to-br from-[#003B24] via-[#004D2F] to-[#006B26] text-white p-6 sm:p-10 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] gap-8 items-center">
          <div className="space-y-5">
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  if (window.location.pathname === '/' && !window.location.search && !window.location.hash) {
                    window.location.reload();
                  } else {
                    window.location.assign('/');
                  }
                }
              }}
              aria-label="GENIE BAZAR home"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              <img
                src={DEFAULT_BRAND_LOGO}
                alt="GENIE BAZAR"
                className="h-9 sm:h-10 w-auto object-contain"
              />
            </a>

            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
                Official GENIE BAZAR Android App
              </h1>
              <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-xl">
                আপনার প্রিয় GENIE BAZAR ওয়েবসাইটের সব ফিচার—শপিং, সার্চ, কার্ট, অর্ডার ট্র্যাকিং, গেমিং জোন এবং অ্যাকাউন্ট—এখন সরাসরি আপনার Android ফোন ও ট্যাবলেটে ইনস্টল করে ব্যবহার করুন।
              </p>
            </div>

            {/* Download Controls */}
            {loading ? (
              <div className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-white/15 text-sm font-medium">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Checking official release status...</span>
              </div>
            ) : loadError ? (
              <div className="rounded-xl bg-red-950/60 border border-red-300/40 p-3.5 text-xs sm:text-sm text-red-100 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{loadError}</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!release?.available || downloading}
                    onClick={() => void handleDownloadApk()}
                    className={`inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl font-bold text-sm sm:text-base transition-all shadow-sm ${
                      release?.available && !downloading
                        ? 'bg-[#FFD43B] text-[#003B24] hover:bg-[#ffe066] cursor-pointer'
                        : 'bg-white/20 text-white/70 border border-white/25 cursor-not-allowed'
                    }`}
                  >
                    {downloading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                        <span>Downloading APK...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-5 h-5" aria-hidden="true" />
                        <span>
                          {release?.available
                            ? `Download APK (v${release.version || 'latest'})`
                            : 'Official APK Not Published Yet'}
                        </span>
                      </>
                    )}
                  </button>

                  {downloading ? (
                    <button
                      type="button"
                      onClick={handleCancelDownload}
                      className="px-4 py-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  ) : null}

                  <ShareModalTrigger
                    url={downloadShareUrl}
                    title={downloadShareTitle}
                    text={downloadShareText}
                    label="Share App"
                    modalTag="GENIE BAZAR অ্যাপ শেয়ার করুন"
                    variant="glass"
                    size="md"
                    ariaLabel="Share GENIE BAZAR Android App download page"
                  />
                </div>

                {/* Live Download Progress Bar */}
                {downloading || downloadComplete ? (
                  <div className="max-w-lg rounded-xl bg-white/12 border border-white/20 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>
                        {downloadComplete
                          ? 'Download complete — check your Downloads folder to install.'
                          : progressPct !== null
                          ? `Downloading ${release?.apkName || 'APK'}...`
                          : 'Downloading APK stream...'}
                      </span>
                      <span className="font-mono-num">
                        {progressPct !== null ? `${progressPct}%` : formatBytes(loadedBytes)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-black/25 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${
                          downloadComplete ? 'bg-[#6EE7B7]' : 'bg-[#FFD43B]'
                        }`}
                        style={{
                          width: `${
                            progressPct !== null
                              ? progressPct
                              : downloading
                              ? 55
                              : 100
                          }%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-white/80 font-mono-num">
                      <span>
                        {formatBytes(loadedBytes)}
                        {totalBytes ? ` / ${formatBytes(totalBytes)}` : ''}
                      </span>
                      {downloadComplete ? (
                        <span className="inline-flex items-center gap-1 text-[#A7F3D0] font-sans font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Saved safely
                        </span>
                      ) : (
                        <span>Direct HTTPS download</span>
                      )}
                    </div>
                  </div>
                ) : null}

                {downloadError ? (
                  <div className="max-w-lg rounded-xl bg-red-950/60 border border-red-300/40 p-3 text-xs text-red-100 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{downloadError}</span>
                  </div>
                ) : null}

                {!release?.available && release?.reason ? (
                  <div className="max-w-xl rounded-xl bg-black/20 border border-white/20 p-3.5 text-xs sm:text-sm text-white/90 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-[#FFD43B] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{release.reason}</span>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Phone Emblem Card */}
          <div className="flex justify-center md:justify-end">
            <div className="w-56 sm:w-64 rounded-3xl bg-white text-[#003B24] p-5 shadow-xl border-4 border-white/20 space-y-4 text-center">
              <div className="mx-auto w-24 h-24 rounded-2xl border border-[#003B24]/10 bg-white flex items-center justify-center p-2 shadow-sm">
                <img
                  src="/icons/pwa-192x192.png"
                  alt="GENIE BAZAR App Icon"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1">
                <p className="font-display font-bold text-lg text-[#003B24]">
                  {release?.appName || 'GENIE BAZAR'}
                </p>
                <p className="text-[11px] font-mono-num text-[#003B24]/65">
                  {release?.packageId || 'com.geniebazar.app'}
                </p>
              </div>
              <div className="pt-3 border-t border-[#003B24]/10 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-[#EAF7E8] p-2">
                  <p className="text-[10px] font-semibold text-[#003B24]/65 uppercase">
                    Version
                  </p>
                  <p className="font-mono-num font-bold text-[#003B24] mt-0.5">
                    {release?.version ? `v${release.version}` : 'Pending'}
                  </p>
                </div>
                <div className="rounded-lg bg-[#EAF7E8] p-2">
                  <p className="text-[10px] font-semibold text-[#003B24]/65 uppercase">
                    Size
                  </p>
                  <p className="font-mono-num font-bold text-[#003B24] mt-0.5">
                    {release?.fileSizeBytes ? formatBytes(release.fileSizeBytes) : '—'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Share App Download Page */}
      <section aria-label="Share GENIE BAZAR Android App">
        <ShareBar
          url={downloadShareUrl}
          title={downloadShareTitle}
          text={downloadShareText}
          heading="অ্যাপ ডাউনলোড পেজ শেয়ার করুন"
          subtitle="এই লিংকটি WhatsApp, Facebook, Messenger বা যেকোনো জায়গায় শেয়ার করুন—ক্লিক করে সবাই সরাসরি আপনার ওয়েবসাইটে এসে অ্যাপ ডাউনলোড করতে পারবে।"
          showLinkBox
        />
      </section>

      {/* Release Details Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#003B24]/12 bg-white p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#003B24]/65">
            <FileArchive className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
            <span>APK File Name</span>
          </div>
          <p className="font-mono-num text-sm font-bold text-[#003B24] break-all">
            {release?.apkName || 'Not released yet'}
          </p>
        </div>

        <div className="rounded-xl border border-[#003B24]/12 bg-white p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#003B24]/65">
            <Package className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
            <span>Latest Version</span>
          </div>
          <p className="font-mono-num text-sm font-bold text-[#003B24]">
            {release?.version ? `v${release.version}` : 'Pending release'}
          </p>
        </div>

        <div className="rounded-xl border border-[#003B24]/12 bg-white p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#003B24]/65">
            <HardDrive className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
            <span>File Size</span>
          </div>
          <p className="font-mono-num text-sm font-bold text-[#003B24]">
            {formatBytes(release?.fileSizeBytes)}
          </p>
        </div>

        <div className="rounded-xl border border-[#003B24]/12 bg-white p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#003B24]/65">
            <Calendar className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
            <span>Release Date</span>
          </div>
          <p className="text-sm font-bold text-[#003B24]">
            {formatReleaseDate(release?.publishedAt)}
          </p>
        </div>
      </section>

      {/* SHA-256 Verification (only if provided by GitHub Release) */}
      {release?.sha256 ? (
        <section className="rounded-xl border border-[#008A2E]/25 bg-[#EAF7E8]/55 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#003B24]">
            <ShieldCheck className="w-4 h-4 text-[#008A2E] shrink-0" aria-hidden="true" />
            <span>SHA-256 Checksum</span>
          </div>
          <code className="font-mono-num text-[11px] text-[#003B24]/85 break-all">
            {release.sha256}
          </code>
        </section>
      ) : null}

      {/* What's New / Release Notes */}
      <section className="rounded-2xl border border-[#003B24]/12 bg-white p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#003B24]">
            {release?.releaseTitle
              ? `Release Notes — ${release.releaseTitle}`
              : 'Release Notes & Update Info'}
          </h2>
        </div>
        {releaseLines.length > 0 ? (
          <div className="space-y-1.5 text-sm text-[#003B24]/85 leading-relaxed">
            {releaseLines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#003B24]/70">
            যখন GitHub Releases-এ নতুন APK আপডেট প্রকাশ করা হবে, তখন এখানে সর্বশেষ ভার্সন নম্বর, পরিবর্তনের তালিকা ও ডাউনলোড বাটন স্বয়ংক্রিয়ভাবে দেখাবে।
          </p>
        )}
      </section>

      {/* Android Security & Installation Steps */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#003B24]/12 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#003B24]">
              How to Install on Android
            </h2>
          </div>
          <ol className="space-y-2.5 text-sm text-[#003B24]/85 list-decimal list-inside leading-relaxed">
            <li>Tap <strong>Download APK</strong> above to save the official APK file directly to your phone.</li>
            <li>Open your notification shade or <strong>Downloads</strong> folder and tap the downloaded <code className="font-mono-num text-xs">.apk</code> file.</li>
            <li>If prompted, allow <strong>Install unknown apps</strong> for your browser, then tap <strong>Install</strong>.</li>
            <li>Open <strong>GENIE BAZAR</strong> — your products, cart, account, and orders sync live with the website.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-[#003B24]/12 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#003B24]">
              Security &amp; Seamless Updates
            </h2>
          </div>
          <ul className="space-y-2.5 text-sm text-[#003B24]/85 leading-relaxed">
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#008A2E] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Downloads stream directly from official GitHub Releases over HTTPS—you never need to leave GENIE BAZAR.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#008A2E] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Every update uses the same package ID (<code className="font-mono-num text-xs">com.geniebazar.app</code>) and signing key so new versions install cleanly over older ones.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#008A2E] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Only real, published APKs appear here. No demo files or fake download links are ever shown.
              </span>
            </li>
          </ul>
        </div>
      </section>
    </main>
  );
}
