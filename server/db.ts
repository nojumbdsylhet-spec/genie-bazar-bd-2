import crypto from 'crypto';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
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

const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'geniebazar-data')
  : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.resolve(DATA_DIR, 'geniebazar.db');

function initSchema(database: Database.Database): void {
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');

  database.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      recovery_key_hash TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS hero_slides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      button_text TEXT NOT NULL DEFAULT '',
      button_link TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS promo_slides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      link_url TEXT NOT NULL DEFAULT '',
      link_text TEXT NOT NULL DEFAULT 'Explore Offer',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      price REAL NOT NULL,
      compare_at_price REAL,
      description TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '[]',
      images TEXT NOT NULL DEFAULT '[]',
      stock INTEGER NOT NULL DEFAULT 0,
      product_type TEXT NOT NULL DEFAULT 'direct' CHECK(product_type IN ('direct', 'external')),
      external_url TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_phone_normalized TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      order_notes TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL DEFAULT '',
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      changed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visitor_sessions (
      session_id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      is_online INTEGER NOT NULL DEFAULT 1,
      current_view TEXT NOT NULL DEFAULT 'home',
      current_game TEXT NOT NULL DEFAULT '',
      device_type TEXT NOT NULL DEFAULT 'desktop'
    );

    CREATE INDEX IF NOT EXISTS idx_visitor_sessions_visitor_id ON visitor_sessions(visitor_id);
    CREATE INDEX IF NOT EXISTS idx_visitor_sessions_last_seen ON visitor_sessions(last_seen_at);

    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      view_name TEXT NOT NULL,
      path_detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_page_views_created_at ON page_views(created_at);

    CREATE TABLE IF NOT EXISTS game_plays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      game_name TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      played_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_game_plays_game_id ON game_plays(game_id);
    CREATE INDEX IF NOT EXISTS idx_game_plays_played_at ON game_plays(played_at);

    CREATE TABLE IF NOT EXISTS registered_customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      auth_user_id TEXT UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      email_normalized TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      account_status TEXT NOT NULL DEFAULT 'Unverified' CHECK(account_status IN ('Unverified', 'Active', 'Suspended')),
      verify_token_hash TEXT NOT NULL DEFAULT '',
      verify_expires_at TEXT,
      reset_token_hash TEXT NOT NULL DEFAULT '',
      reset_expires_at TEXT,
      verified_at TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER REFERENCES registered_customers(id) ON DELETE CASCADE,
      auth_user_id TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      email_normalized TEXT NOT NULL UNIQUE,
      subscriber_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Active', 'Unsubscribed')),
      verification_status INTEGER NOT NULL DEFAULT 0,
      unsubscribe_token TEXT NOT NULL UNIQUE,
      subscribed_at TEXT,
      unsubscribed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      subscriber_id INTEGER REFERENCES newsletter_subscribers(id) ON DELETE SET NULL,
      subscriber_email TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('sent', 'failed', 'skipped')),
      provider TEXT NOT NULL DEFAULT '',
      error_message TEXT NOT NULL DEFAULT '',
      sent_at TEXT NOT NULL,
      UNIQUE(product_id, subscriber_email)
    );

    CREATE TABLE IF NOT EXISTS search_keywords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      keyword_normalized TEXT NOT NULL UNIQUE,
      search_count INTEGER NOT NULL DEFAULT 1,
      last_result_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'No Product Found' CHECK(status IN ('Product Found', 'No Product Found')),
      category_name TEXT NOT NULL DEFAULT '',
      top_product_id INTEGER,
      top_product_name TEXT NOT NULL DEFAULT '',
      first_searched_at TEXT NOT NULL,
      last_searched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS search_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      keyword_normalized TEXT NOT NULL,
      result_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'No Product Found' CHECK(status IN ('Product Found', 'No Product Found')),
      category_name TEXT NOT NULL DEFAULT '',
      top_product_id INTEGER,
      top_product_name TEXT NOT NULL DEFAULT '',
      searched_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_search_keywords_count ON search_keywords(search_count DESC, last_searched_at DESC);
    CREATE INDEX IF NOT EXISTS idx_search_events_searched_at ON search_events(searched_at DESC);
    CREATE INDEX IF NOT EXISTS idx_search_events_keyword_norm ON search_events(keyword_normalized);
  `);

  const orderCols = database
    .prepare("PRAGMA table_info('orders')")
    .all() as Array<{ name: string }>;
  const colNames = new Set(orderCols.map((c) => c.name));
  if (!colNames.has('registered_customer_id')) {
    database.exec('ALTER TABLE orders ADD COLUMN registered_customer_id INTEGER');
  }
  if (!colNames.has('customer_email')) {
    database.exec("ALTER TABLE orders ADD COLUMN customer_email TEXT NOT NULL DEFAULT ''");
  }
}

export let db = new Database(DB_PATH);
initSchema(db);

export function getDb(): Database.Database {
  return db;
}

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

function seedDefaults(database: Database.Database = db): void {
  const upsertSetting = database.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  const seedTx = database.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      upsertSetting.run(key, value);
    }

    const cleanedFlag = database
      .prepare("SELECT value FROM settings WHERE key = '_demo_shop_cleaned'")
      .get() as { value: string } | undefined;

    if (cleanedFlag?.value !== 'true') {
      const demoProductSlugs = [
        'forest-studio-wireless-anc-headphones',
        'apex-titanium-minimalist-smartwatch',
        'heritage-structured-leather-commuter-tote',
        'nordic-precision-pour-over-electric-kettle',
      ];
      const demoCategorySlugs = [
        'audio-studio',
        'smart-wearables',
        'bags-carry',
        'home-living',
      ];
      const demoHeroTitles = [
        'Curated Everyday Essentials, Delivered Nationwide',
        'Precision Tech & Modern Living',
      ];
      const demoPromoTitles = [
        'Complimentary Nationwide Delivery Above ৳2,500',
        'New Arrivals: Signature Leather & Acoustic Editions',
      ];

      const delProd = database.prepare('DELETE FROM products WHERE slug = ?');
      for (const slug of demoProductSlugs) {
        delProd.run(slug);
      }
      const delCat = database.prepare('DELETE FROM categories WHERE slug = ?');
      for (const slug of demoCategorySlugs) {
        delCat.run(slug);
      }
      const delHero = database.prepare('DELETE FROM hero_slides WHERE title = ?');
      for (const title of demoHeroTitles) {
        delHero.run(title);
      }
      const delPromo = database.prepare('DELETE FROM promo_slides WHERE title = ?');
      for (const title of demoPromoTitles) {
        delPromo.run(title);
      }

      upsertSetting.run('_demo_shop_cleaned', 'true');
    }

    upsertSetting.run('_initial_seed_done', 'true');
    const stdCatFlag = database
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(STANDARD_CATEGORIES_SEED_KEY) as { value: string } | undefined;

    if (stdCatFlag?.value !== 'true') {
      const existingCats = database
        .prepare('SELECT slug, name, sort_order FROM categories')
        .all() as Array<{ slug: string; name: string; sort_order: number }>;
      const existingSlugs = new Set(existingCats.map((r) => r.slug.toLowerCase().trim()));
      const existingNames = new Set(existingCats.map((r) => r.name.toLowerCase().trim()));
      let nextOrder =
        existingCats.reduce((max, r) => Math.max(max, Number(r.sort_order || 0)), 0) + 1;

      const insCat = database.prepare(
        'INSERT OR IGNORE INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)'
      );
      for (const c of STANDARD_ECOMMERCE_CATEGORIES) {
        if (
          !existingSlugs.has(c.slug.toLowerCase()) &&
          !existingNames.has(c.name.toLowerCase())
        ) {
          insCat.run(c.name, c.slug, c.description, nextOrder++);
        }
      }
      database
        .prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
        .run(STANDARD_CATEGORIES_SEED_KEY, 'true');
    }
  });

  seedTx();
}

seedDefaults(db);

// ================= OPTIONAL VERCEL KV / UPSTASH REDIS SYNC =================

let kvAuthFailed = false;

function getKvConfig(): { url: string; token: string } | null {
  if (kvAuthFailed) return null;
  const url =
    process.env.KV_REST_API_URL?.trim() ||
    process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token =
    process.env.KV_REST_API_TOKEN?.trim() ||
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

export function isEphemeralVercelMode(): boolean {
  return Boolean(process.env.VERCEL && !getKvConfig());
}

let loadedKvVersion = '';

async function kvCommand(commands: Array<Array<string>>): Promise<Array<{ result: unknown }>> {
  const cfg = getKvConfig();
  if (!cfg) return [];
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });
  if (res.status === 401 || res.status === 403) {
    if (!kvAuthFailed) {
      kvAuthFailed = true;
      console.warn(
        `KV sync disabled: authentication rejected (${res.status}). Check KV_REST_API_URL / KV_REST_API_TOKEN.`
      );
    }
    return [];
  }
  if (!res.ok) {
    throw new Error(`KV sync error (${res.status})`);
  }
  return (await res.json()) as Array<{ result: unknown }>;
}

export async function syncDbBeforeRead(): Promise<void> {
  const cfg = getKvConfig();
  if (!cfg) return;

  try {
    const verResp = await kvCommand([['GET', 'geniebazar:sqlite_ver']]);
    if (kvAuthFailed || verResp.length === 0) return;
    const remoteVer = verResp[0]?.result ? String(verResp[0].result) : '';

    if (!remoteVer) {
      // First boot with KV attached: push current seeded DB to KV
      await persistDbAfterWrite();
      return;
    }

    if (remoteVer === loadedKvVersion) {
      return;
    }

    const snapResp = await kvCommand([['GET', 'geniebazar:sqlite_v1']]);
    if (kvAuthFailed || snapResp.length === 0) return;
    const b64 = snapResp[0]?.result ? String(snapResp[0].result) : '';
    if (!b64) return;

    const rawBytes = zlib.gunzipSync(Buffer.from(b64, 'base64'));
    try {
      db.close();
    } catch {
      // ignore close errors
    }
    fs.writeFileSync(DB_PATH, rawBytes);
    db = new Database(DB_PATH);
    initSchema(db);
    loadedKvVersion = remoteVer;
  } catch (err) {
    console.warn('KV read sync warning:', err);
  }
}

export async function persistDbAfterWrite(): Promise<void> {
  const cfg = getKvConfig();
  if (!cfg) return;

  try {
    // Flush WAL and exclude media binary blobs from the core DB snapshot so snapshot stays tiny (<30KB)
    db.pragma('wal_checkpoint(TRUNCATE)');
    const serialized = db.serialize();
    const tempDb = new Database(serialized);
    tempDb.exec('DELETE FROM media');
    const slimBytes = tempDb.serialize();
    tempDb.close();

    const gzBase64 = zlib.gzipSync(slimBytes).toString('base64');
    const nextVer = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await kvCommand([
      ['SET', 'geniebazar:sqlite_v1', gzBase64],
      ['SET', 'geniebazar:sqlite_ver', nextVer],
    ]);
    if (!kvAuthFailed) {
      loadedKvVersion = nextVer;
    }
  } catch (err) {
    console.warn('KV write sync warning:', err);
  }
}

export async function saveMediaAsset(
  id: string,
  mimeType: string,
  buffer: Buffer
): Promise<void> {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)'
  ).run(id, mimeType, buffer, now);

  const cfg = getKvConfig();
  if (cfg) {
    try {
      const payload = JSON.stringify({
        mimeType,
        b64: buffer.toString('base64'),
      });
      await kvCommand([['SET', `geniebazar:media:${id}`, payload]]);
    } catch (err) {
      console.warn('KV media write warning:', err);
    }
  }
}

export async function getMediaAsset(
  id: string
): Promise<{ mimeType: string; data: Buffer } | null> {
  const row = db
    .prepare('SELECT mime_type, data FROM media WHERE id = ?')
    .get(id) as { mime_type: string; data: Buffer } | undefined;

  if (row) {
    return { mimeType: row.mime_type, data: row.data };
  }

  const cfg = getKvConfig();
  if (!cfg) return null;

  try {
    const resp = await kvCommand([['GET', `geniebazar:media:${id}`]]);
    const raw = resp[0]?.result ? String(resp[0].result) : '';
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { mimeType: string; b64: string };
    const data = Buffer.from(parsed.b64, 'base64');
    db.prepare(
      'INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)'
    ).run(id, parsed.mimeType, data, new Date().toISOString());
    return { mimeType: parsed.mimeType, data };
  } catch {
    return null;
  }
}

// ================= HELPERS & QUERIES =================

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('880') && digits.length > 10) {
    return digits.slice(3);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

export function getRawSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    map[r.key] = r.value;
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

export function getPublicSettings(): PublicSettings {
  const m = getRawSettingsMap();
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

export function getAdminSettings(): AdminSettings {
  const m = getRawSettingsMap();
  return {
    ...getPublicSettings(),
    whatsapp_number: m.whatsapp_number || '',
    github_releases_repo:
      m.github_releases_repo !== undefined
        ? m.github_releases_repo
        : process.env.GITHUB_RELEASES_REPO?.trim() || '',
  };
}

export function getWhatsAppNumber(): string {
  const row = db
    .prepare("SELECT value FROM settings WHERE key = 'whatsapp_number'")
    .get() as { value: string } | undefined;
  return row ? row.value.trim() : '';
}

export function updateSettings(updates: Partial<AdminSettings>): AdminSettings {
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

  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const tx = db.transaction(() => {
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        const value =
          key === 'currency_symbol'
            ? sanitizeCurrencySymbol(updates[key])
            : String(updates[key]);
        stmt.run(key, value);
      }
    }
  });
  tx();
  return getAdminSettings();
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
    subtitle: String(row.subtitle || ''),
    image_url: String(row.image_url),
    link_url: String(row.link_url || ''),
    link_text: String(row.link_text || 'Explore Offer'),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active),
  };
}

function parseJsonStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapProduct(row: Record<string, unknown>): Product {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category_id: row.category_id === null ? null : Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : undefined,
    price: Number(row.price),
    compare_at_price:
      row.compare_at_price === null || row.compare_at_price === undefined
        ? null
        : Number(row.compare_at_price),
    description: String(row.description || ''),
    details: parseJsonStringArray(row.details),
    images: parseJsonStringArray(row.images),
    stock: Number(row.stock || 0),
    product_type: row.product_type === 'external' ? 'external' : 'direct',
    external_url: String(row.external_url || ''),
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function listCategories(onlyActive = false): Category[] {
  const sql = onlyActive
    ? 'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM categories ORDER BY sort_order ASC, id ASC';
  return (db.prepare(sql).all() as Array<Record<string, unknown>>).map(mapCategory);
}

export function listHeroSlides(onlyActive = false): HeroSlide[] {
  const sql = onlyActive
    ? 'SELECT * FROM hero_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM hero_slides ORDER BY sort_order ASC, id ASC';
  return (db.prepare(sql).all() as Array<Record<string, unknown>>).map(mapHeroSlide);
}

export function listPromoSlides(onlyActive = false): PromoSlide[] {
  const sql = onlyActive
    ? 'SELECT * FROM promo_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM promo_slides ORDER BY sort_order ASC, id ASC';
  return (db.prepare(sql).all() as Array<Record<string, unknown>>).map(mapPromoSlide);
}

export function listProducts(onlyActive = false): Product[] {
  const sql = onlyActive
    ? `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.is_active = 1
       ORDER BY p.is_featured DESC, p.id DESC`
    : `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       ORDER BY p.id DESC`;
  return (db.prepare(sql).all() as Array<Record<string, unknown>>).map(mapProduct);
}

export function getProductById(id: number): Product | null {
  const row = db
    .prepare(
      `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapProduct(row) : null;
}

