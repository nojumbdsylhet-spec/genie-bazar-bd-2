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
  `);
}

export let db = new Database(DB_PATH);
initSchema(db);

export function getDb(): Database.Database {
  return db;
}

const DEFAULT_SETTINGS: Record<string, string> = {
  site_name: 'GENIE BAZAR',
  site_logo: '',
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
};

function seedDefaults(database: Database.Database = db): void {
  const upsertSetting = database.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  const seedTx = database.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      upsertSetting.run(key, value);
    }

    const seedFlag = database
      .prepare("SELECT value FROM settings WHERE key = '_initial_seed_done'")
      .get() as { value: string } | undefined;

    if (seedFlag?.value === 'true') {
      return;
    }

    const catCount = (
      database.prepare('SELECT COUNT(*) AS count FROM categories').get() as {
        count: number;
      }
    ).count;
    const prodCount = (
      database.prepare('SELECT COUNT(*) AS count FROM products').get() as {
        count: number;
      }
    ).count;
    const heroCount = (
      database.prepare('SELECT COUNT(*) AS count FROM hero_slides').get() as {
        count: number;
      }
    ).count;
    const promoCount = (
      database.prepare('SELECT COUNT(*) AS count FROM promo_slides').get() as {
        count: number;
      }
    ).count;

    // If database already had user-managed items from before this flag existed, mark seeded and exit
    if (catCount > 0 || prodCount > 0 || heroCount > 0 || promoCount > 0) {
      upsertSetting.run('_initial_seed_done', 'true');
      return;
    }

    const insertCat = database.prepare(
      'INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)'
    );
    insertCat.run('Audio & Studio', 'audio-studio', 'Wireless headphones and acoustic gear', 1);
    insertCat.run('Smart Wearables', 'smart-wearables', 'Minimalist watches and daily trackers', 2);
    insertCat.run('Bags & Carry', 'bags-carry', 'Full-grain leather totes and work bags', 3);
    insertCat.run('Home & Living', 'home-living', 'Modern kitchenware and countertop essentials', 4);

    const insertHero = database.prepare(
      'INSERT INTO hero_slides (title, description, image_url, button_text, button_link, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)'
    );
    insertHero.run(
      'Curated Everyday Essentials, Delivered Nationwide',
      'Thoughtfully crafted audio gear, leather carry goods, and architectural home objects built to last.',
      '/src/assets/images/hero_genie_flagship_1797089953943.jpg',
      'Explore Collection',
      '#featured-products',
      1
    );
    insertHero.run(
      'Precision Tech & Modern Living',
      'Upgrade your daily routine with minimalist smart wearables and warm countertop appliances.',
      '/src/assets/images/hero_genie_electronics_1797089955358.jpg',
      'Shop Smart Gear',
      '#featured-products',
      2
    );

    const insertPromo = database.prepare(
      'INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)'
    );
    insertPromo.run(
      'Complimentary Nationwide Delivery Above ৳2,500',
      'Every direct order ships securely across all 64 districts of Bangladesh with live order tracking.',
      '/src/assets/images/promo_genie_festival_1797089955403.jpg',
      '#featured-products',
      'Browse Featured Items',
      1
    );
    insertPromo.run(
      'New Arrivals: Signature Leather & Acoustic Editions',
      'Explore limited-batch studio headphones and structured commuter carry crafted for everyday durability.',
      '/src/assets/images/hero_genie_flagship_1797089953943.jpg',
      '#featured-products',
      'View New Arrivals',
      2
    );

    const now = new Date().toISOString();
    const getCatId = (slug: string): number | null => {
      const row = database
        .prepare('SELECT id FROM categories WHERE slug = ?')
        .get(slug) as { id: number } | undefined;
      return row ? row.id : null;
    };

    const insertProduct = database.prepare(
      `INSERT INTO products (
        name, slug, category_id, price, compare_at_price, description, details,
        images, stock, product_type, external_url, is_featured, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
    );

    insertProduct.run(
      'Forest Studio Wireless ANC Headphones',
      'forest-studio-wireless-anc-headphones',
      getCatId('audio-studio'),
      4850,
      5600,
      'Matte forest-green and brushed aluminum over-ear headphones engineered for balanced studio clarity, 40-hour battery life, and adaptive active noise cancellation.',
      JSON.stringify([
        '40mm custom acoustic drivers with deep bass response',
        'Up to 40 hours continuous playback via USB-C fast charge',
        'Memory-foam lambskin ear cushions for all-day comfort',
        'Dual-device Bluetooth 5.3 + braided 3.5mm audio cable included',
      ]),
      JSON.stringify([
        '/src/assets/images/product_audio_headphones_1797089956221.jpg',
        '/src/assets/images/hero_genie_flagship_1797089953943.jpg',
      ]),
      24,
      'direct',
      '',
      now,
      now
    );

    insertProduct.run(
      'Apex Titanium Minimalist Smartwatch',
      'apex-titanium-minimalist-smartwatch',
      getCatId('smart-wearables'),
      6200,
      7100,
      'Brushed titanium case paired with a breathable olive woven strap. Features sapphire glass, 10-day battery endurance, heart-rate monitoring, and crisp AMOLED always-on dial.',
      JSON.stringify([
        'Grade-5 brushed titanium chassis with 5ATM water resistance',
        '1.43-inch high-brightness sapphire AMOLED display',
        '10-day battery life with magnetic fast charging puck',
        '22mm quick-release woven nylon comfort strap',
      ]),
      JSON.stringify([
        '/src/assets/images/product_smart_watch_1797089954862.jpg',
        '/src/assets/images/hero_genie_electronics_1797089955358.jpg',
      ]),
      18,
      'direct',
      '',
      now,
      now
    );

    insertProduct.run(
      'Heritage Structured Leather Commuter Tote',
      'heritage-structured-leather-commuter-tote',
      getCatId('bags-carry'),
      5400,
      6200,
      'Full-grain saddle tan and deep emerald leather tote crafted with solid brass hardware, padded 15-inch laptop sleeve, and detachable shoulder strap.',
      JSON.stringify([
        'Vegetable-tanned full-grain leather exterior',
        'Fits up to 15-inch laptops in a dedicated padded divider',
        'Solid brass rivets, YKK Excella top zipper, and reinforced base',
        'Includes detachable adjustable crossbody leather strap',
      ]),
      JSON.stringify([
        '/src/assets/images/product_leather_tote_1797089955253.jpg',
        '/src/assets/images/hero_genie_flagship_1797089953943.jpg',
      ]),
      14,
      'direct',
      '',
      now,
      now
    );

    insertProduct.run(
      'Nordic Precision Pour-Over Electric Kettle',
      'nordic-precision-pour-over-electric-kettle',
      getCatId('home-living'),
      4100,
      4600,
      'Countertop matte ceramic-coated gooseneck kettle with solid oak handle and degree-by-degree PID temperature hold—available directly through our partner showroom.',
      JSON.stringify([
        '0.9L 304 stainless steel interior with matte warm finish',
        'Precision gooseneck spout for controlled pour-over flow',
        'Variable temperature control from 40°C to 100°C',
        '1200W rapid boil base with 60-minute hold mode',
      ]),
      JSON.stringify([
        '/src/assets/images/hero_genie_electronics_1797089955358.jpg',
      ]),
      12,
      'external',
      'https://example.com/nordic-kettle',
      now,
      now
    );

    upsertSetting.run('_initial_seed_done', 'true');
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

