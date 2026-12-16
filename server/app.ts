import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import {
  authenticateAdmin,
  bootstrapFirstAdmin,
  changeAdminPassword,
  completePasswordReset,
  isEnvAdminConfigured,
  needsAdminBootstrap,
  requireAdmin,
  rotateRecoveryKey,
  startPasswordReset,
  type AuthenticatedRequest,
} from './auth.ts';
import { EventEmitter } from 'events';
import path from 'path';
import fs from 'fs';
import {
  getAdminAnalytics,
  getAdminSettings,
  getAdminStats,
  getDb,
  getMediaAsset,
  getOrderRecord,
  getProductById,
  getPublicAnalyticsSummary,
  getPublicSettings,
  getWhatsAppNumber,
  isEphemeralVercelMode,
  listAllOrders,
  listCategories,
  listCustomers,
  listHeroSlides,
  listProducts,
  listPromoSlides,
  normalizePhone,
  persistDbAfterWrite,
  recordGamePlay,
  recordPageView,
  recordVisitorHeartbeat,
  saveMediaAsset,
  slugify,
  syncDbBeforeRead,
  trackOrderVerified,
  updateSettings,
  UPLOADS_DIR,
} from './db.ts';
import { GAMING_ZONE_GAMES, ORDER_STATUSES, type OrderStatus } from '../src/types.ts';

const analyticsEvents = new EventEmitter();
analyticsEvents.setMaxListeners(100);

function cleanAnalyticsId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, 64);
}

function cleanAnalyticsText(raw: unknown, maxLen = 64): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function cleanDeviceType(raw: unknown): 'mobile' | 'tablet' | 'desktop' {
  if (raw === 'mobile' || raw === 'tablet') return raw;
  return 'desktop';
}

function sanitizeLinkUrl(raw: unknown, allowAnchor = true): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (allowAnchor && trimmed.startsWith('#')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (MIME_TO_EXT[file.mimetype.toLowerCase()]) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WebP, and GIF images are supported.'));
    }
  },
});

function generateOrderCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const suffix = crypto.randomInt(1000, 9999);
  return `GB-${yy}${mm}-${suffix}`;
}

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));
  app.use('/api/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/media/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9._-]{1,120}$/.test(id)) {
      res.status(400).json({ error: 'Invalid media ID' });
      return;
    }
    const asset = await getMediaAsset(id);
    if (!asset) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(asset.data);
  });

  app.use('/api', async (req, _res, next) => {
    if (
      req.path === '/health' ||
      req.path.startsWith('/media/') ||
      req.path === '/analytics/stream'
    ) {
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

  // ================= VISITOR & GAME ANALYTICS =================

  const broadcastAnalytics = () => {
    try {
      const summary = getPublicAnalyticsSummary();
      analyticsEvents.emit('update', summary);
    } catch {
      // ignore broadcast errors
    }
  };

  app.get('/api/analytics/public', (_req, res) => {
    res.json({ summary: getPublicAnalyticsSummary() });
  });

  app.get('/api/analytics/stream', (req, res) => {
    if (process.env.VERCEL) {
      res.status(204).end();
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSummary = (summary = getPublicAnalyticsSummary()) => {
      res.write(`event: summary\ndata: ${JSON.stringify(summary)}\n\n`);
    };

    sendSummary();

    const onUpdate = (summary: ReturnType<typeof getPublicAnalyticsSummary>) => {
      sendSummary(summary);
    };
    analyticsEvents.on('update', onUpdate);

    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      analyticsEvents.off('update', onUpdate);
    });
  });

  app.post(
    '/api/analytics/heartbeat',
    express.text({ type: 'text/plain', limit: '32kb' }),
    async (req, res) => {
      let body: Record<string, unknown> = {};
      if (typeof req.body === 'string') {
        try {
          body = JSON.parse(req.body) as Record<string, unknown>;
        } catch {
          body = {};
        }
      } else if (req.body && typeof req.body === 'object') {
        body = req.body as Record<string, unknown>;
      }

      const visitorId = cleanAnalyticsId(body.visitor_id);
      const sessionId = cleanAnalyticsId(body.session_id);
      if (!visitorId || !sessionId) {
        res.status(400).json({ error: 'Invalid visitor session.' });
        return;
      }

      const currentView = cleanAnalyticsText(body.current_view || 'home', 32) || 'home';
      const currentGame = cleanAnalyticsText(body.current_game || '', 64);
      const deviceType = cleanDeviceType(body.device_type);
      const isOnline = body.is_online !== false;

      recordVisitorHeartbeat({
        visitorId,
        sessionId,
        currentView,
        currentGame,
        deviceType,
        isOnline,
      });

      if (!isOnline) {
        await persistDbAfterWrite();
      }
      broadcastAnalytics();
      res.json({ summary: getPublicAnalyticsSummary() });
    }
  );

  app.post('/api/analytics/pageview', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const visitorId = cleanAnalyticsId(body.visitor_id);
    const sessionId = cleanAnalyticsId(body.session_id);
    if (!visitorId || !sessionId) {
      res.status(400).json({ error: 'Invalid visitor session.' });
      return;
    }

    const viewName = cleanAnalyticsText(body.view_name || 'home', 32) || 'home';
    const pathDetail = cleanAnalyticsText(body.path_detail || '', 80);
    const deviceType = cleanDeviceType(body.device_type);

    recordPageView({
      visitorId,
      sessionId,
      viewName,
      pathDetail,
      deviceType,
    });

    await persistDbAfterWrite();
    broadcastAnalytics();
    res.json({ summary: getPublicAnalyticsSummary() });
  });

  app.post('/api/analytics/gameplay', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const visitorId = cleanAnalyticsId(body.visitor_id);
    const sessionId = cleanAnalyticsId(body.session_id);
    const gameId = cleanAnalyticsText(body.game_id, 40);
    const gameMeta = GAMING_ZONE_GAMES.find((g) => g.id === gameId);

    if (!visitorId || !sessionId || !gameMeta) {
      res.status(400).json({ error: 'Invalid gameplay payload.' });
      return;
    }

    const score = Number.isFinite(Number(body.score)) ? Number(body.score) : 0;
    const durationSeconds = Number.isFinite(Number(body.duration_seconds))
      ? Number(body.duration_seconds)
      : 0;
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
      deviceType,
    });

    await persistDbAfterWrite();
    broadcastAnalytics();
    res.json({ summary: getPublicAnalyticsSummary() });
  });

  // Public Storefront Payload (explicitly excludes private whatsapp_number)
  app.get('/api/storefront', (_req, res) => {
    res.json({
      settings: getPublicSettings(),
      categories: listCategories(true),
      heroSlides: listHeroSlides(true),
      promoSlides: listPromoSlides(true),
      products: listProducts(true),
    });
  });

  app.get('/api/products/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid product ID' });
      return;
    }
    const product = getProductById(id);
    if (!product || !product.is_active) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const related = listProducts(true)
      .filter((p) => p.id !== product.id)
      .sort((a, b) => {
        const aMatch = a.category_id === product.category_id ? 1 : 0;
        const bMatch = b.category_id === product.category_id ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 4);
    res.json({ product, related });
  });

  // Create Order (Checkout) -> Returns Order + WhatsApp ordering link ONLY after successful creation
  app.post('/api/orders', async (req, res) => {
    const body = req.body || {};
    const customerName =
      typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
    const customerPhone =
      typeof body.customer_phone === 'string' ? body.customer_phone.trim() : '';
    const deliveryAddress =
      typeof body.delivery_address === 'string' ? body.delivery_address.trim() : '';
    const orderNotes =
      typeof body.order_notes === 'string' ? body.order_notes.trim() : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    const normalizedPhone = normalizePhone(customerPhone);
    if (normalizedPhone.length < 6) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }
    if (deliveryAddress.length < 5) {
      res.status(400).json({ error: 'Please enter your full delivery address.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }

    const parsedItems: Array<{ product_id: number; quantity: number }> = [];
    for (const item of rawItems) {
      const pid = Number(item?.product_id);
      const qty = Number(item?.quantity);
      if (
        !Number.isInteger(pid) ||
        pid <= 0 ||
        !Number.isInteger(qty) ||
        qty <= 0 ||
        qty > 99
      ) {
        res.status(400).json({ error: 'Invalid cart item quantity.' });
        return;
      }
      parsedItems.push({ product_id: pid, quantity: qty });
    }

    const settings = getPublicSettings();
    const database = getDb();

    try {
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

        for (const reqItem of parsedItems) {
          const product = getProductById(reqItem.product_id);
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

          database.prepare(
            'UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?'
          ).run(reqItem.quantity, new Date().toISOString(), product.id);
        }

        const qualifiesFreeDelivery =
          settings.free_delivery_threshold > 0 &&
          subtotal >= settings.free_delivery_threshold;
        const deliveryFee = qualifiesFreeDelivery ? 0 : settings.delivery_fee;
        const totalAmount = Number((subtotal + deliveryFee).toFixed(2));

        let orderCode = generateOrderCode();
        while (
          database.prepare('SELECT id FROM orders WHERE order_code = ?').get(orderCode)
        ) {
          orderCode = generateOrderCode();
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

      const order = getOrderRecord(createdOrderId)!;
      const whatsappRaw = getWhatsAppNumber();
      const whatsappDigits = whatsappRaw.replace(/[^\d]/g, '');

      let whatsappUrl = '';
      if (whatsappDigits) {
        const itemLines = order.items
          .map(
            (i) =>
              `- ${i.product_name} x${i.quantity} (${settings.currency_symbol}${i.line_total})`
          )
          .join('\n');
        const message = [
          `Hello ${settings.site_name}, I have placed an order:`,
          `Order ID: ${order.order_code}`,
          `Name: ${order.customer_name}`,
          `Phone: ${order.customer_phone}`,
          `Address: ${order.delivery_address}`,
          `Items:\n${itemLines}`,
          `Total: ${settings.currency_symbol}${order.total_amount}`,
        ].join('\n\n');
        whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
          message
        )}`;
      }

      res.status(201).json({
        order,
        whatsapp_number: whatsappRaw,
        whatsapp_url: whatsappUrl,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to place order.';
      res.status(400).json({ error: message });
    }
  });

  // Customer Order Tracking (Requires BOTH Order ID + Customer Phone Number)
  app.post('/api/orders/track', (req, res) => {
    const orderCode =
      typeof req.body?.order_code === 'string' ? req.body.order_code : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';

    if (!orderCode.trim() || !phone.trim()) {
      res.status(400).json({
        error:
          'Both Order ID and the phone number used at checkout are required.',
      });
      return;
    }

    const order = trackOrderVerified(orderCode, phone);
    if (!order) {
      res.status(404).json({
        error:
          'No matching order found. Please verify your Order ID and phone number.',
      });
      return;
    }

    res.json({ order });
  });

  // ================= ADMIN AUTHENTICATION =================

  app.get('/api/admin/auth/status', (_req, res) => {
    res.json({
      needsBootstrap: needsAdminBootstrap(),
      envConfigured: isEnvAdminConfigured(),
      ephemeral: isEphemeralVercelMode(),
    });
  });

  app.post('/api/admin/bootstrap', async (req, res) => {
    if (!needsAdminBootstrap()) {
      res.status(403).json({ error: 'Admin account is already initialized.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid admin email address.' });
      return;
    }
    if (password.length < 8) {
      res
        .status(400)
        .json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    try {
      const result = bootstrapFirstAdmin(email, password);
      await persistDbAfterWrite();
      res.status(201).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Bootstrap failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/admin/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const session = authenticateAdmin(email, password);
    if (!session) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    res.json(session);
  });

  app.post('/api/admin/forgot-password', async (req, res) => {
    if (isEnvAdminConfigured()) {
      res.status(400).json({
        error:
          'Admin credentials are managed via server environment Secrets. Update ADMIN_PASSWORD in your environment settings.',
      });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const recoveryKey =
      typeof req.body?.recovery_key === 'string' ? req.body.recovery_key : '';

    if (!email.trim() || !recoveryKey.trim()) {
      res
        .status(400)
        .json({ error: 'Admin email and Master Recovery Key are required.' });
      return;
    }

    const resetToken = startPasswordReset(email, recoveryKey);
    if (!resetToken) {
      res.status(401).json({ error: 'Invalid email or Master Recovery Key.' });
      return;
    }

    await persistDbAfterWrite();
    res.json({ resetToken });
  });

  app.post('/api/admin/reset-password', async (req, res) => {
    if (isEnvAdminConfigured()) {
      res.status(400).json({ error: 'Managed by environment secrets.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const resetToken =
      typeof req.body?.reset_token === 'string' ? req.body.reset_token : '';
    const newPassword =
      typeof req.body?.new_password === 'string' ? req.body.new_password : '';

    if (newPassword.length < 8) {
      res
        .status(400)
        .json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const ok = completePasswordReset(email, resetToken, newPassword);
    if (!ok) {
      res.status(400).json({ error: 'Reset token is invalid or has expired.' });
      return;
    }

    await persistDbAfterWrite();
    res.json({ ok: true });
  });

  // ================= PROTECTED ADMIN ENDPOINTS =================

  app.get('/api/admin/me', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({ admin: req.admin });
  });

  app.post(
    '/api/admin/change-password',
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      if (req.admin?.mode === 'env') {
        res.status(400).json({
          error: 'Credentials managed by server Secrets cannot be changed from UI.',
        });
        return;
      }
      const currentPassword =
        typeof req.body?.current_password === 'string'
          ? req.body.current_password
          : '';
      const newPassword =
        typeof req.body?.new_password === 'string' ? req.body.new_password : '';

      if (newPassword.length < 8) {
        res
          .status(400)
          .json({ error: 'New password must be at least 8 characters.' });
        return;
      }

      const ok = changeAdminPassword(req.admin!.id, currentPassword, newPassword);
      if (!ok) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      await persistDbAfterWrite();
      const reAuth = authenticateAdmin(req.admin!.email, newPassword);
      res.json({ ok: true, token: reAuth?.token || '' });
    }
  );

  app.post(
    '/api/admin/rotate-recovery-key',
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      if (req.admin?.mode === 'env') {
        res
          .status(400)
          .json({ error: 'Not available in environment-managed mode.' });
        return;
      }
      const recoveryKey = rotateRecoveryKey(req.admin!.id);
      if (!recoveryKey) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      await persistDbAfterWrite();
      res.json({ recoveryKey });
    }
  );

  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    upload.single('image')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Image upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      try {
        const ext = MIME_TO_EXT[req.file.mimetype.toLowerCase()] || '.jpg';
        const mediaId = `${crypto.randomUUID()}${ext}`;
        await saveMediaAsset(mediaId, req.file.mimetype, req.file.buffer);
        if (!process.env.VERCEL) {
          fs.writeFileSync(path.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error:
            saveErr instanceof Error ? saveErr.message : 'Unable to save image.',
        });
      }
    });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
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
      persistenceMode: isEphemeralVercelMode() ? 'ephemeral' : 'persistent',
    });
  });

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    res.json(getAdminAnalytics());
  });

  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    res.json({ settings: getAdminSettings() });
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    const b = req.body || {};
    const next = updateSettings({
      site_name:
        typeof b.site_name === 'string'
          ? b.site_name.trim() || 'GENIE BAZAR'
          : undefined,
      site_logo:
        typeof b.site_logo === 'string'
          ? sanitizeLinkUrl(b.site_logo, false)
          : undefined,
      announcement_enabled:
        b.announcement_enabled !== undefined
          ? Boolean(b.announcement_enabled)
          : undefined,
      announcement_text:
        typeof b.announcement_text === 'string'
          ? b.announcement_text.trim()
          : undefined,
      whatsapp_number:
        typeof b.whatsapp_number === 'string'
          ? b.whatsapp_number.trim()
          : undefined,
      contact_email:
        typeof b.contact_email === 'string'
          ? b.contact_email.trim()
          : undefined,
      contact_phone:
        typeof b.contact_phone === 'string'
          ? b.contact_phone.trim()
          : undefined,
      contact_address:
        typeof b.contact_address === 'string'
          ? b.contact_address.trim()
          : undefined,
      about_text:
        typeof b.about_text === 'string' ? b.about_text.trim() : undefined,
      support_hours:
        typeof b.support_hours === 'string'
          ? b.support_hours.trim()
          : undefined,
      copyright_text:
        typeof b.copyright_text === 'string'
          ? b.copyright_text.trim()
          : undefined,
      currency_symbol:
        typeof b.currency_symbol === 'string'
          ? b.currency_symbol.trim() || '৳'
          : undefined,
      delivery_fee:
        b.delivery_fee !== undefined
          ? Math.max(0, Number(b.delivery_fee) || 0)
          : undefined,
      free_delivery_threshold:
        b.free_delivery_threshold !== undefined
          ? Math.max(0, Number(b.free_delivery_threshold) || 0)
          : undefined,
    });
    await persistDbAfterWrite();
    res.json({ settings: next, publicSettings: getPublicSettings() });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAdmin, async (req, res) => {
    const database = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const isActive = req.body?.is_active !== false ? 1 : 0;
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    let slug = slugify(name);
    if (database.prepare('SELECT id FROM categories WHERE slug = ?').get(slug)) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }
    const maxOrder = (
      database.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories').get() as {
        m: number;
      }
    ).m;
    database.prepare(
      'INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)'
    ).run(name, slug, description, maxOrder + 1, isActive);
    await persistDbAfterWrite();
    res.status(201).json({ categories: listCategories(false) });
  });

  app.put('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const isActive = req.body?.is_active !== false ? 1 : 0;
    if (!Number.isInteger(id) || !name) {
      res.status(400).json({ error: 'Valid category ID and name are required.' });
      return;
    }
    getDb().prepare(
      'UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?'
    ).run(name, description, isActive, id);
    await persistDbAfterWrite();
    res.json({ categories: listCategories(false) });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    getDb().prepare('DELETE FROM categories WHERE id = ?').run(id);
    await persistDbAfterWrite();
    res.json({ categories: listCategories(false) });
  });

  // Hero Slides CRUD + Reorder
  app.post('/api/admin/hero-slides', requireAdmin, async (req, res) => {
    const database = getDb();
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const description =
      typeof b.description === 'string' ? b.description.trim() : '';
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const buttonText =
      typeof b.button_text === 'string' ? b.button_text.trim() : '';
    const buttonLink = sanitizeLinkUrl(b.button_link, true);
    const isActive = b.is_active !== false ? 1 : 0;

    if (!title || !imageUrl) {
      res.status(400).json({ error: 'Slide heading and image are required.' });
      return;
    }

    const maxOrder = (
      database.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM hero_slides').get() as {
        m: number;
      }
    ).m;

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

  app.put('/api/admin/hero-slides/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const description =
      typeof b.description === 'string' ? b.description.trim() : '';
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const buttonText =
      typeof b.button_text === 'string' ? b.button_text.trim() : '';
    const buttonLink = sanitizeLinkUrl(b.button_link, true);
    const isActive = b.is_active !== false ? 1 : 0;

    if (!Number.isInteger(id) || !title || !imageUrl) {
      res
        .status(400)
        .json({ error: 'Valid slide ID, heading, and image are required.' });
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

  app.delete('/api/admin/hero-slides/:id', requireAdmin, async (req, res) => {
    getDb().prepare('DELETE FROM hero_slides WHERE id = ?').run(Number(req.params.id));
    await persistDbAfterWrite();
    res.json({ heroSlides: listHeroSlides(false) });
  });

  app.post('/api/admin/hero-slides/reorder', requireAdmin, async (req, res) => {
    const database = getDb();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    const stmt = database.prepare('UPDATE hero_slides SET sort_order = ? WHERE id = ?');
    database.transaction(() => {
      ids.forEach((id: number, idx: number) => {
        if (Number.isInteger(id)) stmt.run(idx + 1, id);
      });
    })();
    await persistDbAfterWrite();
    res.json({ heroSlides: listHeroSlides(false) });
  });

  // Promo Slides CRUD + Reorder
  app.post('/api/admin/promo-slides', requireAdmin, async (req, res) => {
    const database = getDb();
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const subtitle = typeof b.subtitle === 'string' ? b.subtitle.trim() : '';
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const linkUrl = sanitizeLinkUrl(b.link_url, true);
    const linkText = typeof b.link_text === 'string' ? b.link_text.trim() : '';
    const isActive = b.is_active !== false ? 1 : 0;

    if (!title || !imageUrl) {
      res.status(400).json({ error: 'Promo title and image are required.' });
      return;
    }

    const maxOrder = (
      database.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM promo_slides').get() as {
        m: number;
      }
    ).m;

    database.prepare(
      `INSERT INTO promo_slides (title, subtitle, image_url, link_url, link_text, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(title, subtitle, imageUrl, linkUrl, linkText, maxOrder + 1, isActive);

    await persistDbAfterWrite();
    res.status(201).json({ promoSlides: listPromoSlides(false) });
  });

  app.put('/api/admin/promo-slides/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const subtitle = typeof b.subtitle === 'string' ? b.subtitle.trim() : '';
    const imageUrl = sanitizeLinkUrl(b.image_url, false);
    const linkUrl = sanitizeLinkUrl(b.link_url, true);
    const linkText = typeof b.link_text === 'string' ? b.link_text.trim() : '';
    const isActive = b.is_active !== false ? 1 : 0;

    if (!Number.isInteger(id) || !title || !imageUrl) {
      res
        .status(400)
        .json({ error: 'Valid promo ID, title, and image are required.' });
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

  app.delete('/api/admin/promo-slides/:id', requireAdmin, async (req, res) => {
    getDb().prepare('DELETE FROM promo_slides WHERE id = ?').run(Number(req.params.id));
    await persistDbAfterWrite();
    res.json({ promoSlides: listPromoSlides(false) });
  });

  app.post('/api/admin/promo-slides/reorder', requireAdmin, async (req, res) => {
    const database = getDb();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    const stmt = database.prepare('UPDATE promo_slides SET sort_order = ? WHERE id = ?');
    database.transaction(() => {
      ids.forEach((id: number, idx: number) => {
        if (Number.isInteger(id)) stmt.run(idx + 1, id);
      });
    })();
    await persistDbAfterWrite();
    res.json({ promoSlides: listPromoSlides(false) });
  });

  // Products CRUD
  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    const database = getDb();
    const b = req.body || {};
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    const categoryId = b.category_id ? Number(b.category_id) : null;
    const price = Number(b.price);
    const compareAtPrice =
      b.compare_at_price !== null &&
      b.compare_at_price !== undefined &&
      b.compare_at_price !== ''
        ? Number(b.compare_at_price)
        : null;
    const description =
      typeof b.description === 'string' ? b.description.trim() : '';
    const details = Array.isArray(b.details)
      ? b.details.map((d: unknown) => String(d).trim()).filter(Boolean)
      : [];
    const images = Array.isArray(b.images)
      ? b.images
          .map((img: unknown) => sanitizeLinkUrl(img, false))
          .filter(Boolean)
      : [];
    const stock = Math.max(0, Math.floor(Number(b.stock) || 0));
    const productType = b.product_type === 'external' ? 'external' : 'direct';
    const externalUrl =
      productType === 'external' ? sanitizeLinkUrl(b.external_url, false) : '';
    const isFeatured = b.is_featured !== false ? 1 : 0;
    const isActive = b.is_active !== false ? 1 : 0;

    if (!name || !Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Product name and valid price are required.' });
      return;
    }
    if (productType === 'external' && !externalUrl) {
      res.status(400).json({
        error: 'External products require a valid http/https destination link.',
      });
      return;
    }

    let slug = slugify(name);
    if (database.prepare('SELECT id FROM products WHERE slug = ?').get(slug)) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const now = new Date().toISOString();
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

  app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = getProductById(id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const name = typeof b.name === 'string' ? b.name.trim() : existing.name;
    const categoryId =
      b.category_id !== undefined
        ? b.category_id
          ? Number(b.category_id)
          : null
        : existing.category_id;
    const price = b.price !== undefined ? Number(b.price) : existing.price;
    const compareAtPrice =
      b.compare_at_price !== undefined
        ? b.compare_at_price === null || b.compare_at_price === ''
          ? null
          : Number(b.compare_at_price)
        : existing.compare_at_price;
    const description =
      typeof b.description === 'string'
        ? b.description.trim()
        : existing.description;
    const details = Array.isArray(b.details)
      ? b.details.map((d: unknown) => String(d).trim()).filter(Boolean)
      : existing.details;
    const images = Array.isArray(b.images)
      ? b.images
          .map((img: unknown) => sanitizeLinkUrl(img, false))
          .filter(Boolean)
      : existing.images;
    const stock =
      b.stock !== undefined
        ? Math.max(0, Math.floor(Number(b.stock) || 0))
        : existing.stock;
    const productType = b.product_type === 'external' ? 'external' : 'direct';
    const externalUrl =
      productType === 'external' ? sanitizeLinkUrl(b.external_url, false) : '';
    const isFeatured =
      b.is_featured !== undefined
        ? b.is_featured
          ? 1
          : 0
        : existing.is_featured
        ? 1
        : 0;
    const isActive =
      b.is_active !== undefined
        ? b.is_active
          ? 1
          : 0
        : existing.is_active
        ? 1
        : 0;

    if (!name || !Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Valid name and price are required.' });
      return;
    }
    if (productType === 'external' && !externalUrl) {
      res
        .status(400)
        .json({ error: 'External products require a valid http/https URL.' });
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
      new Date().toISOString(),
      id
    );

    await persistDbAfterWrite();
    res.json({ products: listProducts(false), stats: getAdminStats() });
  });

  app.patch('/api/admin/products/:id/stock', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const stock = Math.max(0, Math.floor(Number(req.body?.stock) || 0));
    getDb().prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?').run(
      stock,
      new Date().toISOString(),
      id
    );
    await persistDbAfterWrite();
    res.json({ products: listProducts(false), stats: getAdminStats() });
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    getDb().prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
    await persistDbAfterWrite();
    res.json({ products: listProducts(false), stats: getAdminStats() });
  });

  // Orders Management
  app.get('/api/admin/orders', requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    res.json({ orders: listAllOrders(search, status) });
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const status =
      typeof req.body?.status === 'string' ? (req.body.status as OrderStatus) : null;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (!status || !ORDER_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const existing = getOrderRecord(id);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const database = getDb();
    const now = new Date().toISOString();
    database.transaction(() => {
      database.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
        status,
        now,
        id
      );
      database.prepare(
        'INSERT INTO order_status_history (order_id, status, note, changed_at) VALUES (?, ?, ?, ?)'
      ).run(id, status, note || `Status updated to ${status}`, now);
    })();

    await persistDbAfterWrite();
    res.json({
      order: getOrderRecord(id),
      orders: listAllOrders(),
      stats: getAdminStats(),
    });
  });

  app.get('/api/admin/customers', requireAdmin, (_req, res) => {
    res.json({ customers: listCustomers() });
  });

  return app;
}
