// server/app.ts
import crypto3 from "crypto";
import "dotenv/config";
import express from "express";
import multer from "multer";

// server/auth.ts
import crypto2 from "crypto";

// server/db.ts
import crypto from "crypto";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import zlib from "zlib";

// src/types.ts
var ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled"
];
var GAMING_ZONE_GAMES = [
  {
    id: "snake",
    name: "Snake Classic",
    genre: "Arcade",
    description: "Steer the emerald serpent to collect golden fruit without hitting walls or your own tail.",
    controlsHint: "Arrow Keys, WASD, or On-Screen Pad"
  },
  {
    id: "brick-breaker",
    name: "Brick Breaker",
    genre: "Arcade",
    description: "Bounce the energy orb with your paddle to clear all emerald and gold brick tiers.",
    controlsHint: "Mouse, Touch Drag, or Left/Right Arrows"
  },
  {
    id: "2048",
    name: "2048 Slide",
    genre: "Puzzle",
    description: "Slide and merge matching numbered tiles across the 4x4 grid to forge the 2048 tile.",
    controlsHint: "Arrow Keys, Swipe, or Direction Buttons"
  },
  {
    id: "flappy-genie",
    name: "Genie Hop",
    genre: "Reflex",
    description: "Time every tap to glide safely between stacked emerald pillars and beat your best streak.",
    controlsHint: "Space, Click, or Tap Anywhere"
  },
  {
    id: "memory-match",
    name: "Memory Match",
    genre: "Brain",
    description: "Flip cards and match all 8 pairs in the fewest moves and shortest time.",
    controlsHint: "Click or Tap Any Card"
  },
  {
    id: "tic-tac-toe",
    name: "Tic-Tac-Toe AI",
    genre: "Strategy",
    description: "Challenge an adaptive tactical bot or switch to local 2-player mode on the same device.",
    controlsHint: "Click or Tap Any Open Square"
  },
  {
    id: "whack-a-mole",
    name: "Whack-a-Target",
    genre: "Reflex",
    description: "Strike popping gold targets inside the 3x3 arena before the 30-second clock expires.",
    controlsHint: "Click or Tap Active Targets"
  },
  {
    id: "space-shooter",
    name: "Space Defender",
    genre: "Action",
    description: "Pilot the Genie starfighter, dodge incoming meteors, and blast enemy squadrons.",
    controlsHint: "Arrow Keys / Touch Controls + Auto or Space Fire"
  }
];

