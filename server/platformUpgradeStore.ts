import crypto from 'crypto';
import type {
  AdminGrowthCenterPayload,
  AdminLoyaltyOverviewPayload,
  AdminWishlistAnalyticsItem,
  CustomerReferralSummary,
  EligibleReviewOrder,
  GrowthTopProductStat,
  HydratedWishlistItem,
  LoyaltyAccountSummary,
  LoyaltyConfig,
  LoyaltyTransaction,
  LoyaltyTxType,
  OrderRecord,
  Product,
  ProductReview,
  ProductReviewSummary,
  ReelSourceType,
  ReferralConfig,
  ReferralRecord,
  RegisteredCustomer,
  ReviewStatus,
  ShoppingReel,
  WishlistItemRecord,
} from '../src/types.ts';
import * as customerStore from './customerStore.ts';
import * as dataStore from './dataStore.ts';
import * as localDb from './db.ts';
import { getAdminSearchAnalytics } from './searchAnalyticsStore.ts';
import { getSupabaseAdmin } from './supabaseClient.ts';

const STORE_KEYS = {
  wishlists: '_gb_up_wishlist_v1',
  loyalty: '_gb_up_loyalty_v1',
  reels: '_gb_up_reels_v1',
  reviews: '_gb_up_reviews_v1',
  referrals: '_gb_up_referrals_v1',
  growth: '_gb_up_growth_v1',
} as const;

const MAX_GROWTH_EVENTS = 4000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  enabled: true,
  earn_per_amount: 100,
  earn_points: 1,
  point_value_amount: 1,
  min_redeem_points: 50,
  max_redeem_percent: 30,
  expiry_days: 365,
};

export const DEFAULT_REFERRAL_CONFIG: ReferralConfig = {
  enabled: true,
  referrer_reward_points: 50,
  referred_reward_points: 25,
  min_order_amount: 500,
  max_referrals_per_customer: 50,
};

// ================= URL & MEDIA SAFETY HELPERS =================

