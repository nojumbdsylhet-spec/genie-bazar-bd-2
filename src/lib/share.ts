export const PUBLIC_SITE_ORIGIN = 'https://genie-bazar-bd.vercel.app';

export interface ShareTarget {
  view?:
    | 'home'
    | 'product'
    | 'track'
    | 'account'
    | 'gaming'
    | 'prayer'
    | 'quiz'
    | 'weather'
    | 'puzzle'
    | 'news'
    | 'download'
    | 'reels'
    | 'wishlist';
  productId?: number | null;
  categoryId?: number | null;
  gameId?: string | null;
  articleId?: string | null;
  section?: string | null;
}

export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/**
 * Returns the public HTTPS origin for shared links so anyone clicking a link
 * shared from the website, preview, or Android APK always lands on the live
 * GENIE BAZAR website.
 */
export function getShareOrigin(): string {
  if (typeof window === 'undefined' || !window.location.origin) {
    return PUBLIC_SITE_ORIGIN;
  }
  const { hostname, protocol, origin } = window.location;
  if (
    !protocol.startsWith('http') ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0'
  ) {
    return PUBLIC_SITE_ORIGIN;
  }
  return origin;
}

export function buildShareUrl(target: ShareTarget = {}): string {
  const origin = getShareOrigin();
  const params = new URLSearchParams();

  const hash = target.section ? `#${target.section.replace(/^#/, '')}` : '';
  if (target.productId && Number.isInteger(target.productId) && target.productId > 0) {
    return `${origin}/p/${target.productId}${hash}`;
  }
  if (target.view === 'news' && target.articleId && /^[a-zA-Z0-9_-]{3,100}$/.test(target.articleId)) {
    return `${origin}/news/${encodeURIComponent(target.articleId)}${hash}`;
  }

  if (target.view && target.view !== 'home' && target.view !== 'product') {
    params.set('view', target.view);
  }
  if (target.categoryId && Number.isInteger(target.categoryId) && target.categoryId > 0) {
    params.set('category', String(target.categoryId));
  }
  if (target.gameId) {
    params.set('game', target.gameId);
  }
  if (target.articleId) {
    params.set('article', target.articleId);
  }

  const query = params.toString();
  return `${origin}/${query ? `?${query}` : ''}${hash}`;
}

export function copyShareText(text: string): Promise<void> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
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
      input.className = 'fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none';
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

export function canUseNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function triggerNativeShare(payload: SharePayload): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canUseNativeShare()) return 'unsupported';
  try {
    await navigator.share({
      title: payload.title,
      text: payload.text,
      url: payload.url,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}

export function buildChannelUrls(payload: SharePayload) {
  const encodedUrl = encodeURIComponent(payload.url);
  const encodedText = encodeURIComponent(payload.text);
  const encodedFull = encodeURIComponent(`${payload.text}\n${payload.url}`);
  const encodedSubject = encodeURIComponent(payload.title);

  return {
    facebookHref: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
    whatsappHref: `https://wa.me/?text=${encodedFull}`,
    telegramHref: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
    xHref: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`,
    emailHref: `mailto:?subject=${encodedSubject}&body=${encodedFull}`,
  };
}
