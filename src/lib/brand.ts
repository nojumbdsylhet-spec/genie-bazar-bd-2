export const DEFAULT_BRAND_LOGO = '/brand/genie-bazar-logo.png';
export const DEFAULT_BRAND_ICON = '/icons/pwa-192x192.png';

/**
 * Previously saved corrupted /api/media/ logo asset that served an HTML
 * cookie-check page with Content-Type: image/png and broke <img> rendering.
 */
const LEGACY_BROKEN_LOGO_PATHS = new Set<string>([
  '/api/media/5cf07749-9a4c-4b32-9401-a751e513434e.png',
]);

export function resolveBrandLogoUrl(rawLogo?: string | null): string {
  const trimmed = typeof rawLogo === 'string' ? rawLogo.trim() : '';
  if (!trimmed || LEGACY_BROKEN_LOGO_PATHS.has(trimmed)) {
    return DEFAULT_BRAND_LOGO;
  }
  return trimmed;
}

export function isLegacyBrokenLogoUrl(rawLogo?: string | null): boolean {
  const trimmed = typeof rawLogo === 'string' ? rawLogo.trim() : '';
  return Boolean(trimmed && LEGACY_BROKEN_LOGO_PATHS.has(trimmed));
}

export function navigateHomeWithReload(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/' && !window.location.search && !window.location.hash) {
    window.location.reload();
  } else {
    window.location.assign('/');
  }
}

