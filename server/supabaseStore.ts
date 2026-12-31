import crypto from 'crypto';
import {
  GAMING_ZONE_GAMES,
  type AdminAnalyticsPayload,
  type AdminSettings,
  type AdminStats,
  type Category,
  type CustomerSummary,
  type DailyTrafficPoint,
  type GameStatRecord,
  type HeroSlide,
  type LiveVisitorSession,
  type OrderItemRecord,
  type OrderRecord,
  type OrderStatus,
  type OrderStatusHistoryEntry,
  type PageViewBreakdownItem,
  type Product,
  type PromoSlide,
  type PublicAnalyticsSummary,
  type PublicSettings,
  type RecentGamePlayItem,
} from '../src/types.ts';
import {
  STANDARD_CATEGORIES_SEED_KEY,
  STANDARD_ECOMMERCE_CATEGORIES,
} from './standardCategories.ts';
import {
  generateRecoveryKey,
  hashSecret,
  isEnvAdminConfigured,
  signSessionToken,
  timingSafeTextEqual,
  verifySecret,
  verifySessionToken,
} from './auth.ts';
import { normalizePhone, slugify } from './db.ts';
import {
  getSupabaseAdmin,
  getSupabaseAnon,
  getSupabaseReader,
  hasSupabaseServiceRole,
} from './supabaseClient.ts';

const DEFAULT_BRAND_LOGO = '/brand/genie-bazar-logo.png';
const LEGACY_BROKEN_LOGO_PATHS = new Set<string>([
  '/api/media/5cf07749-9a4c-4b32-9401-a751e513434e.png',
]);

function normalizeSiteLogo(raw?: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || LEGACY_BROKEN_LOGO_PATHS.has(trimmed)) {
    return DEFAULT_BRAND_LOGO;
  }
  return trimmed;
}

const DEFAULT_SETTINGS: Record<string, string> = {
  site_name: 'GENIE BAZAR',
  site_logo: DEFAULT_BRAND_LOGO,
  announcement_enabled: 'true',
  announcement_text: 'বেশি অর্ডার করলে সারা বাংলাদেশে ফ্রি ডেলিভারি।',
  whatsapp_number: process.env.WHATSAPP_NUMBER?.trim() || '',
  contact_email: 'nozumuddin377@gmail.com',
  contact_phone: '+8801752621122',
  contact_address: 'Matargram, Post Office Ichamati 3191, Zakiganj, Sylhet, Bangladesh.',
  about_text:
    'GENIE BAZAR delivers curated everyday essentials, personal tech, and handcrafted carry goods across Bangladesh with transparent order tracking and dedicated customer support.',
  support_hours: 'Sat – Thu, 9:00 AM – 9:00 PM BST',
  copyright_text: '© 2026 GENIE BAZAR. All rights reserved.',
  currency_symbol: '৳',
  delivery_fee: '80',
  free_delivery_threshold: '2500',
  gaming_zone_locked: 'false',
  github_releases_repo: process.env.GITHUB_RELEASES_REPO?.trim() || '',
};

function throwSupabaseError(context: string, err: unknown): never {
  const rawMsg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : 'Database operation failed.';
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  console.error(`[Supabase:${context}]`, err);

  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    rawMsg.includes('schema cache') ||
    rawMsg.includes('does not exist')
  ) {
    throw new Error(
      'Supabase database tables are not created yet. Open Supabase Dashboard → SQL Editor, run supabase/schema.sql, and then click Retry.',
      { cause: err }
    );
  }

  throw new Error(rawMsg, { cause: err });
}

function parseJsonArrayField(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapCategory(row: Record<string, unknown>): Category {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ''),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active),
  };
}

function mapHeroSlide(row: Record<string, unknown>): HeroSlide {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description || ''),
    image_url: String(row.image_url),
    button_text: String(row.button_text || ''),
    button_link: String(row.button_link || ''),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active),
  };
}

function mapPromoSlide(row: Record<string, unknown>): PromoSlide {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle || row.description || ''),
    image_url: String(row.image_url),
    link_url: String(row.button_link || ''),
    link_text: String(row.button_text || 'Explore Offer'),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active),
  };
}

function mapProduct(row: Record<string, unknown>): Product {
  const relCat = row.categories as { name?: string } | null | undefined;
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category_id: row.category_id === null || row.category_id === undefined ? null : Number(row.category_id),
    category_name: relCat?.name
      ? String(relCat.name)
      : row.category_name
      ? String(row.category_name)
      : undefined,
    price: Number(row.price),
    compare_at_price:
      row.compare_at_price === null || row.compare_at_price === undefined
        ? null
        : Number(row.compare_at_price),
    description: String(row.description || ''),
    details: parseJsonArrayField(row.details),
    images: parseJsonArrayField(row.images),
    stock: Number(row.stock || 0),
    product_type: row.product_type === 'external' ? 'external' : 'direct',
    external_url: String(row.external_url || ''),
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  };
}

// ================= STORE SETTINGS =================

export async function getRawSettingsMap(includePrivate = false): Promise<Record<string, string>> {
  const client = includePrivate ? getSupabaseAdmin() : getSupabaseReader();
  let query = client.from('store_settings').select('key, value');
  if (!includePrivate) {
    query = query
      .neq('key', 'whatsapp_number')
      .neq('key', '_initial_seed_done')
      .neq('key', 'analytics_reset_at');
  }
  const { data, error } = await query;
  if (error) throwSupabaseError('getRawSettingsMap', error);

  const map: Record<string, string> = { ...DEFAULT_SETTINGS };
  if (!includePrivate) {
    delete map.whatsapp_number;
  }
  for (const row of data || []) {
    if (row.key) {
      map[String(row.key)] = String(row.value ?? '');
    }
  }
  return map;
}

function sanitizeCurrencySymbol(raw: unknown): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || /^[\d.,+\-\s]+$/.test(trimmed)) {
    return '৳';
  }
  return trimmed;
}

export async function getPublicSettings(): Promise<PublicSettings> {
  const m = await getRawSettingsMap(false);
  return {
    site_name: m.site_name || 'GENIE BAZAR',
    site_logo: normalizeSiteLogo(m.site_logo),
    announcement_enabled: m.announcement_enabled !== 'false',
    announcement_text: m.announcement_text || '',
    contact_email: m.contact_email || '',
    contact_phone: m.contact_phone || '',
    contact_address: m.contact_address || '',
    about_text: m.about_text || '',
    support_hours: m.support_hours || '',
    copyright_text: m.copyright_text || '',
    currency_symbol: sanitizeCurrencySymbol(m.currency_symbol),
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
    gaming_zone_locked: m.gaming_zone_locked === 'true',
  };
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const m = await getRawSettingsMap(true);
  return {
    site_name: m.site_name || 'GENIE BAZAR',
    site_logo: normalizeSiteLogo(m.site_logo),
    announcement_enabled: m.announcement_enabled !== 'false',
    announcement_text: m.announcement_text || '',
    contact_email: m.contact_email || '',
    contact_phone: m.contact_phone || '',
    contact_address: m.contact_address || '',
    about_text: m.about_text || '',
    support_hours: m.support_hours || '',
    copyright_text: m.copyright_text || '',
    currency_symbol: sanitizeCurrencySymbol(m.currency_symbol),
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
    gaming_zone_locked: m.gaming_zone_locked === 'true',
    whatsapp_number: m.whatsapp_number || '',
    github_releases_repo:
      m.github_releases_repo !== undefined
        ? m.github_releases_repo
        : process.env.GITHUB_RELEASES_REPO?.trim() || '',
  };
}

