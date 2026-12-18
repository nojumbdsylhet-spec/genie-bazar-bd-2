import { AlertTriangle, ArrowLeft, BellOff, CheckCircle2, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PublicSettings } from '../types.ts';

interface UnsubscribeViewProps {
  token: string;
  settings: PublicSettings;
  onBackToStore: () => void;
  onOpenAccount: () => void;
  onUnsubscribed?: () => void;
}

export function UnsubscribeView({
  token,
  settings,
  onBackToStore,
  onOpenAccount,
  onUnsubscribed,
}: UnsubscribeViewProps) {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token.trim()) {
      setError('Invalid or missing unsubscribe link.');
      setLoading(false);
      return;
    }

    let active = true;
    fetch('/api/newsletter/unsubscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not process unsubscribe request.');
        return data;
      })
      .then((data) => {
        if (!active) return;
        setEmail(String(data.email || ''));
        setMessage(
          String(
            data.message ||
              'You have been unsubscribed from marketing emails. Your customer account remains active.'
          )
        );
        onUnsubscribed?.();
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to unsubscribe right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, onUnsubscribed]);

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-12 bg-[#EAF7E8]/35">
      <div className="w-full max-w-md bg-white border border-[#003B24]/15 rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-5">
        {loading ? (
          <div className="py-8 space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#008A2E] mx-auto" />
            <p className="text-sm font-semibold text-[#003B24]">
              Updating your newsletter preferences...
            </p>
          </div>
        ) : error ? (
          <>
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-red-600" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Unsubscribe Link Invalid
            </h1>
            <p className="text-xs text-red-700 leading-relaxed">{error}</p>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-full bg-[#EAF7E8] flex items-center justify-center mx-auto">
              <BellOff className="w-6 h-6 text-[#008A2E]" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Unsubscribed Successfully
            </h1>
            {email ? (
              <p className="text-xs font-mono-num text-[#003B24]/75 bg-[#EAF7E8]/60 py-1.5 px-3 rounded-lg inline-block">
                {email}
              </p>
            ) : null}
            <p className="text-xs sm:text-sm text-[#003B24]/80 leading-relaxed">
              {message}
            </p>
            <div className="p-3 rounded-xl bg-[#EAF7E8]/55 border border-[#008A2E]/20 text-xs text-[#003B24] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#008A2E] shrink-0" aria-hidden="true" />
              <span>Your login &amp; order history continue working normally.</span>
            </div>
          </>
        )}

        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to {settings.site_name}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            className="px-4 py-2.5 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            Manage My Account
          </button>
        </div>
      </div>
    </main>
  );
}