// server/db.ts
var DATA_DIR = process.env.VERCEL ? path.resolve("/tmp", "geniebazar-data") : path.resolve(process.cwd(), "data");
var UPLOADS_DIR = path.resolve(DATA_DIR, "uploads");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
var DB_PATH = path.resolve(DATA_DIR, "geniebazar.db");
function initSchema(database) {
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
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
var db = new Database(DB_PATH);
initSchema(db);
function getDb() {
  return db;
}
var DEFAULT_SETTINGS = {
  site_name: "GENIE BAZAR",
  site_logo: "",
  announcement_enabled: "true",
  announcement_text: "\u09AC\u09C7\u09B6\u09BF \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u0995\u09B0\u09B2\u09C7 \u09B8\u09BE\u09B0\u09BE \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7 \u09AB\u09CD\u09B0\u09BF \u09A1\u09C7\u09B2\u09BF\u09AD\u09BE\u09B0\u09BF\u0964",
  whatsapp_number: process.env.WHATSAPP_NUMBER?.trim() || "",
  contact_email: "nozumuddin377@gmail.com",
  contact_phone: "+8801752621122",
  contact_address: "Matargram, Post Office Ichamati 3191, Zakiganj, Sylhet, Bangladesh.",
  about_text: "GENIE BAZAR delivers curated everyday essentials, personal tech, and handcrafted carry goods across Bangladesh with transparent order tracking and dedicated customer support.",
  support_hours: "Sat \u2013 Thu, 9:00 AM \u2013 9:00 PM BST",
  copyright_text: "\xA9 2026 GENIE BAZAR. All rights reserved.",
  currency_symbol: "\u09F3",
  delivery_fee: "80",
  free_delivery_threshold: "2500"
};
function seedDefaults(database = db) {
  const upsertSetting = database.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  const seedTx = database.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      upsertSetting.run(key, value);
    }
    const seedFlag = database.prepare("SELECT value FROM settings WHERE key = '_initial_seed_done'").get();
    if (seedFlag?.value === "true") {
      return;
    }
    const catCount = database.prepare("SELECT COUNT(*) AS count FROM categories").get().count;
    const prodCount = database.prepare("SELECT COUNT(*) AS count FROM products").get().count;
    const heroCount = database.prepare("SELECT COUNT(*) AS count FROM hero_slides").get().count;
    const promoCount = database.prepare("SELECT COUNT(*) AS count FROM promo_slides").get().count;
    if (catCount > 0 || prodCount > 0 || heroCount > 0 || promoCount > 0) {
      upsertSetting.run("_initial_seed_done", "true");
      return;
    }
    const insertCat = database.prepare(
      "INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)"
    );
    insertCat.run("Audio & Studio", "audio-studio", "Wireless headphones and acoustic gear", 1);
    insertCat.run("Smart Wearables", "smart-wearables", "Minimalist watches and daily trackers", 2);
    insertCat.run("Bags & Carry", "bags-carry", "Full-grain leather totes and work bags", 3);
    insertCat.run("Home & Living", "home-living", "Modern kitchenware and countertop essentials", 4);
    const insertHero = database.prepare(
      "INSERT INTO hero_slides (title, description, image_url, button_text, button_link, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)"
    );
    insertHero.run(
      "Curated Everyday Essentials, Delivered Nationwide",
      "Thoughtfully crafted audio gear, leather carry goods, and architectural home objects built to last.",
      "/src/assets/images/hero_genie_flagship_1797089953943.jpg",
      "Explore Collection",
      "#featured-products",
      1
    );
    insertHero.run(
      "Precision Tech & Modern Living",
      "Upgrade your daily routine with minimalist smart wearables and warm countertop appliances.",
      "/src/assets/images/hero_genie_electronics_1797089955358.jpg",
      "Shop Smart Gear",
      "#featured-products",
      2
    );
    const insertPromo = database.prepare(
      "INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)"
    );
    insertPromo.run(
      "Complimentary Nationwide Delivery Above \u09F32,500",
      "Every direct order ships securely across all 64 districts of Bangladesh with live order tracking.",
      "/src/assets/images/promo_genie_festival_1797089955403.jpg",
      "#featured-products",
      "Browse Featured Items",
      1
    );
    insertPromo.run(
      "New Arrivals: Signature Leather & Acoustic Editions",
      "Explore limited-batch studio headphones and structured commuter carry crafted for everyday durability.",
      "/src/assets/images/hero_genie_flagship_1797089953943.jpg",
      "#featured-products",
      "View New Arrivals",
      2
    );
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const getCatId = (slug) => {
      const row = database.prepare("SELECT id FROM categories WHERE slug = ?").get(slug);
      return row ? row.id : null;
    };
    const insertProduct = database.prepare(
      `INSERT INTO products (
        name, slug, category_id, price, compare_at_price, description, details,
        images, stock, product_type, external_url, is_featured, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
    );
    insertProduct.run(
      "Forest Studio Wireless ANC Headphones",
      "forest-studio-wireless-anc-headphones",
      getCatId("audio-studio"),
      4850,
      5600,
      "Matte forest-green and brushed aluminum over-ear headphones engineered for balanced studio clarity, 40-hour battery life, and adaptive active noise cancellation.",
      JSON.stringify([
        "40mm custom acoustic drivers with deep bass response",
        "Up to 40 hours continuous playback via USB-C fast charge",
        "Memory-foam lambskin ear cushions for all-day comfort",
        "Dual-device Bluetooth 5.3 + braided 3.5mm audio cable included"
      ]),
      JSON.stringify([
        "/src/assets/images/product_audio_headphones_1797089956221.jpg",
        "/src/assets/images/hero_genie_flagship_1797089953943.jpg"
      ]),
      24,
      "direct",
      "",
      now,
      now
    );
    insertProduct.run(
      "Apex Titanium Minimalist Smartwatch",
      "apex-titanium-minimalist-smartwatch",
      getCatId("smart-wearables"),
      6200,
      7100,
      "Brushed titanium case paired with a breathable olive woven strap. Features sapphire glass, 10-day battery endurance, heart-rate monitoring, and crisp AMOLED always-on dial.",
      JSON.stringify([
        "Grade-5 brushed titanium chassis with 5ATM water resistance",
        "1.43-inch high-brightness sapphire AMOLED display",
        "10-day battery life with magnetic fast charging puck",
        "22mm quick-release woven nylon comfort strap"
      ]),
      JSON.stringify([
        "/src/assets/images/product_smart_watch_1797089954862.jpg",
        "/src/assets/images/hero_genie_electronics_1797089955358.jpg"
      ]),
      18,
      "direct",
      "",
      now,
      now
    );
    insertProduct.run(
      "Heritage Structured Leather Commuter Tote",
      "heritage-structured-leather-commuter-tote",
      getCatId("bags-carry"),
      5400,
      6200,
      "Full-grain saddle tan and deep emerald leather tote crafted with solid brass hardware, padded 15-inch laptop sleeve, and detachable shoulder strap.",
      JSON.stringify([
        "Vegetable-tanned full-grain leather exterior",
        "Fits up to 15-inch laptops in a dedicated padded divider",
        "Solid brass rivets, YKK Excella top zipper, and reinforced base",
        "Includes detachable adjustable crossbody leather strap"
      ]),
      JSON.stringify([
        "/src/assets/images/product_leather_tote_1797089955253.jpg",
        "/src/assets/images/hero_genie_flagship_1797089953943.jpg"
      ]),
      14,
      "direct",
      "",
      now,
      now
    );
    insertProduct.run(
      "Nordic Precision Pour-Over Electric Kettle",
      "nordic-precision-pour-over-electric-kettle",
      getCatId("home-living"),
      4100,
      4600,
      "Countertop matte ceramic-coated gooseneck kettle with solid oak handle and degree-by-degree PID temperature hold\u2014available directly through our partner showroom.",
      JSON.stringify([
        "0.9L 304 stainless steel interior with matte warm finish",
        "Precision gooseneck spout for controlled pour-over flow",
        "Variable temperature control from 40\xB0C to 100\xB0C",
        "1200W rapid boil base with 60-minute hold mode"
      ]),
      JSON.stringify([
        "/src/assets/images/hero_genie_electronics_1797089955358.jpg"
      ]),
      12,
      "external",
      "https://example.com/nordic-kettle",
      now,
      now
    );
    upsertSetting.run("_initial_seed_done", "true");
  });
  seedTx();
}
seedDefaults(db);
function getKvConfig() {
  const url = process.env.KV_REST_API_URL?.trim() || process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim() || process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}
function isEphemeralVercelMode() {
  return Boolean(process.env.VERCEL && !getKvConfig());
}
var loadedKvVersion = "";
async function kvCommand(commands) {
  const cfg = getKvConfig();
  if (!cfg) return [];
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(commands)
  });
  if (!res.ok) {
    throw new Error(`KV sync error (${res.status})`);
  }
  return await res.json();
}
async function syncDbBeforeRead() {
  const cfg = getKvConfig();
  if (!cfg) return;
  try {
    const verResp = await kvCommand([["GET", "geniebazar:sqlite_ver"]]);
    const remoteVer = verResp[0]?.result ? String(verResp[0].result) : "";
    if (!remoteVer) {
      await persistDbAfterWrite();
      return;
    }
    if (remoteVer === loadedKvVersion) {
      return;
    }
    const snapResp = await kvCommand([["GET", "geniebazar:sqlite_v1"]]);
    const b64 = snapResp[0]?.result ? String(snapResp[0].result) : "";
    if (!b64) return;
    const rawBytes = zlib.gunzipSync(Buffer.from(b64, "base64"));
    try {
      db.close();
    } catch {
    }
    fs.writeFileSync(DB_PATH, rawBytes);
    db = new Database(DB_PATH);
    initSchema(db);
    loadedKvVersion = remoteVer;
  } catch (err) {
    console.error("KV read sync warning:", err);
  }
}
async function persistDbAfterWrite() {
  const cfg = getKvConfig();
  if (!cfg) return;
  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
    const serialized = db.serialize();
    const tempDb = new Database(serialized);
    tempDb.exec("DELETE FROM media");
    const slimBytes = tempDb.serialize();
    tempDb.close();
    const gzBase64 = zlib.gzipSync(slimBytes).toString("base64");
    const nextVer = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await kvCommand([
      ["SET", "geniebazar:sqlite_v1", gzBase64],
      ["SET", "geniebazar:sqlite_ver", nextVer]
    ]);
    loadedKvVersion = nextVer;
  } catch (err) {
    console.error("KV write sync warning:", err);
  }
}
async function saveMediaAsset(id, mimeType, buffer) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    "INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)"
  ).run(id, mimeType, buffer, now);
  const cfg = getKvConfig();
  if (cfg) {
    const payload = JSON.stringify({
      mimeType,
      b64: buffer.toString("base64")
    });
    await kvCommand([["SET", `geniebazar:media:${id}`, payload]]);
  }
}
async function getMediaAsset(id) {
  const row = db.prepare("SELECT mime_type, data FROM media WHERE id = ?").get(id);
  if (row) {
    return { mimeType: row.mime_type, data: row.data };
  }
  const cfg = getKvConfig();
  if (!cfg) return null;
  try {
    const resp = await kvCommand([["GET", `geniebazar:media:${id}`]]);
    const raw = resp[0]?.result ? String(resp[0].result) : "";
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = Buffer.from(parsed.b64, "base64");
    db.prepare(
      "INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)"
    ).run(id, parsed.mimeType, data, (/* @__PURE__ */ new Date()).toISOString());
    return { mimeType: parsed.mimeType, data };
  } catch {
    return null;
  }
}
function normalizePhone(phone) {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("880") && digits.length > 10) {
    return digits.slice(3);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "item";
}
function getRawSettingsMap() {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const map = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}
function getPublicSettings() {
  const m = getRawSettingsMap();
  return {
    site_name: m.site_name || "GENIE BAZAR",
    site_logo: m.site_logo || "",
    announcement_enabled: m.announcement_enabled !== "false",
    announcement_text: m.announcement_text || "",
    contact_email: m.contact_email || "",
    contact_phone: m.contact_phone || "",
    contact_address: m.contact_address || "",
    about_text: m.about_text || "",
    support_hours: m.support_hours || "",
    copyright_text: m.copyright_text || "",
    currency_symbol: m.currency_symbol || "\u09F3",
    delivery_fee: Number(m.delivery_fee) || 0,
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0
  };
}
function getAdminSettings() {
  const m = getRawSettingsMap();
  return {
    ...getPublicSettings(),
    whatsapp_number: m.whatsapp_number || ""
  };
}
function getWhatsAppNumber() {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'whatsapp_number'").get();
  return row ? row.value.trim() : "";
}
function updateSettings(updates) {
  const allowedKeys = [
    "site_name",
    "site_logo",
    "announcement_enabled",
    "announcement_text",
    "whatsapp_number",
    "contact_email",
    "contact_phone",
    "contact_address",
    "about_text",
    "support_hours",
    "copyright_text",
    "currency_symbol",
    "delivery_fee",
    "free_delivery_threshold"
  ];
  const stmt = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const tx = db.transaction(() => {
    for (const key of allowedKeys) {
      if (updates[key] !== void 0) {
        stmt.run(key, String(updates[key]));
      }
    }
  });
  tx();
  return getAdminSettings();
}
function mapCategory(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapHeroSlide(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description || ""),
    image_url: String(row.image_url),
    button_text: String(row.button_text || ""),
    button_link: String(row.button_link || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapPromoSlide(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle || ""),
    image_url: String(row.image_url),
    link_url: String(row.link_url || ""),
    link_text: String(row.link_text || "Explore Offer"),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function parseJsonStringArray(raw) {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
function mapProduct(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category_id: row.category_id === null ? null : Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : void 0,
    price: Number(row.price),
    compare_at_price: row.compare_at_price === null || row.compare_at_price === void 0 ? null : Number(row.compare_at_price),
    description: String(row.description || ""),
    details: parseJsonStringArray(row.details),
    images: parseJsonStringArray(row.images),
    stock: Number(row.stock || 0),
    product_type: row.product_type === "external" ? "external" : "direct",
    external_url: String(row.external_url || ""),
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  };
}
function listCategories(onlyActive = false) {
  const sql = onlyActive ? "SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC" : "SELECT * FROM categories ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all().map(mapCategory);
}
function listHeroSlides(onlyActive = false) {
  const sql = onlyActive ? "SELECT * FROM hero_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC" : "SELECT * FROM hero_slides ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all().map(mapHeroSlide);
}
function listPromoSlides(onlyActive = false) {
  const sql = onlyActive ? "SELECT * FROM promo_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC" : "SELECT * FROM promo_slides ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all().map(mapPromoSlide);
}
function listProducts(onlyActive = false) {
  const sql = onlyActive ? `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.is_active = 1
       ORDER BY p.is_featured DESC, p.id DESC` : `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       ORDER BY p.id DESC`;
  return db.prepare(sql).all().map(mapProduct);
}
function getProductById(id) {
  const row = db.prepare(
    `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`
  ).get(id);
  return row ? mapProduct(row) : null;
}
function getOrderRecord(orderId) {
  const orderRow = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
  if (!orderRow) return null;
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC").all(orderId);
  const history = db.prepare("SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC").all(orderId);
  return {
    id: Number(orderRow.id),
    order_code: String(orderRow.order_code),
    customer_name: String(orderRow.customer_name),
    customer_phone: String(orderRow.customer_phone),
    delivery_address: String(orderRow.delivery_address),
    order_notes: String(orderRow.order_notes || ""),
    subtotal: Number(orderRow.subtotal),
    delivery_fee: Number(orderRow.delivery_fee),
    total_amount: Number(orderRow.total_amount),
    status: String(orderRow.status),
    created_at: String(orderRow.created_at),
    updated_at: String(orderRow.updated_at),
    items: items.map(
      (i) => ({
        id: Number(i.id),
        order_id: Number(i.order_id),
        product_id: i.product_id === null ? null : Number(i.product_id),
        product_name: String(i.product_name),
        product_image: String(i.product_image || ""),
        unit_price: Number(i.unit_price),
        quantity: Number(i.quantity),
        line_total: Number(i.line_total)
      })
    ),
    history: history.map(
      (h) => ({
        id: Number(h.id),
        order_id: Number(h.order_id),
        status: String(h.status),
        note: String(h.note || ""),
        changed_at: String(h.changed_at)
      })
    )
  };
}
function trackOrderVerified(orderCode, phone) {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);
  if (!cleanCode || !cleanPhone) return null;
  const row = db.prepare(
    "SELECT id FROM orders WHERE UPPER(order_code) = ? AND customer_phone_normalized = ?"
  ).get(cleanCode, cleanPhone);
  if (!row) return null;
  return getOrderRecord(row.id);
}
function listAllOrders(search = "", statusFilter = "") {
  let sql = "SELECT id FROM orders WHERE 1=1";
  const params = [];
  if (statusFilter && statusFilter !== "All") {
    sql += " AND status = ?";
    params.push(statusFilter);
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    sql += " AND (order_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR delivery_address LIKE ?)";
    params.push(q, q, q, q);
  }
  sql += " ORDER BY id DESC";
  const rows = db.prepare(sql).all(...params);
  return rows.map((r) => getOrderRecord(r.id)).filter((o) => o !== null);
}
function listCustomers() {
  const rows = db.prepare(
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
  ).all();
  return rows.map((r) => ({
    customer_phone: String(r.customer_phone),
    customer_name: String(r.customer_name),
    delivery_address: String(r.delivery_address),
    order_count: Number(r.order_count),
    total_spent: Number(r.total_spent || 0),
    last_order_at: String(r.last_order_at)
  }));
}
function getAdminStats() {
  const orderStats = db.prepare(
    `SELECT
         COUNT(*) AS total_orders,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_orders,
         SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END) AS delivered_orders,
         SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END) AS total_revenue,
         COUNT(DISTINCT customer_phone_normalized) AS total_customers
       FROM orders`
  ).get();
  const prodStats = db.prepare(
    `SELECT
         COUNT(*) AS total_products,
         SUM(CASE WHEN product_type = 'direct' AND stock <= 5 THEN 1 ELSE 0 END) AS low_stock_products
       FROM products`
  ).get();
  return {
    total_orders: Number(orderStats.total_orders || 0),
    pending_orders: Number(orderStats.pending_orders || 0),
    delivered_orders: Number(orderStats.delivered_orders || 0),
    total_revenue: Number(orderStats.total_revenue || 0),
    total_products: Number(prodStats.total_products || 0),
    low_stock_products: Number(prodStats.low_stock_products || 0),
    total_customers: Number(orderStats.total_customers || 0)
  };
}
function formatVisitorCode(visitorId) {
  const hash = crypto.createHash("sha256").update(visitorId).digest("hex").slice(0, 6).toUpperCase();
  return `GB-${hash}`;
}
function getAnalyticsBoundaries() {
  const now = /* @__PURE__ */ new Date();
  const onlineCutoff = new Date(now.getTime() - 60 * 1e3).toISOString();
  const bstOffsetMs = 6 * 60 * 60 * 1e3;
  const bstNow = new Date(now.getTime() + bstOffsetMs);
  const bstMidnight = Date.UTC(
    bstNow.getUTCFullYear(),
    bstNow.getUTCMonth(),
    bstNow.getUTCDate()
  );
  const todayStart = new Date(bstMidnight - bstOffsetMs).toISOString();
  const weekStart = new Date(bstMidnight - 6 * 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
  const monthStart = new Date(bstMidnight - 29 * 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
  return { onlineCutoff, todayStart, weekStart, monthStart };
}
function recordVisitorHeartbeat(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
function recordPageView(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = db.transaction(() => {
    recordVisitorHeartbeat({
      visitorId: params.visitorId,
      sessionId: params.sessionId,
      currentView: params.viewName,
      currentGame: params.viewName === "gaming" ? params.pathDetail : "",
      deviceType: params.deviceType,
      isOnline: true
    });
    db.prepare(
      `INSERT INTO page_views (visitor_id, session_id, view_name, path_detail, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(params.visitorId, params.sessionId, params.viewName, params.pathDetail, now);
  });
  tx();
}
function recordGamePlay(params) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = db.transaction(() => {
    recordVisitorHeartbeat({
      visitorId: params.visitorId,
      sessionId: params.sessionId,
      currentView: "gaming",
      currentGame: params.gameName,
      deviceType: params.deviceType,
      isOnline: true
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
function getPublicAnalyticsSummary() {
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries();
  const onlineRow = db.prepare(
    `SELECT COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?`
  ).get(onlineCutoff);
  const totalUniqueRow = db.prepare("SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions").get();
  const todayRow = db.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?"
  ).get(todayStart);
  const weekRow = db.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?"
  ).get(weekStart);
  const monthRow = db.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ?"
  ).get(monthStart);
  const totalViewsRow = db.prepare("SELECT COUNT(*) AS c FROM page_views").get();
  const todayViewsRow = db.prepare("SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ?").get(todayStart);
  const totalGamesRow = db.prepare("SELECT COUNT(*) AS c FROM game_plays").get();
  return {
    online_visitors: Number(onlineRow.c || 0),
    total_unique_visitors: Number(totalUniqueRow.c || 0),
    today_visitors: Number(todayRow.c || 0),
    weekly_visitors: Number(weekRow.c || 0),
    monthly_visitors: Number(monthRow.c || 0),
    total_page_views: Number(totalViewsRow.c || 0),
    today_page_views: Number(todayViewsRow.c || 0),
    total_game_plays: Number(totalGamesRow.c || 0)
  };
}
function getAdminAnalytics() {
  const summary = getPublicAnalyticsSummary();
  const { onlineCutoff } = getAnalyticsBoundaries();
  const activeRows = db.prepare(
    `SELECT session_id, visitor_id, current_view, current_game, device_type, first_seen_at, last_seen_at
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ?
       ORDER BY last_seen_at DESC
       LIMIT 50`
  ).all(onlineCutoff);
  const active_sessions = activeRows.map((r) => ({
    session_id: String(r.session_id),
    visitor_code: formatVisitorCode(String(r.visitor_id)),
    current_view: String(r.current_view || "home"),
    current_game: String(r.current_game || ""),
    device_type: String(r.device_type || "desktop"),
    first_seen_at: String(r.first_seen_at),
    last_seen_at: String(r.last_seen_at)
  }));
  const rawGameStats = db.prepare(
    `SELECT
         game_id,
         COUNT(*) AS total_plays,
         COUNT(DISTINCT visitor_id) AS unique_players,
         COALESCE(MAX(score), 0) AS high_score,
         COALESCE(AVG(duration_seconds), 0) AS avg_duration_seconds,
         MAX(played_at) AS last_played_at
       FROM game_plays
       GROUP BY game_id`
  ).all();
  const activePlayersRows = db.prepare(
    `SELECT current_game, COUNT(DISTINCT visitor_id) AS c
       FROM visitor_sessions
       WHERE is_online = 1 AND last_seen_at >= ? AND current_game != ''
       GROUP BY current_game`
  ).all(onlineCutoff);
  const activeByGameName = /* @__PURE__ */ new Map();
  for (const row of activePlayersRows) {
    activeByGameName.set(String(row.current_game), Number(row.c || 0));
  }
  const statsByGameId = /* @__PURE__ */ new Map();
  for (const row of rawGameStats) {
    statsByGameId.set(String(row.game_id), row);
  }
  const game_stats = GAMING_ZONE_GAMES.map((g) => {
    const r = statsByGameId.get(g.id);
    return {
      game_id: g.id,
      game_name: g.name,
      total_plays: Number(r?.total_plays || 0),
      unique_players: Number(r?.unique_players || 0),
      high_score: Number(r?.high_score || 0),
      avg_duration_seconds: Math.round(Number(r?.avg_duration_seconds || 0)),
      active_players: activeByGameName.get(g.name) || activeByGameName.get(g.id) || 0,
      last_played_at: r?.last_played_at ? String(r.last_played_at) : null
    };
  });
  const pageRows = db.prepare(
    `SELECT
         view_name,
         COUNT(*) AS views,
         COUNT(DISTINCT visitor_id) AS unique_visitors
       FROM page_views
       GROUP BY view_name
       ORDER BY views DESC`
  ).all();
  const page_breakdown = pageRows.map((r) => ({
    view_name: String(r.view_name),
    views: Number(r.views || 0),
    unique_visitors: Number(r.unique_visitors || 0)
  }));
  const daily_traffic = [];
  const bstOffsetMs = 6 * 60 * 60 * 1e3;
  const nowBst = new Date(Date.now() + bstOffsetMs);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayUtc = Date.UTC(
      nowBst.getUTCFullYear(),
      nowBst.getUTCMonth(),
      nowBst.getUTCDate() - offset
    );
    const dayStart = new Date(dayUtc - bstOffsetMs).toISOString();
    const dayEnd = new Date(dayUtc + 24 * 60 * 60 * 1e3 - bstOffsetMs).toISOString();
    const labelDate = new Date(dayUtc).toISOString().slice(0, 10);
    const vRow = db.prepare(
      "SELECT COUNT(DISTINCT visitor_id) AS c FROM visitor_sessions WHERE last_seen_at >= ? AND last_seen_at < ?"
    ).get(dayStart, dayEnd);
    const pvRow = db.prepare(
      "SELECT COUNT(*) AS c FROM page_views WHERE created_at >= ? AND created_at < ?"
    ).get(dayStart, dayEnd);
    const gpRow = db.prepare(
      "SELECT COUNT(*) AS c FROM game_plays WHERE played_at >= ? AND played_at < ?"
    ).get(dayStart, dayEnd);
    daily_traffic.push({
      date: labelDate,
      visitors: Number(vRow.c || 0),
      page_views: Number(pvRow.c || 0),
      game_plays: Number(gpRow.c || 0)
    });
  }
  const recentPlayRows = db.prepare(
    `SELECT id, visitor_id, game_id, game_name, score, duration_seconds, played_at
       FROM game_plays
       ORDER BY id DESC
       LIMIT 15`
  ).all();
  const recent_game_plays = recentPlayRows.map((r) => ({
    id: Number(r.id),
    visitor_code: formatVisitorCode(String(r.visitor_id)),
    game_id: String(r.game_id),
    game_name: String(r.game_name),
    score: Number(r.score || 0),
    duration_seconds: Number(r.duration_seconds || 0),
    played_at: String(r.played_at)
  }));
  return {
    summary,
    active_sessions,
    game_stats,
    page_breakdown,
    daily_traffic,
    recent_game_plays
  };
}

