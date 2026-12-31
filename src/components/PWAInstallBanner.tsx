import { Download, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

const DISMISS_KEY = 'geniebazar_pwa_banner_dismissed_v1';

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function PWAInstallButton({
  className = '',
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, isNative, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || isNative) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#008A2E] text-white font-semibold hover:bg-[#003B24] transition-colors cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>অ্যাপ ইনস্টল করুন</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#008A2E]/35 bg-[#EAF7E8] text-[#003B24] font-semibold hover:bg-[#008A2E] hover:text-white transition-colors cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          } ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>হোম স্ক্রিনে যোগ করুন</span>
        </button>

        {showIOSGuide ? (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-[#003B24]/15 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-base text-[#003B24]">
                  iPhone / iPad-এ ইনস্টল করুন
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg hover:bg-[#EAF7E8] flex items-center justify-center text-[#003B24] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-[#003B24]/85 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Safari-এর নিচে থাকা{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-[#008A2E]">
                    <Share className="w-3.5 h-3.5" aria-hidden="true" /> Share
                  </span>{' '}
                  বাটনে ট্যাপ করুন।
                </li>
                <li>
                  নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
                </li>
                <li>
                  উপরে ডানদিকের <strong>Add</strong> বাটনে ট্যাপ করুন।
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
}

export function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, isNative, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || isNative || dismissed) return null;
  if (!isInstallable && !isIOS) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Install GENIE BAZAR App"
        className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm z-50 rounded-2xl bg-[#003B24] text-white shadow-2xl border border-[#FFD43B]/35 p-3.5 flex items-center gap-3"
      >
        <img
          src="/icons/pwa-192x192.png"
          alt="GENIE BAZAR"
          className="w-11 h-11 rounded-xl bg-white p-0.5 shrink-0 object-contain"
        />
        <div className="flex-1 min-w-0">
          <p className="font-display font-bold text-sm leading-tight truncate">
            GENIE BAZAR অ্যাপ
          </p>
          <p className="text-[11px] text-white/80 leading-snug mt-0.5">
            {isInstallable
              ? 'এক ট্যাপে ফোনে ইনস্টল করুন — দ্রুত ও সহজ শপিং।'
              : 'হোম স্ক্রিনে যোগ করুন অ্যাপের মতো ব্যবহার করতে।'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowIOSGuide(true);
            }
          }}
          className="shrink-0 px-3 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {isInstallable ? 'Install' : 'Add'}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="shrink-0 w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {showIOSGuide ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-[#003B24]/15 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-[#003B24]">
                iPhone / iPad-এ ইনস্টল করুন
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg hover:bg-[#EAF7E8] flex items-center justify-center text-[#003B24] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-sm text-[#003B24]/85 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Safari-এর নিচে থাকা{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-[#008A2E]">
                  <Share className="w-3.5 h-3.5" aria-hidden="true" /> Share
                </span>{' '}
                বাটনে ট্যাপ করুন।
              </li>
              <li>
                নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
              </li>
              <li>
                উপরে ডানদিকের <strong>Add</strong> বাটনে ট্যাপ করুন।
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] cursor-pointer"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
      <span>অফলাইন মোড — ইন্টারনেট সংযোগ পরীক্ষা করুন</span>
    </div>
  );
}
