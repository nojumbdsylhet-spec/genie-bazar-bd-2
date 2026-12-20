import { App as CapApp } from '@capacitor/app';
import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isNativeApp } from '../lib/nativeAndroid.ts';
import type { AppReleaseInfo } from '../types.ts';

interface AppUpdateBannerProps {
  onOpenDownloadPage: () => void;
}

function compareVersions(remote: string, local: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split(/[-+]/)[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);

  const a = clean(remote);
  const b = clean(local);
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

/**
 * In-app Android update notification banner.
 * Only activates inside the installed Capacitor Android application:
 * compares installed version via App.getInfo() against /api/app/release
 * and notifies the user when a newer APK is published on GitHub Releases.
 */
export function AppUpdateBanner({ onOpenDownloadPage }: AppUpdateBannerProps) {
  const [updateInfo, setUpdateInfo] = useState<{
    currentVersion: string;
    latestVersion: string;
  } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isNativeApp()) return;
    let active = true;

    const checkUpdate = async () => {
      try {
        const appInfo = await CapApp.getInfo();
        const res = await fetch('/api/app/release', { cache: 'no-store' });
        if (!res.ok) return;
        const release = (await res.json()) as AppReleaseInfo;
        if (!active || !release.available || !release.version) return;

        if (compareVersions(release.version, appInfo.version || '0.0.0') > 0) {
          setUpdateInfo({
            currentVersion: appInfo.version || '1.0.0',
            latestVersion: release.version,
          });
        }
      } catch {
        // Silently ignore offline/network errors during update check
      }
    };

    const timer = window.setTimeout(() => {
      void checkUpdate();
    }, 2500);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (!updateInfo || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:left-4 sm:max-w-sm z-[115] rounded-xl bg-[#003B24] text-white border border-[#FFD43B] shadow-xl p-3.5 flex items-center justify-between gap-3"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-[#FFD43B]">
          New App Update Available (v{updateInfo.latestVersion})
        </p>
        <p className="text-[11px] text-white/85 leading-snug">
          Current: v{updateInfo.currentVersion}. Update to get the latest improvements.
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            onOpenDownloadPage();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFD43B] text-[#003B24] text-[11px] font-bold hover:bg-[#ffe066] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Update</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss update notification"
          className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
