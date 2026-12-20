import { RefreshCw, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { subscribeConnectivity } from '../lib/nativeAndroid.ts';

export function OfflineBanner() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    return subscribeConnectivity(setOnline);
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:right-4 sm:max-w-sm z-[120] rounded-xl bg-[#003B24] text-white border border-[#FFD43B]/60 shadow-xl px-4 py-3 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <WifiOff className="w-4 h-4 text-[#FFD43B] shrink-0" aria-hidden="true" />
        <p className="text-xs font-medium leading-snug">
          No internet connection. Please reconnect to place orders or load updates.
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFD43B] text-[#003B24] text-[11px] font-bold shrink-0 cursor-pointer hover:bg-[#ffe066]"
      >
        <RefreshCw className="w-3 h-3" aria-hidden="true" />
        <span>Retry</span>
      </button>
    </div>
  );
}
