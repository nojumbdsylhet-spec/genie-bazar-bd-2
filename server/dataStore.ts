import type { NextFunction, Response } from 'express';
import type {
  AdminAnalyticsPayload,
  AdminSettings,
  AdminStats,
  Category,
  CustomerSummary,
  HeroSlide,
  OrderRecord,
  OrderStatus,
  Product,
  PromoSlide,
  PublicAnalyticsSummary,
  PublicSettings,
} from '../src/types.ts';
import {
  authenticateAdmin as localAuthenticateAdmin,
  bootstrapFirstAdmin as localBootstrapFirstAdmin,
  changeAdminPassword as localChangeAdminPassword,
  completePasswordReset as localCompletePasswordReset,
  isEnvAdminConfigured,
  needsAdminBootstrap as localNeedsAdminBootstrap,
  requireAdmin as localRequireAdmin,
  rotateRecoveryKey as localRotateRecoveryKey,
  startPasswordReset as localStartPasswordReset,
  type AuthenticatedRequest,
} from './auth.ts';
import * as localDb from './db.ts';
import {
  hasSupabaseServiceRole,
  isSupabaseConfigured,
} from './supabaseClient.ts';
import * as supa from './supabaseStore.ts';

export type { AuthenticatedRequest };
export { isEnvAdminConfigured };

export function isUsingSupabase(): boolean {
  return isSupabaseConfigured();
}

export function isEphemeralPersistence(): boolean {
  if (isSupabaseConfigured()) {
    return !hasSupabaseServiceRole();
  }
  return localDb.isEphemeralVercelMode();
}

export function getPersistenceInfo(): {
  ephemeral: boolean;
  persistenceMode: 'persistent' | 'ephemeral';
  storageProvider: 'supabase' | 'kv' | 'sqlite';
  supabaseConfigured: boolean;
  supabaseServiceRoleConfigured: boolean;
} {
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseServiceRoleConfigured = hasSupabaseServiceRole();
  const ephemeral = isEphemeralPersistence();

  let storageProvider: 'supabase' | 'kv' | 'sqlite' = 'sqlite';
  if (supabaseConfigured) {
    storageProvider = 'supabase';
  } else if (!localDb.isEphemeralVercelMode() && process.env.VERCEL) {
    storageProvider = 'kv';
  }

  return {
    ephemeral,
    persistenceMode: ephemeral ? 'ephemeral' : 'persistent',
    storageProvider,
    supabaseConfigured,
    supabaseServiceRoleConfigured,
  };
}

export async function syncBeforeRead(): Promise<void> {
  if (isUsingSupabase()) return;
  await localDb.syncDbBeforeRead();
}

export async function persistAfterWrite(): Promise<void> {
  if (isUsingSupabase()) return;
  await localDb.persistDbAfterWrite();
}

// ================= STORE SETTINGS =================

export async function getPublicSettings(): Promise<PublicSettings> {
  if (isUsingSupabase()) return supa.getPublicSettings();
  return localDb.getPublicSettings();
}

export async function getAdminSettings(): Promise<AdminSettings> {
  if (isUsingSupabase()) return supa.getAdminSettings();
  return localDb.getAdminSettings();
}

export async function getWhatsAppNumber(): Promise<string> {
  if (isUsingSupabase()) return supa.getWhatsAppNumber();
  return localDb.getWhatsAppNumber();
}

export async function updateSettings(
  updates: Partial<AdminSettings>
): Promise<AdminSettings> {
  if (isUsingSupabase()) return supa.updateSettings(updates);
  const next = localDb.updateSettings(updates);
  await localDb.persistDbAfterWrite();
  return next;
}

// ================= CATEGORIES =================

export async function listCategories(onlyActive = false): Promise<Category[]> {
  if (isUsingSupabase()) return supa.listCategories(onlyActive);
  return localDb.listCategories(onlyActive);
}

export async function createCategory(
  name: string,
  description: string,
  isActive: boolean
): Promise<Category[]> {
  if (isUsingSupabase()) return supa.createCategory(name, description, isActive);
  const database = localDb.getDb();
  let slug = localDb.slugify(name);
  if (database.prepare('SELECT id FROM categories WHERE slug = ?').get(slug)) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }
  const maxOrder = (
    database
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories')
      .get() as { m: number }
  ).m;
  database
    .prepare(
      'INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)'
    )
    .run(name, slug, description, maxOrder + 1, isActive ? 1 : 0);
  await localDb.persistDbAfterWrite();
  return localDb.listCategories(false);
}

