import { Check, Copy, ExternalLink, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';

interface GameShareBarProps {
  gameId?: string;
  gameName?: string;
  lastScore?: number | null;
  siteName?: string;
}

function buildShareUrl(gameId?: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://genie-bazar-bd.vercel.app';
  const params = new URLSearchParams();
  params.set('view', 'gaming');
  if (gameId) {
    params.set('game', gameId);
  }
  return `${origin}/?${params.toString()}`;
}

export function GameShareBar({
  gameId,
  gameName,
  lastScore,
  siteName = 'GENIE BAZAR',
}: GameShareBarProps) {
  const [statusMsg, setStatusMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const shareUrl = buildShareUrl(gameId);
  const shareTitle = gameName
    ? `${gameName} — ${siteName} Gaming Zone`
    : `${siteName} Gaming Zone — 30 Free HTML5 Games`;

  const shareText = gameName
    ? typeof lastScore === 'number' && lastScore > 0
      ? `I scored ${lastScore} playing ${gameName} on ${siteName}! Play now:`
      : `Play ${gameName} for free on ${siteName} Gaming Zone:`
    : `Play 30 fun HTML5 games for free on ${siteName} Gaming Zone:`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}&quote=${encodeURIComponent(shareText)}`;

  const showTempStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === msg ? '' : prev));
    }, 3000);
  };

  const copyLinkToClipboard = async (customSuccessMsg?: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl).catch(() => {
          const input = document.createElement('textarea');
          input.value = shareUrl;
          input.setAttribute('readonly', '');
          input.style.position = 'fixed';
          input.style.top = '0';
          input.style.left = '0';
          input.style.width = '1px';
          input.style.height = '1px';
          input.style.opacity = '0';
          input.style.pointerEvents = 'none';
          document.body.appendChild(input);
          input.focus({ preventScroll: true });
          input.select();
          document.execCommand('copy');
          document.body.removeChild(input);
        });
      } else {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.top = '0';
        input.style.left = '0';
        input.style.width = '1px';
        input.style.height = '1px';
        input.style.opacity = '0';
        input.style.pointerEvents = 'none';
        document.body.appendChild(input);
        input.focus({ preventScroll: true });
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      showTempStatus(customSuccessMsg || 'Website link copied! Share it anywhere.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      showTempStatus('Copy the link from the box below to share.');
    }
  };

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async (channelHint?: string) => {
    if (supportsNativeShare) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        // User cancelled share sheet; do not treat AbortError as failure
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await copyLinkToClipboard(
      channelHint
        ? `Link copied! Paste it directly in ${channelHint}.`
        : 'Website link copied! Paste it in Messenger, WhatsApp, or any app.'
    );
  };

  return (
    <div className="rounded-xl bg-[#EAF7E8]/70 border border-[#008A2E]/20 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-bold text-sm sm:text-base text-[#003B24] flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#008A2E] shrink-0" aria-hidden="true" />
            <span>
              {gameName
                ? `Enjoyed ${gameName}? Share with Friends`
                : 'Share GENIE BAZAR Gaming Zone with Friends'}
            </span>
          </h3>
          <p className="text-xs text-[#003B24]/70 mt-0.5">
            Share via WhatsApp, Facebook, Messenger, or copy the link—friends open this game directly on our website.
          </p>
        </div>
        {statusMsg ? (
          <span
            role="status"
            className="text-xs font-semibold text-[#008A2E] bg-white border border-[#008A2E]/25 px-3 py-1 rounded-lg self-start sm:self-auto"
          >
            {statusMsg}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
        {supportsNativeShare ? (
          <button
            type="button"
            onClick={() => handleNativeShare()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-[#ffe066] transition-colors cursor-pointer touch-manipulation"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Share App</span>
          </button>
        ) : null}

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] transition-colors touch-manipulation"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>WhatsApp</span>
          <ExternalLink className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
        </a>

        <a
          href={facebookHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#003B24] text-white text-xs font-semibold hover:bg-[#008A2E] transition-colors touch-manipulation"
        >
          <span>Facebook</span>
          <ExternalLink className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
        </a>

        <button
          type="button"
          onClick={() => handleNativeShare('Messenger')}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors cursor-pointer touch-manipulation"
        >
          <MessageCircle className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          <span>Messenger</span>
        </button>

        <button
          type="button"
          onClick={() => copyLinkToClipboard()}
          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] transition-colors cursor-pointer touch-manipulation"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#008A2E] shrink-0" aria-hidden="true" />
          )}
          <span>{copied ? 'Link Copied' : 'Copy Website Link'}</span>
        </button>
      </div>

      <div className="flex items-center gap-2 bg-white/85 border border-[#003B24]/12 rounded-lg px-3 py-2">
        <span className="text-[11px] font-medium text-[#003B24]/60 shrink-0">Link:</span>
        <input
          type="text"
          readOnly
          value={shareUrl}
          onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
          aria-label="Shareable website game link"
          className="w-full bg-transparent text-xs font-mono-num text-[#003B24] focus:outline-none truncate"
        />
      </div>
    </div>
  );
}
