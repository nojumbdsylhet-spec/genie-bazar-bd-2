import type { HydratedWishlistItem, Product } from '../types.ts';

const GUEST_WISHLIST_KEY = 'geniebazar_guest_wishlist_v1';

export interface GuestWishlistEntry {
  product_id: number;
  saved_price: number;
  last_known_stock: number;
  created_at: string;
}

export function readGuestWishlist(): GuestWishlistEntry[] {
  try {
    const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is GuestWishlistEntry =>
        i && Number.isInteger(Number(i.product_id)) && Number(i.product_id) > 0
    );
  } catch {
    return [];
  }
}

export function writeGuestWishlist(items: GuestWishlistEntry[]): void {
  try {
    window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
}

export function clearGuestWishlist(): void {
  try {
    window.localStorage.removeItem(GUEST_WISHLIST_KEY);
  } catch {
    // ignore
  }
}

export function toggleGuestWishlistItem(product: Product): {
  saved: boolean;
  items: GuestWishlistEntry[];
} {
  const current = readGuestWishlist();
  const idx = current.findIndex((i) => i.product_id === product.id);
  let saved = false;
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.unshift({
      product_id: product.id,
      saved_price: Number(product.price || 0),
      last_known_stock: Number(product.stock || 0),
      created_at: new Date().toISOString(),
    });
    saved = true;
  }
  writeGuestWishlist(current);
  return { saved, items: current };
}

export function hydrateGuestWishlist(
  entries: GuestWishlistEntry[],
  products: Product[]
): HydratedWishlistItem[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  return entries.map((rec) => {
    const product = productMap.get(rec.product_id) || null;
    const savedPrice = Number(rec.saved_price || 0);
    const currentPrice = product ? Number(product.price || 0) : savedPrice;
    const priceDropped = Boolean(product && savedPrice > 0 && currentPrice < savedPrice);
    const priceDropAmount = priceDropped ? Number((savedPrice - currentPrice).toFixed(2)) : 0;
    const becameUnavailable = Boolean(
      !product ||
        !product.is_active ||
        (rec.last_known_stock > 0 && product.stock <= 0 && product.product_type !== 'external')
    );
    const backInStock = Boolean(
      product && product.is_active && rec.last_known_stock <= 0 && product.stock > 0
    );
    let alertMessage = '';
    if (!product || !product.is_active) alertMessage = 'This product is currently unavailable.';
    else if (becameUnavailable) alertMessage = 'Out of stock since you saved it.';
    else if (priceDropped) alertMessage = `Price dropped by ${priceDropAmount.toFixed(2)}!`;
    else if (backInStock) alertMessage = 'Back in stock now!';

    return {
      ...rec,
      product,
      price_dropped: priceDropped,
      price_drop_amount: priceDropAmount,
      became_unavailable: becameUnavailable,
      back_in_stock: backInStock,
      alert_message: alertMessage,
    };
  });
}