// server/auth.ts
var RUNTIME_SESSION_SECRET = crypto2.randomBytes(32).toString("hex");
function getSessionSecret() {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (isEnvAdminConfigured()) {
    return crypto2.createHmac("sha256", "genie-bazar-env-session").update(`${process.env.ADMIN_EMAIL.trim()}:${process.env.ADMIN_PASSWORD.trim()}`).digest("hex");
  }
  return RUNTIME_SESSION_SECRET;
}
function hashSecret(secret) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(secret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifySecret(secret, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto2.scryptSync(secret, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto2.timingSafeEqual(keyBuf, derivedBuf);
}
function timingSafeTextEqual(a, b) {
  const hashA = crypto2.createHash("sha256").update(a).digest();
  const hashB = crypto2.createHash("sha256").update(b).digest();
  return crypto2.timingSafeEqual(hashA, hashB);
}
function isEnvAdminConfigured() {
  return Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
}
function hasDbAdmin() {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM admins").get();
  return row.count > 0;
}
function needsAdminBootstrap() {
  return !isEnvAdminConfigured() && !hasDbAdmin();
}
function signSessionToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  if (!timingSafeTextEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    );
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function generateRecoveryKey() {
  return crypto2.randomBytes(12).toString("hex").toUpperCase().match(/.{1,4}/g).join("-");
}
function bootstrapFirstAdmin(email, password) {
  if (!needsAdminBootstrap()) {
    throw new Error("Admin account is already initialized.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const recoveryKey = generateRecoveryKey();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const insert = getDb().prepare(
    `INSERT INTO admins (email, password_hash, recovery_key_hash, token_version, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`
  );
  const result = insert.run(
    normalizedEmail,
    hashSecret(password),
    hashSecret(recoveryKey),
    now,
    now
  );
  const token = signSessionToken({
    sub: Number(result.lastInsertRowid),
    email: normalizedEmail,
    v: 1,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: normalizedEmail, recoveryKey };
}
function authenticateAdmin(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  if (isEnvAdminConfigured()) {
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD.trim();
    if (timingSafeTextEqual(normalizedEmail, envEmail) && timingSafeTextEqual(password, envPass)) {
      const token2 = signSessionToken({
        sub: 0,
        email: envEmail,
        v: 1,
        exp: Date.now() + 1e3 * 60 * 60 * 12,
        mode: "env"
      });
      return { token: token2, email: envEmail };
    }
    return null;
  }
  const admin = getDb().prepare("SELECT * FROM admins WHERE LOWER(email) = ?").get(normalizedEmail);
  if (!admin) return null;
  if (!verifySecret(password, admin.password_hash)) return null;
  const token = signSessionToken({
    sub: admin.id,
    email: admin.email,
    v: admin.token_version,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: admin.email };
}
function startPasswordReset(email, recoveryKey) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanKey = recoveryKey.trim();
  const admin = getDb().prepare("SELECT * FROM admins WHERE LOWER(email) = ?").get(normalizedEmail);
  if (!admin) return null;
  const envResetKey = process.env.ADMIN_RESET_KEY?.trim();
  const envResetMatches = envResetKey ? timingSafeTextEqual(cleanKey, envResetKey) : false;
  const dbResetMatches = verifySecret(cleanKey.toUpperCase(), admin.recovery_key_hash) || verifySecret(cleanKey, admin.recovery_key_hash);
  if (!envResetMatches && !dbResetMatches) {
    return null;
  }
  const rawResetToken = crypto2.randomBytes(24).toString("hex");
  const tokenHash = crypto2.createHash("sha256").update(rawResetToken).digest("hex");
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1e3);
  getDb().prepare(
    "INSERT INTO password_resets (admin_id, token_hash, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)"
  ).run(admin.id, tokenHash, expires.toISOString(), now.toISOString());
  return rawResetToken;
}
function completePasswordReset(email, resetToken, newPassword) {
  const normalizedEmail = email.trim().toLowerCase();
  const database = getDb();
  const admin = database.prepare("SELECT * FROM admins WHERE LOWER(email) = ?").get(normalizedEmail);
  if (!admin) return false;
  const tokenHash = crypto2.createHash("sha256").update(resetToken.trim()).digest("hex");
  const resetRow = database.prepare(
    `SELECT * FROM password_resets
       WHERE admin_id = ? AND token_hash = ? AND used = 0
       ORDER BY id DESC LIMIT 1`
  ).get(admin.id, tokenHash);
  if (!resetRow) return false;
  if (new Date(resetRow.expires_at).getTime() < Date.now()) return false;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const tx = database.transaction(() => {
    database.prepare(
      "UPDATE admins SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?"
    ).run(hashSecret(newPassword), now, admin.id);
    database.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(resetRow.id);
  });
  tx();
  return true;
}
function changeAdminPassword(adminId, currentPassword, newPassword) {
  const database = getDb();
  const admin = database.prepare("SELECT * FROM admins WHERE id = ?").get(adminId);
  if (!admin) return false;
  if (!verifySecret(currentPassword, admin.password_hash)) return false;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  database.prepare(
    "UPDATE admins SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?"
  ).run(hashSecret(newPassword), now, admin.id);
  return true;
}
function rotateRecoveryKey(adminId) {
  const database = getDb();
  const admin = database.prepare("SELECT * FROM admins WHERE id = ?").get(adminId);
  if (!admin) return null;
  const nextKey = generateRecoveryKey();
  database.prepare("UPDATE admins SET recovery_key_hash = ?, updated_at = ? WHERE id = ?").run(
    hashSecret(nextKey),
    (/* @__PURE__ */ new Date()).toISOString(),
    admin.id
  );
  return nextKey;
}
function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Invalid or expired session" });
    return;
  }
  if (payload.mode === "env") {
    if (!isEnvAdminConfigured()) {
      res.status(401).json({ error: "Session expired" });
      return;
    }
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    if (!timingSafeTextEqual(payload.email, envEmail)) {
      res.status(401).json({ error: "Session expired" });
      return;
    }
    req.admin = { id: 0, email: envEmail, mode: "env" };
    next();
    return;
  }
  const admin = getDb().prepare("SELECT id, email, token_version FROM admins WHERE id = ?").get(payload.sub);
  if (!admin || admin.token_version !== payload.v) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  req.admin = { id: admin.id, email: admin.email, mode: "db" };
  next();
}

// server/app.ts
import { EventEmitter } from "events";
import path2 from "path";
import fs2 from "fs";
var analyticsEvents = new EventEmitter();
analyticsEvents.setMaxListeners(100);
function cleanAnalyticsId(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 64);
}
function cleanAnalyticsText(raw, maxLen = 64) {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, maxLen);
}
function cleanDeviceType(raw) {
  if (raw === "mobile" || raw === "tablet") return raw;
  return "desktop";
}
function sanitizeLinkUrl(raw, allowAnchor = true) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (allowAnchor && trimmed.startsWith("#")) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}
var MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif"
};
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (MIME_TO_EXT[file.mimetype.toLowerCase()]) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, WebP, and GIF images are supported."));
    }
  }
});
function generateOrderCode() {
  const now = /* @__PURE__ */ new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const suffix = crypto3.randomInt(1e3, 9999);
  return `GB-${yy}${mm}-${suffix}`;
}
function createApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "2mb" }));
  app2.use(express.urlencoded({ extended: true }));
  app2.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
  app2.use("/api/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
  app2.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });
  app2.get("/api/media/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!/^[a-zA-Z0-9._-]{1,120}$/.test(id)) {
      res.status(400).json({ error: "Invalid media ID" });
      return;
    }
    const asset = await getMediaAsset(id);
    if (!asset) {
      res.status(404).json({ error: "Image not found" });
      return;
    }
    res.setHeader("Content-Type", asset.mimeType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(asset.data);
  });
  app2.use("/api", async (req, _res, next) => {
    if (req.path === "/health" || req.path.startsWith("/media/") || req.path === "/analytics/stream") {
      next();
      return;
    }
    try {
      await syncDbBeforeRead();
      next();
    } catch (err) {
      next(err);
    }
  });
  const broadcastAnalytics = () => {
    try {
      const summary = getPublicAnalyticsSummary();
      analyticsEvents.emit("update", summary);
    } catch {
    }
  };
  app2.get("/api/analytics/public", (_req, res) => {
    res.json({ summary: getPublicAnalyticsSummary() });
  });
  app2.get("/api/analytics/stream", (req, res) => {
    if (process.env.VERCEL) {
      res.status(204).end();
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const sendSummary = (summary = getPublicAnalyticsSummary()) => {
      res.write(`event: summary
data: ${JSON.stringify(summary)}

`);
    };
    sendSummary();
    const onUpdate = (summary) => {
      sendSummary(summary);
    };
    analyticsEvents.on("update", onUpdate);
    const keepAlive = setInterval(() => {
      res.write(": keepalive\n\n");
    }, 25e3);
    req.on("close", () => {
      clearInterval(keepAlive);
      analyticsEvents.off("update", onUpdate);
    });
  });
  app2.post(
    "/api/analytics/heartbeat",
    express.text({ type: "text/plain", limit: "32kb" }),
    async (req, res) => {
      let body = {};
      if (typeof req.body === "string") {
        try {
          body = JSON.parse(req.body);
        } catch {
          body = {};
        }
      } else if (req.body && typeof req.body === "object") {
        body = req.body;
      }
      const visitorId = cleanAnalyticsId(body.visitor_id);
      const sessionId = cleanAnalyticsId(body.session_id);
      if (!visitorId || !sessionId) {
        res.status(400).json({ error: "Invalid visitor session." });
        return;
      }
      const currentView = cleanAnalyticsText(body.current_view || "home", 32) || "home";
      const currentGame = cleanAnalyticsText(body.current_game || "", 64);
      const deviceType = cleanDeviceType(body.device_type);
      const isOnline = body.is_online !== false;
      recordVisitorHeartbeat({
        visitorId,
        sessionId,
        currentView,
        currentGame,
        deviceType,
        isOnline
      });
      if (!isOnline) {
        await persistDbAfterWrite();
      }
      broadcastAnalytics();
      res.json({ summary: getPublicAnalyticsSummary() });
    }
  );
  app2.post("/api/analytics/pageview", async (req, res) => {
    const body = req.body || {};
    const visitorId = cleanAnalyticsId(body.visitor_id);
    const sessionId = cleanAnalyticsId(body.session_id);
    if (!visitorId || !sessionId) {
      res.status(400).json({ error: "Invalid visitor session." });
      return;
    }
    const viewName = cleanAnalyticsText(body.view_name || "home", 32) || "home";
    const pathDetail = cleanAnalyticsText(body.path_detail || "", 80);
    const deviceType = cleanDeviceType(body.device_type);
    recordPageView({
      visitorId,
      sessionId,
      viewName,
      pathDetail,
      deviceType
    });
    await persistDbAfterWrite();
    broadcastAnalytics();
    res.json({ summary: getPublicAnalyticsSummary() });
  });
  app2.post("/api/analytics/gameplay", async (req, res) => {
    const body = req.body || {};
    const visitorId = cleanAnalyticsId(body.visitor_id);
    const sessionId = cleanAnalyticsId(body.session_id);
    const gameId = cleanAnalyticsText(body.game_id, 40);
    const gameMeta = GAMING_ZONE_GAMES.find((g) => g.id === gameId);
    if (!visitorId || !sessionId || !gameMeta) {
      res.status(400).json({ error: "Invalid gameplay payload." });
      return;
    }
    const score = Number.isFinite(Number(body.score)) ? Number(body.score) : 0;
    const durationSeconds = Number.isFinite(Number(body.duration_seconds)) ? Number(body.duration_seconds) : 0;
    const completed = Boolean(body.completed);
    const deviceType = cleanDeviceType(body.device_type);
    recordGamePlay({
      visitorId,
      sessionId,
      gameId: gameMeta.id,
      gameName: gameMeta.name,
      score,
      durationSeconds,
      completed,
      deviceType
    });
    await persistDbAfterWrite();
    broadcastAnalytics();
    res.json({ summary: getPublicAnalyticsSummary() });
  });
  app2.get("/api/storefront", (_req, res) => {
    res.json({
      settings: getPublicSettings(),
      categories: listCategories(true),
      heroSlides: listHeroSlides(true),
      promoSlides: listPromoSlides(true),
      products: listProducts(true)
    });
  });
  app2.get("/api/products/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid product ID" });
      return;
    }
    const product = getProductById(id);
    if (!product || !product.is_active) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const related = listProducts(true).filter((p) => p.id !== product.id).sort((a, b) => {
      const aMatch = a.category_id === product.category_id ? 1 : 0;
      const bMatch = b.category_id === product.category_id ? 1 : 0;
      return bMatch - aMatch;
    }).slice(0, 4);
    res.json({ product, related });
  });
  app2.post("/api/orders", async (req, res) => {
    const body = req.body || {};
    const customerName = typeof body.customer_name === "string" ? body.customer_name.trim() : "";
    const customerPhone = typeof body.customer_phone === "string" ? body.customer_phone.trim() : "";
    const deliveryAddress = typeof body.delivery_address === "string" ? body.delivery_address.trim() : "";
    const orderNotes = typeof body.order_notes === "string" ? body.order_notes.trim() : "";
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (customerName.length < 2) {
      res.status(400).json({ error: "Please enter your full name." });
      return;
    }
    const normalizedPhone = normalizePhone(customerPhone);
    if (normalizedPhone.length < 6) {
      res.status(400).json({ error: "Please enter a valid phone number." });
      return;
    }
    if (deliveryAddress.length < 5) {
      res.status(400).json({ error: "Please enter your full delivery address." });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: "Your cart is empty." });
      return;
    }
    const parsedItems = [];
    for (const item of rawItems) {
      const pid = Number(item?.product_id);
      const qty = Number(item?.quantity);
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 99) {
        res.status(400).json({ error: "Invalid cart item quantity." });
        return;
      }
      parsedItems.push({ product_id: pid, quantity: qty });
    }
    const settings = getPublicSettings();
    const database = getDb();
    try {
      const createdOrderId = database.transaction(() => {
        let subtotal = 0;
        const lineItems = [];
        for (const reqItem of parsedItems) {
          const product = getProductById(reqItem.product_id);
          if (!product || !product.is_active) {
            throw new Error("One of the selected products is no longer available.");
          }
          if (product.product_type !== "direct") {
            throw new Error(
              `"${product.name}" must be purchased via its external partner link.`
            );
          }
          if (product.stock < reqItem.quantity) {
            throw new Error(
              `Only ${product.stock} unit(s) left in stock for "${product.name}".`
            );
          }
          const lineTotal = Number((product.price * reqItem.quantity).toFixed(2));
          subtotal += lineTotal;
          lineItems.push({
            product_id: product.id,
            product_name: product.name,
            product_image: product.images[0] || "",
            unit_price: product.price,
            quantity: reqItem.quantity,
            line_total: lineTotal
          });
          database.prepare(
            "UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?"
          ).run(reqItem.quantity, (/* @__PURE__ */ new Date()).toISOString(), product.id);
        }
        const qualifiesFreeDelivery = settings.free_delivery_threshold > 0 && subtotal >= settings.free_delivery_threshold;
        const deliveryFee = qualifiesFreeDelivery ? 0 : settings.delivery_fee;
        const totalAmount = Number((subtotal + deliveryFee).toFixed(2));
        let orderCode = generateOrderCode();
        while (database.prepare("SELECT id FROM orders WHERE order_code = ?").get(orderCode)) {
          orderCode = generateOrderCode();
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const insertOrder = database.prepare(
          `INSERT INTO orders (
              order_code, customer_name, customer_phone, customer_phone_normalized,
              delivery_address, order_notes, subtotal, delivery_fee, total_amount,
              status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
        ).run(
          orderCode,
          customerName,
          customerPhone,
          normalizedPhone,
          deliveryAddress,
          orderNotes,
          subtotal,
          deliveryFee,
          totalAmount,
          now,
          now
        );
        const orderId = Number(insertOrder.lastInsertRowid);
        const insertItem = database.prepare(
          `INSERT INTO order_items (
            order_id, product_id, product_name, product_image, unit_price, quantity, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const li of lineItems) {
          insertItem.run(
            orderId,
            li.product_id,
            li.product_name,
            li.product_image,
            li.unit_price,
            li.quantity,
            li.line_total
          );
        }
        database.prepare(
          `INSERT INTO order_status_history (order_id, status, note, changed_at)
           VALUES (?, 'Pending', 'Order placed on website checkout', ?)`
        ).run(orderId, now);
        return orderId;
      })();
      await persistDbAfterWrite();
      const order = getOrderRecord(createdOrderId);
      const whatsappRaw = getWhatsAppNumber();
      const whatsappDigits = whatsappRaw.replace(/[^\d]/g, "");
      let whatsappUrl = "";
      if (whatsappDigits) {
        const itemLines = order.items.map(
          (i) => `- ${i.product_name} x${i.quantity} (${settings.currency_symbol}${i.line_total})`
        ).join("\n");
        const message = [
          `Hello ${settings.site_name}, I have placed an order:`,
          `Order ID: ${order.order_code}`,
          `Name: ${order.customer_name}`,
          `Phone: ${order.customer_phone}`,
          `Address: ${order.delivery_address}`,
          `Items:
${itemLines}`,
          `Total: ${settings.currency_symbol}${order.total_amount}`
        ].join("\n\n");
        whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
          message
        )}`;
      }
      res.status(201).json({
        order,
        whatsapp_number: whatsappRaw,
        whatsapp_url: whatsappUrl
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to place order.";
      res.status(400).json({ error: message });
    }
  });
  app2.post("/api/orders/track", (req, res) => {
    const orderCode = typeof req.body?.order_code === "string" ? req.body.order_code : "";
    const phone = typeof req.body?.phone === "string" ? req.body.phone : "";
    if (!orderCode.trim() || !phone.trim()) {
      res.status(400).json({
        error: "Both Order ID and the phone number used at checkout are required."
      });
      return;
    }
    const order = trackOrderVerified(orderCode, phone);
    if (!order) {
      res.status(404).json({
        error: "No matching order found. Please verify your Order ID and phone number."
      });
      return;
    }
    res.json({ order });
  });
  app2.get("/api/admin/auth/status", (_req, res) => {
    res.json({
      needsBootstrap: needsAdminBootstrap(),
      envConfigured: isEnvAdminConfigured(),
      ephemeral: isEphemeralVercelMode()
    });
  });
  app2.post("/api/admin/bootstrap", async (req, res) => {
    if (!needsAdminBootstrap()) {
      res.status(403).json({ error: "Admin account is already initialized." });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please enter a valid admin email address." });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters long." });
      return;
    }
    try {
      const result = bootstrapFirstAdmin(email, password);
      await persistDbAfterWrite();
      res.status(201).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Bootstrap failed.";
      res.status(400).json({ error: message });
    }
  });
  app2.post("/api/admin/login", (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email.trim() || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const session = authenticateAdmin(email, password);
    if (!session) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    res.json(session);
  });
  app2.post("/api/admin/forgot-password", async (req, res) => {
    if (isEnvAdminConfigured()) {
      res.status(400).json({
        error: "Admin credentials are managed via server environment Secrets. Update ADMIN_PASSWORD in your environment settings."
      });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const recoveryKey = typeof req.body?.recovery_key === "string" ? req.body.recovery_key : "";
    if (!email.trim() || !recoveryKey.trim()) {
      res.status(400).json({ error: "Admin email and Master Recovery Key are required." });
      return;
    }
    const resetToken = startPasswordReset(email, recoveryKey);
    if (!resetToken) {
      res.status(401).json({ error: "Invalid email or Master Recovery Key." });
      return;
    }
    await persistDbAfterWrite();
    res.json({ resetToken });
  });
  app2.post("/api/admin/reset-password", async (req, res) => {
    if (isEnvAdminConfigured()) {
      res.status(400).json({ error: "Managed by environment secrets." });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const resetToken = typeof req.body?.reset_token === "string" ? req.body.reset_token : "";
    const newPassword = typeof req.body?.new_password === "string" ? req.body.new_password : "";
    if (newPassword.length < 8) {
      res.status(400).json({ error: "New password must be at least 8 characters long." });
      return;
    }
    const ok = completePasswordReset(email, resetToken, newPassword);
    if (!ok) {
      res.status(400).json({ error: "Reset token is invalid or has expired." });
      return;
    }
    await persistDbAfterWrite();
    res.json({ ok: true });
  });
  app2.get("/api/admin/me", requireAdmin, (req, res) => {
    res.json({ admin: req.admin });
  });
  app2.post(
    "/api/admin/change-password",
    requireAdmin,
    async (req, res) => {
      if (req.admin?.mode === "env") {
        res.status(400).json({
          error: "Credentials managed by server Secrets cannot be changed from UI."
        });
        return;
      }
      const currentPassword = typeof req.body?.current_password === "string" ? req.body.current_password : "";
      const newPassword = typeof req.body?.new_password === "string" ? req.body.new_password : "";
      if (newPassword.length < 8) {
        res.status(400).json({ error: "New password must be at least 8 characters." });
        return;
      }
      const ok = changeAdminPassword(req.admin.id, currentPassword, newPassword);
      if (!ok) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }
      await persistDbAfterWrite();
      const reAuth = authenticateAdmin(req.admin.email, newPassword);
      res.json({ ok: true, token: reAuth?.token || "" });
    }
  );
  app2.post(
    "/api/admin/rotate-recovery-key",
    requireAdmin,
    async (req, res) => {
      if (req.admin?.mode === "env") {
        res.status(400).json({ error: "Not available in environment-managed mode." });
        return;
      }
      const recoveryKey = rotateRecoveryKey(req.admin.id);
      if (!recoveryKey) {
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      await persistDbAfterWrite();
      res.json({ recoveryKey });
    }
  );
  app2.post("/api/admin/upload", requireAdmin, (req, res) => {
    upload.single("image")(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "Image upload failed." });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: "No image file provided." });
        return;
      }
      try {
        const ext = MIME_TO_EXT[req.file.mimetype.toLowerCase()] || ".jpg";
        const mediaId = `${crypto3.randomUUID()}${ext}`;
        await saveMediaAsset(mediaId, req.file.mimetype, req.file.buffer);
        if (!process.env.VERCEL) {
          fs2.writeFileSync(path2.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error: saveErr instanceof Error ? saveErr.message : "Unable to save image."
        });
      }
    });
  });
  app2.get("/api/admin/overview", requireAdmin, (_req, res) => {
    res.json({
      stats: getAdminStats(),
      settings: getAdminSettings(),
      categories: listCategories(false),
      heroSlides: listHeroSlides(false),
      promoSlides: listPromoSlides(false),
      products: listProducts(false),
      orders: listAllOrders(),
      customers: listCustomers(),
      analyticsSummary: getPublicAnalyticsSummary(),
      persistenceMode: isEphemeralVercelMode() ? "ephemeral" : "persistent"
    });
  });
  app2.get("/api/admin/analytics", requireAdmin, (_req, res) => {
    res.json(getAdminAnalytics());
  });
  app2.get("/api/admin/settings", requireAdmin, (_req, res) => {
    res.json({ settings: getAdminSettings() });
  });
  app2.put("/api/admin/settings", requireAdmin, async (req, res) => {
    const b = req.body || {};
    const next = updateSettings({
      site_name: typeof b.site_name === "string" ? b.site_name.trim() || "GENIE BAZAR" : void 0,
      site_logo: typeof b.site_logo === "string" ? sanitizeLinkUrl(b.site_logo, false) : void 0,
      announcement_enabled: b.announcement_enabled !== void 0 ? Boolean(b.announcement_enabled) : void 0,
      announcement_text: typeof b.announcement_text === "string" ? b.announcement_text.trim() : void 0,
      whatsapp_number: typeof b.whatsapp_number === "string" ? b.whatsapp_number.trim() : void 0,
      contact_email: typeof b.contact_email === "string" ? b.contact_email.trim() : void 0,
      contact_phone: typeof b.contact_phone === "string" ? b.contact_phone.trim() : void 0,
      contact_address: typeof b.contact_address === "string" ? b.contact_address.trim() : void 0,
      about_text: typeof b.about_text === "string" ? b.about_text.trim() : void 0,
      support_hours: typeof b.support_hours === "string" ? b.support_hours.trim() : void 0,
      copyright_text: typeof b.copyright_text === "string" ? b.copyright_text.trim() : void 0,
      currency_symbol: typeof b.currency_symbol === "string" ? b.currency_symbol.trim() || "\u09F3" : void 0,
      delivery_fee: b.delivery_fee !== void 0 ? Math.max(0, Number(b.delivery_fee) || 0) : void 0,
      free_delivery_threshold: b.free_delivery_threshold !== void 0 ? Math.max(0, Number(b.free_delivery_threshold) || 0) : void 0
    });
    await persistDbAfterWrite();
    res.json({ settings: next, publicSettings: getPublicSettings() });
  });
  app2.post("/api/admin/categories", requireAdmin, async (req, res) => {
    const database = getDb();
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const isActive = req.body?.is_active !== false ? 1 : 0;
    if (!name) {
      res.status(400).json({ error: "Category name is required." });
      return;
    }
    let slug = slugify(name);
    if (database.prepare("SELECT id FROM categories WHERE slug = ?").get(slug)) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }
    const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories").get().m;
    database.prepare(
      "INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)"
    ).run(name, slug, description, maxOrder + 1, isActive);
    await persistDbAfterWrite();
    res.status(201).json({ categories: listCategories(false) });
  });
  app2.put("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const isActive = req.body?.is_active !== false ? 1 : 0;
    if (!Number.isInteger(id) || !name) {
      res.status(400).json({ error: "Valid category ID and name are required." });
      return;
    }
    getDb().prepare(
      "UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?"
    ).run(name, description, isActive, id);
    await persistDbAfterWrite();
    res.json({ categories: listCategories(false) });
  });
  app2.delete("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    getDb().prepare("DELETE FROM categories WHERE id = ?").run(id);
    await persistDbAfterWrite();
    res.json({ categories: listCategories(false) });
  });
  app2.post("/api/admin/hero-slides", requireAdmin, async (req, res) => {
    const database = getDb();
    const b = req.body || {};
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const description = typeof b.description === "string" ? b.description.trim() : "";
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const buttonText = typeof b.button_text === "string" ? b.button_text.trim() : "";
    const buttonLink = sanitizeLinkUrl(b.button_link, true);
    const isActive = b.is_active !== false ? 1 : 0;
    if (!title || !imageUrl) {
      res.status(400).json({ error: "Slide heading and image are required." });
      return;
    }
    const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM hero_slides").get().m;
    database.prepare(
      `INSERT INTO hero_slides (title, description, image_url, button_text, button_link, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      title,
      description,
      imageUrl,
      buttonText,
      buttonLink,
      maxOrder + 1,
      isActive
    );
    await persistDbAfterWrite();
    res.status(201).json({ heroSlides: listHeroSlides(false) });
  });
  app2.put("/api/admin/hero-slides/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const description = typeof b.description === "string" ? b.description.trim() : "";
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const buttonText = typeof b.button_text === "string" ? b.button_text.trim() : "";
    const buttonLink = sanitizeLinkUrl(b.button_link, true);
    const isActive = b.is_active !== false ? 1 : 0;
    if (!Number.isInteger(id) || !title || !imageUrl) {
      res.status(400).json({ error: "Valid slide ID, heading, and image are required." });
      return;
    }
    getDb().prepare(
      `UPDATE hero_slides
       SET title = ?, description = ?, image_url = ?, button_text = ?, button_link = ?, is_active = ?
       WHERE id = ?`
    ).run(title, description, imageUrl, buttonText, buttonLink, isActive, id);
    await persistDbAfterWrite();
    res.json({ heroSlides: listHeroSlides(false) });
  });
  app2.delete("/api/admin/hero-slides/:id", requireAdmin, async (req, res) => {
    getDb().prepare("DELETE FROM hero_slides WHERE id = ?").run(Number(req.params.id));
    await persistDbAfterWrite();
    res.json({ heroSlides: listHeroSlides(false) });
  });
  app2.post("/api/admin/hero-slides/reorder", requireAdmin, async (req, res) => {
    const database = getDb();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    const stmt = database.prepare("UPDATE hero_slides SET sort_order = ? WHERE id = ?");
    database.transaction(() => {
      ids.forEach((id, idx) => {
        if (Number.isInteger(id)) stmt.run(idx + 1, id);
      });
    })();
    await persistDbAfterWrite();
    res.json({ heroSlides: listHeroSlides(false) });
  });
  app2.post("/api/admin/promo-slides", requireAdmin, async (req, res) => {
    const database = getDb();
    const b = req.body || {};
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const subtitle = typeof b.subtitle === "string" ? b.subtitle.trim() : "";
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const linkUrl = sanitizeLinkUrl(b.link_url, true);
    const linkText = typeof b.link_text === "string" ? b.link_text.trim() : "";
    const isActive = b.is_active !== false ? 1 : 0;
    if (!title || !imageUrl) {
      res.status(400).json({ error: "Promo title and image are required." });
      return;
    }
    const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM promo_slides").get().m;
    database.prepare(
      `INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(title, subtitle, imageUrl, linkUrl, linkText, maxOrder + 1, isActive);
    await persistDbAfterWrite();
    res.status(201).json({ promoSlides: listPromoSlides(false) });
  });
  app2.put("/api/admin/promo-slides/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const subtitle = typeof b.subtitle === "string" ? b.subtitle.trim() : "";
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const linkUrl = sanitizeLinkUrl(b.link_url, true);
    const linkText = typeof b.link_text === "string" ? b.link_text.trim() : "";
    const isActive = b.is_active !== false ? 1 : 0;
    if (!Number.isInteger(id) || !title || !imageUrl) {
      res.status(400).json({ error: "Valid promo ID, title, and image are required." });
      return;
    }
    getDb().prepare(
      `UPDATE promo_slides
       SET title = ?, subtitle = ?, image_url = ?, link_url = ?, link_text = ?, is_active = ?
       WHERE id = ?`
    ).run(title, subtitle, imageUrl, linkUrl, linkText, isActive, id);
    await persistDbAfterWrite();
    res.json({ promoSlides: listPromoSlides(false) });
  });
  app2.delete("/api/admin/promo-slides/:id", requireAdmin, async (req, res) => {
    getDb().prepare("DELETE FROM promo_slides WHERE id = ?").run(Number(req.params.id));
    await persistDbAfterWrite();
    res.json({ promoSlides: listPromoSlides(false) });
  });
  app2.post("/api/admin/promo-slides/reorder", requireAdmin, async (req, res) => {
    const database = getDb();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    const stmt = database.prepare("UPDATE promo_slides SET sort_order = ? WHERE id = ?");
    database.transaction(() => {
      ids.forEach((id, idx) => {
        if (Number.isInteger(id)) stmt.run(idx + 1, id);
      });
    })();
    await persistDbAfterWrite();
    res.json({ promoSlides: listPromoSlides(false) });
  });
  app2.post("/api/admin/products", requireAdmin, async (req, res) => {
    const database = getDb();
    const b = req.body || {};
    const name = typeof b.name === "string" ? b.name.trim() : "";
    const categoryId = b.category_id ? Number(b.category_id) : null;
    const price = Number(b.price);
    const compareAtPrice = b.compare_at_price !== null && b.compare_at_price !== void 0 && b.compare_at_price !== "" ? Number(b.compare_at_price) : null;
    const description = typeof b.description === "string" ? b.description.trim() : "";
    const details = Array.isArray(b.details) ? b.details.map((d) => String(d).trim()).filter(Boolean) : [];
    const images = Array.isArray(b.images) ? b.images.map((img) => sanitizeLinkUrl(img, false)).filter(Boolean) : [];
    const stock = Math.max(0, Math.floor(Number(b.stock) || 0));
    const productType = b.product_type === "external" ? "external" : "direct";
    const externalUrl = productType === "external" ? sanitizeLinkUrl(b.external_url, false) : "";
    const isFeatured = b.is_featured !== false ? 1 : 0;
    const isActive = b.is_active !== false ? 1 : 0;
    if (!name || !Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: "Product name and valid price are required." });
      return;
    }
    if (productType === "external" && !externalUrl) {
      res.status(400).json({
        error: "External products require a valid http/https destination link."
      });
      return;
    }
    let slug = slugify(name);
    if (database.prepare("SELECT id FROM products WHERE slug = ?").get(slug)) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    database.prepare(
      `INSERT INTO products (
        name, slug, category_id, price, compare_at_price, description, details,
        images, stock, product_type, external_url, is_featured, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      name,
      slug,
      categoryId,
      price,
      compareAtPrice,
      description,
      JSON.stringify(details),
      JSON.stringify(images),
      stock,
      productType,
      externalUrl,
      isFeatured,
      isActive,
      now,
      now
    );
    await persistDbAfterWrite();
    res.status(201).json({ products: listProducts(false), stats: getAdminStats() });
  });
  app2.put("/api/admin/products/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = getProductById(id);
    if (!existing) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const name = typeof b.name === "string" ? b.name.trim() : existing.name;
    const categoryId = b.category_id !== void 0 ? b.category_id ? Number(b.category_id) : null : existing.category_id;
    const price = b.price !== void 0 ? Number(b.price) : existing.price;
    const compareAtPrice = b.compare_at_price !== void 0 ? b.compare_at_price === null || b.compare_at_price === "" ? null : Number(b.compare_at_price) : existing.compare_at_price;
    const description = typeof b.description === "string" ? b.description.trim() : existing.description;
    const details = Array.isArray(b.details) ? b.details.map((d) => String(d).trim()).filter(Boolean) : existing.details;
    const images = Array.isArray(b.images) ? b.images.map((img) => sanitizeLinkUrl(img, false)).filter(Boolean) : existing.images;
    const stock = b.stock !== void 0 ? Math.max(0, Math.floor(Number(b.stock) || 0)) : existing.stock;
    const productType = b.product_type === "external" ? "external" : "direct";
    const externalUrl = productType === "external" ? sanitizeLinkUrl(b.external_url, false) : "";
    const isFeatured = b.is_featured !== void 0 ? b.is_featured ? 1 : 0 : existing.is_featured ? 1 : 0;
    const isActive = b.is_active !== void 0 ? b.is_active ? 1 : 0 : existing.is_active ? 1 : 0;
    if (!name || !Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: "Valid name and price are required." });
      return;
    }
    if (productType === "external" && !externalUrl) {
      res.status(400).json({ error: "External products require a valid http/https URL." });
      return;
    }
    getDb().prepare(
      `UPDATE products
       SET name = ?, category_id = ?, price = ?, compare_at_price = ?, description = ?,
           details = ?, images = ?, stock = ?, product_type = ?, external_url = ?,
           is_featured = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      name,
      categoryId,
      price,
      compareAtPrice,
      description,
      JSON.stringify(details),
      JSON.stringify(images),
      stock,
      productType,
      externalUrl,
      isFeatured,
      isActive,
      (/* @__PURE__ */ new Date()).toISOString(),
      id
    );
    await persistDbAfterWrite();
    res.json({ products: listProducts(false), stats: getAdminStats() });
  });
  app2.patch("/api/admin/products/:id/stock", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const stock = Math.max(0, Math.floor(Number(req.body?.stock) || 0));
    getDb().prepare("UPDATE products SET stock = ?, updated_at = ? WHERE id = ?").run(
      stock,
      (/* @__PURE__ */ new Date()).toISOString(),
      id
    );
    await persistDbAfterWrite();
    res.json({ products: listProducts(false), stats: getAdminStats() });
  });
  app2.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
    getDb().prepare("DELETE FROM products WHERE id = ?").run(Number(req.params.id));
    await persistDbAfterWrite();
    res.json({ products: listProducts(false), stats: getAdminStats() });
  });
  app2.get("/api/admin/orders", requireAdmin, (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    res.json({ orders: listAllOrders(search, status) });
  });
  app2.patch("/api/admin/orders/:id/status", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const status = typeof req.body?.status === "string" ? req.body.status : null;
    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (!status || !ORDER_STATUSES.includes(status)) {
      res.status(400).json({ error: "Invalid order status." });
      return;
    }
    const existing = getOrderRecord(id);
    if (!existing) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const database = getDb();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    database.transaction(() => {
      database.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(
        status,
        now,
        id
      );
      database.prepare(
        "INSERT INTO order_status_history (order_id, status, note, changed_at) VALUES (?, ?, ?, ?)"
      ).run(id, status, note || `Status updated to ${status}`, now);
    })();
    await persistDbAfterWrite();
    res.json({
      order: getOrderRecord(id),
      orders: listAllOrders(),
      stats: getAdminStats()
    });
  });
  app2.get("/api/admin/customers", requireAdmin, (_req, res) => {
    res.json({ customers: listCustomers() });
  });
  return app2;
}

// server/vercel-entry.ts
var app = createApp();
var vercel_entry_default = app;
export {
  vercel_entry_default as default
};