export async function getWhatsAppNumber(): Promise<string> {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('store_settings')
    .select('value')
    .eq('key', 'whatsapp_number')
    .maybeSingle();
  if (error) throwSupabaseError('getWhatsAppNumber', error);
  return data?.value ? String(data.value).trim() : DEFAULT_SETTINGS.whatsapp_number;
}

export async function updateSettings(updates: Partial<AdminSettings>): Promise<AdminSettings> {
  const allowedKeys: Array<keyof AdminSettings> = [
    'site_name',
    'site_logo',
    'announcement_enabled',
    'announcement_text',
    'whatsapp_number',
    'contact_email',
    'contact_phone',
    'contact_address',
    'about_text',
    'support_hours',
    'copyright_text',
    'currency_symbol',
    'delivery_fee',
    'free_delivery_threshold',
    'gaming_zone_locked',
    'github_releases_repo',
  ];

  const rows: Array<{ key: string; value: string; updated_at: string }> = [];
  const now = new Date().toISOString();
  for (const key of allowedKeys) {
    if (updates[key] !== undefined) {
      const value =
        key === 'currency_symbol'
          ? sanitizeCurrencySymbol(updates[key])
          : String(updates[key]);
      rows.push({ key, value, updated_at: now });
    }
  }

  if (rows.length > 0) {
    const client = getSupabaseAdmin();
    const { error } = await client
      .from('store_settings')
      .upsert(rows, { onConflict: 'key' });
    if (error) throwSupabaseError('updateSettings', error);
  }

  return getAdminSettings();
}

// ================= CATEGORIES =================

let standardCategoriesPromise: Promise<void> | null = null;
let standardCategoriesSeededMem = false;

async function ensureStandardCategories(): Promise<void> {
  if (standardCategoriesSeededMem) return;
  if (!hasSupabaseServiceRole()) return;
  if (standardCategoriesPromise) return standardCategoriesPromise;

  standardCategoriesPromise = (async () => {
    try {
      const client = getSupabaseAdmin();
      const { data: flag } = await client
        .from('store_settings')
        .select('value')
        .eq('key', STANDARD_CATEGORIES_SEED_KEY)
        .maybeSingle();

      if (flag?.value === 'true') {
        standardCategoriesSeededMem = true;
        return;
      }

      const { data: existingRows, error: fetchErr } = await client
        .from('categories')
        .select('slug, name, sort_order');
      if (fetchErr) return;

      const existingSlugs = new Set(
        (existingRows || []).map((r) => String(r.slug || '').toLowerCase().trim())
      );
      const existingNames = new Set(
        (existingRows || []).map((r) => String(r.name || '').toLowerCase().trim())
      );
      let nextOrder =
        (existingRows || []).reduce(
          (max, r) => Math.max(max, Number(r.sort_order || 0)),
          0
        ) + 1;

      const toInsert = STANDARD_ECOMMERCE_CATEGORIES.filter(
        (c) =>
          !existingSlugs.has(c.slug.toLowerCase()) &&
          !existingNames.has(c.name.toLowerCase())
      ).map((c) => ({
        name: c.name,
        slug: c.slug,
        description: c.description,
        sort_order: nextOrder++,
        is_active: true,
      }));

      if (toInsert.length > 0) {
        const { error: insErr } = await client.from('categories').insert(toInsert);
        if (insErr) return;
      }

      await client.from('store_settings').upsert(
        {
          key: STANDARD_CATEGORIES_SEED_KEY,
          value: 'true',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );
      standardCategoriesSeededMem = true;
    } catch {
      // Never block storefront if seeding fails transiently
    } finally {
      standardCategoriesPromise = null;
    }
  })();

  return standardCategoriesPromise;
}

export async function listCategories(onlyActive = false): Promise<Category[]> {
  await ensureStandardCategories();
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });
  if (onlyActive) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError('listCategories', error);
  return (data || []).map((r) => mapCategory(r as Record<string, unknown>));
}

export async function createCategory(
  name: string,
  description: string,
  isActive: boolean
): Promise<Category[]> {
  const client = getSupabaseAdmin();
  let slug = slugify(name);
  const { data: existing } = await client
    .from('categories')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const { data: maxRow } = await client
    .from('categories')
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextOrder = Number(maxRow?.sort_order || 0) + 1;

  const { error } = await client.from('categories').insert({
    name,
    slug,
    description,
    sort_order: nextOrder,
    is_active: isActive,
  });
  if (error) throwSupabaseError('createCategory', error);
  return listCategories(false);
}

export async function updateCategory(
  id: number,
  name: string,
  description: string,
  isActive: boolean
): Promise<Category[]> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('categories')
    .update({
      name,
      description,
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throwSupabaseError('updateCategory', error);
  return listCategories(false);
}

export async function deleteCategory(id: number): Promise<Category[]> {
  const client = getSupabaseAdmin();
  const { error } = await client.from('categories').delete().eq('id', id);
  if (error) throwSupabaseError('deleteCategory', error);
  return listCategories(false);
}

// ================= BANNERS (HERO & PROMO) =================

export async function listHeroSlides(onlyActive = false): Promise<HeroSlide[]> {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client
    .from('banners')
    .select('*')
    .eq('banner_type', 'hero')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });
  if (onlyActive) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError('listHeroSlides', error);
  return (data || []).map((r) => mapHeroSlide(r as Record<string, unknown>));
}

export async function createHeroSlide(input: {
  title: string;
  description: string;
  image_url: string;
  button_text: string;
  button_link: string;
  is_active: boolean;
}): Promise<HeroSlide[]> {
  const client = getSupabaseAdmin();
  const { data: maxRow } = await client
    .from('banners')
    .select('sort_order')
    .eq('banner_type', 'hero')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await client.from('banners').insert({
    banner_type: 'hero',
    title: input.title,
    subtitle: '',
    description: input.description,
    image_url: input.image_url,
    button_text: input.button_text,
    button_link: input.button_link,
    sort_order: Number(maxRow?.sort_order || 0) + 1,
    is_active: input.is_active,
  });
  if (error) throwSupabaseError('createHeroSlide', error);
  return listHeroSlides(false);
}

export async function updateHeroSlide(
  id: number,
  input: {
    title: string;
    description: string;
    image_url: string;
    button_text: string;
    button_link: string;
    is_active: boolean;
  }
): Promise<HeroSlide[]> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('banners')
    .update({
      title: input.title,
      description: input.description,
      image_url: input.image_url,
      button_text: input.button_text,
      button_link: input.button_link,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('banner_type', 'hero');
  if (error) throwSupabaseError('updateHeroSlide', error);
  return listHeroSlides(false);
}

export async function deleteHeroSlide(id: number): Promise<HeroSlide[]> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('banners')
    .delete()
    .eq('id', id)
    .eq('banner_type', 'hero');
  if (error) throwSupabaseError('deleteHeroSlide', error);
  return listHeroSlides(false);
}

export async function reorderHeroSlides(ids: number[]): Promise<HeroSlide[]> {
  const client = getSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 1) {
    if (!Number.isInteger(ids[i])) continue;
    const { error } = await client
      .from('banners')
      .update({ sort_order: i + 1, updated_at: new Date().toISOString() })
      .eq('id', ids[i])
      .eq('banner_type', 'hero');
    if (error) throwSupabaseError('reorderHeroSlides', error);
  }
  return listHeroSlides(false);
}

export async function listPromoSlides(onlyActive = false): Promise<PromoSlide[]> {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client
    .from('banners')
    .select('*')
    .eq('banner_type', 'promo')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });
  if (onlyActive) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError('listPromoSlides', error);
  return (data || []).map((r) => mapPromoSlide(r as Record<string, unknown>));
}