export async function updateCategory(
  id: number,
  name: string,
  description: string,
  isActive: boolean
): Promise<Category[]> {
  if (isUsingSupabase()) return supa.updateCategory(id, name, description, isActive);
  localDb
    .getDb()
    .prepare(
      'UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?'
    )
    .run(name, description, isActive ? 1 : 0, id);
  await localDb.persistDbAfterWrite();
  return localDb.listCategories(false);
}

export async function deleteCategory(id: number): Promise<Category[]> {
  if (isUsingSupabase()) return supa.deleteCategory(id);
  localDb.getDb().prepare('DELETE FROM categories WHERE id = ?').run(id);
  await localDb.persistDbAfterWrite();
  return localDb.listCategories(false);
}

// ================= HERO SLIDES =================

export async function listHeroSlides(onlyActive = false): Promise<HeroSlide[]> {
  if (isUsingSupabase()) return supa.listHeroSlides(onlyActive);
  return localDb.listHeroSlides(onlyActive);
}

export async function createHeroSlide(input: {
  title: string;
  description: string;
  image_url: string;
  button_text: string;
  button_link: string;
  is_active: boolean;
}): Promise<HeroSlide[]> {
  if (isUsingSupabase()) return supa.createHeroSlide(input);
  const database = localDb.getDb();
  const maxOrder = (
    database
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM hero_slides')
      .get() as { m: number }
  ).m;
  database
    .prepare(
      `INSERT INTO hero_slides (title, description, image_url, button_text, button_link, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.title,
      input.description,
      input.image_url,
      input.button_text,
      input.button_link,
      maxOrder + 1,
      input.is_active ? 1 : 0
    );
  await localDb.persistDbAfterWrite();
  return localDb.listHeroSlides(false);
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
  if (isUsingSupabase()) return supa.updateHeroSlide(id, input);
  localDb
    .getDb()
    .prepare(
      `UPDATE hero_slides
       SET title = ?, description = ?, image_url = ?, button_text = ?, button_link = ?, is_active = ?
       WHERE id = ?`
    )
    .run(
      input.title,
      input.description,
      input.image_url,
      input.button_text,
      input.button_link,
      input.is_active ? 1 : 0,
      id
    );
  await localDb.persistDbAfterWrite();
  return localDb.listHeroSlides(false);
}

export async function deleteHeroSlide(id: number): Promise<HeroSlide[]> {
  if (isUsingSupabase()) return supa.deleteHeroSlide(id);
  localDb.getDb().prepare('DELETE FROM hero_slides WHERE id = ?').run(id);
  await localDb.persistDbAfterWrite();
  return localDb.listHeroSlides(false);
}

export async function reorderHeroSlides(ids: number[]): Promise<HeroSlide[]> {
  if (isUsingSupabase()) return supa.reorderHeroSlides(ids);
  const database = localDb.getDb();
  const stmt = database.prepare('UPDATE hero_slides SET sort_order = ? WHERE id = ?');
  database.transaction(() => {
    ids.forEach((id, idx) => {
      if (Number.isInteger(id)) stmt.run(idx + 1, id);
    });
  })();
  await localDb.persistDbAfterWrite();
  return localDb.listHeroSlides(false);
}

// ================= PROMO SLIDES =================

export async function listPromoSlides(onlyActive = false): Promise<PromoSlide[]> {
  if (isUsingSupabase()) return supa.listPromoSlides(onlyActive);
  return localDb.listPromoSlides(onlyActive);
}

export async function createPromoSlide(input: {
  title: string;
  subtitle: string;
  image_url: string;
  link_url: string;
  link_text: string;
  is_active: boolean;
}): Promise<PromoSlide[]> {
  if (isUsingSupabase()) return supa.createPromoSlide(input);
  const database = localDb.getDb();
  const maxOrder = (
    database
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM promo_slides')
      .get() as { m: number }
  ).m;
  database
    .prepare(
      `INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.title,
      input.subtitle,
      input.image_url,
      input.link_url,
      input.link_text,
      maxOrder + 1,
      input.is_active ? 1 : 0
    );
  await localDb.persistDbAfterWrite();
  return localDb.listPromoSlides(false);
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
  if (isUsingSupabase()) return supa.updatePromoSlide(id, input);
  localDb
    .getDb()
    .prepare(
      `UPDATE promo_slides
       SET title = ?, subtitle = ?, image_url = ?, link_url = ?, link_text = ?, is_active = ?
       WHERE id = ?`
    )
    .run(
      input.title,
      input.subtitle,
      input.image_url,
      input.link_url,
      input.link_text,
      input.is_active ? 1 : 0,
      id
    );
  await localDb.persistDbAfterWrite();
  return localDb.listPromoSlides(false);
}