export function extractYouTubeId(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : '';
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live');
      if (markerIdx >= 0 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeSafeMediaUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/media/') && !trimmed.includes('..') && !trimmed.includes('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function isValidVideoBuffer(buf: Buffer): boolean {
  if (!buf || buf.length < 12) return false;
  // MP4 / MOV: bytes 4..7 === 'ftyp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return true;
  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
  // OGG: 'OggS'
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return true;
  return false;
}

function maskNameForDisplay(fullName: string): string {
  const clean = String(fullName || '').trim();
  if (!clean) return 'Customer';
  const parts = clean.split(/\s+/);
  return parts
    .map((p, idx) => {
      if (idx === 0) return p;
      return `${p.charAt(0).toUpperCase()}.`;
    })
    .join(' ');
}

function clampText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

// ================= ADDITIVE JSON STORAGE ADAPTER =================

async function readStoreJson<T>(key: string, fallback: T): Promise<T> {
  try {
    if (await dataStore.canUseSupabase()) {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from('store_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (!error && data?.value) {
        return JSON.parse(String(data.value)) as T;
      }
      return fallback;
    }

    const row = localDb
      .getDb()
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    if (row?.value) {
      return JSON.parse(row.value) as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function writeStoreJson<T>(key: string, value: T): Promise<void> {
  const serialized = JSON.stringify(value);
  if (await dataStore.canUseSupabase()) {
    const admin = getSupabaseAdmin();
    const { error } = await admin.from('store_settings').upsert(
      {
        key,
        value: serialized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) {
      throw new Error(error.message || `Unable to persist ${key}.`);
    }
    return;
  }

  localDb
    .getDb()
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .run(key, serialized);
  await localDb.persistDbAfterWrite();
}

// ================= 1. WISHLIST SYSTEM =================

interface WishlistBlob {
  byCustomer: Record<string, WishlistItemRecord[]>;
}

async function readWishlistBlob(): Promise<WishlistBlob> {
  const blob = await readStoreJson<Partial<WishlistBlob>>(STORE_KEYS.wishlists, {});
  return {
    byCustomer:
      blob && typeof blob.byCustomer === 'object' && blob.byCustomer !== null
        ? blob.byCustomer
        : {},
  };
}

function hydrateWishlistItem(
  rec: WishlistItemRecord,
  productMap: Map<number, Product>
): HydratedWishlistItem {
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
  if (!product || !product.is_active) {
    alertMessage = 'This product is currently unavailable.';
  } else if (becameUnavailable) {
    alertMessage = 'Out of stock since you saved it.';
  } else if (priceDropped) {
    alertMessage = `Price dropped by ${priceDropAmount.toFixed(2)}!`;
  } else if (backInStock) {
    alertMessage = 'Back in stock now!';
  }

  return {
    product_id: rec.product_id,
    saved_price: savedPrice,
    last_known_stock: rec.last_known_stock,
    created_at: rec.created_at,
    product,
    price_dropped: priceDropped,
    price_drop_amount: priceDropAmount,
    became_unavailable: becameUnavailable,
    back_in_stock: backInStock,
    alert_message: alertMessage,
  };
}

export async function getCustomerWishlist(customerId: number): Promise<HydratedWishlistItem[]> {
  const [blob, products] = await Promise.all([
    readWishlistBlob(),
    dataStore.listProducts(false),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const items = blob.byCustomer[String(customerId)] || [];
  return items
    .map((rec) => hydrateWishlistItem(rec, productMap))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function toggleCustomerWishlist(
  customerId: number,
  productId: number
): Promise<{ saved: boolean; items: HydratedWishlistItem[] }> {
  const product = await dataStore.getProductById(productId);
  if (!product) {
    throw new Error('Product not found.');
  }

  const blob = await readWishlistBlob();
  const key = String(customerId);
  const current = Array.isArray(blob.byCustomer[key]) ? blob.byCustomer[key] : [];
  const existsIdx = current.findIndex((i) => i.product_id === productId);

  let saved = false;
  if (existsIdx >= 0) {
    current.splice(existsIdx, 1);
  } else {
    current.unshift({
      product_id: product.id,
      saved_price: Number(product.price || 0),
      last_known_stock: Number(product.stock || 0),
      created_at: new Date().toISOString(),
    });
    saved = true;
    void recordGrowthEvent({
      event_type: 'wishlist_add',
      product_id: product.id,
      category_name: product.category_name || '',
      visitor_id: `cust_${customerId}`,
      session_id: '',
    });
  }

  blob.byCustomer[key] = current.slice(0, 200);
  await writeStoreJson(STORE_KEYS.wishlists, blob);
  const items = await getCustomerWishlist(customerId);
  return { saved, items };
}

export async function removeCustomerWishlistItem(
  customerId: number,
  productId: number
): Promise<HydratedWishlistItem[]> {
  const blob = await readWishlistBlob();
  const key = String(customerId);
  const current = Array.isArray(blob.byCustomer[key]) ? blob.byCustomer[key] : [];
  blob.byCustomer[key] = current.filter((i) => i.product_id !== productId);
  await writeStoreJson(STORE_KEYS.wishlists, blob);
  return getCustomerWishlist(customerId);
}

export async function syncGuestWishlistToCustomer(
  customerId: number,
  productIds: number[]
): Promise<HydratedWishlistItem[]> {
  const cleanIds = Array.from(
    new Set(
      productIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  ).slice(0, 100);

  if (cleanIds.length === 0) {
    return getCustomerWishlist(customerId);
  }

  const [blob, products] = await Promise.all([
    readWishlistBlob(),
    dataStore.listProducts(true),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const key = String(customerId);
  const current = Array.isArray(blob.byCustomer[key]) ? blob.byCustomer[key] : [];
  const existingSet = new Set(current.map((i) => i.product_id));
  const nowIso = new Date().toISOString();

  for (const pid of cleanIds) {
    if (existingSet.has(pid)) continue;
    const prod = productMap.get(pid);
    if (!prod) continue;
    current.push({
      product_id: prod.id,
      saved_price: Number(prod.price || 0),
      last_known_stock: Number(prod.stock || 0),
      created_at: nowIso,
    });
    existingSet.add(pid);
  }

  blob.byCustomer[key] = current.slice(0, 200);
  await writeStoreJson(STORE_KEYS.wishlists, blob);
  return getCustomerWishlist(customerId);
}

export async function getAdminWishlistAnalytics(): Promise<{
  total_saves: number;
  items: AdminWishlistAnalyticsItem[];
}> {
  const [blob, products] = await Promise.all([
    readWishlistBlob(),
    dataStore.listProducts(false),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const counts = new Map<number, number>();
  let totalSaves = 0;

  for (const list of Object.values(blob.byCustomer)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      totalSaves += 1;
      counts.set(item.product_id, (counts.get(item.product_id) || 0) + 1);
    }
  }

  const items: AdminWishlistAnalyticsItem[] = Array.from(counts.entries())
    .map(([pid, count]) => {
      const p = productMap.get(pid);
      return {
        product_id: pid,
        product_name: p?.name || `Product #${pid}`,
        category_name: p?.category_name || 'General',
        image_url: p?.images?.[0] || '',
        current_price: Number(p?.price || 0),
        stock: Number(p?.stock || 0),
        wishlist_count: count,
      };
    })
    .sort((a, b) => b.wishlist_count - a.wishlist_count);

  return { total_saves: totalSaves, items };
}

// ================= 2. GENIE REWARDS — LOYALTY PROGRAM =================

interface LoyaltyAccountState {
  customer_id: number;
  customer_label: string;
  balance_points: number;
  lifetime_earned: number;
  lifetime_redeemed: number;
  updated_at: string;
}

interface LoyaltyBlob {
  config: LoyaltyConfig;
  nextTxId: number;
  accounts: Record<string, LoyaltyAccountState>;
  transactions: LoyaltyTransaction[];
}

async function readLoyaltyBlob(): Promise<LoyaltyBlob> {
  const raw = await readStoreJson<Partial<LoyaltyBlob>>(STORE_KEYS.loyalty, {});
  return {
    config: {
      ...DEFAULT_LOYALTY_CONFIG,
      ...(raw.config || {}),
    },
    nextTxId: Number(raw.nextTxId || 1),
    accounts: raw.accounts && typeof raw.accounts === 'object' ? raw.accounts : {},
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
  };
}

function sanitizeLoyaltyConfig(input: Partial<LoyaltyConfig>): LoyaltyConfig {
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : DEFAULT_LOYALTY_CONFIG.enabled,
    earn_per_amount: Math.round(num(input.earn_per_amount, 100, 1, 100_000)),
    earn_points: Math.round(num(input.earn_points, 1, 0, 10_000)),
    point_value_amount: Number(num(input.point_value_amount, 1, 0.01, 1000).toFixed(2)),
    min_redeem_points: Math.round(num(input.min_redeem_points, 50, 1, 100_000)),
    max_redeem_percent: Math.round(num(input.max_redeem_percent, 30, 1, 100)),
    expiry_days: Math.round(num(input.expiry_days, 365, 0, 3650)),
  };
}

function applyLoyaltyLedgerEntry(
  blob: LoyaltyBlob,
  input: {
    customer_id: number;
    customer_label?: string;
    tx_type: LoyaltyTxType;
    points: number; // positive = credit, negative = debit
    order_id?: number | null;
    order_code?: string;
    note: string;
    idempotency_key: string;
    expires_at?: string | null;
  }
): { applied: boolean; transaction: LoyaltyTransaction | null } {
  if (!input.idempotency_key) {
    throw new Error('Missing idempotency key for loyalty entry.');
  }
  const existing = blob.transactions.find((t) => t.idempotency_key === input.idempotency_key);
  if (existing) {
    return { applied: false, transaction: existing };
  }

  const pts = Math.round(input.points);
  if (pts === 0) {
    return { applied: false, transaction: null };
  }

  const key = String(input.customer_id);
  const nowIso = new Date().toISOString();
  const acc: LoyaltyAccountState = blob.accounts[key] || {
    customer_id: input.customer_id,
    customer_label: input.customer_label || `Customer #${input.customer_id}`,
    balance_points: 0,
    lifetime_earned: 0,
    lifetime_redeemed: 0,
    updated_at: nowIso,
  };
  if (input.customer_label) acc.customer_label = input.customer_label;

  const nextBalance = acc.balance_points + pts;
  if (nextBalance < 0) {
    if (input.tx_type === 'redeem') {
      throw new Error('Insufficient GENIE REWARDS points balance.');
    }
    acc.balance_points = 0;
  } else {
    acc.balance_points = nextBalance;
  }

  if (pts > 0 && (input.tx_type === 'earn' || input.tx_type === 'referral' || input.tx_type === 'adjust')) {
    acc.lifetime_earned += pts;
  }
  if (pts < 0 && input.tx_type === 'redeem') {
    acc.lifetime_redeemed += Math.abs(pts);
  }
  acc.updated_at = nowIso;
  blob.accounts[key] = acc;

  const tx: LoyaltyTransaction = {
    id: blob.nextTxId++,
    customer_id: input.customer_id,
    tx_type: input.tx_type,
    points: pts,
    order_id: input.order_id ?? null,
    order_code: input.order_code || '',
    note: clampText(input.note, 220),
    expires_at: input.expires_at ?? null,
    idempotency_key: input.idempotency_key,
    created_at: nowIso,
  };
  blob.transactions.unshift(tx);
  if (blob.transactions.length > 5000) {
    blob.transactions = blob.transactions.slice(0, 5000);
  }
  return { applied: true, transaction: tx };
}

export async function getCustomerLoyaltySummary(
  customerId: number
): Promise<LoyaltyAccountSummary> {
  const blob = await readLoyaltyBlob();
  const acc = blob.accounts[String(customerId)];
  const now = Date.now();
  const soon = now + 30 * DAY_MS;

  const txs = blob.transactions
    .filter((t) => t.customer_id === customerId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 50);

  const expiringSoon = txs
    .filter(
      (t) =>
        t.points > 0 &&
        t.expires_at &&
        new Date(t.expires_at).getTime() > now &&
        new Date(t.expires_at).getTime() <= soon
    )
    .reduce((sum, t) => sum + t.points, 0);

  const balance = acc ? Math.max(0, acc.balance_points) : 0;
  return {
    config: blob.config,
    balance_points: balance,
    redeemable_value: Number((balance * blob.config.point_value_amount).toFixed(2)),
    lifetime_earned: acc ? acc.lifetime_earned : 0,
    lifetime_redeemed: acc ? acc.lifetime_redeemed : 0,
    expiring_soon_points: expiringSoon,
    transactions: txs,
  };
}

export async function previewPointsRedemption(
  customerId: number,
  pointsRequested: number,
  subtotal: number
): Promise<{
  eligible: boolean;
  usable_points: number;
  discount_amount: number;
  reason?: string;
}> {
  const blob = await readLoyaltyBlob();
  const cfg = blob.config;
  if (!cfg.enabled) {
    return { eligible: false, usable_points: 0, discount_amount: 0, reason: 'Rewards program is currently paused.' };
  }
  const balance = blob.accounts[String(customerId)]?.balance_points || 0;
  const reqPts = Math.floor(Number(pointsRequested) || 0);
  if (reqPts <= 0) {
    return { eligible: false, usable_points: 0, discount_amount: 0 };
  }
  if (reqPts < cfg.min_redeem_points) {
    return {
      eligible: false,
      usable_points: 0,
      discount_amount: 0,
      reason: `Minimum ${cfg.min_redeem_points} points required to redeem.`,
    };
  }
  if (reqPts > balance) {
    return {
      eligible: false,
      usable_points: 0,
      discount_amount: 0,
      reason: 'Requested points exceed your available balance.',
    };
  }
  const maxDiscount = Number(((Math.max(0, subtotal) * cfg.max_redeem_percent) / 100).toFixed(2));
  const rawDiscount = Number((reqPts * cfg.point_value_amount).toFixed(2));
  const discount = Math.min(rawDiscount, maxDiscount, Math.max(0, subtotal));
  const usablePoints = Math.min(reqPts, Math.floor(discount / cfg.point_value_amount));
  const finalDiscount = Number((usablePoints * cfg.point_value_amount).toFixed(2));
  if (usablePoints < cfg.min_redeem_points) {
    return {
      eligible: false,
      usable_points: 0,
      discount_amount: 0,
      reason: `Order subtotal allows up to ${usablePoints} points (minimum is ${cfg.min_redeem_points}).`,
    };
  }
  return {
    eligible: true,
    usable_points: usablePoints,
    discount_amount: finalDiscount,
  };
}

export async function commitOrderPointsRedemption(
  customer: RegisteredCustomer,
  order: OrderRecord,
  usablePoints: number,
  discountAmount: number
): Promise<void> {
  if (usablePoints <= 0 || discountAmount <= 0) return;
  const blob = await readLoyaltyBlob();
  applyLoyaltyLedgerEntry(blob, {
    customer_id: customer.id,
    customer_label: `${customer.full_name} (${customer.email})`,
    tx_type: 'redeem',
    points: -Math.abs(usablePoints),
    order_id: order.id,
    order_code: order.order_code,
    note: `Redeemed for order ${order.order_code} (-${discountAmount.toFixed(2)})`,
    idempotency_key: `redeem:order:${order.id}`,
  });
  await writeStoreJson(STORE_KEYS.loyalty, blob);
}

async function resolveRegisteredCustomerForOrder(
  order: OrderRecord
): Promise<RegisteredCustomer | null> {
  const { registeredCustomers } = await customerStore.getAdminRegisteredCustomersAndSubscribers();
  const orderPhoneNorm = localDb.normalizePhone(order.customer_phone || '');

  // Prefer matching via order history link table or phone
  for (const rc of registeredCustomers) {
    const orders = await customerStore.listOrdersForCustomer(rc);
    if (orders.some((o) => o.id === order.id)) {
      return rc;
    }
  }
  if (orderPhoneNorm.length >= 6) {
    const byPhone = registeredCustomers.find(
      (rc) => localDb.normalizePhone(rc.phone || '') === orderPhoneNorm
    );
    if (byPhone) return byPhone;
  }
  return null;
}

export async function handleOrderStatusSideEffects(order: OrderRecord): Promise<void> {
  try {
    if (order.status === 'Delivered') {
      const loyaltyBlob = await readLoyaltyBlob();
      const ownerCustomer = await resolveRegisteredCustomerForOrder(order);

      if (ownerCustomer && loyaltyBlob.config.enabled && loyaltyBlob.config.earn_points > 0) {
        const earned = Math.floor(
          (Math.max(0, order.subtotal) / loyaltyBlob.config.earn_per_amount) *
            loyaltyBlob.config.earn_points
        );
        if (earned > 0) {
          const expiresAt =
            loyaltyBlob.config.expiry_days > 0
              ? new Date(Date.now() + loyaltyBlob.config.expiry_days * DAY_MS).toISOString()
              : null;
          const res = applyLoyaltyLedgerEntry(loyaltyBlob, {
            customer_id: ownerCustomer.id,
            customer_label: `${ownerCustomer.full_name} (${ownerCustomer.email})`,
            tx_type: 'earn',
            points: earned,
            order_id: order.id,
            order_code: order.order_code,
            note: `Earned from delivered order ${order.order_code}`,
            idempotency_key: `earn:order:${order.id}`,
            expires_at: expiresAt,
          });
          if (res.applied) {
            await writeStoreJson(STORE_KEYS.loyalty, loyaltyBlob);
          }
        }
      }

      await processReferralRewardOnOrderDelivered(order);
    } else if (order.status === 'Cancelled') {
      // Revoke earned points if order was previously delivered and awarded
      const loyaltyBlob = await readLoyaltyBlob();
      const earnTx = loyaltyBlob.transactions.find(
        (t) => t.idempotency_key === `earn:order:${order.id}` && t.points > 0
      );
      if (earnTx) {
        const res = applyLoyaltyLedgerEntry(loyaltyBlob, {
          customer_id: earnTx.customer_id,
          tx_type: 'revoke',
          points: -earnTx.points,
          order_id: order.id,
          order_code: order.order_code,
          note: `Reversed points for cancelled order ${order.order_code}`,
          idempotency_key: `revoke:order:${order.id}`,
        });
        if (res.applied) {
          await writeStoreJson(STORE_KEYS.loyalty, loyaltyBlob);
        }
      }

      // Void any pending referral tied to this cancelled order
      const refBlob = await readReferralBlob();
      let refChanged = false;
      for (const ref of refBlob.referrals) {
        if (ref.qualifying_order_id === order.id && ref.status === 'pending') {
          ref.status = 'voided';
          refChanged = true;
        }
      }
      if (refChanged) {
        await writeStoreJson(STORE_KEYS.referrals, refBlob);
      }
    }
  } catch (err) {
    console.warn('[UpgradeSideEffects] Non-fatal order status hook warning:', err);
  }
}

export async function updateLoyaltyConfig(input: Partial<LoyaltyConfig>): Promise<LoyaltyConfig> {
  const blob = await readLoyaltyBlob();
  blob.config = sanitizeLoyaltyConfig({ ...blob.config, ...input });
  await writeStoreJson(STORE_KEYS.loyalty, blob);
  return blob.config;
}

export async function adminAdjustCustomerPoints(input: {
  customer_id: number;
  points: number;
  note: string;
}): Promise<LoyaltyAccountSummary> {
  const pts = Math.round(Number(input.points));
  if (!Number.isFinite(pts) || pts === 0 || Math.abs(pts) > 100_000) {
    throw new Error('Adjustment points must be a non-zero integer within ±100,000.');
  }
  const blob = await readLoyaltyBlob();
  applyLoyaltyLedgerEntry(blob, {
    customer_id: input.customer_id,
    tx_type: 'adjust',
    points: pts,
    note: clampText(input.note, 200) || 'Admin manual adjustment',
    idempotency_key: `admin:adjust:${input.customer_id}:${crypto.randomUUID()}`,
  });
  await writeStoreJson(STORE_KEYS.loyalty, blob);
  return getCustomerLoyaltySummary(input.customer_id);
}

// ================= 3. SHOPPING REELS =================

interface ReelsBlob {
  nextId: number;
  reels: ShoppingReel[];
  likesByReel: Record<string, string[]>;
}

async function readReelsBlob(): Promise<ReelsBlob> {
  const raw = await readStoreJson<Partial<ReelsBlob>>(STORE_KEYS.reels, {});
  return {
    nextId: Number(raw.nextId || 1),
    reels: Array.isArray(raw.reels) ? raw.reels : [],
    likesByReel: raw.likesByReel && typeof raw.likesByReel === 'object' ? raw.likesByReel : {},
  };
}

export async function listShoppingReels(
  publishedOnly = true,
  viewerKey = ''
): Promise<ShoppingReel[]> {
  const [blob, products] = await Promise.all([
    readReelsBlob(),
    dataStore.listProducts(publishedOnly),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));

  return blob.reels
    .filter((r) => (publishedOnly ? r.is_published : true))
    .sort((a, b) => a.sort_order - b.sort_order || b.id - a.id)
    .map((r) => {
      const likes = blob.likesByReel[String(r.id)] || [];
      return {
        ...r,
        likes_count: likes.length,
        liked_by_me: Boolean(viewerKey && likes.includes(viewerKey)),
        product: r.product_id ? productMap.get(r.product_id) || null : null,
      };
    });
}

export async function createShoppingReel(input: {
  title: string;
  description?: string;
  source_type: ReelSourceType;
  video_url: string;
  thumbnail_url?: string;
  product_id?: number | null;
  sort_order?: number;
  is_published?: boolean;
}): Promise<ShoppingReel> {
  const title = clampText(input.title, 120);
  if (title.length < 2) throw new Error('Reel title is required.');

  const sourceType: ReelSourceType = input.source_type === 'youtube' ? 'youtube' : 'upload';
  let videoUrl = '';
  let youtubeId = '';
  let thumbnailUrl = sanitizeSafeMediaUrl(input.thumbnail_url || '');

  if (sourceType === 'youtube') {
    youtubeId = extractYouTubeId(input.video_url);
    if (!youtubeId) {
      throw new Error('Please enter a valid YouTube video or YouTube Shorts link.');
    }
    videoUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
    if (!thumbnailUrl) {
      thumbnailUrl = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
    }
  } else {
    videoUrl = sanitizeSafeMediaUrl(input.video_url);
    if (!videoUrl) {
      throw new Error('Please upload a valid MP4/WebM video or provide a valid https:// video URL.');
    }
  }

  let productId: number | null = null;
  if (input.product_id !== null && input.product_id !== undefined && Number(input.product_id) > 0) {
    const product = await dataStore.getProductById(Number(input.product_id));
    if (!product) throw new Error('Linked product does not exist in your store.');
    productId = product.id;
  }

  const blob = await readReelsBlob();
  const nowIso = new Date().toISOString();
  const reel: ShoppingReel = {
    id: blob.nextId++,
    title,
    description: clampText(input.description, 400),
    source_type: sourceType,
    video_url: videoUrl,
    youtube_id: youtubeId,
    thumbnail_url: thumbnailUrl,
    product_id: productId,
    likes_count: 0,
    shares_count: 0,
    sort_order: Number.isFinite(Number(input.sort_order)) ? Number(input.sort_order) : blob.reels.length,
    is_published: input.is_published !== false,
    created_at: nowIso,
    updated_at: nowIso,
  };
  blob.reels.push(reel);
  await writeStoreJson(STORE_KEYS.reels, blob);
  return reel;
}

export async function updateShoppingReel(
  id: number,
  input: Partial<{
    title: string;
    description: string;
    source_type: ReelSourceType;
    video_url: string;
    thumbnail_url: string;
    product_id: number | null;
    sort_order: number;
    is_published: boolean;
  }>
): Promise<ShoppingReel> {
  const blob = await readReelsBlob();
  const reel = blob.reels.find((r) => r.id === id);
  if (!reel) throw new Error('Reel not found.');

  if (input.title !== undefined) {
    const t = clampText(input.title, 120);
    if (t.length < 2) throw new Error('Reel title is required.');
    reel.title = t;
  }
  if (input.description !== undefined) {
    reel.description = clampText(input.description, 400);
  }
  if (input.source_type !== undefined || input.video_url !== undefined) {
    const nextType: ReelSourceType =
      (input.source_type ?? reel.source_type) === 'youtube' ? 'youtube' : 'upload';
    const nextRawUrl = input.video_url ?? reel.video_url;
    if (nextType === 'youtube') {
      const yt = extractYouTubeId(nextRawUrl);
      if (!yt) throw new Error('Please enter a valid YouTube link.');
      reel.source_type = 'youtube';
      reel.youtube_id = yt;
      reel.video_url = `https://www.youtube.com/watch?v=${yt}`;
      if (!input.thumbnail_url && !reel.thumbnail_url) {
        reel.thumbnail_url = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
      }
    } else {
      const safe = sanitizeSafeMediaUrl(nextRawUrl);
      if (!safe) throw new Error('Please provide a valid video URL.');
      reel.source_type = 'upload';
      reel.youtube_id = '';
      reel.video_url = safe;
    }
  }
  if (input.thumbnail_url !== undefined) {
    reel.thumbnail_url = sanitizeSafeMediaUrl(input.thumbnail_url);
  }
  if (input.product_id !== undefined) {
    if (input.product_id === null || Number(input.product_id) <= 0) {
      reel.product_id = null;
    } else {
      const prod = await dataStore.getProductById(Number(input.product_id));
      if (!prod) throw new Error('Linked product does not exist in your store.');
      reel.product_id = prod.id;
    }
  }
  if (input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))) {
    reel.sort_order = Math.round(Number(input.sort_order));
  }
  if (input.is_published !== undefined) {
    reel.is_published = Boolean(input.is_published);
  }
  reel.updated_at = new Date().toISOString();

  await writeStoreJson(STORE_KEYS.reels, blob);
  return reel;
}

export async function deleteShoppingReel(id: number): Promise<void> {
  const blob = await readReelsBlob();
  blob.reels = blob.reels.filter((r) => r.id !== id);
  delete blob.likesByReel[String(id)];
  await writeStoreJson(STORE_KEYS.reels, blob);
}

export async function toggleReelLike(
  reelId: number,
  viewerKey: string
): Promise<{ liked: boolean; likes_count: number }> {
  const cleanKey = clampText(viewerKey, 80);
  if (!cleanKey) throw new Error('Viewer identifier required.');
  const blob = await readReelsBlob();
  const reel = blob.reels.find((r) => r.id === reelId && r.is_published);
  if (!reel) throw new Error('Reel not found.');

  const key = String(reelId);
  const current = Array.isArray(blob.likesByReel[key]) ? blob.likesByReel[key] : [];
  const idx = current.indexOf(cleanKey);
  let liked = false;
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.push(cleanKey);
    liked = true;
    void recordGrowthEvent({
      event_type: 'reel_like',
      product_id: reel.product_id,
      category_name: '',
      visitor_id: cleanKey,
      session_id: '',
    });
  }
  blob.likesByReel[key] = current;
  reel.likes_count = current.length;
  await writeStoreJson(STORE_KEYS.reels, blob);
  return { liked, likes_count: current.length };
}

export async function incrementReelShare(reelId: number): Promise<number> {
  const blob = await readReelsBlob();
  const reel = blob.reels.find((r) => r.id === reelId && r.is_published);
  if (!reel) return 0;
  reel.shares_count = (reel.shares_count || 0) + 1;
  await writeStoreJson(STORE_KEYS.reels, blob);
  void recordGrowthEvent({
    event_type: 'share_click',
    product_id: reel.product_id,
    category_name: 'Reels',
    visitor_id: 'reel_share',
    session_id: '',
  });
  return reel.shares_count;
}

// ================= 4. VERIFIED CUSTOMER REVIEWS =================

interface ReviewReportEntry {
  review_id: number;
  reporter_key: string;
  reason: string;
  created_at: string;
}

interface ReviewsBlob {
  nextId: number;
  reviews: ProductReview[];
  reports: ReviewReportEntry[];
}

async function readReviewsBlob(): Promise<ReviewsBlob> {
  const raw = await readStoreJson<Partial<ReviewsBlob>>(STORE_KEYS.reviews, {});
  return {
    nextId: Number(raw.nextId || 1),
    reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
    reports: Array.isArray(raw.reports) ? raw.reports : [],
  };
}

function summarizeReviews(reviews: ProductReview[]): ProductReviewSummary {
  const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const r of reviews) {
    if (r.status !== 'published') continue;
    const star = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    breakdown[star] += 1;
    total += 1;
    sum += star;
  }
  return {
    average_rating: total > 0 ? Number((sum / total).toFixed(2)) : 0,
    total_reviews: total,
    breakdown,
  };
}

export async function getProductReviewsPublic(productId: number): Promise<{
  summary: ProductReviewSummary;
  reviews: Array<Omit<ProductReview, 'customer_id'>>;
}> {
  const blob = await readReviewsBlob();
  const productReviews = blob.reviews
    .filter((r) => r.product_id === productId && r.status === 'published')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    summary: summarizeReviews(productReviews),
    reviews: productReviews.map(({ customer_id: _cid, ...pub }) => pub),
  };
}

export async function getRatingsMapForProducts(): Promise<
  Record<number, { average_rating: number; total_reviews: number }>
> {
  const blob = await readReviewsBlob();
  const map = new Map<number, { sum: number; count: number }>();
  for (const r of blob.reviews) {
    if (r.status !== 'published') continue;
    const prev = map.get(r.product_id) || { sum: 0, count: 0 };
    prev.sum += Math.min(5, Math.max(1, Math.round(r.rating)));
    prev.count += 1;
    map.set(r.product_id, prev);
  }
  const out: Record<number, { average_rating: number; total_reviews: number }> = {};
  for (const [pid, stats] of map.entries()) {
    out[pid] = {
      average_rating: Number((stats.sum / stats.count).toFixed(1)),
      total_reviews: stats.count,
    };
  }
  return out;
}

export async function getEligibleReviewOrders(
  customer: RegisteredCustomer,
  productId: number
): Promise<EligibleReviewOrder[]> {
  const [orders, blob] = await Promise.all([
    customerStore.listOrdersForCustomer(customer),
    readReviewsBlob(),
  ]);

  const reviewedKeys = new Set(
    blob.reviews
      .filter((r) => r.customer_id === customer.id && r.product_id === productId)
      .map((r) => r.order_id)
  );

  return orders
    .filter(
      (o) =>
        o.status === 'Delivered' &&
        !reviewedKeys.has(o.id) &&
        o.items.some((i) => Number(i.product_id) === productId)
    )
    .map((o) => ({
      order_id: o.id,
      order_code: o.order_code,
      delivered_at: o.updated_at || o.created_at,
    }));
}

export async function submitVerifiedReview(
  customer: RegisteredCustomer,
  input: {
    product_id: number;
    order_id: number;
    rating: number;
    title?: string;
    comment: string;
    photos?: string[];
  }
): Promise<ProductReview> {
  const rating = Math.round(Number(input.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new Error('Rating must be between 1 and 5 stars.');
  }
  const comment = clampText(input.comment, 1500);
  if (comment.length < 5) {
    throw new Error('Please write at least 5 characters for your review.');
  }

  const eligible = await getEligibleReviewOrders(customer, input.product_id);
  const match = eligible.find((o) => o.order_id === Number(input.order_id));
  if (!match) {
    throw new Error(
      'Only customers with a delivered purchase of this product (not yet reviewed) can submit a Verified Purchase review.'
    );
  }

  const safePhotos = Array.isArray(input.photos)
    ? input.photos
        .map((p) => sanitizeSafeMediaUrl(String(p)))
        .filter((u) => u.startsWith('/api/media/'))
        .slice(0, 3)
    : [];

  const blob = await readReviewsBlob();
  const dup = blob.reviews.find(
    (r) =>
      r.customer_id === customer.id &&
      r.product_id === input.product_id &&
      r.order_id === match.order_id
  );
  if (dup) {
    throw new Error('You have already submitted a review for this delivered purchase.');
  }

  const nowIso = new Date().toISOString();
  const review: ProductReview = {
    id: blob.nextId++,
    product_id: input.product_id,
    order_id: match.order_id,
    order_code: match.order_code,
    customer_id: customer.id,
    reviewer_name: maskNameForDisplay(customer.full_name),
    rating,
    title: clampText(input.title, 100),
    comment,
    photos: safePhotos,
    verified_purchase: true,
    status: 'published',
    reports_count: 0,
    created_at: nowIso,
    updated_at: nowIso,
  };
  blob.reviews.unshift(review);
  await writeStoreJson(STORE_KEYS.reviews, blob);
  return review;
}

export async function reportProductReview(
  reviewId: number,
  reporterKey: string,
  reason: string
): Promise<{ reported: boolean; reports_count: number }> {
  const cleanKey = clampText(reporterKey, 80);
  if (!cleanKey) throw new Error('Reporter identifier required.');

  const blob = await readReviewsBlob();
  const review = blob.reviews.find((r) => r.id === reviewId);
  if (!review) throw new Error('Review not found.');

  const already = blob.reports.some(
    (rep) => rep.review_id === reviewId && rep.reporter_key === cleanKey
  );
  if (!already) {
    blob.reports.push({
      review_id: reviewId,
      reporter_key: cleanKey,
      reason: clampText(reason, 250) || 'Suspicious or inappropriate content',
      created_at: new Date().toISOString(),
    });
    review.reports_count = blob.reports.filter((rep) => rep.review_id === reviewId).length;
    await writeStoreJson(STORE_KEYS.reviews, blob);
    return { reported: true, reports_count: review.reports_count };
  }
  return { reported: false, reports_count: review.reports_count };
}

export async function listAdminReviews(): Promise<
  Array<ProductReview & { product_name: string }>
> {
  const [blob, products] = await Promise.all([
    readReviewsBlob(),
    dataStore.listProducts(false),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  return blob.reviews
    .sort((a, b) => b.reports_count - a.reports_count || b.created_at.localeCompare(a.created_at))
    .map((r) => ({
      ...r,
      product_name: productMap.get(r.product_id)?.name || `Product #${r.product_id}`,
    }));
}

export async function moderateReview(
  reviewId: number,
  status: ReviewStatus | 'delete'
): Promise<void> {
  const blob = await readReviewsBlob();
  if (status === 'delete') {
    blob.reviews = blob.reviews.filter((r) => r.id !== reviewId);
    blob.reports = blob.reports.filter((rep) => rep.review_id !== reviewId);
  } else {
    const rev = blob.reviews.find((r) => r.id === reviewId);
    if (!rev) throw new Error('Review not found.');
    rev.status = status === 'hidden' ? 'hidden' : 'published';
    rev.updated_at = new Date().toISOString();
  }
  await writeStoreJson(STORE_KEYS.reviews, blob);
}

// ================= 5. REFER & EARN =================

interface ReferralBlob {
  config: ReferralConfig;
  nextId: number;
  codesByCustomer: Record<string, string>;
  referrals: ReferralRecord[];
}

async function readReferralBlob(): Promise<ReferralBlob> {
  const raw = await readStoreJson<Partial<ReferralBlob>>(STORE_KEYS.referrals, {});
  return {
    config: {
      ...DEFAULT_REFERRAL_CONFIG,
      ...(raw.config || {}),
    },
    nextId: Number(raw.nextId || 1),
    codesByCustomer:
      raw.codesByCustomer && typeof raw.codesByCustomer === 'object'
        ? raw.codesByCustomer
        : {},
    referrals: Array.isArray(raw.referrals) ? raw.referrals : [],
  };
}

function sanitizeReferralConfig(input: Partial<ReferralConfig>): ReferralConfig {
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : DEFAULT_REFERRAL_CONFIG.enabled,
    referrer_reward_points: Math.round(num(input.referrer_reward_points, 50, 0, 50_000)),
    referred_reward_points: Math.round(num(input.referred_reward_points, 25, 0, 50_000)),
    min_order_amount: Math.round(num(input.min_order_amount, 500, 0, 100_000)),
    max_referrals_per_customer: Math.round(num(input.max_referrals_per_customer, 50, 1, 10_000)),
  };
}

async function ensureCustomerReferralCode(
  customerId: number,
  blob?: ReferralBlob
): Promise<string> {
  const working = blob || (await readReferralBlob());
  const key = String(customerId);
  if (working.codesByCustomer[key]) {
    return working.codesByCustomer[key];
  }
  const existingCodes = new Set(Object.values(working.codesByCustomer));
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bytes = crypto.randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    const candidate = `GB${suffix}`;
    if (!existingCodes.has(candidate)) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    code = `GB${customerId}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }
  working.codesByCustomer[key] = code;
  if (!blob) {
    await writeStoreJson(STORE_KEYS.referrals, working);
  }
  return code;
}

export async function getCustomerReferralSummary(
  customerId: number
): Promise<CustomerReferralSummary> {
  const blob = await readReferralBlob();
  const existed = Boolean(blob.codesByCustomer[String(customerId)]);
  const code = await ensureCustomerReferralCode(customerId, blob);
  if (!existed) {
    await writeStoreJson(STORE_KEYS.referrals, blob);
  }

  const mine = blob.referrals
    .filter((r) => r.referrer_customer_id === customerId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    config: blob.config,
    referral_code: code,
    total_referrals: mine.length,
    rewarded_count: mine.filter((r) => r.status === 'rewarded').length,
    pending_count: mine.filter((r) => r.status === 'pending').length,
    total_points_earned: mine
      .filter((r) => r.status === 'rewarded')
      .reduce((sum, r) => sum + r.referrer_reward_points, 0),
    history: mine.slice(0, 50).map((r) => ({
      id: r.id,
      referred_display_name: r.referred_display_name,
      order_code: r.qualifying_order_code,
      status: r.status,
      reward_points: r.referrer_reward_points,
      created_at: r.created_at,
      rewarded_at: r.rewarded_at,
    })),
  };
}

export async function attachReferralToOrder(
  order: OrderRecord,
  buyerCustomer: RegisteredCustomer | null,
  rawCode: string
): Promise<{ attached: boolean; reason?: string }> {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code || !/^GB[A-Z0-9]{4,12}$/.test(code)) {
    return { attached: false };
  }

  const blob = await readReferralBlob();
  if (!blob.config.enabled) {
    return { attached: false, reason: 'Referral program is currently disabled.' };
  }

  const entry = Object.entries(blob.codesByCustomer).find(([, c]) => c === code);
  if (!entry) {
    return { attached: false, reason: 'Invalid referral code.' };
  }
  const referrerId = Number(entry[0]);

  // Prevent self-referral by customer ID, email, or phone
  if (buyerCustomer && buyerCustomer.id === referrerId) {
    return { attached: false, reason: 'You cannot use your own referral code.' };
  }

  const { registeredCustomers } = await customerStore.getAdminRegisteredCustomersAndSubscribers();
  const referrer = registeredCustomers.find((rc) => rc.id === referrerId);
  if (!referrer) {
    return { attached: false, reason: 'Referrer account not found.' };
  }

  const orderPhoneNorm = localDb.normalizePhone(order.customer_phone || '');
  const referrerPhoneNorm = localDb.normalizePhone(referrer.phone || '');
  if (referrerPhoneNorm.length >= 6 && orderPhoneNorm === referrerPhoneNorm) {
    return { attached: false, reason: 'Self-referrals are not permitted.' };
  }
  if (
    buyerCustomer &&
    buyerCustomer.email.toLowerCase() === referrer.email.toLowerCase()
  ) {
    return { attached: false, reason: 'Self-referrals are not permitted.' };
  }

  // Enforce per-referrer cap
  const existingForReferrer = blob.referrals.filter(
    (r) => r.referrer_customer_id === referrerId && r.status !== 'voided'
  ).length;
  if (existingForReferrer >= blob.config.max_referrals_per_customer) {
    return { attached: false, reason: 'Referral reward limit reached for this code.' };
  }

  // Prevent duplicate attribution for the same order or referred customer
  const dupOrder = blob.referrals.some((r) => r.qualifying_order_id === order.id);
  if (dupOrder) return { attached: false };

  const referredEmailNorm = buyerCustomer ? buyerCustomer.email.toLowerCase() : '';
  const dupPerson = blob.referrals.some(
    (r) =>
      r.status !== 'voided' &&
      ((buyerCustomer && r.referred_customer_id === buyerCustomer.id) ||
        (referredEmailNorm && r.referred_email_norm === referredEmailNorm))
  );
  if (dupPerson) {
    return { attached: false, reason: 'Referral already applied for this account.' };
  }

  const rec: ReferralRecord = {
    id: blob.nextId++,
    referrer_customer_id: referrerId,
    referred_customer_id: buyerCustomer ? buyerCustomer.id : null,
    referred_display_name: maskNameForDisplay(order.customer_name),
    referred_email_norm: referredEmailNorm,
    referral_code: code,
    qualifying_order_id: order.id,
    qualifying_order_code: order.order_code,
    qualifying_order_amount: Number(order.subtotal || 0),
    status: 'pending',
    referrer_reward_points: blob.config.referrer_reward_points,
    referred_reward_points: blob.config.referred_reward_points,
    created_at: new Date().toISOString(),
    rewarded_at: null,
  };
  blob.referrals.unshift(rec);
  await writeStoreJson(STORE_KEYS.referrals, blob);
  return { attached: true };
}

export async function processReferralRewardOnOrderDelivered(order: OrderRecord): Promise<void> {
  const refBlob = await readReferralBlob();
  const pendingRef = refBlob.referrals.find(
    (r) => r.qualifying_order_id === order.id && r.status === 'pending'
  );
  if (!pendingRef) return;

  if (Number(order.subtotal || 0) < refBlob.config.min_order_amount) {
    pendingRef.status = 'voided';
    await writeStoreJson(STORE_KEYS.referrals, refBlob);
    return;
  }

  const loyaltyBlob = await readLoyaltyBlob();
  const nowIso = new Date().toISOString();
  const expiresAt =
    loyaltyBlob.config.expiry_days > 0
      ? new Date(Date.now() + loyaltyBlob.config.expiry_days * DAY_MS).toISOString()
      : null;

  let changedLoyalty = false;
  if (pendingRef.referrer_reward_points > 0) {
    const res1 = applyLoyaltyLedgerEntry(loyaltyBlob, {
      customer_id: pendingRef.referrer_customer_id,
      tx_type: 'referral',
      points: pendingRef.referrer_reward_points,
      order_id: order.id,
      order_code: order.order_code,
      note: `Referral reward for order ${order.order_code}`,
      idempotency_key: `referral:referrer:${pendingRef.id}`,
      expires_at: expiresAt,
    });
    changedLoyalty = changedLoyalty || res1.applied;
  }

  if (pendingRef.referred_customer_id && pendingRef.referred_reward_points > 0) {
    const res2 = applyLoyaltyLedgerEntry(loyaltyBlob, {
      customer_id: pendingRef.referred_customer_id,
      tx_type: 'referral',
      points: pendingRef.referred_reward_points,
      order_id: order.id,
      order_code: order.order_code,
      note: `Welcome referral bonus for order ${order.order_code}`,
      idempotency_key: `referral:referred:${pendingRef.id}`,
      expires_at: expiresAt,
    });
    changedLoyalty = changedLoyalty || res2.applied;
  }

  pendingRef.status = 'rewarded';
  pendingRef.rewarded_at = nowIso;

  if (changedLoyalty) {
    await writeStoreJson(STORE_KEYS.loyalty, loyaltyBlob);
  }
  await writeStoreJson(STORE_KEYS.referrals, refBlob);
}

export async function updateReferralConfig(input: Partial<ReferralConfig>): Promise<ReferralConfig> {
  const blob = await readReferralBlob();
  blob.config = sanitizeReferralConfig({ ...blob.config, ...input });
  await writeStoreJson(STORE_KEYS.referrals, blob);
  return blob.config;
}

export async function getAdminLoyaltyOverview(): Promise<AdminLoyaltyOverviewPayload> {
  const [loyaltyBlob, refBlob, wishlistData] = await Promise.all([
    readLoyaltyBlob(),
    readReferralBlob(),
    getAdminWishlistAnalytics(),
  ]);

  const accounts = Object.values(loyaltyBlob.accounts);
  return {
    config: loyaltyBlob.config,
    referral_config: refBlob.config,
    totals: {
      total_accounts: accounts.length,
      outstanding_points: accounts.reduce((s, a) => s + Math.max(0, a.balance_points), 0),
      lifetime_earned: accounts.reduce((s, a) => s + a.lifetime_earned, 0),
      lifetime_redeemed: accounts.reduce((s, a) => s + a.lifetime_redeemed, 0),
      total_referrals: refBlob.referrals.length,
      rewarded_referrals: refBlob.referrals.filter((r) => r.status === 'rewarded').length,
      pending_referrals: refBlob.referrals.filter((r) => r.status === 'pending').length,
    },
    recent_transactions: loyaltyBlob.transactions.slice(0, 80).map((t) => ({
      ...t,
      customer_label:
        loyaltyBlob.accounts[String(t.customer_id)]?.customer_label ||
        `Customer #${t.customer_id}`,
    })),
    referrals: refBlob.referrals.slice(0, 100),
    wishlist_analytics: wishlistData.items,
  };
}

// ================= 6. GROWTH CENTER ANALYTICS =================

export type GrowthEventType =
  | 'product_view'
  | 'cart_add'
  | 'wishlist_add'
  | 'reel_view'
  | 'reel_like'
  | 'share_click';

const ALLOWED_GROWTH_EVENTS = new Set<GrowthEventType>([
  'product_view',
  'cart_add',
  'wishlist_add',
  'reel_view',
  'reel_like',
  'share_click',
]);

interface GrowthEventEntry {
  event_type: GrowthEventType;
  product_id: number | null;
  category_name: string;
  visitor_id: string;
  session_id: string;
  created_at: string;
}

interface GrowthBlob {
  events: GrowthEventEntry[];
}

export async function recordGrowthEvent(input: {
  event_type: string;
  product_id?: number | null;
  category_name?: string;
  visitor_id: string;
  session_id?: string;
}): Promise<void> {
  if (!ALLOWED_GROWTH_EVENTS.has(input.event_type as GrowthEventType)) {
    return;
  }
  const eventType = input.event_type as GrowthEventType;
  const pid =
    input.product_id !== null &&
    input.product_id !== undefined &&
    Number.isInteger(Number(input.product_id)) &&
    Number(input.product_id) > 0
      ? Number(input.product_id)
      : null;

  const blob = await readStoreJson<GrowthBlob>(STORE_KEYS.growth, { events: [] });
  if (!Array.isArray(blob.events)) blob.events = [];

  blob.events.unshift({
    event_type: eventType,
    product_id: pid,
    category_name: clampText(input.category_name, 80),
    visitor_id: clampText(input.visitor_id, 64) || 'anon',
    session_id: clampText(input.session_id, 64),
    created_at: new Date().toISOString(),
  });
  if (blob.events.length > MAX_GROWTH_EVENTS) {
    blob.events = blob.events.slice(0, MAX_GROWTH_EVENTS);
  }
  await writeStoreJson(STORE_KEYS.growth, blob);
}

export async function getAdminGrowthCenter(): Promise<AdminGrowthCenterPayload> {
  const [
    analyticsPayload,
    searchPayload,
    products,
    orders,
    wishlistData,
    reelsBlob,
    reviewsBlob,
    loyaltyBlob,
    refBlob,
    growthBlob,
  ] = await Promise.all([
    dataStore.getAdminAnalytics(),
    getAdminSearchAnalytics(),
    dataStore.listProducts(false),
    dataStore.listAllOrders('', ''),
    getAdminWishlistAnalytics(),
    readReelsBlob(),
    readReviewsBlob(),
    readLoyaltyBlob(),
    readReferralBlob(),
    readStoreJson<GrowthBlob>(STORE_KEYS.growth, { events: [] }),
  ]);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const events = Array.isArray(growthBlob.events) ? growthBlob.events : [];

  // Calculate new vs returning visitors from active/recent sessions
  const visitorFirstSeen = new Map<string, number>();
  const visitorSessionCount = new Map<string, number>();
  const sevenDaysAgo = Date.now() - 7 * DAY_MS;

  for (const s of analyticsPayload.active_sessions) {
    const code = s.visitor_code;
    const seen = new Date(s.first_seen_at).getTime();
    visitorSessionCount.set(code, (visitorSessionCount.get(code) || 0) + 1);
    const prev = visitorFirstSeen.get(code);
    if (!prev || seen < prev) visitorFirstSeen.set(code, seen);
  }
  const returningFromSessions = Array.from(visitorSessionCount.values()).filter((c) => c > 1).length;
  const newFromSessions = Array.from(visitorFirstSeen.values()).filter((ts) => ts >= sevenDaysAgo).length;

  // Approximate new vs returning using real 7d vs total unique counters
  const totalUnique = analyticsPayload.summary.total_unique_visitors;
  const weeklyUnique = analyticsPayload.summary.weekly_visitors;
  const newVisitors7d = Math.max(newFromSessions, Math.min(weeklyUnique, Math.max(0, weeklyUnique - returningFromSessions)));
  const returningVisitors7d = Math.max(returningFromSessions, Math.max(0, totalUnique - weeklyUnique));

  // Count product views and cart additions from recorded growth events
  const viewCounts = new Map<number, number>();
  const cartCounts = new Map<number, number>();
  let totalViews = 0;
  let totalCartAdds = 0;

  for (const ev of events) {
    if (ev.event_type === 'product_view') {
      totalViews += 1;
      if (ev.product_id) viewCounts.set(ev.product_id, (viewCounts.get(ev.product_id) || 0) + 1);
    } else if (ev.event_type === 'cart_add') {
      totalCartAdds += 1;
      if (ev.product_id) cartCounts.set(ev.product_id, (cartCounts.get(ev.product_id) || 0) + 1);
    }
  }

  // Count best-selling products from real non-cancelled orders
  const salesMap = new Map<number, { qty: number; revenue: number; fallbackName: string; fallbackImg: string }>();
  for (const order of orders) {
    if (order.status === 'Cancelled') continue;
    for (const item of order.items) {
      const pid = Number(item.product_id || 0);
      if (pid <= 0) continue;
      const prev = salesMap.get(pid) || {
        qty: 0,
        revenue: 0,
        fallbackName: item.product_name,
        fallbackImg: item.product_image,
      };
      prev.qty += Number(item.quantity || 0);
      prev.revenue += Number(item.line_total || 0);
      salesMap.set(pid, prev);
    }
  }

  const mapTopCount = (counts: Map<number, number>): GrowthTopProductStat[] =>
    Array.from(counts.entries())
      .map(([pid, count]) => {
        const p = productMap.get(pid);
        return {
          product_id: pid,
          product_name: p?.name || `Product #${pid}`,
          category_name: p?.category_name || 'General',
          image_url: p?.images?.[0] || '',
          price: Number(p?.price || 0),
          stock: Number(p?.stock || 0),
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

  const bestSelling: GrowthTopProductStat[] = Array.from(salesMap.entries())
    .map(([pid, info]) => {
      const p = productMap.get(pid);
      return {
        product_id: pid,
        product_name: p?.name || info.fallbackName || `Product #${pid}`,
        category_name: p?.category_name || 'General',
        image_url: p?.images?.[0] || info.fallbackImg || '',
        price: Number(p?.price || 0),
        stock: Number(p?.stock || 0),
        count: info.qty,
        revenue: Number(info.revenue.toFixed(2)),
      };
    })
    .sort((a, b) => b.count - a.count || (b.revenue || 0) - (a.revenue || 0))
    .slice(0, 10);

  const publishedReviews = reviewsBlob.reviews.filter((r) => r.status === 'published');
  const avgStoreRating =
    publishedReviews.length > 0
      ? Number(
          (
            publishedReviews.reduce((s, r) => s + r.rating, 0) / publishedReviews.length
          ).toFixed(2)
        )
      : 0;

  return {
    visitors: {
      online_visitors: analyticsPayload.summary.online_visitors,
      total_unique_visitors: totalUnique,
      new_visitors_7d: newVisitors7d,
      returning_visitors_7d: returningVisitors7d,
      today_visitors: analyticsPayload.summary.today_visitors,
      weekly_visitors: weeklyUnique,
      monthly_visitors: analyticsPayload.summary.monthly_visitors,
      total_page_views: analyticsPayload.summary.total_page_views,
    },
    products: {
      total_product_views: totalViews,
      total_cart_additions: totalCartAdds,
      total_wishlist_saves: wishlistData.total_saves,
      most_viewed_products: mapTopCount(viewCounts),
      best_selling_products: bestSelling,
      most_wishlisted_products: wishlistData.items.slice(0, 10),
      top_cart_added_products: mapTopCount(cartCounts),
    },
    search: searchPayload,
    engagement: {
      total_reels: reelsBlob.reels.length,
      published_reels: reelsBlob.reels.filter((r) => r.is_published).length,
      total_reel_likes: Object.values(reelsBlob.likesByReel).reduce(
        (s, list) => s + (Array.isArray(list) ? list.length : 0),
        0
      ),
      total_reel_shares: reelsBlob.reels.reduce((s, r) => s + (r.shares_count || 0), 0),
      total_published_reviews: publishedReviews.length,
      reported_reviews_count: reviewsBlob.reviews.filter((r) => r.reports_count > 0).length,
      avg_store_rating: avgStoreRating,
      total_loyalty_points_outstanding: Object.values(loyaltyBlob.accounts).reduce(
        (s, a) => s + Math.max(0, a.balance_points),
        0
      ),
      total_referrals: refBlob.referrals.length,
      rewarded_referrals: refBlob.referrals.filter((r) => r.status === 'rewarded').length,
    },
  };
}