export async function createPromoSlide(input: {
  title: string;
  subtitle: string;
  image_url: string;
  link_url: string;
  link_text: string;
  is_active: boolean;
}): Promise<PromoSlide[]> {
  const client = getSupabaseAdmin();
  const { data: maxRow } = await client
    .from('banners')
    .select('sort_order')
    .eq('banner_type', 'promo')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await client.from('banners').insert({
    banner_type: 'promo',
    title: input.title,
    subtitle: input.subtitle,
    description: input.subtitle,
    image_url: input.image_url,
    button_text: input.link_text,
    button_link: input.link_url,
    sort_order: Number(maxRow?.sort_order || 0) + 1,
    is_active: input.is_active,
  });
  if (error) throwSupabaseError('createPromoSlide', error);
  return listPromoSlides(false);
}

export async function updatePromoSlide(
  id: number,
  input: {
    title: string;
    subtitle: string;
    image_url: string;
    link_url: string;
    link_text: string;
    is_active: boolean;
  }
): Promise<PromoSlide[]> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('banners')
    .update({
      title: input.title,
      subtitle: input.subtitle,
      description: input.subtitle,
      image_url: input.image_url,
      button_text: input.link_text,
      button_link: input.link_url,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('banner_type', 'promo');
  if (error) throwSupabaseError('updatePromoSlide', error);
  return listPromoSlides(false);
}

export async function deletePromoSlide(id: number): Promise<PromoSlide[]> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('banners')
    .delete()
    .eq('id', id)
    .eq('banner_type', 'promo');
  if (error) throwSupabaseError('deletePromoSlide', error);
  return listPromoSlides(false);
}

export async function reorderPromoSlides(ids: number[]): Promise<PromoSlide[]> {
  const client = getSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 1) {
    if (!Number.isInteger(ids[i])) continue;
    const { error } = await client
      .from('banners')
      .update({ sort_order: i + 1, updated_at: new Date().toISOString() })
      .eq('id', ids[i])
      .eq('banner_type', 'promo');
    if (error) throwSupabaseError('reorderPromoSlides', error);
  }
  return listPromoSlides(false);
}

// ================= PRODUCTS =================

export async function listProducts(onlyActive = false): Promise<Product[]> {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client
    .from('products')
    .select('*, categories(name)');
  if (onlyActive) {
    query = query
      .eq('is_active', true)
      .order('is_featured', { ascending: false })
      .order('id', { ascending: false });
  } else {
    query = query.order('id', { ascending: false });
  }
  const { data, error } = await query;
  if (error) throwSupabaseError('listProducts', error);
  return (data || []).map((r) => mapProduct(r as Record<string, unknown>));
}

export async function getProductById(id: number, onlyActive = false): Promise<Product | null> {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client
    .from('products')
    .select('*, categories(name)')
    .eq('id', id);
  if (onlyActive) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query.maybeSingle();
  if (error) throwSupabaseError('getProductById', error);
  return data ? mapProduct(data as Record<string, unknown>) : null;
}

export async function createProduct(input: {
  name: string;
  category_id: number | null;
  price: number;
  compare_at_price: number | null;
  description: string;
  details: string[];
  images: string[];
  stock: number;
  product_type: 'direct' | 'external';
  external_url: string;
  is_featured: boolean;
  is_active: boolean;
}): Promise<{ products: Product[]; stats: AdminStats }> {
  const client = getSupabaseAdmin();
  let slug = slugify(input.name);
  const { data: existing } = await client
    .from('products')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const now = new Date().toISOString();
  const { error } = await client.from('products').insert({
    name: input.name,
    slug,
    category_id: input.category_id,
    price: input.price,
    compare_at_price: input.compare_at_price,
    description: input.description,
    details: input.details,
    images: input.images,
    stock: input.stock,
    product_type: input.product_type,
    external_url: input.external_url,
    is_featured: input.is_featured,
    is_active: input.is_active,
    created_at: now,
    updated_at: now,
  });
  if (error) throwSupabaseError('createProduct', error);

  const [products, stats] = await Promise.all([listProducts(false), getAdminStats()]);
  return { products, stats };
}