export async function deletePromoSlide(id: number): Promise<PromoSlide[]> {
  if (isUsingSupabase()) return supa.deletePromoSlide(id);
  localDb.getDb().prepare('DELETE FROM promo_slides WHERE id = ?').run(id);
  await localDb.persistDbAfterWrite();
  return localDb.listPromoSlides(false);
}

export async function reorderPromoSlides(ids: number[]): Promise<PromoSlide[]> {
  if (isUsingSupabase()) return supa.reorderPromoSlides(ids);
  const database = localDb.getDb();
  const stmt = database.prepare('UPDATE promo_slides SET sort_order = ? WHERE id = ?');
  database.transaction(() => {
    ids.forEach((id, idx) => {
      if (Number.isInteger(id)) stmt.run(idx + 1, id);
    });
  })();
  await localDb.persistDbAfterWrite();
  return localDb.listPromoSlides(false);
}

// ================= PRODUCTS =================

export async function listProducts(onlyActive = false): Promise<Product[]> {
  if (isUsingSupabase()) return supa.listProducts(onlyActive);
  return localDb.listProducts(onlyActive);
}

export async function getProductById(
  id: number,
  onlyActive = false
): Promise<Product | null> {
  if (isUsingSupabase()) return supa.getProductById(id, onlyActive);
  const p = localDb.getProductById(id);
  if (!p) return null;
  if (onlyActive && !p.is_active) return null;
  return p;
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
  if (isUsingSupabase()) return supa.createProduct(input);
  const database = localDb.getDb();
  let slug = localDb.slugify(input.name);
  if (database.prepare('SELECT id FROM products WHERE slug = ?').get(slug)) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const now = new Date().toISOString();
  database
    .prepare(
      `INSERT INTO products (
        name, slug, category_id, price, compare_at_price, description, details,
        images, stock, product_type, external_url, is_featured, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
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

  await localDb.persistDbAfterWrite();
  return {
    products: localDb.listProducts(false),
    stats: localDb.getAdminStats(),
  };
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
  if (isUsingSupabase()) return supa.updateProduct(id, input);
  localDb
    .getDb()
    .prepare(
      `UPDATE products
       SET name = ?, category_id = ?, price = ?, compare_at_price = ?, description = ?,
           details = ?, images = ?, stock = ?, product_type = ?, external_url = ?,
           is_featured = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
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
      new Date().toISOString(),
      id
    );

  await localDb.persistDbAfterWrite();
  return {
    products: localDb.listProducts(false),
    stats: localDb.getAdminStats(),
  };
}

export async function updateProductStock(
  id: number,
  stock: number
): Promise<{ products: Product[]; stats: AdminStats }> {
  if (isUsingSupabase()) return supa.updateProductStock(id, stock);
  localDb
    .getDb()
    .prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?')
    .run(stock, new Date().toISOString(), id);

  await localDb.persistDbAfterWrite();
  return {
    products: localDb.listProducts(false),
    stats: localDb.getAdminStats(),
  };
}

export async function deleteProduct(
  id: number
): Promise<{ products: Product[]; stats: AdminStats }> {
  if (isUsingSupabase()) return supa.deleteProduct(id);
  localDb.getDb().prepare('DELETE FROM products WHERE id = ?').run(id);
  await localDb.persistDbAfterWrite();
  return {
    products: localDb.listProducts(false),
    stats: localDb.getAdminStats(),
  };
}

