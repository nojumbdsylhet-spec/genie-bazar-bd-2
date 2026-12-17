// server/app.ts
import crypto4 from "crypto";
import "dotenv/config";
import { EventEmitter } from "events";
import express from "express";
import fs2 from "fs";
import multer from "multer";
import path2 from "path";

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

// server/auth.ts
import crypto2 from "crypto";

// server/db.ts
import crypto from "crypto";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import zlib from "zlib";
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
var kvAuthFailed = false;
function getKvConfig() {
  if (kvAuthFailed) return null;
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
  return await res.json();
}
async function syncDbBeforeRead() {
  const cfg = getKvConfig();
  if (!cfg) return;
  try {
    const verResp = await kvCommand([["GET", "geniebazar:sqlite_ver"]]);
    if (kvAuthFailed || verResp.length === 0) return;
    const remoteVer = verResp[0]?.result ? String(verResp[0].result) : "";
    if (!remoteVer) {
      await persistDbAfterWrite();
      return;
    }
    if (remoteVer === loadedKvVersion) {
      return;
    }
    const snapResp = await kvCommand([["GET", "geniebazar:sqlite_v1"]]);
    if (kvAuthFailed || snapResp.length === 0) return;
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
    console.warn("KV read sync warning:", err);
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
    if (!kvAuthFailed) {
      loadedKvVersion = nextVer;
    }
  } catch (err) {
    console.warn("KV write sync warning:", err);
  }
}
async function saveMediaAsset(id, mimeType, buffer) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(
    "INSERT OR REPLACE INTO media (id, mime_type, data, created_at) VALUES (?, ?, ?, ?)"
  ).run(id, mimeType, buffer, now);
  const cfg = getKvConfig();
  if (cfg) {
    try {
      const payload = JSON.stringify({
        mimeType,
        b64: buffer.toString("base64")
      });
      await kvCommand([["SET", `geniebazar:media:${id}`, payload]]);
    } catch (err) {
      console.warn("KV media write warning:", err);
    }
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

// server/supabaseClient.ts
import { createClient } from "@supabase/supabase-js";
var cachedAdminClient = null;
var cachedAnonClient = null;
function getSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "").trim();
  return { url, anonKey, serviceRoleKey };
}
function detectSupabaseKeyRole(key) {
  if (!key) return "missing";
  if (key.startsWith("sb_publishable_")) return "publishable";
  if (key.startsWith("sb_secret_")) return "secret";
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8")
      );
      if (payload?.role) return String(payload.role);
    } catch {
    }
  }
  return "unknown";
}
function isServiceRoleKeyMismatched() {
  const { serviceRoleKey } = getSupabaseEnv();
  if (!serviceRoleKey) return false;
  const role = detectSupabaseKeyRole(serviceRoleKey);
  return role === "anon" || role === "publishable";
}
function isSupabaseConfigured() {
  const { url, anonKey, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && (serviceRoleKey || anonKey));
}
function hasSupabaseServiceRole() {
  const { url, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && serviceRoleKey && !isServiceRoleKeyMismatched());
}
function getSupabaseAnon() {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) return null;
  if (!cachedAnonClient) {
    cachedAnonClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  return cachedAnonClient;
}
function getSupabaseAdmin() {
  const { url, serviceRoleKey } = getSupabaseEnv();
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase server credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are required for database writes."
    );
  }
  if (isServiceRoleKeyMismatched()) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is currently set to an anon/publishable key. Replace it with your Supabase Secret / service_role key from Project Settings \u2192 API."
    );
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  return cachedAdminClient;
}
function getSupabaseReader() {
  if (hasSupabaseServiceRole()) {
    return getSupabaseAdmin();
  }
  const anon = getSupabaseAnon();
  if (!anon) {
    throw new Error(
      "Supabase configuration is missing (SUPABASE_URL and SUPABASE_ANON_KEY)."
    );
  }
  return anon;
}
var schemaReadyCached = false;
var lastSchemaCheckAt = 0;
var lastSchemaDiagnostic = "";
function getLastSchemaDiagnostic() {
  return lastSchemaDiagnostic;
}
async function isSupabaseSchemaReady(force = false) {
  if (!isSupabaseConfigured()) return false;
  if (schemaReadyCached) return true;
  const now = Date.now();
  if (!force && now - lastSchemaCheckAt < 5e3) {
    return false;
  }
  lastSchemaCheckAt = now;
  if (isServiceRoleKeyMismatched()) {
    lastSchemaDiagnostic = "SUPABASE_SERVICE_ROLE_KEY is set to a Publishable/Anon key instead of the Secret/service_role key.";
    return false;
  }
  try {
    if (hasSupabaseServiceRole()) {
      const admin = getSupabaseAdmin();
      const tables2 = [
        { name: "store_settings", col: "key" },
        { name: "categories", col: "id" },
        { name: "banners", col: "id" },
        { name: "products", col: "id" },
        { name: "orders", col: "id" },
        { name: "admins", col: "id" }
      ];
      const results2 = await Promise.all(
        tables2.map((t) => admin.from(t.name).select(t.col).limit(1))
      );
      const failures2 = results2.map(
        (r, i) => r.error || r.status < 200 || r.status >= 300 ? `${tables2[i].name}: ${r.error?.message || `HTTP ${r.status}`}` : null
      ).filter((x) => Boolean(x));
      if (failures2.length === 0) {
        schemaReadyCached = true;
        lastSchemaDiagnostic = "";
        return true;
      }
      lastSchemaDiagnostic = failures2[0];
      return false;
    }
    const reader = getSupabaseReader();
    const tables = [
      { name: "store_settings", col: "key" },
      { name: "categories", col: "id" },
      { name: "banners", col: "id" },
      { name: "products", col: "id" }
    ];
    const results = await Promise.all(
      tables.map((t) => reader.from(t.name).select(t.col).limit(1))
    );
    const failures = results.map(
      (r, i) => r.error || r.status < 200 || r.status >= 300 ? `${tables[i].name}: ${r.error?.message || `HTTP ${r.status}`}` : null
    ).filter((x) => Boolean(x));
    if (failures.length === 0) {
      schemaReadyCached = true;
      lastSchemaDiagnostic = "";
      return true;
    }
    lastSchemaDiagnostic = failures[0];
  } catch (err) {
    lastSchemaDiagnostic = err instanceof Error ? err.message : "Unable to reach Supabase.";
  }
  return false;
}