export function getOrderRecord(orderId: number): OrderRecord | null {
  const orderRow = db
    .prepare('SELECT * FROM orders WHERE id = ?')
    .get(orderId) as Record<string, unknown> | undefined;
  if (!orderRow) return null;

  const items = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<Record<string, unknown>>;

  const history = db
    .prepare('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<Record<string, unknown>>;

  return {
    id: Number(orderRow.id),
    order_code: String(orderRow.order_code),
    customer_name: String(orderRow.customer_name),
    customer_phone: String(orderRow.customer_phone),
    delivery_address: String(orderRow.delivery_address),
    order_notes: String(orderRow.order_notes || ''),
    subtotal: Number(orderRow.subtotal),
    delivery_fee: Number(orderRow.delivery_fee),
    total_amount: Number(orderRow.total_amount),
    status: String(orderRow.status) as OrderStatus,
    created_at: String(orderRow.created_at),
    updated_at: String(orderRow.updated_at),
    items: items.map(
      (i): OrderItemRecord => ({
        id: Number(i.id),
        order_id: Number(i.order_id),
        product_id: i.product_id === null ? null : Number(i.product_id),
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

export function trackOrderVerified(orderCode: string, phone: string): OrderRecord | null {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);
  if (!cleanCode || !cleanPhone) return null;

  const row = db
    .prepare(
      'SELECT id FROM orders WHERE UPPER(order_code) = ? AND customer_phone_normalized = ?'
    )
    .get(cleanCode, cleanPhone) as { id: number } | undefined;

  if (!row) return null;
  return getOrderRecord(row.id);
}

export function verifyOrderForGaming(
  orderCode: string
): { valid: boolean; order_code: string; status: OrderStatus } | null {
  const cleanCode = orderCode.trim().toUpperCase();
  if (cleanCode.length < 4) return null;

  const row = db
    .prepare('SELECT order_code, status FROM orders WHERE UPPER(order_code) = ?')
    .get(cleanCode) as { order_code: string; status: OrderStatus } | undefined;

  if (!row) return null;
  const status = row.status || 'Pending';
  return {
    valid: status !== 'Cancelled',
    order_code: row.order_code,
    status,
  };
}

export function listAllOrders(search = '', statusFilter = ''): OrderRecord[] {
  let sql = 'SELECT id FROM orders WHERE 1=1';
  const params: unknown[] = [];

  if (statusFilter && statusFilter !== 'All') {
    sql += ' AND status = ?';
    params.push(statusFilter);
  }

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    sql +=
      ' AND (order_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR delivery_address LIKE ?)';
    params.push(q, q, q, q);
  }

  sql += ' ORDER BY id DESC';
  const rows = db.prepare(sql).all(...params) as Array<{ id: number }>;
  return rows
    .map((r) => getOrderRecord(r.id))
    .filter((o): o is OrderRecord => o !== null);
}

export function listCustomers(): CustomerSummary[] {
  const rows = db
    .prepare(
      `SELECT
         customer_phone_normalized,
         MAX(customer_phone) AS customer_phone,
         MAX(customer_name) AS customer_name,
         MAX(delivery_address) AS delivery_address,
         COUNT(*) AS order_count,
         SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) AS total_spent,
         MAX(created_at) AS last_order_at
       FROM orders
       GROUP BY customer_phone_normalized
       ORDER BY last_order_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    customer_phone: String(r.customer_phone),
    customer_name: String(r.customer_name),
    delivery_address: String(r.delivery_address),
    order_count: Number(r.order_count),
    total_spent: Number(r.total_spent || 0),
    last_order_at: String(r.last_order_at),
  }));
}

export function getAdminStats(): AdminStats {
  const orderStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_orders,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_orders,
         SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END) AS delivered_orders,
         SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) AS total_revenue,
         COUNT(DISTINCT customer_phone_normalized) AS total_customers
       FROM orders`
    )
    .get() as Record<string, unknown>;

  const prodStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_products,
         SUM(CASE WHEN product_type = 'direct' AND stock <= 5 THEN 1 ELSE 0 END) AS low_stock_products
       FROM products`
    )
    .get() as Record<string, unknown>;

  return {
    total_orders: Number(orderStats.total_orders || 0),
    pending_orders: Number(orderStats.pending_orders || 0),
    delivered_orders: Number(orderStats.delivered_orders || 0),
    total_revenue: Number(orderStats.total_revenue || 0),
    total_products: Number(prodStats.total_products || 0),
    low_stock_products: Number(prodStats.low_stock_products || 0),
    total_customers: Number(orderStats.total_customers || 0),
  };
}

// ================= VISITOR & GAME ANALYTICS =================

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

export function getAnalyticsResetAt(): string {
  try {
    const row = db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(ANALYTICS_RESET_KEY) as { value?: string } | undefined;
    return resolveEffectiveResetAt(row?.value);
  } catch {
    return DEFAULT_ANALYTICS_RESET_AT;
  }
}

export function resetViewCounter(): string {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(ANALYTICS_RESET_KEY, nowIso);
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

  // Compute midnight in Bangladesh Standard Time (UTC+6)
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

export function recordVisitorHeartbeat(params: {
  visitorId: string;
  sessionId: string;
  currentView: string;
  currentGame: string;
  deviceType: string;
  isOnline: boolean;
}): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO visitor_sessions (
      session_id, visitor_id, first_seen_at, last_seen_at, is_online, current_view, current_game, device_type
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      last_seen_at = excluded.last_seen_at,
      is_online = excluded.is_online,
      current_view = excluded.current_view,
      current_game = excluded.current_game,
      device_type = excluded.device_type`
  ).run(
    params.sessionId,
    params.visitorId,
    now,
    now,
    params.isOnline ? 1 : 0,
    params.currentView,
    params.currentGame,
    params.deviceType
  );
}

export function recordPageView(params: {
  visitorId: string;
  sessionId: string;
  viewName: string;
  pathDetail: string;
  deviceType: string;
}): void {
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    recordVisitorHeartbeat({
      visitorId: params.visitorId,
      sessionId: params.sessionId,
      currentView: params.viewName,
      currentGame: params.viewName === 'gaming' ? params.pathDetail : '',
      deviceType: params.deviceType,
      isOnline: true,
    });
    db.prepare(
      `INSERT INTO page_views (visitor_id, session_id, view_name, path_detail, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(params.visitorId, params.sessionId, params.viewName, params.pathDetail, now);
  });
  tx();
}

export function recordGamePlay(params: {
  visitorId: string;
  sessionId: string;
  gameId: string;
  gameName: string;
  score: number;
  durationSeconds: number;
  completed: boolean;
  deviceType: string;
}): void {
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    recordVisitorHeartbeat({
      visitorId: params.visitorId,
      sessionId: params.sessionId,
      currentView: 'gaming',
      currentGame: params.gameName,
      deviceType: params.deviceType,
      isOnline: true,
    });
    db.prepare(
      `INSERT INTO game_plays (
        visitor_id, session_id, game_id, game_name, score, duration_seconds, completed, played_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.visitorId,
      params.sessionId,
      params.gameId,
      params.gameName,
      Math.max(0, Math.floor(params.score)),
      Math.max(0, Math.floor(params.durationSeconds)),
      params.completed ? 1 : 0,
      now
    );
  });
  tx();
}

export function getPublicAnalyticsSummary(): PublicAnalyticsSummary {
  const resetAt = getAnalyticsResetAt();
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries(resetAt);

  const onlineRow = db
    .prepare(
      `SELECT COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?`
    )
    .get(onlineCutoff) as { c: number };

  const totalUniqueRow = db
    .prepare('SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?')
    .get(resetAt) as { c: number };

  const todayRow = db
    .prepare(
      'SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?'
    )
    .get(todayStart) as { c: number };

  const weekRow = db
    .prepare(
      'SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?'
    )
    .get(weekStart) as { c: number };

  const monthRow = db
    .prepare(
      'SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?'
    )
    .get(monthStart) as { c: number };

  const totalViewsRow = db
    .prepare('SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ?')
    .get(resetAt) as { c: number };

  const todayViewsRow = db
    .prepare('SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ?')
    .get(todayStart) as { c: number };

  const totalGamesRow = db
    .prepare('SELECT COUNT(*) AS c FROM game_plays')
    .get() as { c: number };

  return {
    online_visitors: Number(onlineRow.c || 0),
    total_unique_visitors: Number(totalUniqueRow.c || 0),
    today_visitors: Number(todayRow.c || 0),
    weekly_visitors: Number(weekRow.c || 0),
    monthly_visitors: Number(monthRow.c || 0),
    total_page_views: Number(totalViewsRow.c || 0),
    today_page_views: Number(todayViewsRow.c || 0),
    total_game_plays: Number(totalGamesRow.c || 0),
  };
}

export function getAdminAnalytics(): AdminAnalyticsPayload {
  const resetAt = getAnalyticsResetAt();
  const summary = getPublicAnalyticsSummary();
  const { onlineCutoff } = getAnalyticsBoundaries(resetAt);

  const activeRows = db
    .prepare(
      `SELECT session_id, visitor_id, current_view, current_game, device_type, first_seen_at, last_seen_at
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?
       ORDER BY last_seen_at DESC
       LIMIT 50`
    )
    .all(onlineCutoff) as Array<Record<string, unknown>>;

  const active_sessions: LiveVisitorSession[] = activeRows.map((r) => ({
    session_id: String(r.session_id),
    visitor_code: formatVisitorCode(String(r.visitor_id)),
    current_view: String(r.current_view || 'home'),
    current_game: String(r.current_game || ''),
    device_type: String(r.device_type || 'desktop'),
    first_seen_at: String(r.first_seen_at),
    last_seen_at: String(r.last_seen_at),
  }));

  const rawGameStats = db
    .prepare(
      `SELECT
         game_id,
         COUNT(*) AS total_plays,
         COUNT(DISTINCT visitor_id) AS unique_players,
         COALESCE(MAX(score), 0) AS high_score,
         COALESCE(AVG(duration_seconds), 0) AS avg_duration_seconds,
         MAX(played_at) AS last_played_at
       FROM game_plays
       GROUP BY game_id`
    )
    .all() as Array<Record<string, unknown>>;

  const activePlayersRows = db
    .prepare(
      `SELECT current_game, COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ? AND current_game != ''
       GROUP BY current_game`
    )
    .all(onlineCutoff) as Array<Record<string, unknown>>;

  const activeByGameName = new Map<string, number>();
  for (const row of activePlayersRows) {
    activeByGameName.set(String(row.current_game), Number(row.c || 0));
  }

  const statsByGameId = new Map<string, Record<string, unknown>>();
  for (const row of rawGameStats) {
    statsByGameId.set(String(row.game_id), row);
  }

  const game_stats: GameStatRecord[] = GAMING_ZONE_GAMES.map((g) => {
    const r = statsByGameId.get(g.id);
    return {
      game_id: g.id,
      game_name: g.name,
      total_plays: Number(r?.total_plays || 0),
      unique_players: Number(r?.unique_players || 0),
      high_score: Number(r?.high_score || 0),
      avg_duration_seconds: Math.round(Number(r?.avg_duration_seconds || 0)),
      active_players: activeByGameName.get(g.name) || activeByGameName.get(g.id) || 0,
      last_played_at: r?.last_played_at ? String(r.last_played_at) : null,
    };
  });

  const pageRows = db
    .prepare(
      `SELECT
         view_name,
         COUNT(*) AS views,
         COUNT(DISTINCT visitor_id) AS unique_visitors
       FROM page_views
       WHERE created_at >= ?
       GROUP BY view_name
       ORDER BY views DESC`
    )
    .all(resetAt) as Array<Record<string, unknown>>;

  const page_breakdown: PageViewBreakdownItem[] = pageRows.map((r) => ({
    view_name: String(r.view_name),
    views: Number(r.views || 0),
    unique_visitors: Number(r.unique_visitors || 0),
  }));

  // Build last 7 days traffic points in BST (UTC+6)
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
    const vRow = db
      .prepare(
        'SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ? AND last_seen_at < ?'
      )
      .get(effectiveDayStart, dayEnd) as { c: number };
    const pvRow = db
      .prepare(
        'SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ? AND created_at < ?'
      )
      .get(effectiveDayStart, dayEnd) as { c: number };
    const gpRow = db
      .prepare(
        'SELECT COUNT(*) AS c FROM game_plays WHERE played_at >= ? AND played_at < ?'
      )
      .get(dayStart, dayEnd) as { c: number };

    daily_traffic.push({
      date: labelDate,
      visitors: Number(vRow.c || 0),
      page_views: Number(pvRow.c || 0),
      game_plays: Number(gpRow.c || 0),
    });
  }

  const recentPlayRows = db
    .prepare(
      `SELECT id, visitor_id, game_id, game_name, score, duration_seconds, played_at
       FROM game_plays
       ORDER BY id DESC
       LIMIT 15`
    )
    .all() as Array<Record<string, unknown>>;

  const recent_game_plays: RecentGamePlayItem[] = recentPlayRows.map((r) => ({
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