export function getPublicSettings(): PublicSettings {
  const m = getRawSettingsMap();
  return {
    site_name: m.site_name || 'GENIE BAZAR',
    site_logo: m.site_logo || '',
    announcement_enabled: m.announcement_enabled !== 'false',
    announcement_text: m.announcement_text || '',
    contact_email: m.contact_email || '',
    contact_phone: m.contact_phone || '',
    contact_address: m.contact_address || '',
    about_text: m.about_text || '',
    support_hours: m.support_hours || '',
    copyright_text: m.copyright_text || '',
    currency_symbol: m.currency_symbol || '৳',
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
  };
}

export function getAdminSettings(): AdminSettings {
  const m = getRawSettingsMap();
  return {
    ...getPublicSettings(),
    whatsapp_number: m.whatsapp_number || '',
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
  ];

  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const tx = db.transaction(() => {
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        stmt.run(key, String(updates[key]));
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

function getAnalyticsBoundaries(): {
  onlineCutoff: string;
  todayStart: string;
  weekStart: string;
  monthStart: string;
} {
  const now = new Date();
  const onlineCutoff = new Date(now.getTime() - 60 * 1000).toISOString();

  // Compute midnight in Bangladesh Standard Time (UTC+6)
  const bstOffsetMs = 6 * 60 * 60 * 1000;
  const bstNow = new Date(now.getTime() + bstOffsetMs);
  const bstMidnight = Date.UTC(
    bstNow.getUTCFullYear(),
    bstNow.getUTCMonth(),
    bstNow.getUTCDate()
  );
  const todayStart = new Date(bstMidnight - bstOffsetMs).toISOString();
  const weekStart = new Date(bstMidnight - 6 * 24 * 60 * 60 * 1000 - bstOffsetMs).toISOString();
  const monthStart = new Date(bstMidnight - 29 * 24 * 60 * 60 * 1000 - bstOffsetMs).toISOString();

  return { onlineCutoff, todayStart, weekStart, monthStart };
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
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries();

  const onlineRow = db
    .prepare(
      `SELECT COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?`
    )
    .get(onlineCutoff) as { c: number };

  const totalUniqueRow = db
    .prepare('SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions')
    .get() as { c: number };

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
    .prepare('SELECT COUNT(*) AS c FROM page_views')
    .get() as { c: number };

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
  const summary = getPublicAnalyticsSummary();
  const { onlineCutoff } = getAnalyticsBoundaries();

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
       GROUP BY view_name
       ORDER BY views DESC`
    )
    .all() as Array<Record<string, unknown>>;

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

    const vRow = db
      .prepare(
        'SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ? AND last_seen_at < ?'
      )
      .get(dayStart, dayEnd) as { c: number };
    const pvRow = db
      .prepare(
        'SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ? AND created_at < ?'
      )
      .get(dayStart, dayEnd) as { c: number };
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
  };
}

