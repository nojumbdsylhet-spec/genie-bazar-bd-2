import { Check, Copy, Mail, MessageCircle, Send, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatPrice } from '../lib/format.ts';
import type { Product } from '../types.ts';

interface ProductShareBarProps {
  product: Product;
  currencySymbol: string;
  siteName?: string;
  compact?: boolean;
}

export function buildProductShareUrl(productId: number): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://genie-bazar-bd.vercel.app';
  return `${origin}/?product=${productId}`;
}

function copyTextFallback(text: string): Promise<void> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
  }
  return legacyCopy(text);
}

function legacyCopy(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const input = document.createElement('textarea');
      input.value = text;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.top = '0';
      input.style.left = '0';
      input.style.width = '1px';
      input.style.height = '1px';
      input.style.padding = '0';
      input.style.border = '0';
      input.style.opacity = '0';
      input.style.pointerEvents = 'none';
      document.body.appendChild(input);
      input.focus({ preventScroll: true });
      input.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(input);
      if (ok) resolve();
      else reject(new Error('Copy failed'));
    } catch (err) {
      reject(err);
    }
  });
}

export function ProductShareBar({
  product,
  currencySymbol,
  siteName = 'GENIE BAZAR',
  compact = false,
}: ProductShareBarProps) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState('');

  const shareUrl = buildProductShareUrl(product.id);
  const priceText = formatPrice(product.price, currencySymbol);
  const shareMessage = `${product.name} (${priceText}) — ${siteName}-এ দেখুন:`;
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedFullText = encodeURIComponent(`${shareMessage} ${shareUrl}`);
  const encodedText = encodeURIComponent(shareMessage);

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? '' : prev));
    }, 2600);
  };

  const handleCopy = async () => {
    try {
      await copyTextFallback(shareUrl);
      setCopied(true);
      notify('লিঙ্ক কপি হয়েছে! এখন যেকোনো জায়গায় পেস্ট করুন।');
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      notify('লিঙ্ক কপি করা যায়নি, ম্যানুয়ালি কপি করুন।');
    }
  };

  const handleNativeShare = async (channelName?: string) => {
    if (supportsNativeShare) {
      try {
        await navigator.share({
          title: `${product.name} — ${siteName}`,
          text: shareMessage,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await copyTextFallback(shareUrl);
      setCopied(true);
      notify(
        channelName
          ? `লিঙ্ক কপি হয়েছে! ${channelName}-এ শেয়ার করতে পেস্ট করুন।`
          : 'লিঙ্ক কপি হয়েছে!'
      );
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      notify('শেয়ার লিঙ্ক কপি করা যায়নি।');
    }
  };

  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`;
  const whatsappHref = `https://wa.me/?text=${encodedFullText}`;
  const telegramHref = `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`;
  const xHref = `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`;
  const emailHref = `mailto:?subject=${encodeURIComponent(
    `${product.name} — ${siteName}`
  )}&body=${encodedFullText}`;

  return (
    <div
      className={
        compact
          ? 'space-y-2.5'
          : 'rounded-xl bg-[#EAF7E8]/60 border border-[#008A2E]/20 p-4 space-y-3'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs sm:text-sm font-semibold text-[#003B24] flex items-center gap-1.5">
          <Share2 className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          <span>শেয়ার করুন আপনার বন্ধুর কাছে</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {supportsNativeShare ? (
          <button
            type="button"
            onClick={() => handleNativeShare()}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-semibold hover:bg-[#ffe066] transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Share</span>
          </button>
        ) : null}

        <a
          href={facebookHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#1464D0] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Share on Facebook"
        >
          <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
          </svg>
          <span>Facebook</span>
        </a>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#25D366] text-white text-xs font-semibold hover:bg-[#1DA851] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Share on WhatsApp"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>

        <button
          type="button"
          onClick={() => handleNativeShare('Messenger')}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#0084FF] text-white text-xs font-semibold hover:bg-[#006EDB] transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Share on Messenger"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Messenger</span>
        </button>

        <a
          href={telegramHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#229ED9] text-white text-xs font-semibold hover:bg-[#198BC2] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Share on Telegram"
        >
          <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Telegram</span>
        </a>

        <a
          href={xHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#111827] text-white text-xs font-semibold hover:bg-black transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Share on X"
        >
          <span className="font-bold leading-none">𝕏</span>
          <span>X</span>
        </a>

        <a
          href={emailHref}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Share via Email"
        >
          <Mail className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          <span>Email</span>
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
          aria-label="Copy product link"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          )}
          <span>{copied ? 'কপি হয়েছে' : 'Copy Link'}</span>
        </button>
      </div>

      {feedback ? (
        <p
          role="status"
          className="text-xs font-medium text-[#008A2E] bg-[#EAF7E8] border border-[#008A2E]/20 rounded-lg px-3 py-1.5"
        >
          {feedback}
        </p>
      ) : null}
    </div>
  );
}

interface QuickShareButtonProps {
  product: Product;
  currencySymbol: string;
  siteName?: string;
}

export function ProductQuickShareTrigger({
  product,
  currencySymbol,
  siteName = 'GENIE BAZAR',
}: QuickShareButtonProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const modal = open
    ? createPortal(
        <div
          className="fixed inset-0 z-[120] bg-[#003B24]/55 flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Share ${product.name}`}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[#003B24]/15 shadow-2xl p-5 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#008A2E]">
                  {siteName} প্রোডাক্ট শেয়ার
                </p>
                <h3 className="font-display font-bold text-base text-[#003B24] line-clamp-2 mt-0.5">
                  {product.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#003B24]/15 text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer shrink-0"
                aria-label="Close share dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ProductShareBar
              product={product}
              currencySymbol={currencySymbol}
              siteName={siteName}
              compact
            />

            <div className="flex items-center gap-2 bg-[#EAF7E8]/55 border border-[#003B24]/10 rounded-lg px-3 py-2">
              <input
                type="text"
                readOnly
                value={buildProductShareUrl(product.id)}
                onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
                aria-label="Product share link"
                className="w-full bg-transparent text-xs font-mono-num text-[#003B24] focus:outline-none truncate"
              />
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#003B24]/15 bg-white text-[#003B24] hover:border-[#008A2E] hover:bg-[#EAF7E8] hover:text-[#008A2E] transition-colors cursor-pointer shrink-0 touch-manipulation"
        aria-label={`শেয়ার করুন: ${product.name}`}
        title="শেয়ার করুন আপনার বন্ধুর কাছে"
      >
        <Share2 className="w-4 h-4" aria-hidden="true" />
      </button>
      {modal}
    </>
  );
}
