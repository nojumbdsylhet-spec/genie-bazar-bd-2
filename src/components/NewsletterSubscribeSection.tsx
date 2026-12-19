import { BellRing, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface NewsletterSubscribeSectionProps {
  siteName?: string;
}

export function NewsletterSubscribeSection({
  siteName = 'GENIE BAZAR',
}: NewsletterSubscribeSectionProps) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setErrorMsg('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা দিন।');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'সাবস্ক্রাইব করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      setSuccessMsg(
        data.message ||
          `ধন্যবাদ! আপনি সফলভাবে সাবস্ক্রাইব করেছেন। ${siteName}-এর সব আপডেট পেয়ে যাবেন।`
      );
      setEmail('');
    } catch {
      setErrorMsg('নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      id="newsletter-subscribe"
      aria-label="Newsletter Subscribe"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-16"
    >
      <div className="rounded-2xl bg-gradient-to-r from-[#003B24] via-[#005828] to-[#008A2E] text-white p-6 sm:p-8 lg:p-10 border border-[#008A2E]/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFD43B]">
              <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{siteName} আপডেট</span>
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-balance">
              তোমার ইমেইলটা দিয়ে দাও, {siteName}-এর সব আপডেট পেয়ে যাবে!
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              নতুন প্রোডাক্ট, ডিসকাউন্ট অফার এবং এক্সক্লুসিভ ডিল সরাসরি আপনার ইনবক্সে পেতে এখনই সাবস্ক্রাইব করুন।
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="w-full lg:max-w-md space-y-2.5 shrink-0"
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Mail
                  className="w-4 h-4 text-[#003B24]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="তোমার ইমেইল ঠিকানা লিখুন..."
                  aria-label="Email address for updates"
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-white text-[#003B24] placeholder:text-[#003B24]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD43B]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="h-12 px-6 rounded-xl bg-[#FFD43B] text-[#003B24] font-bold text-sm hover:bg-[#ffe066] disabled:opacity-70 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <BellRing className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{busy ? 'অপেক্ষা করুন...' : 'Subscribe'}</span>
              </button>
            </div>

            {successMsg ? (
              <p
                role="status"
                className="flex items-center gap-1.5 text-xs font-medium text-[#EAF7E8]"
              >
                <CheckCircle2 className="w-4 h-4 text-[#FFD43B] shrink-0" aria-hidden="true" />
                <span>{successMsg}</span>
              </p>
            ) : null}

            {errorMsg ? (
              <p role="alert" className="text-xs font-medium text-[#FFE5E5]">
                {errorMsg}
              </p>
            ) : null}
          </form>
        </div>
      </div>
    </section>
  );
}