// ================= ORDERS & CUSTOMERS =================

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
  if (isUsingSupabase()) {
    return supa.createOrder(input);
  }

  const database = localDb.getDb();
  const createdOrderId = database.transaction(() => {
    let subtotal = 0;
    const lineItems: Array<{
      product_id: number;
      product_name: string;
      product_image: string;
      unit_price: number;
      quantity: number;
      line_total: number;
    }> = [];

    for (const reqItem of input.items) {
      const product = localDb.getProductById(reqItem.product_id);
      if (!product || !product.is_active) {
        throw new Error('One of the selected products is no longer available.');
      }
      if (product.product_type !== 'direct') {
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
        product_image: product.images[0] || '',
        unit_price: product.price,
        quantity: reqItem.quantity,
        line_total: lineTotal,
      });

      database
        .prepare('UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?')
        .run(reqItem.quantity, new Date().toISOString(), product.id);
    }

    const qualifiesFreeDelivery =
      input.freeDeliveryThreshold > 0 && subtotal >= input.freeDeliveryThreshold;
    const deliveryFee = qualifiesFreeDelivery ? 0 : input.deliveryFee;
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));

    let orderCode = input.orderCodeGenerator();
    while (
      database.prepare('SELECT id FROM orders WHERE order_code = ?').get(orderCode)
    ) {
      orderCode = input.orderCodeGenerator();
    }

    const now = new Date().toISOString();
    const insertOrder = database
      .prepare(
        `INSERT INTO orders (
          order_code, customer_name, customer_phone, customer_phone_normalized,
          delivery_address, order_notes, subtotal, delivery_fee, total_amount,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
      )
      .run(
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

    database
      .prepare(
        `INSERT INTO order_status_history (order_id, status, note, changed_at)
         VALUES (?, 'Pending', 'Order placed on website checkout', ?)`
      )
      .run(orderId, now);

    return orderId;
  })();

  await localDb.persistDbAfterWrite();
  const created = localDb.getOrderRecord(createdOrderId);
  if (!created) {
    throw new Error('Order created but could not be loaded.');
  }
  return created;
}

export async function getOrderRecord(orderId: number): Promise<OrderRecord | null> {
  if (isUsingSupabase()) return supa.getOrderRecord(orderId);
  return localDb.getOrderRecord(orderId);
}

export async function trackOrderVerified(
  orderCode: string,
  phone: string
): Promise<OrderRecord | null> {
  if (isUsingSupabase()) return supa.trackOrderVerified(orderCode, phone);
  return localDb.trackOrderVerified(orderCode, phone);
}

export async function listAllOrders(
  search = '',
  statusFilter = ''
): Promise<OrderRecord[]> {
  if (isUsingSupabase()) return supa.listAllOrders(search, statusFilter);
  return localDb.listAllOrders(search, statusFilter);
}

export async function updateOrderStatus(
  orderId: number,
  status: OrderStatus,
  note = ''
): Promise<{ order: OrderRecord; orders: OrderRecord[]; stats: AdminStats }> {
  if (isUsingSupabase()) return supa.updateOrderStatus(orderId, status, note);

  const existing = localDb.getOrderRecord(orderId);
  if (!existing) {
    throw new Error('Order not found.');
  }

  const database = localDb.getDb();
  const now = new Date().toISOString();
  database.transaction(() => {
    database
      .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, now, orderId);
    database
      .prepare(
        'INSERT INTO order_status_history (order_id, status, note, changed_at) VALUES (?, ?, ?, ?)'
      )
      .run(orderId, status, note || `Status updated to ${status}`, now);
  })();

  await localDb.persistDbAfterWrite();
  const updated = localDb.getOrderRecord(orderId);
  if (!updated) {
    throw new Error('Order not found.');
  }
  return {
    order: updated,
    orders: localDb.listAllOrders(),
    stats: localDb.getAdminStats(),
  };
}

export async function listCustomers(): Promise<CustomerSummary[]> {
  if (isUsingSupabase()) return supa.listCustomers();
  return localDb.listCustomers();
}

export async function getAdminStats(): Promise<AdminStats> {
  if (isUsingSupabase()) return supa.getAdminStats();
  return localDb.getAdminStats();
}

// ================= MEDIA =================

export async function saveMediaAsset(
  id: string,
  mimeType: string,
  buffer: Buffer
): Promise<void> {
  if (isUsingSupabase()) {
    await supa.saveMediaAsset(id, mimeType, buffer);
    return;
  }
  await localDb.saveMediaAsset(id, mimeType, buffer);
}

export async function getMediaAsset(
  id: string
): Promise<{ mimeType: string; data: Buffer } | null> {
  if (isUsingSupabase()) return supa.getMediaAsset(id);
  return localDb.getMediaAsset(id);
}

// ================= ADMIN AUTH =================

export async function needsAdminBootstrap(): Promise<boolean> {
  if (isUsingSupabase()) return supa.needsAdminBootstrap();
  return localNeedsAdminBootstrap();
}

export async function bootstrapFirstAdmin(
  email: string,
  password: string
): Promise<{ token: string; email: string; recoveryKey: string }> {
  if (isUsingSupabase()) return supa.bootstrapFirstAdmin(email, password);
  const res = localBootstrapFirstAdmin(email, password);
  await localDb.persistDbAfterWrite();
  return res;
}

export async function authenticateAdmin(
  email: string,
  password: string
): Promise<{ token: string; email: string } | null> {
  if (isUsingSupabase()) return supa.authenticateAdmin(email, password);
  return localAuthenticateAdmin(email, password);
}

export async function startPasswordReset(
  email: string,
  recoveryKey: string
): Promise<string | null> {
  if (isUsingSupabase()) return supa.startPasswordReset(email, recoveryKey);
  const token = localStartPasswordReset(email, recoveryKey);
  if (token) await localDb.persistDbAfterWrite();
  return token;
}

export async function completePasswordReset(
  email: string,
  resetToken: string,
  newPassword: string
): Promise<boolean> {
  if (isUsingSupabase()) {
    return supa.completePasswordReset(email, resetToken, newPassword);
  }
  const ok = localCompletePasswordReset(email, resetToken, newPassword);
  if (ok) await localDb.persistDbAfterWrite();
  return ok;
}

export async function changeAdminPassword(
  adminId: number,
  currentPassword: string,
  newPassword: string
): Promise<boolean> {
  if (isUsingSupabase()) {
    return supa.changeAdminPassword(adminId, currentPassword, newPassword);
  }
  const ok = localChangeAdminPassword(adminId, currentPassword, newPassword);
  if (ok) await localDb.persistDbAfterWrite();
  return ok;
}

export async function rotateRecoveryKey(adminId: number): Promise<string | null> {
  if (isUsingSupabase()) return supa.rotateRecoveryKey(adminId);
  const next = localRotateRecoveryKey(adminId);
  if (next) await localDb.persistDbAfterWrite();
  return next;
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!isUsingSupabase()) {
    localRequireAdmin(req, res, next);
    return;
  }

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.slice(7).trim();
    const admin = await supa.verifyBearerAdminToken(token);
    if (!admin) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    req.admin = admin;
    next();
  } catch (err) {
    next(err);
  }
}

// ================= ANALYTICS =================

export async function recordVisitorHeartbeat(params: {
  visitorId: string;
  sessionId: string;
  currentView: string;
  currentGame: string;
  deviceType: string;
  isOnline: boolean;
}): Promise<void> {
  if (isUsingSupabase()) {
    await supa.recordVisitorHeartbeat(params);
    return;
  }
  localDb.recordVisitorHeartbeat(params);
}

export async function recordPageView(params: {
  visitorId: string;
  sessionId: string;
  viewName: string;
  pathDetail: string;
  deviceType: string;
}): Promise<void> {
  if (isUsingSupabase()) {
    await supa.recordPageView(params);
    return;
  }
  localDb.recordPageView(params);
  await localDb.persistDbAfterWrite();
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
  if (isUsingSupabase()) {
    await supa.recordGamePlay(params);
    return;
  }
  localDb.recordGamePlay(params);
  await localDb.persistDbAfterWrite();
}

export async function getPublicAnalyticsSummary(): Promise<PublicAnalyticsSummary> {
  if (isUsingSupabase()) return supa.getPublicAnalyticsSummary();
  return localDb.getPublicAnalyticsSummary();
}

export async function getAdminAnalytics(): Promise<AdminAnalyticsPayload> {
  if (isUsingSupabase()) return supa.getAdminAnalytics();
  return localDb.getAdminAnalytics();
}
