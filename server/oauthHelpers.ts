import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export type OAuthProvider = 'google' | 'facebook';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

interface PendingOAuthState {
  nonceHash: string;
  provider: OAuthProvider;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __gbOAuthPendingStates?: Map<string, PendingOAuthState>;
};

const pendingStates = (globalStore.__gbOAuthPendingStates ??= new Map());

export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';

export function getOAuthAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getOAuthRedirectUri(provider: OAuthProvider): string {
  return `${getOAuthAppUrl()}/auth/${provider}/callback`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function isHttpsOAuthRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto.includes('https')) return true;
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
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    provider,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  expectedProvider: OAuthProvider
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;
  if (entry.provider !== expectedProvider) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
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