export async function updateProduct(
  id: number,
  input: {
    name: string;
    category_id: number | null;
    price: number;
    compare_at_price: number | null;
    description: string;
    details: string[];
    images: string[];
    stock: number;
    product_type: 'direct' | 'external';
    external_url: string;
    is_featured: boolean;
    is_active: boolean;
  }
): Promise<{ products: Product[]; stats: AdminStats }> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('products')
    .update({
      name: input.name,
      category_id: input.category_id,
      price: input.price,
      compare_at_price: input.compare_at_price,
      description: input.description,
      details: input.details,
      images: input.images,
      stock: input.stock,
      product_type: input.product_type,
      external_url: input.external_url,
      is_featured: input.is_featured,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throwSupabaseError('updateProduct', error);

  const [products, stats] = await Promise.all([listProducts(false), getAdminStats()]);
  return { products, stats };
}

export async function updateProductStock(
  id: number,
  stock: number
): Promise<{ products: Product[]; stats: AdminStats }> {
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('products')
    .update({ stock, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwSupabaseError('updateProductStock', error);

  const [products, stats] = await Promise.all([listProducts(false), getAdminStats()]);
  return { products, stats };
}

export async function deleteProduct(
  id: number
): Promise<{ products: Product[]; stats: AdminStats }> {
  const client = getSupabaseAdmin();
  const { error } = await client.from('products').delete().eq('id', id);
  if (error) throwSupabaseError('deleteProduct', error);

  const [products, stats] = await Promise.all([listProducts(false), getAdminStats()]);
  return { products, stats };
}

// ================= ORDERS & CUSTOMERS =================

function mapOrderRow(
  row: Record<string, unknown>,
  items: Array<Record<string, unknown>>,
  history: Array<Record<string, unknown>>
): OrderRecord {
  return {
    id: Number(row.id),
    order_code: String(row.order_code),
    customer_name: String(row.customer_name),
    customer_phone: String(row.customer_phone),
    delivery_address: String(row.delivery_address),
    order_notes: String(row.order_notes || ''),
    subtotal: Number(row.subtotal),
    delivery_fee: Number(row.delivery_fee),
    total_amount: Number(row.total_amount),
    status: String(row.status) as OrderStatus,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    items: items.map(
      (i): OrderItemRecord => ({
        id: Number(i.id),
        order_id: Number(i.order_id),
        product_id: i.product_id === null || i.product_id === undefined ? null : Number(i.product_id),
        product_name: String(i.product_name),
        product_image: String(i.product_image || ''),
        unit_price: Number(i.unit_price),
        quantity: Number(i.quantity),
        line_total: Number(i.line_total),
      })
    ),
    history: history.map(
      (h): OrderStatusHistoryEntry => ({
        id: Number(h.id),
        order_id: Number(h.order_id),
        status: String(h.status) as OrderStatus,
        note: String(h.note || ''),
        changed_at: String(h.changed_at),
      })
    ),
  };
}

export async function getOrderRecord(orderId: number): Promise<OrderRecord | null> {
  const client = getSupabaseAdmin();
  const { data: orderRow, error } = await client
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();
  if (error) throwSupabaseError('getOrderRecord', error);
  if (!orderRow) return null;

  const [itemsRes, historyRes] = await Promise.all([
    client.from('order_items').select('*').eq('order_id', orderId).order('id', { ascending: true }),
    client
      .from('order_status_history')
      .select('*')
      .eq('order_id', orderId)
      .order('id', { ascending: true }),
  ]);

  if (itemsRes.error) throwSupabaseError('getOrderRecord.items', itemsRes.error);
  if (historyRes.error) throwSupabaseError('getOrderRecord.history', historyRes.error);

  return mapOrderRow(
    orderRow as Record<string, unknown>,
    (itemsRes.data || []) as Array<Record<string, unknown>>,
    (historyRes.data || []) as Array<Record<string, unknown>>
  );
}

export async function createOrder(input: {
  orderCodeGenerator: () => string;
  customerName: string;
  customerPhone: string;
  normalizedPhone: string;
  deliveryAddress: string;
  orderNotes: string;
  items: Array<{ product_id: number; quantity: number }>;
  deliveryFee: number;
  freeDeliveryThreshold: number;
}): Promise<OrderRecord> {
  const client = getSupabaseAdmin();
  let orderCode = input.orderCodeGenerator();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: dup } = await client
      .from('orders')
      .select('id')
      .eq('order_code', orderCode)
      .maybeSingle();
    if (!dup) break;
    orderCode = input.orderCodeGenerator();
  }

  const { data: orderId, error } = await client.rpc('create_geniebazar_order', {
    p_order_code: orderCode,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_customer_phone_normalized: input.normalizedPhone,
    p_delivery_address: input.deliveryAddress,
    p_order_notes: input.orderNotes,
    p_items: input.items,
    p_delivery_fee: input.deliveryFee,
    p_free_delivery_threshold: input.freeDeliveryThreshold,
  });

  if (error) {
    const errMsg = String(error.message || '');
    if (!/external partner link/i.test(errMsg)) {
      throw new Error(errMsg || 'Unable to place order.');
    }

    // Fallback for existing products tagged 'external' that customers order directly via Order Now.
    // Re-verifies product state, stock, and totals strictly server-side with optimistic conditional stock updates.
    const qtyByProduct = new Map<number, number>();
    for (const rawItem of input.items) {
      const pid = Number(rawItem.product_id);
      const qty = Math.floor(Number(rawItem.quantity));
      if (!Number.isFinite(pid) || pid <= 0 || !Number.isFinite(qty) || qty <= 0 || qty > 99) {
        throw new Error('Invalid cart item quantity.');
      }
      const nextQty = (qtyByProduct.get(pid) || 0) + qty;
      if (nextQty > 99) {
        throw new Error('Invalid cart item quantity.');
      }
      qtyByProduct.set(pid, nextQty);
    }

    if (qtyByProduct.size === 0) {
      throw new Error('Your cart is empty.');
    }

    const nowIso = new Date().toISOString();
    const productIds = Array.from(qtyByProduct.keys());
    const { data: fetchedProducts, error: productsErr } = await client
      .from('products')
      .select('id, name, price, stock, is_active, images')
      .in('id', productIds);
    if (productsErr) throwSupabaseError('createOrder.fallbackProducts', productsErr);

    const productMap = new Map<number, Record<string, unknown>>();
    for (const row of (fetchedProducts || []) as Array<Record<string, unknown>>) {
      productMap.set(Number(row.id), row);
    }

    let subtotal = 0;
    const lineItems: Array<{
      product_id: number;
      product_name: string;
      product_image: string;
      unit_price: number;
      quantity: number;
      line_total: number;
      expected_stock: number;
    }> = [];

    for (const [productId, qty] of qtyByProduct.entries()) {
      const prod = productMap.get(productId);
      if (!prod || !prod.is_active) {
        throw new Error('One of the selected products is no longer available.');
      }
      const name = String(prod.name || 'Product');
      const price = Number(prod.price);
      const stock = Number(prod.stock);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Invalid price for "${name}".`);
      }
      if (!Number.isFinite(stock) || stock < qty) {
        throw new Error(`Only ${Math.max(0, stock)} unit(s) left in stock for "${name}".`);
      }
      const imagesArr = Array.isArray(prod.images) ? prod.images : [];
      const firstImage = typeof imagesArr[0] === 'string' ? imagesArr[0] : '';
      const lineTotal = Number((price * qty).toFixed(2));
      subtotal += lineTotal;
      lineItems.push({
        product_id: productId,
        product_name: name,
        product_image: firstImage,
        unit_price: price,
        quantity: qty,
        line_total: lineTotal,
        expected_stock: stock,
      });
    }

    subtotal = Number(subtotal.toFixed(2));
    const qualifiesFree =
      input.freeDeliveryThreshold > 0 && subtotal >= input.freeDeliveryThreshold;
    const deliveryFee = qualifiesFree ? 0 : Math.max(0, Number(input.deliveryFee || 0));
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));

    const decremented: Array<{ product_id: number; quantity: number; new_stock: number }> = [];
    const rollbackStock = async () => {
      for (const dec of decremented) {
        const { data: latest } = await client
          .from('products')
          .select('stock')
          .eq('id', dec.product_id)
          .maybeSingle();
        if (latest) {
          await client
            .from('products')
            .update({ stock: Number(latest.stock) + dec.quantity, updated_at: new Date().toISOString() })
            .eq('id', dec.product_id);
        }
      }
    };

    try {
      // Optimistically decrement stock for each item with a concurrency guard
      for (const item of lineItems) {
        let updated = false;
        let currentExpected = item.expected_stock;
        for (let retry = 0; retry < 2; retry += 1) {
          if (currentExpected < item.quantity) {
            throw new Error(
              `Only ${Math.max(0, currentExpected)} unit(s) left in stock for "${item.product_name}".`
            );
          }
          const nextStock = currentExpected - item.quantity;
          const { data: updatedRows, error: decErr } = await client
            .from('products')
            .update({ stock: nextStock, updated_at: nowIso })
            .eq('id', item.product_id)
            .eq('stock', currentExpected)
            .select('id, stock');
          if (decErr) throwSupabaseError('createOrder.decrementStock', decErr);
          if (updatedRows && updatedRows.length > 0) {
            decremented.push({
              product_id: item.product_id,
              quantity: item.quantity,
              new_stock: nextStock,
            });
            updated = true;
            break;
          }
          // Re-read current stock once if another checkout modified it concurrently
          const { data: fresh } = await client
            .from('products')
            .select('stock')
            .eq('id', item.product_id)
            .maybeSingle();
          if (!fresh) {
            throw new Error('One of the selected products is no longer available.');
          }
          currentExpected = Number(fresh.stock);
        }
        if (!updated) {
          throw new Error(
            `Stock changed while placing your order for "${item.product_name}". Please try again.`
          );
        }
      }

      // Upsert customer
      const { data: existingCust, error: custLookupErr } = await client
        .from('customers')
        .select('id, order_count, total_spent')
        .eq('customer_phone_normalized', input.normalizedPhone)
        .maybeSingle();
      if (custLookupErr) throwSupabaseError('createOrder.custLookup', custLookupErr);

      let customerId: number;
      if (existingCust) {
        customerId = Number(existingCust.id);
        const { error: custUpdateErr } = await client
          .from('customers')
          .update({
            customer_name: input.customerName,
            customer_phone: input.customerPhone,
            delivery_address: input.deliveryAddress,
            order_count: Number(existingCust.order_count || 0) + 1,
            total_spent: Number((Number(existingCust.total_spent || 0) + totalAmount).toFixed(2)),
            last_order_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', customerId);
        if (custUpdateErr) throwSupabaseError('createOrder.custUpdate', custUpdateErr);
      } else {
        const { data: newCust, error: custInsertErr } = await client
          .from('customers')
          .insert({
            customer_name: input.customerName,
            customer_phone: input.customerPhone,
            customer_phone_normalized: input.normalizedPhone,
            delivery_address: input.deliveryAddress,
            order_count: 1,
            total_spent: totalAmount,
            last_order_at: nowIso,
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select('id')
          .single();
        if (custInsertErr) throwSupabaseError('createOrder.custInsert', custInsertErr);
        customerId = Number(newCust.id);
      }

      // Insert order header
      const { data: newOrder, error: orderInsertErr } = await client
        .from('orders')
        .insert({
          order_code: orderCode,
          customer_id: customerId,
          customer_name: input.customerName,
          customer_phone: input.customerPhone,
          customer_phone_normalized: input.normalizedPhone,
          delivery_address: input.deliveryAddress,
          order_notes: input.orderNotes || '',
          subtotal,
          delivery_fee: deliveryFee,
          total_amount: totalAmount,
          status: 'Pending',
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('id')
        .single();
      if (orderInsertErr) throwSupabaseError('createOrder.orderInsert', orderInsertErr);

      const fallbackOrderId = Number(newOrder.id);

      const { error: itemsInsertErr } = await client.from('order_items').insert(
        lineItems.map((item) => ({
          order_id: fallbackOrderId,
          product_id: item.product_id,
          product_name: item.product_name,
          product_image: item.product_image,
          unit_price: item.unit_price,
          quantity: item.quantity,
          line_total: item.line_total,
        }))
      );
      if (itemsInsertErr) {
        await client.from('orders').delete().eq('id', fallbackOrderId);
        throwSupabaseError('createOrder.itemsInsert', itemsInsertErr);
      }

      await client.from('order_status_history').insert({
        order_id: fallbackOrderId,
        status: 'Pending',
        note: 'Order placed on website checkout',
        changed_at: nowIso,
      });

      const created = await getOrderRecord(fallbackOrderId);
      if (!created) {
        throw new Error('Order created but could not be loaded.');
      }
      return created;
    } catch (fallbackErr) {
      await rollbackStock();
      throw fallbackErr;
    }
  }

  const created = await getOrderRecord(Number(orderId));
  if (!created) {
    throw new Error('Order created but could not be loaded.');
  }
  return created;
}

export async function trackOrderVerified(
  orderCode: string,
  phone: string
): Promise<OrderRecord | null> {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);
  if (!cleanCode || !cleanPhone) return null;

  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('orders')
    .select('id')
    .ilike('order_code', cleanCode)
    .eq('customer_phone_normalized', cleanPhone)
    .maybeSingle();

  if (error) throwSupabaseError('trackOrderVerified', error);
  if (!data) return null;
  return getOrderRecord(Number(data.id));
}

export async function verifyOrderForGaming(
  orderCode: string
): Promise<{ valid: boolean; order_code: string; status: OrderStatus } | null> {
  const cleanCode = orderCode.trim().toUpperCase();
  if (cleanCode.length < 4) return null;

  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('orders')
    .select('order_code, status')
    .ilike('order_code', cleanCode)
    .maybeSingle();

  if (error) throwSupabaseError('verifyOrderForGaming', error);
  if (!data) return null;

  const status = (data.status as OrderStatus) || 'Pending';
  return {
    valid: status !== 'Cancelled',
    order_code: String(data.order_code),
    status,
  };
}

export async function listAllOrders(
  search = '',
  statusFilter = ''
): Promise<OrderRecord[]> {
  const client = getSupabaseAdmin();
  let query = client.from('orders').select('*').order('id', { ascending: false });

  if (statusFilter && statusFilter !== 'All') {
    query = query.eq('status', statusFilter);
  }
  if (search.trim()) {
    const q = search.trim().replace(/[,%()]/g, '');
    if (q) {
      query = query.or(
        `order_code.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%,delivery_address.ilike.%${q}%`
      );
    }
  }

  const { data: ordersData, error } = await query;
  if (error) throwSupabaseError('listAllOrders', error);
  const rows = (ordersData || []) as Array<Record<string, unknown>>;
  if (rows.length === 0) return [];

  const orderIds = rows.map((r) => Number(r.id));
  const [itemsRes, historyRes] = await Promise.all([
    client.from('order_items').select('*').in('order_id', orderIds).order('id', { ascending: true }),
    client
      .from('order_status_history')
      .select('*')
      .in('order_id', orderIds)
      .order('id', { ascending: true }),
  ]);

  if (itemsRes.error) throwSupabaseError('listAllOrders.items', itemsRes.error);
  if (historyRes.error) throwSupabaseError('listAllOrders.history', historyRes.error);

  const itemsByOrder = new Map<number, Array<Record<string, unknown>>>();
  for (const item of (itemsRes.data || []) as Array<Record<string, unknown>>) {
    const oid = Number(item.order_id);
    if (!itemsByOrder.has(oid)) itemsByOrder.set(oid, []);
    itemsByOrder.get(oid)!.push(item);
  }

  const historyByOrder = new Map<number, Array<Record<string, unknown>>>();
  for (const h of (historyRes.data || []) as Array<Record<string, unknown>>) {
    const oid = Number(h.order_id);
    if (!historyByOrder.has(oid)) historyByOrder.set(oid, []);
    historyByOrder.get(oid)!.push(h);
  }

  return rows.map((r) =>
    mapOrderRow(
      r,
      itemsByOrder.get(Number(r.id)) || [],
      historyByOrder.get(Number(r.id)) || []
    )
  );
}

export async function updateOrderStatus(
  orderId: number,
  status: OrderStatus,
  note = ''
): Promise<{ order: OrderRecord; orders: OrderRecord[]; stats: AdminStats }> {
  const client = getSupabaseAdmin();
  const { error } = await client.rpc('update_geniebazar_order_status', {
    p_order_id: orderId,
    p_status: status,
    p_note: note,
  });
  if (error) {
    throw new Error(error.message || 'Unable to update order status.');
  }

  const [order, orders, stats] = await Promise.all([
    getOrderRecord(orderId),
    listAllOrders(),
    getAdminStats(),
  ]);
  if (!order) {
    throw new Error('Order not found.');
  }
  return { order, orders, stats };
}

export async function listCustomers(): Promise<CustomerSummary[]> {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('customers')
    .select('*')
    .order('last_order_at', { ascending: false, nullsFirst: false });
  if (error) throwSupabaseError('listCustomers', error);

  return (data || []).map((r) => ({
    customer_phone: String(r.customer_phone),
    customer_name: String(r.customer_name),
    delivery_address: String(r.delivery_address),
    order_count: Number(r.order_count || 0),
    total_spent: Number(r.total_spent || 0),
    last_order_at: String(r.last_order_at || r.created_at || ''),
  }));
}

export async function getAdminStats(): Promise<AdminStats> {
  const client = getSupabaseAdmin();
  const [ordersRes, productsRes, customersRes] = await Promise.all([
    client.from('orders').select('status, total_amount'),
    client.from('products').select('product_type, stock'),
    client.from('customers').select('id', { count: 'exact', head: true }),
  ]);

  if (ordersRes.error) throwSupabaseError('getAdminStats.orders', ordersRes.error);
  if (productsRes.error) throwSupabaseError('getAdminStats.products', productsRes.error);
  if (customersRes.error) throwSupabaseError('getAdminStats.customers', customersRes.error);

  const orders = ordersRes.data || [];
  const products = productsRes.data || [];

  let pending = 0;
  let delivered = 0;
  let revenue = 0;
  for (const o of orders) {
    if (o.status === 'Pending') pending += 1;
    if (o.status === 'Delivered') delivered += 1;
    if (o.status !== 'Cancelled') revenue += Number(o.total_amount || 0);
  }

  const lowStock = products.filter(
    (p) => p.product_type === 'direct' && Number(p.stock || 0) <= 5
  ).length;

  return {
    total_orders: orders.length,
    pending_orders: pending,
    delivered_orders: delivered,
    total_revenue: Number(revenue.toFixed(2)),
    total_products: products.length,
    low_stock_products: lowStock,
    total_customers: Number(customersRes.count || 0),
  };
}

// ================= MEDIA =================

export async function saveMediaAsset(
  id: string,
  mimeType: string,
  buffer: Buffer
): Promise<void> {
  const client = getSupabaseAdmin();
  const { error } = await client.from('media').upsert(
    {
      id,
      mime_type: mimeType,
      data_base64: buffer.toString('base64'),
      created_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throwSupabaseError('saveMediaAsset', error);
}

export async function getMediaAsset(
  id: string
): Promise<{ mimeType: string; data: Buffer } | null> {
  const client = getSupabaseReader();
  const { data, error } = await client
    .from('media')
    .select('mime_type, data_base64')
    .eq('id', id)
    .maybeSingle();
  if (error) throwSupabaseError('getMediaAsset', error);
  if (!data) return null;
  return {
    mimeType: String(data.mime_type),
    data: Buffer.from(String(data.data_base64), 'base64'),
  };
}

// ================= ADMIN AUTHENTICATION (No Public Signup) =================

interface SupabaseAdminRow {
  id: number;
  auth_user_id: string | null;
  email: string;
  password_hash: string;
  recovery_key_hash: string;
  token_version: number;
  is_active: boolean;
}

export async function hasDbAdmin(): Promise<boolean> {
  if (!hasSupabaseServiceRole()) return false;
  const client = getSupabaseAdmin();
  const { count, error } = await client
    .from('admins')
    .select('id', { count: 'exact', head: true });
  if (error) throwSupabaseError('hasDbAdmin', error);
  return Number(count || 0) > 0;
}

export async function needsAdminBootstrap(): Promise<boolean> {
  if (isEnvAdminConfigured()) return false;
  if (!hasSupabaseServiceRole()) return false;
  return !(await hasDbAdmin());
}

export async function bootstrapFirstAdmin(
  email: string,
  password: string
): Promise<{ token: string; email: string; recoveryKey: string }> {
  if (!(await needsAdminBootstrap())) {
    throw new Error('Admin account is already initialized.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const recoveryKey = generateRecoveryKey();
  const client = getSupabaseAdmin();

  // Optionally create matching Supabase Auth user (no email confirm delay)
  let authUserId: string | null = null;
  try {
    const createdUser = await client.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
    });
    if (createdUser.data?.user?.id) {
      authUserId = createdUser.data.user.id;
    }
  } catch {
    // Non-fatal: scrypt password hash in public.admins remains authoritative
  }

  const now = new Date().toISOString();
  const { data, error } = await client
    .from('admins')
    .insert({
      auth_user_id: authUserId,
      email: normalizedEmail,
      password_hash: hashSecret(password),
      recovery_key_hash: hashSecret(recoveryKey),
      token_version: 1,
      is_active: true,
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single();

  if (error) throwSupabaseError('bootstrapFirstAdmin', error);

  const token = signSessionToken({
    sub: Number(data.id),
    email: normalizedEmail,
    v: 1,
    exp: Date.now() + 1000 * 60 * 60 * 12,
    mode: 'db',
  });

  return { token, email: normalizedEmail, recoveryKey };
}

export async function authenticateAdmin(
  email: string,
  password: string
): Promise<{ token: string; email: string } | null> {
  const normalizedEmail = email.trim().toLowerCase();

  if (isEnvAdminConfigured()) {
    const envEmail = process.env.ADMIN_EMAIL!.trim().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD!.trim();
    if (
      timingSafeTextEqual(normalizedEmail, envEmail) &&
      timingSafeTextEqual(password, envPass)
    ) {
      const token = signSessionToken({
        sub: 0,
        email: envEmail,
        v: 1,
        exp: Date.now() + 1000 * 60 * 60 * 12,
        mode: 'env',
      });
      return { token, email: envEmail };
    }
    return null;
  }

  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('admins')
    .select('*')
    .ilike('email', normalizedEmail)
    .eq('is_active', true)
    .maybeSingle();

  if (error) throwSupabaseError('authenticateAdmin', error);
  const admin = data as SupabaseAdminRow | null;
  if (!admin) return null;

  let valid = verifySecret(password, admin.password_hash);

  // Also allow Supabase Auth sign-in for registered active admins in public.admins
  if (!valid) {
    const anon = getSupabaseAnon();
    if (anon) {
      const authRes = await anon.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (!authRes.error && authRes.data?.user) {
        valid = true;
        await client
          .from('admins')
          .update({
            auth_user_id: authRes.data.user.id,
            password_hash: hashSecret(password),
            updated_at: new Date().toISOString(),
          })
          .eq('id', admin.id);
      }
    }
  }

  if (!valid) return null;

  const token = signSessionToken({
    sub: admin.id,
    email: admin.email,
    v: admin.token_version,
    exp: Date.now() + 1000 * 60 * 60 * 12,
    mode: 'db',
  });

  return { token, email: admin.email };
}

export async function verifyBearerAdminToken(
  token: string
): Promise<{ id: number; email: string; mode: 'db' | 'env' } | null> {
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.mode === 'env') {
    if (!isEnvAdminConfigured()) return null;
    const envEmail = process.env.ADMIN_EMAIL!.trim().toLowerCase();
    if (!timingSafeTextEqual(payload.email, envEmail)) return null;
    return { id: 0, email: envEmail, mode: 'env' };
  }

  if (!hasSupabaseServiceRole()) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('admins')
    .select('id, email, token_version, is_active')
    .eq('id', payload.sub)
    .maybeSingle();

  if (error || !data || !data.is_active) return null;
  if (Number(data.token_version) !== payload.v) return null;

  return { id: Number(data.id), email: String(data.email), mode: 'db' };
}

export async function startPasswordReset(
  email: string,
  recoveryKey: string
): Promise<string | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanKey = recoveryKey.trim();
  const client = getSupabaseAdmin();

  const { data: admin, error } = await client
    .from('admins')
    .select('*')
    .ilike('email', normalizedEmail)
    .eq('is_active', true)
    .maybeSingle();

  if (error) throwSupabaseError('startPasswordReset', error);
  if (!admin) return null;

  const typed = admin as SupabaseAdminRow;
  const envResetKey = process.env.ADMIN_RESET_KEY?.trim();
  const envResetMatches = envResetKey ? timingSafeTextEqual(cleanKey, envResetKey) : false;
  const dbResetMatches =
    verifySecret(cleanKey.toUpperCase(), typed.recovery_key_hash) ||
    verifySecret(cleanKey, typed.recovery_key_hash);

  if (!envResetMatches && !dbResetMatches) return null;

  const rawResetToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1000);

  const { error: insErr } = await client.from('password_resets').insert({
    admin_id: typed.id,
    token_hash: tokenHash,
    expires_at: expires.toISOString(),
    used: false,
    created_at: now.toISOString(),
  });
  if (insErr) throwSupabaseError('startPasswordReset.insert', insErr);

  return rawResetToken;
}

export async function completePasswordReset(
  email: string,
  resetToken: string,
  newPassword: string
): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  const client = getSupabaseAdmin();

  const { data: admin } = await client
    .from('admins')
    .select('*')
    .ilike('email', normalizedEmail)
    .eq('is_active', true)
    .maybeSingle();

  if (!admin) return false;
  const typed = admin as SupabaseAdminRow;

  const tokenHash = crypto.createHash('sha256').update(resetToken.trim()).digest('hex');
  const { data: resetRow } = await client
    .from('password_resets')
    .select('id, expires_at')
    .eq('admin_id', typed.id)
    .eq('token_hash', tokenHash)
    .eq('used', false)
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!resetRow) return false;
  if (new Date(String(resetRow.expires_at)).getTime() < Date.now()) return false;

  const now = new Date().toISOString();
  const { error: updErr } = await client
    .from('admins')
    .update({
      password_hash: hashSecret(newPassword),
      token_version: Number(typed.token_version) + 1,
      updated_at: now,
    })
    .eq('id', typed.id);
  if (updErr) throwSupabaseError('completePasswordReset', updErr);

  await client.from('password_resets').update({ used: true }).eq('id', resetRow.id);

  if (typed.auth_user_id) {
    try {
      await client.auth.admin.updateUserById(typed.auth_user_id, {
        password: newPassword,
      });
    } catch {
      // ignore if Supabase auth user was removed manually
    }
  }

  return true;
}

export async function changeAdminPassword(
  adminId: number,
  currentPassword: string,
  newPassword: string
): Promise<boolean> {
  const client = getSupabaseAdmin();
  const { data: admin } = await client
    .from('admins')
    .select('*')
    .eq('id', adminId)
    .maybeSingle();

  if (!admin) return false;
  const typed = admin as SupabaseAdminRow;
  if (!verifySecret(currentPassword, typed.password_hash)) return false;

  const { error } = await client
    .from('admins')
    .update({
      password_hash: hashSecret(newPassword),
      token_version: Number(typed.token_version) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', typed.id);
  if (error) throwSupabaseError('changeAdminPassword', error);

  if (typed.auth_user_id) {
    try {
      await client.auth.admin.updateUserById(typed.auth_user_id, {
        password: newPassword,
      });
    } catch {
      // ignore non-fatal auth sync mismatch
    }
  }

  return true;
}

export async function rotateRecoveryKey(adminId: number): Promise<string | null> {
  const client = getSupabaseAdmin();
  const { data: admin } = await client
    .from('admins')
    .select('id')
    .eq('id', adminId)
    .maybeSingle();
  if (!admin) return null;

  const nextKey = generateRecoveryKey();
  const { error } = await client
    .from('admins')
    .update({
      recovery_key_hash: hashSecret(nextKey),
      updated_at: new Date().toISOString(),
    })
    .eq('id', adminId);
  if (error) throwSupabaseError('rotateRecoveryKey', error);
  return nextKey;
}

// ================= ANALYTICS =================

function formatVisitorCode(visitorId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(visitorId)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  return `GB-${hash}`;
}

const ANALYTICS_RESET_KEY = 'analytics_reset_at';
const DEFAULT_ANALYTICS_RESET_AT = '2026-12-31T16:22:27.000Z';

function resolveEffectiveResetAt(raw?: string | null): string {
  if (raw && typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return DEFAULT_ANALYTICS_RESET_AT;
}

function maxIso(a: string, b: string): string {
  return a >= b ? a : b;
}

async function getAnalyticsResetAt(
  client: ReturnType<typeof getSupabaseAdmin>
): Promise<string> {
  try {
    const { data, error } = await client
      .from('store_settings')
      .select('value')
      .eq('key', ANALYTICS_RESET_KEY)
      .maybeSingle();
    if (error || !data?.value) return DEFAULT_ANALYTICS_RESET_AT;
    return resolveEffectiveResetAt(String(data.value));
  } catch {
    return DEFAULT_ANALYTICS_RESET_AT;
  }
}

export async function resetViewCounter(): Promise<string> {
  const nowIso = new Date().toISOString();
  if (!hasSupabaseServiceRole()) return nowIso;
  const client = getSupabaseAdmin();
  const { error } = await client
    .from('store_settings')
    .upsert(
      { key: ANALYTICS_RESET_KEY, value: nowIso, updated_at: nowIso },
      { onConflict: 'key' }
    );
  if (error) throwSupabaseError('resetViewCounter', error);
  return nowIso;
}

function getAnalyticsBoundaries(resetAt?: string): {
  onlineCutoff: string;
  todayStart: string;
  weekStart: string;
  monthStart: string;
} {
  const now = new Date();
  const rawOnlineCutoff = new Date(now.getTime() - 60 * 1000).toISOString();

  const bstOffsetMs = 6 * 60 * 60 * 1000;
  const bstNow = new Date(now.getTime() + bstOffsetMs);
  const bstMidnight = Date.UTC(
    bstNow.getUTCFullYear(),
    bstNow.getUTCMonth(),
    bstNow.getUTCDate()
  );
  const rawTodayStart = new Date(bstMidnight - bstOffsetMs).toISOString();
  const rawWeekStart = new Date(bstMidnight - 6 * 24 * 60 * 60 * 1000 - bstOffsetMs).toISOString();
  const rawMonthStart = new Date(bstMidnight - 29 * 24 * 60 * 60 * 1000 - bstOffsetMs).toISOString();

  const effectiveReset = resolveEffectiveResetAt(resetAt);
  return {
    onlineCutoff: maxIso(rawOnlineCutoff, effectiveReset),
    todayStart: maxIso(rawTodayStart, effectiveReset),
    weekStart: maxIso(rawWeekStart, effectiveReset),
    monthStart: maxIso(rawMonthStart, effectiveReset),
  };
}

export async function recordVisitorHeartbeat(params: {
  visitorId: string;
  sessionId: string;
  currentView: string;
  currentGame: string;
  deviceType: string;
  isOnline: boolean;
}): Promise<void> {
  if (!hasSupabaseServiceRole()) return;
  const client = getSupabaseAdmin();
  const now = new Date().toISOString();

  const { data: existing } = await client
    .from('visitor_sessions')
    .select('session_id')
    .eq('session_id', params.sessionId)
    .maybeSingle();

  if (existing) {
    await client
      .from('visitor_sessions')
      .update({
        last_seen_at: now,
        is_online: params.isOnline,
        current_view: params.currentView,
        current_game: params.currentGame,
        device_type: params.deviceType,
      })
      .eq('session_id', params.sessionId);
  } else {
    await client.from('visitor_sessions').insert({
      session_id: params.sessionId,
      visitor_id: params.visitorId,
      first_seen_at: now,
      last_seen_at: now,
      is_online: params.isOnline,
      current_view: params.currentView,
      current_game: params.currentGame,
      device_type: params.deviceType,
    });
  }
}

export async function recordPageView(params: {
  visitorId: string;
  sessionId: string;
  viewName: string;
  pathDetail: string;
  deviceType: string;
}): Promise<void> {
  if (!hasSupabaseServiceRole()) return;
  await recordVisitorHeartbeat({
    visitorId: params.visitorId,
    sessionId: params.sessionId,
    currentView: params.viewName,
    currentGame: params.viewName === 'gaming' ? params.pathDetail : '',
    deviceType: params.deviceType,
    isOnline: true,
  });

  const client = getSupabaseAdmin();
  await client.from('page_views').insert({
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    view_name: params.viewName,
    path_detail: params.pathDetail,
    created_at: new Date().toISOString(),
  });
}

export async function recordGamePlay(params: {
  visitorId: string;
  sessionId: string;
  gameId: string;
  gameName: string;
  score: number;
  durationSeconds: number;
  completed: boolean;
  deviceType: string;
}): Promise<void> {
  if (!hasSupabaseServiceRole()) return;
  await recordVisitorHeartbeat({
    visitorId: params.visitorId,
    sessionId: params.sessionId,
    currentView: 'gaming',
    currentGame: params.gameName,
    deviceType: params.deviceType,
    isOnline: true,
  });

  const client = getSupabaseAdmin();
  await client.from('game_plays').insert({
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    game_id: params.gameId,
    game_name: params.gameName,
    score: Math.max(0, Math.floor(params.score)),
    duration_seconds: Math.max(0, Math.floor(params.durationSeconds)),
    completed: params.completed,
    played_at: new Date().toISOString(),
  });
}

export async function getPublicAnalyticsSummary(): Promise<PublicAnalyticsSummary> {
  if (!hasSupabaseServiceRole()) {
    return {
      online_visitors: 1,
      total_unique_visitors: 1,
      today_visitors: 1,
      weekly_visitors: 1,
      monthly_visitors: 1,
      total_page_views: 0,
      today_page_views: 0,
      total_game_plays: 0,
    };
  }

  const client = getSupabaseAdmin();
  const resetAt = await getAnalyticsResetAt(client);
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries(resetAt);

  const [sessionsRes, totalViewsRes, todayViewsRes, totalGamesRes] = await Promise.all([
    client
      .from('visitor_sessions')
      .select('visitor_id, last_seen_at, is_online')
      .gte('last_seen_at', resetAt),
    client
      .from('page_views')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', resetAt),
    client
      .from('page_views')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', todayStart),
    client.from('game_plays').select('id', { count: 'exact', head: true }),
  ]);

  const sessions = sessionsRes.data || [];
  const onlineSet = new Set<string>();
  const allUniqueSet = new Set<string>();
  const todaySet = new Set<string>();
  const weekSet = new Set<string>();
  const monthSet = new Set<string>();

  for (const s of sessions) {
    const vid = String(s.visitor_id);
    const seen = String(s.last_seen_at);
    allUniqueSet.add(vid);
    if (s.is_online && seen >= onlineCutoff) onlineSet.add(vid);
    if (seen >= todayStart) todaySet.add(vid);
    if (seen >= weekStart) weekSet.add(vid);
    if (seen >= monthStart) monthSet.add(vid);
  }

  return {
    online_visitors: onlineSet.size,
    total_unique_visitors: allUniqueSet.size,
    today_visitors: todaySet.size,
    weekly_visitors: weekSet.size,
    monthly_visitors: monthSet.size,
    total_page_views: Number(totalViewsRes.count || 0),
    today_page_views: Number(todayViewsRes.count || 0),
    total_game_plays: Number(totalGamesRes.count || 0),
  };
}

export async function getAdminAnalytics(): Promise<AdminAnalyticsPayload> {
  const client = getSupabaseAdmin();
  const resetAt = await getAnalyticsResetAt(client);
  const summary = await getPublicAnalyticsSummary();
  const { onlineCutoff } = getAnalyticsBoundaries(resetAt);

  const [sessionsRes, pageViewsRes, gamePlaysRes] = await Promise.all([
    client
      .from('visitor_sessions')
      .select('*')
      .gte('last_seen_at', resetAt)
      .order('last_seen_at', { ascending: false }),
    client
      .from('page_views')
      .select('visitor_id, view_name, created_at')
      .gte('created_at', resetAt),
    client.from('game_plays').select('*').order('id', { ascending: false }),
  ]);

  const allSessions = (sessionsRes.data || []) as Array<Record<string, unknown>>;
  const allPageViews = (pageViewsRes.data || []) as Array<Record<string, unknown>>;
  const allGamePlays = (gamePlaysRes.data || []) as Array<Record<string, unknown>>;

  const active_sessions: LiveVisitorSession[] = allSessions
    .filter((r) => Boolean(r.is_online) && String(r.last_seen_at) >= onlineCutoff)
    .slice(0, 50)
    .map((r) => ({
      session_id: String(r.session_id),
      visitor_code: formatVisitorCode(String(r.visitor_id)),
      current_view: String(r.current_view || 'home'),
      current_game: String(r.current_game || ''),
      device_type: String(r.device_type || 'desktop'),
      first_seen_at: String(r.first_seen_at),
      last_seen_at: String(r.last_seen_at),
    }));

  const activeByGameName = new Map<string, Set<string>>();
  for (const r of allSessions) {
    if (Boolean(r.is_online) && String(r.last_seen_at) >= onlineCutoff && r.current_game) {
      const gName = String(r.current_game);
      if (!activeByGameName.has(gName)) activeByGameName.set(gName, new Set());
      activeByGameName.get(gName)!.add(String(r.visitor_id));
    }
  }

  const gameAgg = new Map<
    string,
    {
      plays: number;
      players: Set<string>;
      highScore: number;
      totalDur: number;
      lastPlayed: string | null;
    }
  >();

  for (const gp of allGamePlays) {
    const gid = String(gp.game_id);
    if (!gameAgg.has(gid)) {
      gameAgg.set(gid, {
        plays: 0,
        players: new Set(),
        highScore: 0,
        totalDur: 0,
        lastPlayed: null,
      });
    }
    const entry = gameAgg.get(gid)!;
    entry.plays += 1;
    entry.players.add(String(gp.visitor_id));
    entry.highScore = Math.max(entry.highScore, Number(gp.score || 0));
    entry.totalDur += Number(gp.duration_seconds || 0);
    const playedAt = String(gp.played_at);
    if (!entry.lastPlayed || playedAt > entry.lastPlayed) {
      entry.lastPlayed = playedAt;
    }
  }

  const game_stats: GameStatRecord[] = GAMING_ZONE_GAMES.map((g) => {
    const agg = gameAgg.get(g.id);
    return {
      game_id: g.id,
      game_name: g.name,
      total_plays: agg?.plays || 0,
      unique_players: agg ? agg.players.size : 0,
      high_score: agg?.highScore || 0,
      avg_duration_seconds:
        agg && agg.plays > 0 ? Math.round(agg.totalDur / agg.plays) : 0,
      active_players:
        activeByGameName.get(g.name)?.size || activeByGameName.get(g.id)?.size || 0,
      last_played_at: agg?.lastPlayed || null,
    };
  });

  const pageMap = new Map<string, { views: number; visitors: Set<string> }>();
  for (const pv of allPageViews) {
    const vn = String(pv.view_name);
    if (!pageMap.has(vn)) pageMap.set(vn, { views: 0, visitors: new Set() });
    const entry = pageMap.get(vn)!;
    entry.views += 1;
    entry.visitors.add(String(pv.visitor_id));
  }

  const page_breakdown: PageViewBreakdownItem[] = Array.from(pageMap.entries())
    .map(([view_name, info]) => ({
      view_name,
      views: info.views,
      unique_visitors: info.visitors.size,
    }))
    .sort((a, b) => b.views - a.views);

  const daily_traffic: DailyTrafficPoint[] = [];
  const bstOffsetMs = 6 * 60 * 60 * 1000;
  const nowBst = new Date(Date.now() + bstOffsetMs);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayUtc = Date.UTC(
      nowBst.getUTCFullYear(),
      nowBst.getUTCMonth(),
      nowBst.getUTCDate() - offset
    );
    const dayStart = new Date(dayUtc - bstOffsetMs).toISOString();
    const dayEnd = new Date(dayUtc + 24 * 60 * 60 * 1000 - bstOffsetMs).toISOString();
    const labelDate = new Date(dayUtc).toISOString().slice(0, 10);

    const effectiveDayStart = maxIso(dayStart, resetAt);
    const dayVisitors = new Set(
      allSessions
        .filter((s) => String(s.last_seen_at) >= effectiveDayStart && String(s.last_seen_at) < dayEnd)
        .map((s) => String(s.visitor_id))
    );
    const dayViews = allPageViews.filter(
      (pv) => String(pv.created_at) >= effectiveDayStart && String(pv.created_at) < dayEnd
    ).length;
    const dayPlays = allGamePlays.filter(
      (gp) => String(gp.played_at) >= dayStart && String(gp.played_at) < dayEnd
    ).length;

    daily_traffic.push({
      date: labelDate,
      visitors: dayVisitors.size,
      page_views: dayViews,
      game_plays: dayPlays,
    });
  }

  const recent_game_plays: RecentGamePlayItem[] = allGamePlays.slice(0, 15).map((r) => ({
    id: Number(r.id),
    visitor_code: formatVisitorCode(String(r.visitor_id)),
    game_id: String(r.game_id),
    game_name: String(r.game_name),
    score: Number(r.score || 0),
    duration_seconds: Number(r.duration_seconds || 0),
    played_at: String(r.played_at),
  }));

  return {
    summary,
    active_sessions,
    game_stats,
    page_breakdown,
    daily_traffic,
    recent_game_plays,
    reset_at: resetAt,
  };
}