// server/supabaseStore.ts
import crypto3 from "crypto";
var DEFAULT_SETTINGS2 = {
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
function throwSupabaseError(context, err) {
  const rawMsg = err && typeof err === "object" && "message" in err ? String(err.message) : "Database operation failed.";
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  console.error(`[Supabase:${context}]`, err);
  if (code === "PGRST205" || code === "42P01" || rawMsg.includes("schema cache") || rawMsg.includes("does not exist")) {
    throw new Error(
      "Supabase database tables are not created yet. Open Supabase Dashboard \u2192 SQL Editor, run supabase/schema.sql, and then click Retry.",
      { cause: err }
    );
  }
  throw new Error(rawMsg, { cause: err });
}
function parseJsonArrayField(val) {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}
function mapCategory2(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ""),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapHeroSlide2(row) {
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
function mapPromoSlide2(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle || row.description || ""),
    image_url: String(row.image_url),
    link_url: String(row.button_link || ""),
    link_text: String(row.button_text || "Explore Offer"),
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active)
  };
}
function mapProduct2(row) {
  const relCat = row.categories;
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category_id: row.category_id === null || row.category_id === void 0 ? null : Number(row.category_id),
    category_name: relCat?.name ? String(relCat.name) : row.category_name ? String(row.category_name) : void 0,
    price: Number(row.price),
    compare_at_price: row.compare_at_price === null || row.compare_at_price === void 0 ? null : Number(row.compare_at_price),
    description: String(row.description || ""),
    details: parseJsonArrayField(row.details),
    images: parseJsonArrayField(row.images),
    stock: Number(row.stock || 0),
    product_type: row.product_type === "external" ? "external" : "direct",
    external_url: String(row.external_url || ""),
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || "")
  };
}
async function getRawSettingsMap2(includePrivate = false) {
  const client = includePrivate ? getSupabaseAdmin() : getSupabaseReader();
  let query = client.from("store_settings").select("key, value");
  if (!includePrivate) {
    query = query.neq("key", "whatsapp_number").neq("key", "_initial_seed_done");
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("getRawSettingsMap", error);
  const map = { ...DEFAULT_SETTINGS2 };
  if (!includePrivate) {
    delete map.whatsapp_number;
  }
  for (const row of data || []) {
    if (row.key) {
      map[String(row.key)] = String(row.value ?? "");
    }
  }
  return map;
}
async function getPublicSettings2() {
  const m = await getRawSettingsMap2(false);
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
async function getAdminSettings2() {
  const m = await getRawSettingsMap2(true);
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
    free_delivery_threshold: Number(m.free_delivery_threshold) || 0,
    whatsapp_number: m.whatsapp_number || ""
  };
}
async function getWhatsAppNumber2() {
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("store_settings").select("value").eq("key", "whatsapp_number").maybeSingle();
  if (error) throwSupabaseError("getWhatsAppNumber", error);
  return data?.value ? String(data.value).trim() : DEFAULT_SETTINGS2.whatsapp_number;
}
async function updateSettings2(updates) {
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
  const rows = [];
  const now = (/* @__PURE__ */ new Date()).toISOString();
  for (const key of allowedKeys) {
    if (updates[key] !== void 0) {
      rows.push({ key, value: String(updates[key]), updated_at: now });
    }
  }
  if (rows.length > 0) {
    const client = getSupabaseAdmin();
    const { error } = await client.from("store_settings").upsert(rows, { onConflict: "key" });
    if (error) throwSupabaseError("updateSettings", error);
  }
  return getAdminSettings2();
}
async function listCategories2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("categories").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listCategories", error);
  return (data || []).map((r) => mapCategory2(r));
}
async function createCategory(name, description, isActive) {
  const client = getSupabaseAdmin();
  let slug = slugify(name);
  const { data: existing } = await client.from("categories").select("id").eq("slug", slug).maybeSingle();
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const { data: maxRow } = await client.from("categories").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const nextOrder = Number(maxRow?.sort_order || 0) + 1;
  const { error } = await client.from("categories").insert({
    name,
    slug,
    description,
    sort_order: nextOrder,
    is_active: isActive
  });
  if (error) throwSupabaseError("createCategory", error);
  return listCategories2(false);
}
async function updateCategory(id, name, description, isActive) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("categories").update({
    name,
    description,
    is_active: isActive,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id);
  if (error) throwSupabaseError("updateCategory", error);
  return listCategories2(false);
}
async function deleteCategory(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("categories").delete().eq("id", id);
  if (error) throwSupabaseError("deleteCategory", error);
  return listCategories2(false);
}
async function listHeroSlides2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("banners").select("*").eq("banner_type", "hero").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listHeroSlides", error);
  return (data || []).map((r) => mapHeroSlide2(r));
}
async function createHeroSlide(input) {
  const client = getSupabaseAdmin();
  const { data: maxRow } = await client.from("banners").select("sort_order").eq("banner_type", "hero").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await client.from("banners").insert({
    banner_type: "hero",
    title: input.title,
    subtitle: "",
    description: input.description,
    image_url: input.image_url,
    button_text: input.button_text,
    button_link: input.button_link,
    sort_order: Number(maxRow?.sort_order || 0) + 1,
    is_active: input.is_active
  });
  if (error) throwSupabaseError("createHeroSlide", error);
  return listHeroSlides2(false);
}
async function updateHeroSlide(id, input) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").update({
    title: input.title,
    description: input.description,
    image_url: input.image_url,
    button_text: input.button_text,
    button_link: input.button_link,
    is_active: input.is_active,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id).eq("banner_type", "hero");
  if (error) throwSupabaseError("updateHeroSlide", error);
  return listHeroSlides2(false);
}
async function deleteHeroSlide(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").delete().eq("id", id).eq("banner_type", "hero");
  if (error) throwSupabaseError("deleteHeroSlide", error);
  return listHeroSlides2(false);
}
async function reorderHeroSlides(ids) {
  const client = getSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 1) {
    if (!Number.isInteger(ids[i])) continue;
    const { error } = await client.from("banners").update({ sort_order: i + 1, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", ids[i]).eq("banner_type", "hero");
    if (error) throwSupabaseError("reorderHeroSlides", error);
  }
  return listHeroSlides2(false);
}
async function listPromoSlides2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("banners").select("*").eq("banner_type", "promo").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listPromoSlides", error);
  return (data || []).map((r) => mapPromoSlide2(r));
}
async function createPromoSlide(input) {
  const client = getSupabaseAdmin();
  const { data: maxRow } = await client.from("banners").select("sort_order").eq("banner_type", "promo").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await client.from("banners").insert({
    banner_type: "promo",
    title: input.title,
    subtitle: input.subtitle,
    description: input.subtitle,
    image_url: input.image_url,
    button_text: input.link_text,
    button_link: input.link_url,
    sort_order: Number(maxRow?.sort_order || 0) + 1,
    is_active: input.is_active
  });
  if (error) throwSupabaseError("createPromoSlide", error);
  return listPromoSlides2(false);
}
async function updatePromoSlide(id, input) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").update({
    title: input.title,
    subtitle: input.subtitle,
    description: input.subtitle,
    image_url: input.image_url,
    button_text: input.link_text,
    button_link: input.link_url,
    is_active: input.is_active,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id).eq("banner_type", "promo");
  if (error) throwSupabaseError("updatePromoSlide", error);
  return listPromoSlides2(false);
}
async function deletePromoSlide(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("banners").delete().eq("id", id).eq("banner_type", "promo");
  if (error) throwSupabaseError("deletePromoSlide", error);
  return listPromoSlides2(false);
}
async function reorderPromoSlides(ids) {
  const client = getSupabaseAdmin();
  for (let i = 0; i < ids.length; i += 1) {
    if (!Number.isInteger(ids[i])) continue;
    const { error } = await client.from("banners").update({ sort_order: i + 1, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", ids[i]).eq("banner_type", "promo");
    if (error) throwSupabaseError("reorderPromoSlides", error);
  }
  return listPromoSlides2(false);
}
async function listProducts2(onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("products").select("*, categories(name)");
  if (onlyActive) {
    query = query.eq("is_active", true).order("is_featured", { ascending: false }).order("id", { ascending: false });
  } else {
    query = query.order("id", { ascending: false });
  }
  const { data, error } = await query;
  if (error) throwSupabaseError("listProducts", error);
  return (data || []).map((r) => mapProduct2(r));
}
async function getProductById2(id, onlyActive = false) {
  const client = onlyActive ? getSupabaseReader() : getSupabaseAdmin();
  let query = client.from("products").select("*, categories(name)").eq("id", id);
  if (onlyActive) {
    query = query.eq("is_active", true);
  }
  const { data, error } = await query.maybeSingle();
  if (error) throwSupabaseError("getProductById", error);
  return data ? mapProduct2(data) : null;
}
async function createProduct(input) {
  const client = getSupabaseAdmin();
  let slug = slugify(input.name);
  const { data: existing } = await client.from("products").select("id").eq("slug", slug).maybeSingle();
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { error } = await client.from("products").insert({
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
    updated_at: now
  });
  if (error) throwSupabaseError("createProduct", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
async function updateProduct(id, input) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("products").update({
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
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", id);
  if (error) throwSupabaseError("updateProduct", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
async function updateProductStock(id, stock) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("products").update({ stock, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", id);
  if (error) throwSupabaseError("updateProductStock", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
async function deleteProduct(id) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("products").delete().eq("id", id);
  if (error) throwSupabaseError("deleteProduct", error);
  const [products, stats] = await Promise.all([listProducts2(false), getAdminStats2()]);
  return { products, stats };
}
function mapOrderRow(row, items, history) {
  return {
    id: Number(row.id),
    order_code: String(row.order_code),
    customer_name: String(row.customer_name),
    customer_phone: String(row.customer_phone),
    delivery_address: String(row.delivery_address),
    order_notes: String(row.order_notes || ""),
    subtotal: Number(row.subtotal),
    delivery_fee: Number(row.delivery_fee),
    total_amount: Number(row.total_amount),
    status: String(row.status),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    items: items.map(
      (i) => ({
        id: Number(i.id),
        order_id: Number(i.order_id),
        product_id: i.product_id === null || i.product_id === void 0 ? null : Number(i.product_id),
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
async function getOrderRecord2(orderId) {
  const client = getSupabaseAdmin();
  const { data: orderRow, error } = await client.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throwSupabaseError("getOrderRecord", error);
  if (!orderRow) return null;
  const [itemsRes, historyRes] = await Promise.all([
    client.from("order_items").select("*").eq("order_id", orderId).order("id", { ascending: true }),
    client.from("order_status_history").select("*").eq("order_id", orderId).order("id", { ascending: true })
  ]);
  if (itemsRes.error) throwSupabaseError("getOrderRecord.items", itemsRes.error);
  if (historyRes.error) throwSupabaseError("getOrderRecord.history", historyRes.error);
  return mapOrderRow(
    orderRow,
    itemsRes.data || [],
    historyRes.data || []
  );
}
async function createOrder(input) {
  const client = getSupabaseAdmin();
  let orderCode = input.orderCodeGenerator();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: dup } = await client.from("orders").select("id").eq("order_code", orderCode).maybeSingle();
    if (!dup) break;
    orderCode = input.orderCodeGenerator();
  }
  const { data: orderId, error } = await client.rpc("create_geniebazar_order", {
    p_order_code: orderCode,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_customer_phone_normalized: input.normalizedPhone,
    p_delivery_address: input.deliveryAddress,
    p_order_notes: input.orderNotes,
    p_items: input.items,
    p_delivery_fee: input.deliveryFee,
    p_free_delivery_threshold: input.freeDeliveryThreshold
  });
  if (error) {
    throw new Error(error.message || "Unable to place order.");
  }
  const created = await getOrderRecord2(Number(orderId));
  if (!created) {
    throw new Error("Order created but could not be loaded.");
  }
  return created;
}
async function trackOrderVerified2(orderCode, phone) {
  const cleanCode = orderCode.trim().toUpperCase();
  const cleanPhone = normalizePhone(phone);
  if (!cleanCode || !cleanPhone) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("orders").select("id").ilike("order_code", cleanCode).eq("customer_phone_normalized", cleanPhone).maybeSingle();
  if (error) throwSupabaseError("trackOrderVerified", error);
  if (!data) return null;
  return getOrderRecord2(Number(data.id));
}
async function listAllOrders2(search = "", statusFilter = "") {
  const client = getSupabaseAdmin();
  let query = client.from("orders").select("*").order("id", { ascending: false });
  if (statusFilter && statusFilter !== "All") {
    query = query.eq("status", statusFilter);
  }
  if (search.trim()) {
    const q = search.trim().replace(/[,%()]/g, "");
    if (q) {
      query = query.or(
        `order_code.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%,delivery_address.ilike.%${q}%`
      );
    }
  }
  const { data: ordersData, error } = await query;
  if (error) throwSupabaseError("listAllOrders", error);
  const rows = ordersData || [];
  if (rows.length === 0) return [];
  const orderIds = rows.map((r) => Number(r.id));
  const [itemsRes, historyRes] = await Promise.all([
    client.from("order_items").select("*").in("order_id", orderIds).order("id", { ascending: true }),
    client.from("order_status_history").select("*").in("order_id", orderIds).order("id", { ascending: true })
  ]);
  if (itemsRes.error) throwSupabaseError("listAllOrders.items", itemsRes.error);
  if (historyRes.error) throwSupabaseError("listAllOrders.history", historyRes.error);
  const itemsByOrder = /* @__PURE__ */ new Map();
  for (const item of itemsRes.data || []) {
    const oid = Number(item.order_id);
    if (!itemsByOrder.has(oid)) itemsByOrder.set(oid, []);
    itemsByOrder.get(oid).push(item);
  }
  const historyByOrder = /* @__PURE__ */ new Map();
  for (const h of historyRes.data || []) {
    const oid = Number(h.order_id);
    if (!historyByOrder.has(oid)) historyByOrder.set(oid, []);
    historyByOrder.get(oid).push(h);
  }
  return rows.map(
    (r) => mapOrderRow(
      r,
      itemsByOrder.get(Number(r.id)) || [],
      historyByOrder.get(Number(r.id)) || []
    )
  );
}
async function updateOrderStatus(orderId, status, note = "") {
  const client = getSupabaseAdmin();
  const { error } = await client.rpc("update_geniebazar_order_status", {
    p_order_id: orderId,
    p_status: status,
    p_note: note
  });
  if (error) {
    throw new Error(error.message || "Unable to update order status.");
  }
  const [order, orders, stats] = await Promise.all([
    getOrderRecord2(orderId),
    listAllOrders2(),
    getAdminStats2()
  ]);
  if (!order) {
    throw new Error("Order not found.");
  }
  return { order, orders, stats };
}
async function listCustomers2() {
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false });
  if (error) throwSupabaseError("listCustomers", error);
  return (data || []).map((r) => ({
    customer_phone: String(r.customer_phone),
    customer_name: String(r.customer_name),
    delivery_address: String(r.delivery_address),
    order_count: Number(r.order_count || 0),
    total_spent: Number(r.total_spent || 0),
    last_order_at: String(r.last_order_at || r.created_at || "")
  }));
}
async function getAdminStats2() {
  const client = getSupabaseAdmin();
  const [ordersRes, productsRes, customersRes] = await Promise.all([
    client.from("orders").select("status, total_amount"),
    client.from("products").select("product_type, stock"),
    client.from("customers").select("id", { count: "exact", head: true })
  ]);
  if (ordersRes.error) throwSupabaseError("getAdminStats.orders", ordersRes.error);
  if (productsRes.error) throwSupabaseError("getAdminStats.products", productsRes.error);
  if (customersRes.error) throwSupabaseError("getAdminStats.customers", customersRes.error);
  const orders = ordersRes.data || [];
  const products = productsRes.data || [];
  let pending = 0;
  let delivered = 0;
  let revenue = 0;
  for (const o of orders) {
    if (o.status === "Pending") pending += 1;
    if (o.status === "Delivered") delivered += 1;
    if (o.status !== "Cancelled") revenue += Number(o.total_amount || 0);
  }
  const lowStock = products.filter(
    (p) => p.product_type === "direct" && Number(p.stock || 0) <= 5
  ).length;
  return {
    total_orders: orders.length,
    pending_orders: pending,
    delivered_orders: delivered,
    total_revenue: Number(revenue.toFixed(2)),
    total_products: products.length,
    low_stock_products: lowStock,
    total_customers: Number(customersRes.count || 0)
  };
}
async function saveMediaAsset2(id, mimeType, buffer) {
  const client = getSupabaseAdmin();
  const { error } = await client.from("media").upsert(
    {
      id,
      mime_type: mimeType,
      data_base64: buffer.toString("base64"),
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    },
    { onConflict: "id" }
  );
  if (error) throwSupabaseError("saveMediaAsset", error);
}
async function getMediaAsset2(id) {
  const client = getSupabaseReader();
  const { data, error } = await client.from("media").select("mime_type, data_base64").eq("id", id).maybeSingle();
  if (error) throwSupabaseError("getMediaAsset", error);
  if (!data) return null;
  return {
    mimeType: String(data.mime_type),
    data: Buffer.from(String(data.data_base64), "base64")
  };
}
async function hasDbAdmin2() {
  if (!hasSupabaseServiceRole()) return false;
  const client = getSupabaseAdmin();
  const { count, error } = await client.from("admins").select("id", { count: "exact", head: true });
  if (error) throwSupabaseError("hasDbAdmin", error);
  return Number(count || 0) > 0;
}
async function needsAdminBootstrap2() {
  if (isEnvAdminConfigured()) return false;
  if (!hasSupabaseServiceRole()) return false;
  return !await hasDbAdmin2();
}
async function bootstrapFirstAdmin2(email, password) {
  if (!await needsAdminBootstrap2()) {
    throw new Error("Admin account is already initialized.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const recoveryKey = generateRecoveryKey();
  const client = getSupabaseAdmin();
  let authUserId = null;
  try {
    const createdUser = await client.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true
    });
    if (createdUser.data?.user?.id) {
      authUserId = createdUser.data.user.id;
    }
  } catch {
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { data, error } = await client.from("admins").insert({
    auth_user_id: authUserId,
    email: normalizedEmail,
    password_hash: hashSecret(password),
    recovery_key_hash: hashSecret(recoveryKey),
    token_version: 1,
    is_active: true,
    created_at: now,
    updated_at: now
  }).select("id").single();
  if (error) throwSupabaseError("bootstrapFirstAdmin", error);
  const token = signSessionToken({
    sub: Number(data.id),
    email: normalizedEmail,
    v: 1,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: normalizedEmail, recoveryKey };
}
async function authenticateAdmin2(email, password) {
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
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("admins").select("*").ilike("email", normalizedEmail).eq("is_active", true).maybeSingle();
  if (error) throwSupabaseError("authenticateAdmin", error);
  const admin = data;
  if (!admin) return null;
  let valid = verifySecret(password, admin.password_hash);
  if (!valid) {
    const anon = getSupabaseAnon();
    if (anon) {
      const authRes = await anon.auth.signInWithPassword({
        email: normalizedEmail,
        password
      });
      if (!authRes.error && authRes.data?.user) {
        valid = true;
        await client.from("admins").update({
          auth_user_id: authRes.data.user.id,
          password_hash: hashSecret(password),
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }).eq("id", admin.id);
      }
    }
  }
  if (!valid) return null;
  const token = signSessionToken({
    sub: admin.id,
    email: admin.email,
    v: admin.token_version,
    exp: Date.now() + 1e3 * 60 * 60 * 12,
    mode: "db"
  });
  return { token, email: admin.email };
}
async function verifyBearerAdminToken(token) {
  const payload = verifySessionToken(token);
  if (!payload) return null;
  if (payload.mode === "env") {
    if (!isEnvAdminConfigured()) return null;
    const envEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
    if (!timingSafeTextEqual(payload.email, envEmail)) return null;
    return { id: 0, email: envEmail, mode: "env" };
  }
  if (!hasSupabaseServiceRole()) return null;
  const client = getSupabaseAdmin();
  const { data, error } = await client.from("admins").select("id, email, token_version, is_active").eq("id", payload.sub).maybeSingle();
  if (error || !data || !data.is_active) return null;
  if (Number(data.token_version) !== payload.v) return null;
  return { id: Number(data.id), email: String(data.email), mode: "db" };
}
async function startPasswordReset2(email, recoveryKey) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanKey = recoveryKey.trim();
  const client = getSupabaseAdmin();
  const { data: admin, error } = await client.from("admins").select("*").ilike("email", normalizedEmail).eq("is_active", true).maybeSingle();
  if (error) throwSupabaseError("startPasswordReset", error);
  if (!admin) return null;
  const typed = admin;
  const envResetKey = process.env.ADMIN_RESET_KEY?.trim();
  const envResetMatches = envResetKey ? timingSafeTextEqual(cleanKey, envResetKey) : false;
  const dbResetMatches = verifySecret(cleanKey.toUpperCase(), typed.recovery_key_hash) || verifySecret(cleanKey, typed.recovery_key_hash);
  if (!envResetMatches && !dbResetMatches) return null;
  const rawResetToken = crypto3.randomBytes(24).toString("hex");
  const tokenHash = crypto3.createHash("sha256").update(rawResetToken).digest("hex");
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1e3);
  const { error: insErr } = await client.from("password_resets").insert({
    admin_id: typed.id,
    token_hash: tokenHash,
    expires_at: expires.toISOString(),
    used: false,
    created_at: now.toISOString()
  });
  if (insErr) throwSupabaseError("startPasswordReset.insert", insErr);
  return rawResetToken;
}
async function completePasswordReset2(email, resetToken, newPassword) {
  const normalizedEmail = email.trim().toLowerCase();
  const client = getSupabaseAdmin();
  const { data: admin } = await client.from("admins").select("*").ilike("email", normalizedEmail).eq("is_active", true).maybeSingle();
  if (!admin) return false;
  const typed = admin;
  const tokenHash = crypto3.createHash("sha256").update(resetToken.trim()).digest("hex");
  const { data: resetRow } = await client.from("password_resets").select("id, expires_at").eq("admin_id", typed.id).eq("token_hash", tokenHash).eq("used", false).order("id", { ascending: false }).limit(1).maybeSingle();
  if (!resetRow) return false;
  if (new Date(String(resetRow.expires_at)).getTime() < Date.now()) return false;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { error: updErr } = await client.from("admins").update({
    password_hash: hashSecret(newPassword),
    token_version: Number(typed.token_version) + 1,
    updated_at: now
  }).eq("id", typed.id);
  if (updErr) throwSupabaseError("completePasswordReset", updErr);
  await client.from("password_resets").update({ used: true }).eq("id", resetRow.id);
  if (typed.auth_user_id) {
    try {
      await client.auth.admin.updateUserById(typed.auth_user_id, {
        password: newPassword
      });
    } catch {
    }
  }
  return true;
}
async function changeAdminPassword2(adminId, currentPassword, newPassword) {
  const client = getSupabaseAdmin();
  const { data: admin } = await client.from("admins").select("*").eq("id", adminId).maybeSingle();
  if (!admin) return false;
  const typed = admin;
  if (!verifySecret(currentPassword, typed.password_hash)) return false;
  const { error } = await client.from("admins").update({
    password_hash: hashSecret(newPassword),
    token_version: Number(typed.token_version) + 1,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", typed.id);
  if (error) throwSupabaseError("changeAdminPassword", error);
  if (typed.auth_user_id) {
    try {
      await client.auth.admin.updateUserById(typed.auth_user_id, {
        password: newPassword
      });
    } catch {
    }
  }
  return true;
}
async function rotateRecoveryKey2(adminId) {
  const client = getSupabaseAdmin();
  const { data: admin } = await client.from("admins").select("id").eq("id", adminId).maybeSingle();
  if (!admin) return null;
  const nextKey = generateRecoveryKey();
  const { error } = await client.from("admins").update({
    recovery_key_hash: hashSecret(nextKey),
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("id", adminId);
  if (error) throwSupabaseError("rotateRecoveryKey", error);
  return nextKey;
}
function formatVisitorCode2(visitorId) {
  const hash = crypto3.createHash("sha256").update(visitorId).digest("hex").slice(0, 6).toUpperCase();
  return `GB-${hash}`;
}
function getAnalyticsBoundaries2() {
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
async function recordVisitorHeartbeat2(params) {
  if (!hasSupabaseServiceRole()) return;
  const client = getSupabaseAdmin();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { data: existing } = await client.from("visitor_sessions").select("session_id").eq("session_id", params.sessionId).maybeSingle();
  if (existing) {
    await client.from("visitor_sessions").update({
      last_seen_at: now,
      is_online: params.isOnline,
      current_view: params.currentView,
      current_game: params.currentGame,
      device_type: params.deviceType
    }).eq("session_id", params.sessionId);
  } else {
    await client.from("visitor_sessions").insert({
      session_id: params.sessionId,
      visitor_id: params.visitorId,
      first_seen_at: now,
      last_seen_at: now,
      is_online: params.isOnline,
      current_view: params.currentView,
      current_game: params.currentGame,
      device_type: params.deviceType
    });
  }
}
async function recordPageView2(params) {
  if (!hasSupabaseServiceRole()) return;
  await recordVisitorHeartbeat2({
    visitorId: params.visitorId,
    sessionId: params.sessionId,
    currentView: params.viewName,
    currentGame: params.viewName === "gaming" ? params.pathDetail : "",
    deviceType: params.deviceType,
    isOnline: true
  });
  const client = getSupabaseAdmin();
  await client.from("page_views").insert({
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    view_name: params.viewName,
    path_detail: params.pathDetail,
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  });
}
async function recordGamePlay2(params) {
  if (!hasSupabaseServiceRole()) return;
  await recordVisitorHeartbeat2({
    visitorId: params.visitorId,
    sessionId: params.sessionId,
    currentView: "gaming",
    currentGame: params.gameName,
    deviceType: params.deviceType,
    isOnline: true
  });
  const client = getSupabaseAdmin();
  await client.from("game_plays").insert({
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    game_id: params.gameId,
    game_name: params.gameName,
    score: Math.max(0, Math.floor(params.score)),
    duration_seconds: Math.max(0, Math.floor(params.durationSeconds)),
    completed: params.completed,
    played_at: (/* @__PURE__ */ new Date()).toISOString()
  });
}
async function getPublicAnalyticsSummary2() {
  if (!hasSupabaseServiceRole()) {
    return {
      online_visitors: 1,
      total_unique_visitors: 1,
      today_visitors: 1,
      weekly_visitors: 1,
      monthly_visitors: 1,
      total_page_views: 0,
      today_page_views: 0,
      total_game_plays: 0
    };
  }
  const client = getSupabaseAdmin();
  const { onlineCutoff, todayStart, weekStart, monthStart } = getAnalyticsBoundaries2();
  const [sessionsRes, totalViewsRes, todayViewsRes, totalGamesRes] = await Promise.all([
    client.from("visitor_sessions").select("visitor_id, last_seen_at, is_online"),
    client.from("page_views").select("id", { count: "exact", head: true }),
    client.from("page_views").select("id", { count: "exact", head: true }).gte("created_at", todayStart),
    client.from("game_plays").select("id", { count: "exact", head: true })
  ]);
  const sessions = sessionsRes.data || [];
  const onlineSet = /* @__PURE__ */ new Set();
  const allUniqueSet = /* @__PURE__ */ new Set();
  const todaySet = /* @__PURE__ */ new Set();
  const weekSet = /* @__PURE__ */ new Set();
  const monthSet = /* @__PURE__ */ new Set();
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
    total_game_plays: Number(totalGamesRes.count || 0)
  };
}
async function getAdminAnalytics2() {
  const client = getSupabaseAdmin();
  const summary = await getPublicAnalyticsSummary2();
  const { onlineCutoff } = getAnalyticsBoundaries2();
  const [sessionsRes, pageViewsRes, gamePlaysRes] = await Promise.all([
    client.from("visitor_sessions").select("*").order("last_seen_at", { ascending: false }),
    client.from("page_views").select("visitor_id, view_name, created_at"),
    client.from("game_plays").select("*").order("id", { ascending: false })
  ]);
  const allSessions = sessionsRes.data || [];
  const allPageViews = pageViewsRes.data || [];
  const allGamePlays = gamePlaysRes.data || [];
  const active_sessions = allSessions.filter((r) => Boolean(r.is_online) && String(r.last_seen_at) >= onlineCutoff).slice(0, 50).map((r) => ({
    session_id: String(r.session_id),
    visitor_code: formatVisitorCode2(String(r.visitor_id)),
    current_view: String(r.current_view || "home"),
    current_game: String(r.current_game || ""),
    device_type: String(r.device_type || "desktop"),
    first_seen_at: String(r.first_seen_at),
    last_seen_at: String(r.last_seen_at)
  }));
  const activeByGameName = /* @__PURE__ */ new Map();
  for (const r of allSessions) {
    if (Boolean(r.is_online) && String(r.last_seen_at) >= onlineCutoff && r.current_game) {
      const gName = String(r.current_game);
      if (!activeByGameName.has(gName)) activeByGameName.set(gName, /* @__PURE__ */ new Set());
      activeByGameName.get(gName).add(String(r.visitor_id));
    }
  }
  const gameAgg = /* @__PURE__ */ new Map();
  for (const gp of allGamePlays) {
    const gid = String(gp.game_id);
    if (!gameAgg.has(gid)) {
      gameAgg.set(gid, {
        plays: 0,
        players: /* @__PURE__ */ new Set(),
        highScore: 0,
        totalDur: 0,
        lastPlayed: null
      });
    }
    const entry = gameAgg.get(gid);
    entry.plays += 1;
    entry.players.add(String(gp.visitor_id));
    entry.highScore = Math.max(entry.highScore, Number(gp.score || 0));
    entry.totalDur += Number(gp.duration_seconds || 0);
    const playedAt = String(gp.played_at);
    if (!entry.lastPlayed || playedAt > entry.lastPlayed) {
      entry.lastPlayed = playedAt;
    }
  }
  const game_stats = GAMING_ZONE_GAMES.map((g) => {
    const agg = gameAgg.get(g.id);
    return {
      game_id: g.id,
      game_name: g.name,
      total_plays: agg?.plays || 0,
      unique_players: agg ? agg.players.size : 0,
      high_score: agg?.highScore || 0,
      avg_duration_seconds: agg && agg.plays > 0 ? Math.round(agg.totalDur / agg.plays) : 0,
      active_players: activeByGameName.get(g.name)?.size || activeByGameName.get(g.id)?.size || 0,
      last_played_at: agg?.lastPlayed || null
    };
  });
  const pageMap = /* @__PURE__ */ new Map();
  for (const pv of allPageViews) {
    const vn = String(pv.view_name);
    if (!pageMap.has(vn)) pageMap.set(vn, { views: 0, visitors: /* @__PURE__ */ new Set() });
    const entry = pageMap.get(vn);
    entry.views += 1;
    entry.visitors.add(String(pv.visitor_id));
  }
  const page_breakdown = Array.from(pageMap.entries()).map(([view_name, info]) => ({
    view_name,
    views: info.views,
    unique_visitors: info.visitors.size
  })).sort((a, b) => b.views - a.views);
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
    const dayVisitors = new Set(
      allSessions.filter((s) => String(s.last_seen_at) >= dayStart && String(s.last_seen_at) < dayEnd).map((s) => String(s.visitor_id))
    );
    const dayViews = allPageViews.filter(
      (pv) => String(pv.created_at) >= dayStart && String(pv.created_at) < dayEnd
    ).length;
    const dayPlays = allGamePlays.filter(
      (gp) => String(gp.played_at) >= dayStart && String(gp.played_at) < dayEnd
    ).length;
    daily_traffic.push({
      date: labelDate,
      visitors: dayVisitors.size,
      page_views: dayViews,
      game_plays: dayPlays
    });
  }
  const recent_game_plays = allGamePlays.slice(0, 15).map((r) => ({
    id: Number(r.id),
    visitor_code: formatVisitorCode2(String(r.visitor_id)),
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

// server/dataStore.ts
async function canUseSupabase(forceCheck = false) {
  if (!isSupabaseConfigured()) return false;
  return isSupabaseSchemaReady(forceCheck);
}
async function getPersistenceInfo(forceCheck = false) {
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseServiceRoleConfigured = hasSupabaseServiceRole();
  const schemaReady = supabaseConfigured ? await isSupabaseSchemaReady(forceCheck) : false;
  const schemaPending = supabaseConfigured && !schemaReady;
  const schemaDiagnostic = schemaPending ? getLastSchemaDiagnostic() : "";
  if (supabaseConfigured && schemaReady) {
    const missingServiceRole = !supabaseServiceRoleConfigured;
    return {
      ephemeral: missingServiceRole,
      persistenceMode: missingServiceRole ? "ephemeral" : "persistent",
      storageProvider: "supabase",
      supabaseConfigured: true,
      supabaseServiceRoleConfigured,
      schemaPending: false,
      schemaDiagnostic: ""
    };
  }
  if (schemaPending) {
    return {
      ephemeral: true,
      persistenceMode: "ephemeral",
      storageProvider: "supabase-pending",
      supabaseConfigured: true,
      supabaseServiceRoleConfigured,
      schemaPending: true,
      schemaDiagnostic
    };
  }
  const ephemeral = isEphemeralVercelMode();
  const storageProvider = !ephemeral && process.env.VERCEL ? "kv" : "sqlite";
  return {
    ephemeral,
    persistenceMode: ephemeral ? "ephemeral" : "persistent",
    storageProvider,
    supabaseConfigured: false,
    supabaseServiceRoleConfigured: false,
    schemaPending: false,
    schemaDiagnostic: ""
  };
}
async function syncBeforeRead() {
  if (await canUseSupabase()) return;
  await syncDbBeforeRead();
}
async function persistAfterWrite() {
  if (await canUseSupabase()) return;
  await persistDbAfterWrite();
}
async function getPublicSettings3() {
  if (await canUseSupabase()) return getPublicSettings2();
  return getPublicSettings();
}
async function getAdminSettings3() {
  if (await canUseSupabase()) return getAdminSettings2();
  return getAdminSettings();
}
async function getWhatsAppNumber3() {
  if (await canUseSupabase()) return getWhatsAppNumber2();
  return getWhatsAppNumber();
}
async function updateSettings3(updates) {
  if (await canUseSupabase()) return updateSettings2(updates);
  const next = updateSettings(updates);
  await persistDbAfterWrite();
  return next;
}
async function listCategories3(onlyActive = false) {
  if (await canUseSupabase()) return listCategories2(onlyActive);
  return listCategories(onlyActive);
}
async function createCategory2(name, description, isActive) {
  if (await canUseSupabase()) return createCategory(name, description, isActive);
  const database = getDb();
  let slug = slugify(name);
  if (database.prepare("SELECT id FROM categories WHERE slug = ?").get(slug)) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories").get().m;
  database.prepare(
    "INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)"
  ).run(name, slug, description, maxOrder + 1, isActive ? 1 : 0);
  await persistDbAfterWrite();
  return listCategories(false);
}
async function updateCategory2(id, name, description, isActive) {
  if (await canUseSupabase()) return updateCategory(id, name, description, isActive);
  getDb().prepare(
    "UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?"
  ).run(name, description, isActive ? 1 : 0, id);
  await persistDbAfterWrite();
  return listCategories(false);
}
async function deleteCategory2(id) {
  if (await canUseSupabase()) return deleteCategory(id);
  getDb().prepare("DELETE FROM categories WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return listCategories(false);
}
async function listHeroSlides3(onlyActive = false) {
  if (await canUseSupabase()) return listHeroSlides2(onlyActive);
  return listHeroSlides(onlyActive);
}
async function createHeroSlide2(input) {
  if (await canUseSupabase()) return createHeroSlide(input);
  const database = getDb();
  const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM hero_slides").get().m;
  database.prepare(
    `INSERT INTO hero_slides (title, description, image_url, button_text, button_link, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.title,
    input.description,
    input.image_url,
    input.button_text,
    input.button_link,
    maxOrder + 1,
    input.is_active ? 1 : 0
  );
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function updateHeroSlide2(id, input) {
  if (await canUseSupabase()) return updateHeroSlide(id, input);
  getDb().prepare(
    `UPDATE hero_slides
       SET title = ?, description = ?, image_url = ?, button_text = ?, button_link = ?, is_active = ?
       WHERE id = ?`
  ).run(
    input.title,
    input.description,
    input.image_url,
    input.button_text,
    input.button_link,
    input.is_active ? 1 : 0,
    id
  );
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function deleteHeroSlide2(id) {
  if (await canUseSupabase()) return deleteHeroSlide(id);
  getDb().prepare("DELETE FROM hero_slides WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function reorderHeroSlides2(ids) {
  if (await canUseSupabase()) return reorderHeroSlides(ids);
  const database = getDb();
  const stmt = database.prepare("UPDATE hero_slides SET sort_order = ? WHERE id = ?");
  database.transaction(() => {
    ids.forEach((id, idx) => {
      if (Number.isInteger(id)) stmt.run(idx + 1, id);
    });
  })();
  await persistDbAfterWrite();
  return listHeroSlides(false);
}
async function listPromoSlides3(onlyActive = false) {
  if (await canUseSupabase()) return listPromoSlides2(onlyActive);
  return listPromoSlides(onlyActive);
}
async function createPromoSlide2(input) {
  if (await canUseSupabase()) return createPromoSlide(input);
  const database = getDb();
  const maxOrder = database.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM promo_slides").get().m;
  database.prepare(
    `INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.title,
    input.subtitle,
    input.image_url,
    input.link_url,
    input.link_text,
    maxOrder + 1,
    input.is_active ? 1 : 0
  );
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function updatePromoSlide2(id, input) {
  if (await canUseSupabase()) return updatePromoSlide(id, input);
  getDb().prepare(
    `UPDATE promo_slides
       SET title = ?, subtitle = ?, image_url = ?, link_url = ?, link_text = ?, is_active = ?
       WHERE id = ?`
  ).run(
    input.title,
    input.subtitle,
    input.image_url,
    input.link_url,
    input.link_text,
    input.is_active ? 1 : 0,
    id
  );
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function deletePromoSlide2(id) {
  if (await canUseSupabase()) return deletePromoSlide(id);
  getDb().prepare("DELETE FROM promo_slides WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function reorderPromoSlides2(ids) {
  if (await canUseSupabase()) return reorderPromoSlides(ids);
  const database = getDb();
  const stmt = database.prepare("UPDATE promo_slides SET sort_order = ? WHERE id = ?");
  database.transaction(() => {
    ids.forEach((id, idx) => {
      if (Number.isInteger(id)) stmt.run(idx + 1, id);
    });
  })();
  await persistDbAfterWrite();
  return listPromoSlides(false);
}
async function listProducts3(onlyActive = false) {
  if (await canUseSupabase()) return listProducts2(onlyActive);
  return listProducts(onlyActive);
}
async function getProductById3(id, onlyActive = false) {
  if (await canUseSupabase()) return getProductById2(id, onlyActive);
  const p = getProductById(id);
  if (!p) return null;
  if (onlyActive && !p.is_active) return null;
  return p;
}
async function createProduct2(input) {
  if (await canUseSupabase()) return createProduct(input);
  const database = getDb();
  let slug = slugify(input.name);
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
    input.name,
    slug,
    input.category_id,
    input.price,
    input.compare_at_price,
    input.description,
    JSON.stringify(input.details),
    JSON.stringify(input.images),
    input.stock,
    input.product_type,
    input.external_url,
    input.is_featured ? 1 : 0,
    input.is_active ? 1 : 0,
    now,
    now
  );
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function updateProduct2(id, input) {
  if (await canUseSupabase()) return updateProduct(id, input);
  getDb().prepare(
    `UPDATE products
       SET name = ?, category_id = ?, price = ?, compare_at_price = ?, description = ?,
           details = ?, images = ?, stock = ?, product_type = ?, external_url = ?,
           is_featured = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
  ).run(
    input.name,
    input.category_id,
    input.price,
    input.compare_at_price,
    input.description,
    JSON.stringify(input.details),
    JSON.stringify(input.images),
    input.stock,
    input.product_type,
    input.external_url,
    input.is_featured ? 1 : 0,
    input.is_active ? 1 : 0,
    (/* @__PURE__ */ new Date()).toISOString(),
    id
  );
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function updateProductStock2(id, stock) {
  if (await canUseSupabase()) return updateProductStock(id, stock);
  getDb().prepare("UPDATE products SET stock = ?, updated_at = ? WHERE id = ?").run(stock, (/* @__PURE__ */ new Date()).toISOString(), id);
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function deleteProduct2(id) {
  if (await canUseSupabase()) return deleteProduct(id);
  getDb().prepare("DELETE FROM products WHERE id = ?").run(id);
  await persistDbAfterWrite();
  return {
    products: listProducts(false),
    stats: getAdminStats()
  };
}
async function createOrder2(input) {
  if (isSupabaseConfigured()) {
    const ready = await isSupabaseSchemaReady(true);
    if (!ready) {
      throw new Error(
        "Supabase database tables are not created yet. Open Supabase Dashboard \u2192 SQL Editor and run supabase/schema.sql before placing orders."
      );
    }
    return createOrder(input);
  }
  const database = getDb();
  const createdOrderId = database.transaction(() => {
    let subtotal = 0;
    const lineItems = [];
    for (const reqItem of input.items) {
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
      database.prepare("UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?").run(reqItem.quantity, (/* @__PURE__ */ new Date()).toISOString(), product.id);
    }
    const qualifiesFreeDelivery = input.freeDeliveryThreshold > 0 && subtotal >= input.freeDeliveryThreshold;
    const deliveryFee = qualifiesFreeDelivery ? 0 : input.deliveryFee;
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));
    let orderCode = input.orderCodeGenerator();
    while (database.prepare("SELECT id FROM orders WHERE order_code = ?").get(orderCode)) {
      orderCode = input.orderCodeGenerator();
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
      input.customerName,
      input.customerPhone,
      input.normalizedPhone,
      input.deliveryAddress,
      input.orderNotes,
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
  const created = getOrderRecord(createdOrderId);
  if (!created) {
    throw new Error("Order created but could not be loaded.");
  }
  return created;
}
async function trackOrderVerified3(orderCode, phone) {
  if (await canUseSupabase(true)) return trackOrderVerified2(orderCode, phone);
  return trackOrderVerified(orderCode, phone);
}
async function listAllOrders3(search = "", statusFilter = "") {
  if (await canUseSupabase()) return listAllOrders2(search, statusFilter);
  return listAllOrders(search, statusFilter);
}
async function updateOrderStatus2(orderId, status, note = "") {
  if (await canUseSupabase()) return updateOrderStatus(orderId, status, note);
  const existing = getOrderRecord(orderId);
  if (!existing) {
    throw new Error("Order not found.");
  }
  const database = getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  database.transaction(() => {
    database.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(status, now, orderId);
    database.prepare(
      "INSERT INTO order_status_history (order_id, status, note, changed_at) VALUES (?, ?, ?, ?)"
    ).run(orderId, status, note || `Status updated to ${status}`, now);
  })();
  await persistDbAfterWrite();
  const updated = getOrderRecord(orderId);
  if (!updated) {
    throw new Error("Order not found.");
  }
  return {
    order: updated,
    orders: listAllOrders(),
    stats: getAdminStats()
  };
}
async function listCustomers3() {
  if (await canUseSupabase()) return listCustomers2();
  return listCustomers();
}
async function getAdminStats3() {
  if (await canUseSupabase()) return getAdminStats2();
  return getAdminStats();
}
async function saveMediaAsset3(id, mimeType, buffer) {
  if (await canUseSupabase()) {
    await saveMediaAsset2(id, mimeType, buffer);
    return;
  }
  await saveMediaAsset(id, mimeType, buffer);
}
async function getMediaAsset3(id) {
  if (await canUseSupabase()) return getMediaAsset2(id);
  return getMediaAsset(id);
}
async function needsAdminBootstrap3() {
  if (await canUseSupabase(true)) return needsAdminBootstrap2();
  return needsAdminBootstrap();
}
async function bootstrapFirstAdmin3(email, password) {
  if (await canUseSupabase(true)) return bootstrapFirstAdmin2(email, password);
  const res = bootstrapFirstAdmin(email, password);
  await persistDbAfterWrite();
  return res;
}
async function authenticateAdmin3(email, password) {
  if (await canUseSupabase(true)) return authenticateAdmin2(email, password);
  return authenticateAdmin(email, password);
}
async function startPasswordReset3(email, recoveryKey) {
  if (await canUseSupabase(true)) return startPasswordReset2(email, recoveryKey);
  const token = startPasswordReset(email, recoveryKey);
  if (token) await persistDbAfterWrite();
  return token;
}
async function completePasswordReset3(email, resetToken, newPassword) {
  if (await canUseSupabase(true)) {
    return completePasswordReset2(email, resetToken, newPassword);
  }
  const ok = completePasswordReset(email, resetToken, newPassword);
  if (ok) await persistDbAfterWrite();
  return ok;
}
async function changeAdminPassword3(adminId, currentPassword, newPassword) {
  if (await canUseSupabase()) {
    return changeAdminPassword2(adminId, currentPassword, newPassword);
  }
  const ok = changeAdminPassword(adminId, currentPassword, newPassword);
  if (ok) await persistDbAfterWrite();
  return ok;
}
async function rotateRecoveryKey3(adminId) {
  if (await canUseSupabase()) return rotateRecoveryKey2(adminId);
  const next = rotateRecoveryKey(adminId);
  if (next) await persistDbAfterWrite();
  return next;
}
async function requireAdmin2(req, res, next) {
  if (!await canUseSupabase()) {
    requireAdmin(req, res, next);
    return;
  }
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const token = authHeader.slice(7).trim();
    const admin = await verifyBearerAdminToken(token);
    if (!admin) {
      res.status(401).json({ error: "Invalid or expired session" });
      return;
    }
    req.admin = admin;
    next();
  } catch (err) {
    next(err);
  }
}
async function recordVisitorHeartbeat3(params) {
  if (await canUseSupabase()) {
    await recordVisitorHeartbeat2(params);
    return;
  }
  recordVisitorHeartbeat(params);
}
async function recordPageView3(params) {
  if (await canUseSupabase()) {
    await recordPageView2(params);
    return;
  }
  recordPageView(params);
  await persistDbAfterWrite();
}
async function recordGamePlay3(params) {
  if (await canUseSupabase()) {
    await recordGamePlay2(params);
    return;
  }
  recordGamePlay(params);
  await persistDbAfterWrite();
}
async function getPublicAnalyticsSummary3() {
  if (await canUseSupabase()) return getPublicAnalyticsSummary2();
  return getPublicAnalyticsSummary();
}
async function getAdminAnalytics3() {
  if (await canUseSupabase()) return getAdminAnalytics2();
  return getAdminAnalytics();
}

// server/app.ts
var analyticsEvents = new EventEmitter();
analyticsEvents.setMaxListeners(100);
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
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
  const suffix = crypto4.randomInt(1e3, 9999);
  return `GB-${yy}${mm}-${suffix}`;
}
function createApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "2mb" }));
  app2.use(express.urlencoded({ extended: true }));
  app2.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
  app2.use("/api/uploads", express.static(UPLOADS_DIR, { maxAge: "7d" }));
  app2.get(
    "/api/health",
    asyncHandler(async (_req, res) => {
      const info = await getPersistenceInfo(true);
      res.json({
        ok: true,
        storageProvider: info.storageProvider,
        supabaseConfigured: info.supabaseConfigured,
        schemaPending: info.schemaPending,
        schemaDiagnostic: info.schemaDiagnostic
      });
    })
  );
  app2.get(
    "/api/media/:id",
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || "").trim();
      if (!/^[a-zA-Z0-9._-]{1,120}$/.test(id)) {
        res.status(400).json({ error: "Invalid media ID" });
        return;
      }
      const asset = await getMediaAsset3(id);
      if (!asset) {
        res.status(404).json({ error: "Image not found" });
        return;
      }
      res.setHeader("Content-Type", asset.mimeType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(asset.data);
    })
  );
  app2.use("/api", async (req, _res, next) => {
    if (req.path === "/health" || req.path.startsWith("/media/") || req.path === "/analytics/stream") {
      next();
      return;
    }
    try {
      await syncBeforeRead();
      next();
    } catch (err) {
      next(err);
    }
  });
  const broadcastAnalytics = async () => {
    try {
      const summary = await getPublicAnalyticsSummary3();
      analyticsEvents.emit("update", summary);
    } catch {
    }
  };
  app2.get(
    "/api/analytics/public",
    asyncHandler(async (_req, res) => {
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.get("/api/analytics/stream", async (req, res) => {
    if (process.env.VERCEL) {
      res.status(204).end();
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const sendSummary = async (summary) => {
      try {
        const payload = summary || await getPublicAnalyticsSummary3();
        if (!res.writableEnded) {
          res.write(`event: summary
data: ${JSON.stringify(payload)}

`);
        }
      } catch {
      }
    };
    void sendSummary();
    const onUpdate = (summary) => {
      void sendSummary(summary);
    };
    analyticsEvents.on("update", onUpdate);
    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(": keepalive\n\n");
      }
    }, 25e3);
    req.on("close", () => {
      clearInterval(keepAlive);
      analyticsEvents.off("update", onUpdate);
    });
  });
  app2.post(
    "/api/analytics/heartbeat",
    express.text({ type: "text/plain", limit: "32kb" }),
    asyncHandler(async (req, res) => {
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
      await recordVisitorHeartbeat3({
        visitorId,
        sessionId,
        currentView,
        currentGame,
        deviceType,
        isOnline
      });
      if (!isOnline) {
        await persistAfterWrite();
      }
      void broadcastAnalytics();
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.post(
    "/api/analytics/pageview",
    asyncHandler(async (req, res) => {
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
      await recordPageView3({
        visitorId,
        sessionId,
        viewName,
        pathDetail,
        deviceType
      });
      void broadcastAnalytics();
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.post(
    "/api/analytics/gameplay",
    asyncHandler(async (req, res) => {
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
      await recordGamePlay3({
        visitorId,
        sessionId,
        gameId: gameMeta.id,
        gameName: gameMeta.name,
        score,
        durationSeconds,
        completed,
        deviceType
      });
      void broadcastAnalytics();
      const summary = await getPublicAnalyticsSummary3();
      res.json({ summary });
    })
  );
  app2.get(
    "/api/storefront",
    asyncHandler(async (_req, res) => {
      const [settings, categories, heroSlides, promoSlides, products] = await Promise.all([
        getPublicSettings3(),
        listCategories3(true),
        listHeroSlides3(true),
        listPromoSlides3(true),
        listProducts3(true)
      ]);
      res.json({
        settings,
        categories,
        heroSlides,
        promoSlides,
        products
      });
    })
  );
  app2.get(
    "/api/products/:id",
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid product ID" });
        return;
      }
      const product = await getProductById3(id, true);
      if (!product || !product.is_active) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      const allActive = await listProducts3(true);
      const related = allActive.filter((p) => p.id !== product.id).sort((a, b) => {
        const aMatch = a.category_id === product.category_id ? 1 : 0;
        const bMatch = b.category_id === product.category_id ? 1 : 0;
        return bMatch - aMatch;
      }).slice(0, 4);
      res.json({ product, related });
    })
  );
  app2.post(
    "/api/orders",
    asyncHandler(async (req, res) => {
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
      const normalized = normalizePhone(customerPhone);
      if (normalized.length < 6) {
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
      const mergedByProduct = /* @__PURE__ */ new Map();
      for (const item of rawItems) {
        const pid = Number(item?.product_id);
        const qty = Number(item?.quantity);
        if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 99) {
          res.status(400).json({ error: "Invalid cart item quantity." });
          return;
        }
        const combined = (mergedByProduct.get(pid) || 0) + qty;
        if (combined > 99) {
          res.status(400).json({ error: "Maximum 99 units allowed per product." });
          return;
        }
        mergedByProduct.set(pid, combined);
      }
      const parsedItems = Array.from(mergedByProduct.entries()).map(
        ([product_id, quantity]) => ({ product_id, quantity })
      );
      try {
        const settings = await getPublicSettings3();
        const order = await createOrder2({
          orderCodeGenerator: generateOrderCode,
          customerName,
          customerPhone,
          normalizedPhone: normalized,
          deliveryAddress,
          orderNotes,
          items: parsedItems,
          deliveryFee: settings.delivery_fee,
          freeDeliveryThreshold: settings.free_delivery_threshold
        });
        const whatsappRaw = await getWhatsAppNumber3();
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
        const statusCode = message.includes("not created yet") ? 503 : 400;
        res.status(statusCode).json({ error: message });
      }
    })
  );
  app2.post(
    "/api/orders/track",
    asyncHandler(async (req, res) => {
      const orderCode = typeof req.body?.order_code === "string" ? req.body.order_code : "";
      const phone = typeof req.body?.phone === "string" ? req.body.phone : "";
      if (!orderCode.trim() || !phone.trim()) {
        res.status(400).json({
          error: "Both Order ID and the phone number used at checkout are required."
        });
        return;
      }
      const order = await trackOrderVerified3(orderCode, phone);
      if (!order) {
        res.status(404).json({
          error: "No matching order found. Please verify your Order ID and phone number."
        });
        return;
      }
      res.json({ order });
    })
  );
  app2.get(
    "/api/admin/auth/status",
    asyncHandler(async (_req, res) => {
      const info = await getPersistenceInfo(true);
      const needsBootstrap = await needsAdminBootstrap3();
      res.json({
        needsBootstrap,
        envConfigured: isEnvAdminConfigured(),
        ephemeral: info.ephemeral,
        storageProvider: info.storageProvider,
        supabaseConfigured: info.supabaseConfigured,
        supabaseServiceRoleConfigured: info.supabaseServiceRoleConfigured,
        schemaPending: info.schemaPending
      });
    })
  );
  app2.post(
    "/api/admin/bootstrap",
    asyncHandler(async (req, res) => {
      const allowed = await needsAdminBootstrap3();
      if (!allowed) {
        const info = await getPersistenceInfo(true);
        res.status(403).json({
          error: info.supabaseConfigured && !info.supabaseServiceRoleConfigured ? "Server database credentials (SUPABASE_SERVICE_ROLE_KEY) must be configured before initializing admin." : "Admin account is already initialized."
        });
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
        const result = await bootstrapFirstAdmin3(email, password);
        res.status(201).json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Bootstrap failed.";
        res.status(400).json({ error: message });
      }
    })
  );
  app2.post(
    "/api/admin/login",
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!email.trim() || !password) {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }
      const session = await authenticateAdmin3(email, password);
      if (!session) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }
      res.json(session);
    })
  );
  app2.post(
    "/api/admin/forgot-password",
    asyncHandler(async (req, res) => {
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
      const resetToken = await startPasswordReset3(email, recoveryKey);
      if (!resetToken) {
        res.status(401).json({ error: "Invalid email or Master Recovery Key." });
        return;
      }
      res.json({ resetToken });
    })
  );
  app2.post(
    "/api/admin/reset-password",
    asyncHandler(async (req, res) => {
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
      const ok = await completePasswordReset3(email, resetToken, newPassword);
      if (!ok) {
        res.status(400).json({ error: "Reset token is invalid or has expired." });
        return;
      }
      res.json({ ok: true });
    })
  );
  app2.get("/api/admin/me", requireAdmin2, (req, res) => {
    res.json({ admin: req.admin });
  });
  app2.post(
    "/api/admin/change-password",
    requireAdmin2,
    asyncHandler(async (req, res) => {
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
      const ok = await changeAdminPassword3(
        req.admin.id,
        currentPassword,
        newPassword
      );
      if (!ok) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }
      const reAuth = await authenticateAdmin3(req.admin.email, newPassword);
      res.json({ ok: true, token: reAuth?.token || "" });
    })
  );
  app2.post(
    "/api/admin/rotate-recovery-key",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      if (req.admin?.mode === "env") {
        res.status(400).json({ error: "Not available in environment-managed mode." });
        return;
      }
      const recoveryKey = await rotateRecoveryKey3(req.admin.id);
      if (!recoveryKey) {
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      res.json({ recoveryKey });
    })
  );
  app2.post("/api/admin/upload", requireAdmin2, (req, res) => {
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
        const mediaId = `${crypto4.randomUUID()}${ext}`;
        await saveMediaAsset3(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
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
  app2.get(
    "/api/admin/overview",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const [
        stats,
        settings,
        categories,
        heroSlides,
        promoSlides,
        products,
        orders,
        customers,
        analyticsSummary
      ] = await Promise.all([
        getAdminStats3(),
        getAdminSettings3(),
        listCategories3(false),
        listHeroSlides3(false),
        listPromoSlides3(false),
        listProducts3(false),
        listAllOrders3(),
        listCustomers3(),
        getPublicAnalyticsSummary3()
      ]);
      const persistence = await getPersistenceInfo(true);
      res.json({
        stats,
        settings,
        categories,
        heroSlides,
        promoSlides,
        products,
        orders,
        customers,
        analyticsSummary,
        persistenceMode: persistence.persistenceMode,
        storageProvider: persistence.storageProvider,
        schemaPending: persistence.schemaPending,
        schemaDiagnostic: persistence.schemaDiagnostic
      });
    })
  );
  app2.get(
    "/api/admin/supabase-schema",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const schemaPath = path2.resolve(process.cwd(), "supabase", "schema.sql");
      if (!fs2.existsSync(schemaPath)) {
        res.status(404).json({ error: "Schema file not found." });
        return;
      }
      const sql = fs2.readFileSync(schemaPath, "utf8");
      res.json({ sql });
    })
  );
  app2.get(
    "/api/admin/analytics",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const payload = await getAdminAnalytics3();
      res.json(payload);
    })
  );
  app2.get(
    "/api/admin/settings",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const settings = await getAdminSettings3();
      res.json({ settings });
    })
  );
  app2.put(
    "/api/admin/settings",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const next = await updateSettings3({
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
      const publicSettings = await getPublicSettings3();
      res.json({ settings: next, publicSettings });
    })
  );
  app2.post(
    "/api/admin/categories",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const isActive = req.body?.is_active !== false;
      if (!name) {
        res.status(400).json({ error: "Category name is required." });
        return;
      }
      const categories = await createCategory2(name, description, isActive);
      res.status(201).json({ categories });
    })
  );
  app2.put(
    "/api/admin/categories/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const isActive = req.body?.is_active !== false;
      if (!Number.isInteger(id) || !name) {
        res.status(400).json({ error: "Valid category ID and name are required." });
        return;
      }
      const categories = await updateCategory2(id, name, description, isActive);
      res.json({ categories });
    })
  );
  app2.delete(
    "/api/admin/categories/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const categories = await deleteCategory2(id);
      res.json({ categories });
    })
  );
  app2.post(
    "/api/admin/hero-slides",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const description = typeof b.description === "string" ? b.description.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const buttonText = typeof b.button_text === "string" ? b.button_text.trim() : "";
      const buttonLink = sanitizeLinkUrl(b.button_link, true);
      const isActive = b.is_active !== false;
      if (!title || !imageUrl) {
        res.status(400).json({ error: "Slide heading and image are required." });
        return;
      }
      const heroSlides = await createHeroSlide2({
        title,
        description,
        image_url: imageUrl,
        button_text: buttonText,
        button_link: buttonLink,
        is_active: isActive
      });
      res.status(201).json({ heroSlides });
    })
  );
  app2.put(
    "/api/admin/hero-slides/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const description = typeof b.description === "string" ? b.description.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const buttonText = typeof b.button_text === "string" ? b.button_text.trim() : "";
      const buttonLink = sanitizeLinkUrl(b.button_link, true);
      const isActive = b.is_active !== false;
      if (!Number.isInteger(id) || !title || !imageUrl) {
        res.status(400).json({ error: "Valid slide ID, heading, and image are required." });
        return;
      }
      const heroSlides = await updateHeroSlide2(id, {
        title,
        description,
        image_url: imageUrl,
        button_text: buttonText,
        button_link: buttonLink,
        is_active: isActive
      });
      res.json({ heroSlides });
    })
  );
  app2.delete(
    "/api/admin/hero-slides/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const heroSlides = await deleteHeroSlide2(Number(req.params.id));
      res.json({ heroSlides });
    })
  );
  app2.post(
    "/api/admin/hero-slides/reorder",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
      const heroSlides = await reorderHeroSlides2(ids);
      res.json({ heroSlides });
    })
  );
  app2.post(
    "/api/admin/promo-slides",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const subtitle = typeof b.subtitle === "string" ? b.subtitle.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const linkUrl = sanitizeLinkUrl(b.link_url, true);
      const linkText = typeof b.link_text === "string" ? b.link_text.trim() : "";
      const isActive = b.is_active !== false;
      if (!title || !imageUrl) {
        res.status(400).json({ error: "Promo title and image are required." });
        return;
      }
      const promoSlides = await createPromoSlide2({
        title,
        subtitle,
        image_url: imageUrl,
        link_url: linkUrl,
        link_text: linkText,
        is_active: isActive
      });
      res.status(201).json({ promoSlides });
    })
  );
  app2.put(
    "/api/admin/promo-slides/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const subtitle = typeof b.subtitle === "string" ? b.subtitle.trim() : "";
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const linkUrl = sanitizeLinkUrl(b.link_url, true);
      const linkText = typeof b.link_text === "string" ? b.link_text.trim() : "";
      const isActive = b.is_active !== false;
      if (!Number.isInteger(id) || !title || !imageUrl) {
        res.status(400).json({ error: "Valid promo ID, title, and image are required." });
        return;
      }
      const promoSlides = await updatePromoSlide2(id, {
        title,
        subtitle,
        image_url: imageUrl,
        link_url: linkUrl,
        link_text: linkText,
        is_active: isActive
      });
      res.json({ promoSlides });
    })
  );
  app2.delete(
    "/api/admin/promo-slides/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const promoSlides = await deletePromoSlide2(Number(req.params.id));
      res.json({ promoSlides });
    })
  );
  app2.post(
    "/api/admin/promo-slides/reorder",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
      const promoSlides = await reorderPromoSlides2(ids);
      res.json({ promoSlides });
    })
  );
  app2.post(
    "/api/admin/products",
    requireAdmin2,
    asyncHandler(async (req, res) => {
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
      const isFeatured = b.is_featured !== false;
      const isActive = b.is_active !== false;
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
      const result = await createProduct2({
        name,
        category_id: categoryId,
        price,
        compare_at_price: compareAtPrice,
        description,
        details,
        images,
        stock,
        product_type: productType,
        external_url: externalUrl,
        is_featured: isFeatured,
        is_active: isActive
      });
      res.status(201).json(result);
    })
  );
  app2.put(
    "/api/admin/products/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const existing = await getProductById3(id, false);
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
      const isFeatured = b.is_featured !== void 0 ? Boolean(b.is_featured) : existing.is_featured;
      const isActive = b.is_active !== void 0 ? Boolean(b.is_active) : existing.is_active;
      if (!name || !Number.isFinite(price) || price < 0) {
        res.status(400).json({ error: "Valid name and price are required." });
        return;
      }
      if (productType === "external" && !externalUrl) {
        res.status(400).json({ error: "External products require a valid http/https URL." });
        return;
      }
      const result = await updateProduct2(id, {
        name,
        category_id: categoryId,
        price,
        compare_at_price: compareAtPrice,
        description,
        details,
        images,
        stock,
        product_type: productType,
        external_url: externalUrl,
        is_featured: isFeatured,
        is_active: isActive
      });
      res.json(result);
    })
  );
  app2.patch(
    "/api/admin/products/:id/stock",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const stock = Math.max(0, Math.floor(Number(req.body?.stock) || 0));
      const result = await updateProductStock2(id, stock);
      res.json(result);
    })
  );
  app2.delete(
    "/api/admin/products/:id",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const result = await deleteProduct2(Number(req.params.id));
      res.json(result);
    })
  );
  app2.get(
    "/api/admin/orders",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === "string" ? req.query.search : "";
      const status = typeof req.query.status === "string" ? req.query.status : "";
      const orders = await listAllOrders3(search, status);
      res.json({ orders });
    })
  );
  app2.patch(
    "/api/admin/orders/:id/status",
    requireAdmin2,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const status = typeof req.body?.status === "string" ? req.body.status : null;
      const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
      if (!status || !ORDER_STATUSES.includes(status)) {
        res.status(400).json({ error: "Invalid order status." });
        return;
      }
      try {
        const result = await updateOrderStatus2(id, status, note);
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unable to update order status.";
        const code = msg.toLowerCase().includes("not found") ? 404 : 400;
        res.status(code).json({ error: msg });
      }
    })
  );
  app2.get(
    "/api/admin/customers",
    requireAdmin2,
    asyncHandler(async (_req, res) => {
      const customers = await listCustomers3();
      res.json({ customers });
    })
  );
  app2.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith("/api")) {
      console.error(`[API Error] ${req.method} ${req.path}:`, err);
      const message = err instanceof Error && err.message ? err.message : "An unexpected server error occurred.";
      res.status(500).json({ error: message });
      return;
    }
    next(err);
  });
  return app2;
}

// server/vercel-entry.ts
var app = createApp();
var vercel_entry_default = app;
export {
  vercel_entry_default as default
};
