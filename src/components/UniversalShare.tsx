import { Check, Copy, Mail, MessageCircle, Send, Share2, X } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  buildChannelUrls,
  canUseNativeShare,
  copyShareText,
  triggerNativeShare,
} from '../lib/share.ts';

interface ShareBarProps {
  url: string;
  title: string;
  text: string;
  heading?: string;
  subtitle?: string;
  theme?: 'light' | 'dark';
  compact?: boolean;
  showLinkBox?: boolean;
}

export function ShareBar({
  url,
  title,
  text,
  heading = 'শেয়ার করুন আপনার বন্ধুর কাছে',
  subtitle = 'লিংকে ক্লিক করে সবাই সরাসরি GENIE BAZAR ওয়েবসাইটে চলে আসবে।',
  theme = 'light',
  compact = false,
  showLinkBox = true,
}: ShareBarProps) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState('');

  const payload = { title, text, url };
  const channels = buildChannelUrls(payload);
  const supportsNative = canUseNativeShare();
  const isDark = theme === 'dark';

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? '' : prev));
    }, 2600);
  };

  const handleCopy = async () => {
    try {
      await copyShareText(url);
      setCopied(true);
      notify('লিঙ্ক কপি হয়েছে! শেয়ার লিঙ্কে ক্লিক করে সবাই সরাসরি ওয়েবসাইটে চলে আসবে।');
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      notify('লিঙ্ক কপি করা যায়নি, নিচের বক্স থেকে কপি করুন।');
    }
  };

  const handleNative = async (channelName?: string) => {
    const result = await triggerNativeShare(payload);
    if (result === 'shared' || result === 'cancelled') return;

    try {
      await copyShareText(url);
      setCopied(true);
      notify(
        channelName
          ? `লিঙ্ক কপি হয়েছে! ${channelName}-এ শেয়ার করতে পেস্ট করুন।`
          : 'লিঙ্ক কপি হয়েছে! যেকোনো অ্যাপে পেস্ট করে শেয়ার করুন।'
      );
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      notify('লিঙ্ক কপি করা যায়নি, নিচের বক্স থেকে কপি করুন।');
    }
  };

  const containerClass = compact
    ? 'space-y-3'
    : isDark
    ? 'rounded-2xl bg-white/10 border border-white/20 p-4 sm:p-5 space-y-3'
    : 'rounded-2xl bg-[#EAF7E8]/60 border border-[#008A2E]/20 p-4 sm:p-5 space-y-3';

  return (
    <div className={containerClass}>
      {heading ? (
        <div className="space-y-0.5">
          <p
            className={`text-sm font-display font-bold flex items-center gap-1.5 ${
              isDark ? 'text-white' : 'text-[#003B24]'
            }`}
          >
            <Share2
              className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#FFD43B]' : 'text-[#008A2E]'}`}
              aria-hidden="true"
            />
            <span>{heading}</span>
          </p>
          {subtitle ? (
            <p className={`text-xs leading-relaxed ${isDark ? 'text-white/80' : 'text-[#003B24]/70'}`}>
              {subtitle}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {supportsNative ? (
          <button
            type="button"
            onClick={() => void handleNative()}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-[#ffe066] transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Share</span>
          </button>
        ) : null}

        <a
          href={channels.facebookHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#1464D0] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Share ${title} on Facebook`}
        >
          <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
          </svg>
          <span>Facebook</span>
        </a>

        <a
          href={channels.whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#25D366] text-white text-xs font-semibold hover:bg-[#1DA851] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Share ${title} on WhatsApp`}
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>

        <button
          type="button"
          onClick={() => void handleNative('Messenger')}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#0084FF] text-white text-xs font-semibold hover:bg-[#006EDB] transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Share ${title} on Messenger`}
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Messenger</span>
        </button>

        <a
          href={channels.telegramHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#229ED9] text-white text-xs font-semibold hover:bg-[#198BC2] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Share ${title} on Telegram`}
        >
          <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Telegram</span>
        </a>

        <a
          href={channels.xHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#111827] text-white text-xs font-semibold hover:bg-black transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Share ${title} on X`}
        >
          <span className="font-bold leading-none">𝕏</span>
          <span>X</span>
        </a>

        <a
          href={channels.emailHref}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Share ${title} via Email`}
        >
          <Mail className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          <span>Email</span>
        </a>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors cursor-pointer touch-manipulation whitespace-nowrap shrink-0"
          aria-label={`Copy share link for ${title}`}
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          )}
          <span>{copied ? 'কপি হয়েছে' : 'Copy Link'}</span>
        </button>
      </div>

      {showLinkBox ? (
        <div
          className={`flex items-center gap-2 rounded-lg px-3 py-2 border ${
            isDark
              ? 'bg-black/25 border-white/20 text-white'
              : 'bg-white border-[#003B24]/15 text-[#003B24]'
          }`}
        >
          <input
            type="text"
            readOnly
            value={url}
            onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
            aria-label={`Shareable link for ${title}`}
            className={`w-full bg-transparent text-xs font-mono-num focus:outline-none truncate ${
              isDark ? 'text-white/95' : 'text-[#003B24]'
            }`}
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
              isDark
                ? 'bg-[#FFD43B] text-[#003B24] hover:bg-white'
                : 'bg-[#008A2E] text-white hover:bg-[#003B24]'
            }`}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={`text-xs font-medium rounded-lg px-3 py-1.5 border ${
            isDark
              ? 'text-[#A7F3D0] bg-black/30 border-[#6EE7B7]/35'
              : 'text-[#008A2E] bg-[#EAF7E8] border-[#008A2E]/25'
          }`}
        >
          {feedback}
        </p>
      ) : null}
    </div>
  );
}

interface ShareModalTriggerProps {
  url: string;
  title: string;
  text: string;
  label?: string;
  modalTag?: string;
  variant?: 'outline' | 'solid-green' | 'yellow' | 'glass' | 'ghost' | 'dark-outline';
  size?: 'xs' | 'sm' | 'md' | 'icon';
  className?: string;
  ariaLabel?: string;
}

const VARIANT_CLASSES: Record<NonNullable<ShareModalTriggerProps['variant']>, string> = {
  outline:
    'border border-[#003B24]/15 bg-white text-[#003B24] hover:border-[#008A2E] hover:bg-[#EAF7E8] hover:text-[#008A2E]',
  'solid-green':
    'border border-[#008A2E] bg-[#008A2E] text-white hover:bg-[#003B24]',
  yellow:
    'border border-[#FFD43B] bg-[#FFD43B] text-[#003B24] hover:bg-[#ffe066]',
  glass:
    'border border-white/30 bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm',
  ghost:
    'border border-transparent bg-transparent text-[#003B24] hover:bg-[#EAF7E8] hover:text-[#008A2E]',
  'dark-outline':
    'border border-white/25 bg-white/10 text-white hover:bg-[#FFD43B] hover:text-[#003B24] hover:border-[#FFD43B]',
};

const SIZE_CLASSES: Record<NonNullable<ShareModalTriggerProps['size']>, string> = {
  icon: 'w-9 h-9 rounded-lg',
  xs: 'h-8 px-2.5 rounded-lg text-[11px] font-semibold gap-1',
  sm: 'h-9 px-3 rounded-lg text-xs font-semibold gap-1.5',
  md: 'h-12 px-5 rounded-xl text-sm sm:text-base font-bold gap-2',
};

export function ShareModalTrigger({
  url,
  title,
  text,
  label = 'Share',
  modalTag = 'GENIE BAZAR শেয়ার',
  variant = 'outline',
  size = 'sm',
  className = '',
  ariaLabel,
}: ShareModalTriggerProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleOpen = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(true);
  };

  const modal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[130] bg-[#003B24]/60 flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label={`Share ${title}`}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl border border-[#003B24]/15 shadow-2xl p-5 space-y-4 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#008A2E]">{modalTag}</p>
                  <h3 className="font-display font-bold text-base text-[#003B24] line-clamp-2 mt-0.5">
                    {title}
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

              <ShareBar
                url={url}
                title={title}
                text={text}
                heading=""
                subtitle="যেকোনো মাধ্যমে শেয়ার করুন—লিংকে ক্লিক করে মানুষ সরাসরি GENIE BAZAR ওয়েবসাইটে চলে আসবে।"
                compact
                showLinkBox
              />
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 touch-manipulation whitespace-nowrap ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        aria-label={ariaLabel || `Share ${title}`}
        title={`শেয়ার করুন: ${title}`}
      >
        <Share2 className={size === 'md' ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} aria-hidden="true" />
        {size === 'icon' ? null : <span>{label}</span>}
      </button>
      {modal}
    </>
  );
}
