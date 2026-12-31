import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export type OAuthProvider = 'google' | 'facebook';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

const globalStore = globalThis as typeof globalThis & {
  __gbOAuthUsedStates?: Map<string, number>;
  __gbOAuthRuntimeSecret?: string;
};

const usedStates = (globalStore.__gbOAuthUsedStates ??= new Map());

export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';

function getOAuthStateSecret(): string {
  const candidates = [
    process.env['SESSION_SECRET'],
    process.env['SUPABASE_SERVICE_ROLE_KEY'],
    process.env['GOOGLE_CLIENT_SECRET'],
    process.env['FACEBOOK_CLIENT_SECRET'],
  ];
  for (const c of candidates) {
    if (c && c.trim().length >= 8) {
      return crypto
        .createHmac('sha256', 'genie-bazar-oauth-state-v1')
        .update(c.trim(), 'utf8')
        .digest('hex');
    }
  }
  if (!globalStore.__gbOAuthRuntimeSecret) {
    globalStore.__gbOAuthRuntimeSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalStore.__gbOAuthRuntimeSecret;
}

function hmacHex(value: string): string {
  return crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(value, 'utf8')
    .digest('hex');
}

export function getOAuthAppUrl(): string {
  const explicit = process.env['APP_URL']?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercelProd = process.env['VERCEL_PROJECT_PRODUCTION_URL']?.trim();
  if (vercelProd) {
    return vercelProd.startsWith('http')
      ? vercelProd.replace(/\/+$/, '')
      : `https://${vercelProd.replace(/\/+$/, '')}`;
  }
  const vercelUrl = process.env['VERCEL_URL']?.trim();
  if (vercelUrl) {
    return vercelUrl.startsWith('http')
      ? vercelUrl.replace(/\/+$/, '')
      : `https://${vercelUrl.replace(/\/+$/, '')}`;
  }
  return 'http://localhost:3000';
}

export function getOAuthRedirectUri(provider: OAuthProvider): string {
  return `${getOAuthAppUrl()}/auth/${provider}/callback`;
}

function isHttpsOAuthRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto.includes('https')) return true;
  if (process.env['VERCEL']) return true;
  return getOAuthAppUrl().startsWith('https://');
}

export function parseCookieValue(
  cookieHeader: string | undefined,
  name: string
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    const rawVal = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return undefined;
}

export function setOAuthStateCookie(
  req: Request,
  res: Response,
  nonce: string,
  provider: OAuthProvider
): void {
  const secure = isHttpsOAuthRequest(req);
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    `Path=/auth/${provider}/callback`,
    'Max-Age=600',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearOAuthStateCookie(
  req: Request,
  res: Response,
  provider: OAuthProvider
): void {
  const secure = isHttpsOAuthRequest(req);
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
    `Path=/auth/${provider}/callback`,
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function createOAuthState(provider: OAuthProvider): {
  state: string;
  nonce: string;
} {
  const expiresAt = Date.now() + STATE_TTL_MS;
  const randomId = crypto.randomBytes(16).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  const sig = hmacHex(`${provider}|${expiresAt}|${randomId}|${nonce}`);
  const state = `${expiresAt}.${randomId}.${sig}`;
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  expectedProvider: OAuthProvider
): boolean {
  if (!incomingState || !cookieNonce) return false;

  const now = Date.now();
  for (const [key, exp] of usedStates.entries()) {
    if (exp <= now) usedStates.delete(key);
  }
  if (usedStates.has(incomingState)) return false;

  const parts = incomingState.split('.');
  if (parts.length !== 3) return false;
  const [expRaw, randomId, sig] = parts;
  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  if (!/^[a-f0-9]{32}$/.test(randomId) || !/^[a-f0-9]{64}$/.test(sig)) return false;

  const expectedSig = hmacHex(`${expectedProvider}|${expRaw}|${randomId}|${cookieNonce}`);
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const actualBuf = Buffer.from(sig, 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return false;
  }

  while (usedStates.size >= MAX_PENDING_STATES) {
    const oldestKey = usedStates.keys().next().value;
    if (!oldestKey) break;
    usedStates.delete(oldestKey);
  }
  usedStates.set(incomingState, expiresAt);
  return true;
}

export function getOAuthProviderStatus(): {
  google: { configured: boolean };
  facebook: { configured: boolean };
} {
  return {
    google: {
      configured: Boolean(
        process.env['GOOGLE_CLIENT_ID']?.trim() &&
          process.env['GOOGLE_CLIENT_SECRET']?.trim()
      ),
    },
    facebook: {
      configured: Boolean(
        process.env['FACEBOOK_CLIENT_ID']?.trim() &&
          process.env['FACEBOOK_CLIENT_SECRET']?.trim()
      ),
    },
  };
}

export function renderOAuthCallbackHtml(
  success: boolean,
  provider: OAuthProvider,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider,
        error: errorMessage || 'Authentication failed',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Sign in successful. This window will close automatically.'
    : 'Sign in could not be completed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>GENIE BAZAR Sign In</title>
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center;color:#003B24;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/?view=account';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
