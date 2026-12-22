import { getSessionId, getVisitorId } from './analytics.ts';

const REFERRAL_STORAGE_KEY = 'geniebazar_ref_code_v1';

export type ClientGrowthEvent =
  | 'product_view'
  | 'cart_add'
  | 'wishlist_add'
  | 'reel_view'
  | 'reel_like'
  | 'share_click';

export function trackGrowthEvent(
  eventType: ClientGrowthEvent,
  options: { productId?: number | null; categoryName?: string } = {}
): void {
  try {
    void fetch('/api/growth/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: eventType,
        product_id: options.productId ?? null,
        category_name: options.categoryName || '',
        visitor_id: getVisitorId(),
        session_id: getSessionId(),
      }),
    }).catch(() => {});
  } catch {
    // non-fatal telemetry
  }
}

export function captureReferralCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim().toUpperCase();
    if (ref && /^GB[A-Z0-9]{4,12}$/.test(ref)) {
      window.localStorage.setItem(REFERRAL_STORAGE_KEY, ref);
      return ref;
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredReferralCode(): string {
  try {
    const val = (window.localStorage.getItem(REFERRAL_STORAGE_KEY) || '').trim().toUpperCase();
    return /^GB[A-Z0-9]{4,12}$/.test(val) ? val : '';
  } catch {
    return '';
  }
}

export function clearStoredReferralCode(): void {
  try {
    window.localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // ignore
  }
}
