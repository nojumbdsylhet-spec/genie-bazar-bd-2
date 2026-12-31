import crypto from 'crypto';
import 'dotenv/config';
import { EventEmitter } from 'events';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  cleanSearchKeyword,
  matchCategoriesSmart,
  normalizeSearchText,
  searchProductsSmart,
} from '../src/lib/smartSearch.ts';
import { GAMING_ZONE_GAMES, ORDER_STATUSES, type OrderStatus } from '../src/types.ts';
import * as communityStore from './communityStore.ts';
import * as customerStore from './customerStore.ts';
import type { CustomerAuthRequest } from './customerStore.ts';
import * as dataStore from './dataStore.ts';
import type { AuthenticatedRequest } from './dataStore.ts';
import { normalizePhone, UPLOADS_DIR } from './db.ts';
import { resolveAppUrl } from './emailService.ts';
import {
  clearAppReleaseCache,
  getPublicAppReleaseInfo,
  isValidGitHubRepo,
  normalizeGitHubRepo,
  streamLatestApkDownload,
} from './githubReleases.ts';
import { registerPlatformUpgradeRoutes } from './platformUpgradeRoutes.ts';
import * as upgradeStore from './platformUpgradeStore.ts';
import * as searchAnalyticsStore from './searchAnalyticsStore.ts';
import {
  buildNewsOgMeta,
  buildProductOgMeta,
  injectOgMetaIntoHtml,
  readBuiltIndexHtml,
  renderFallbackProductHtml,
  resolvePublicOrigin,
} from './ogMeta.ts';
import {
  OAUTH_STATE_COOKIE_NAME,
  clearOAuthStateCookie,
  consumeOAuthState,
  createOAuthState,
  getOAuthProviderStatus,
  getOAuthRedirectUri,
  parseCookieValue,
  renderOAuthCallbackHtml,
  setOAuthStateCookie,
  type OAuthProvider,
} from './oauthHelpers.ts';

const analyticsEvents = new EventEmitter();
analyticsEvents.setMaxListeners(100);

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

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

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const info = await dataStore.getPersistenceInfo(true);
      res.json({
        ok: true,
        storageProvider: info.storageProvider,
        supabaseConfigured: info.supabaseConfigured,
        schemaPending: info.schemaPending,
        schemaDiagnostic: info.schemaDiagnostic,
      });
    })
  );

  const isValidImageBuffer = (buf: Buffer): boolean => {
    if (!buf || buf.length < 12) return false;
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return true;
    }
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return true;
    }
    const header6 = buf.slice(0, 6).toString('ascii');
    if (header6 === 'GIF87a' || header6 === 'GIF89a') {
      return true;
    }
    if (
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP'
    ) {
      return true;
    }
    return false;
  };

  app.get(
    '/api/media/:id',
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      if (!/^[a-zA-Z0-9._-]{1,120}$/.test(id)) {
        res.status(400).json({ error: 'Invalid media ID' });
        return;
      }
      const asset = await dataStore.getMediaAsset(id);
      if (!asset) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).json({ error: 'Image not found' });
        return;
      }
      if (!isValidImageBuffer(asset.data) && !upgradeStore.isValidVideoBuffer(asset.data)) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).json({ error: 'Corrupted or invalid media asset' });
        return;
      }
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (upgradeStore.isValidVideoBuffer(asset.data)) {
        const totalSize = asset.data.length;
        res.setHeader('Accept-Ranges', 'bytes');
        const range = req.headers.range;
        if (range) {
          const match = /bytes=(\d+)-(\d*)/.exec(range);
          if (match) {
            const start = Math.min(Number(match[1]), totalSize - 1);
            const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
            if (start <= end && start >= 0) {
              res.status(206);
              res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
              res.setHeader('Content-Length', String(end - start + 1));
              res.send(asset.data.subarray(start, end + 1));
              return;
            }
          }
        }
        res.setHeader('Content-Length', String(totalSize));
      }
      res.send(asset.data);
    })
  );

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
      await dataStore.syncBeforeRead();
      next();
    } catch (err) {
      next(err);
    }
  });

  // ================= OFFICIAL ANDROID APP RELEASES (GITHUB RELEASES) =================

  app.get(
    '/api/app/release',
    asyncHandler(async (req, res) => {
      const adminSettings = await dataStore.getAdminSettings();
      const configuredRepo = adminSettings.github_releases_repo || '';
      const forceRefresh = req.query.refresh === '1';
      const info = await getPublicAppReleaseInfo(configuredRepo, forceRefresh);
      res.setHeader('Cache-Control', 'no-store');
      res.json(info);
    })
  );

  app.get(
    '/api/app/download',
    asyncHandler(async (_req, res) => {
      const adminSettings = await dataStore.getAdminSettings();
      const configuredRepo = adminSettings.github_releases_repo || '';
      await streamLatestApkDownload(configuredRepo, res);
    })
  );

  // ================= VISITOR & GAME ANALYTICS =================

  const broadcastAnalytics = async () => {
    try {
      const summary = await dataStore.getPublicAnalyticsSummary();
      analyticsEvents.emit('update', summary);
    } catch {
      // ignore broadcast errors
    }
  };

  app.get(
    '/api/analytics/public',
    asyncHandler(async (_req, res) => {
      const summary = await dataStore.getPublicAnalyticsSummary();
      res.json({ summary });
    })
  );

  app.get('/api/analytics/stream', async (req, res) => {
    if (process.env.VERCEL) {
      res.status(204).end();
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSummary = async (summary?: Awaited<ReturnType<typeof dataStore.getPublicAnalyticsSummary>>) => {
      try {
        const payload = summary || (await dataStore.getPublicAnalyticsSummary());
        if (!res.writableEnded) {
          res.write(`event: summary\ndata: ${JSON.stringify(payload)}\n\n`);
        }
      } catch {
        // ignore closed stream errors
      }
    };

    void sendSummary();

    const onUpdate = (summary: Awaited<ReturnType<typeof dataStore.getPublicAnalyticsSummary>>) => {
      void sendSummary(summary);
    };
    analyticsEvents.on('update', onUpdate);

    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      analyticsEvents.off('update', onUpdate);
    });
  });

  app.post(
    '/api/analytics/heartbeat',
    express.text({ type: 'text/plain', limit: '32kb' }),
    asyncHandler(async (req, res) => {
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

      await dataStore.recordVisitorHeartbeat({
        visitorId,
        sessionId,
        currentView,
        currentGame,
        deviceType,
        isOnline,
      });

      if (!isOnline) {
        await dataStore.persistAfterWrite();
      }
      void broadcastAnalytics();
      const summary = await dataStore.getPublicAnalyticsSummary();
      res.json({ summary });
    })
  );

  app.post(
    '/api/analytics/pageview',
    asyncHandler(async (req, res) => {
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

      await dataStore.recordPageView({
        visitorId,
        sessionId,
        viewName,
        pathDetail,
        deviceType,
      });

      void broadcastAnalytics();
      const summary = await dataStore.getPublicAnalyticsSummary();
      res.json({ summary });
    })
  );

  app.post(
    '/api/analytics/gameplay',
    asyncHandler(async (req, res) => {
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

      await dataStore.recordGamePlay({
        visitorId,
        sessionId,
        gameId: gameMeta.id,
        gameName: gameMeta.name,
        score,
        durationSeconds,
        completed,
        deviceType,
      });

      void broadcastAnalytics();
      const summary = await dataStore.getPublicAnalyticsSummary();
      res.json({ summary });
    })
  );

  // Public Storefront Payload (explicitly excludes private whatsapp_number)
  app.get(
    '/api/storefront',
    asyncHandler(async (_req, res) => {
      const [settings, categories, heroSlides, promoSlides, products] = await Promise.all([
        dataStore.getPublicSettings(),
        dataStore.listCategories(true),
        dataStore.listHeroSlides(true),
        dataStore.listPromoSlides(true),
        dataStore.listProducts(true),
      ]);
      res.json({
        settings,
        categories,
        heroSlides,
        promoSlides,
        products,
      });
    })
  );

  app.get(
    '/api/products/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid product ID' });
        return;
      }
      const product = await dataStore.getProductById(id, true);
      if (!product || !product.is_active) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const allActive = await dataStore.listProducts(true);
      const related = allActive
        .filter((p) => p.id !== product.id)
        .sort((a, b) => {
          const aMatch = a.category_id === product.category_id ? 1 : 0;
          const bMatch = b.category_id === product.category_id ? 1 : 0;
          return bMatch - aMatch;
        })
        .slice(0, 4);
      res.json({ product, related });
    })
  );

  // Create Order (Checkout) -> Returns Order + WhatsApp ordering link ONLY after successful DB commit
  app.post(
    '/api/orders',
    asyncHandler(async (req, res) => {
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
      const normalized = normalizePhone(customerPhone);
      if (normalized.length < 6) {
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

      const mergedByProduct = new Map<number, number>();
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
        const combined = (mergedByProduct.get(pid) || 0) + qty;
        if (combined > 99) {
          res.status(400).json({ error: 'Maximum 99 units allowed per product.' });
          return;
        }
        mergedByProduct.set(pid, combined);
      }

      const parsedItems = Array.from(mergedByProduct.entries()).map(
        ([product_id, quantity]) => ({ product_id, quantity })
      );

      try {
        const settings = await dataStore.getPublicSettings();
        const signedInCustomer = await customerStore.getAuthenticatedCustomerState(req);
        const requestedRedeemPoints = Math.floor(Number(body.redeem_points || 0));
        const referralCode =
          typeof body.referral_code === 'string' ? body.referral_code.trim().toUpperCase() : '';

        // Compute server-verified loyalty redemption preview before creating order
        let approvedRedeem = { eligible: false, usable_points: 0, discount_amount: 0 };
        let finalNotes = orderNotes;
        if (requestedRedeemPoints > 0) {
          if (!signedInCustomer?.customer) {
            res.status(401).json({ error: 'Sign in required to redeem GENIE REWARDS points.' });
            return;
          }
          const allProducts = await dataStore.listProducts(true);
          const prodMap = new Map(allProducts.map((p) => [p.id, p]));
          let estSubtotal = 0;
          for (const item of parsedItems) {
            const p = prodMap.get(item.product_id);
            if (p) estSubtotal += Number(p.price || 0) * item.quantity;
          }
          const preview = await upgradeStore.previewPointsRedemption(
            signedInCustomer.customer.id,
            requestedRedeemPoints,
            estSubtotal
          );
          if (!preview.eligible) {
            res.status(400).json({ error: preview.reason || 'Unable to redeem points for this order.' });
            return;
          }
          approvedRedeem = preview;
          const redeemNote = `[GENIE REWARDS: -${preview.usable_points} pts = -${settings.currency_symbol}${preview.discount_amount.toFixed(2)} discount]`;
          finalNotes = finalNotes ? `${finalNotes}\n${redeemNote}` : redeemNote;
        }

        const order = await dataStore.createOrder({
          orderCodeGenerator: generateOrderCode,
          customerName,
          customerPhone,
          normalizedPhone: normalized,
          deliveryAddress,
          orderNotes: finalNotes,
          items: parsedItems,
          deliveryFee: settings.delivery_fee,
          freeDeliveryThreshold: settings.free_delivery_threshold,
        });

        if (signedInCustomer?.customer) {
          await customerStore.linkOrderToCustomer(order.id, signedInCustomer.customer);
          if (approvedRedeem.eligible && approvedRedeem.usable_points > 0) {
            await upgradeStore.commitOrderPointsRedemption(
              signedInCustomer.customer,
              order,
              approvedRedeem.usable_points,
              approvedRedeem.discount_amount
            );
          }
        }

        let referralStatus: { attached: boolean; reason?: string } | null = null;
        if (referralCode) {
          referralStatus = await upgradeStore.attachReferralToOrder(
            order,
            signedInCustomer?.customer || null,
            referralCode
          );
        }

        const whatsappRaw = await dataStore.getWhatsAppNumber();
        const whatsappDigits = whatsappRaw.replace(/[^\d]/g, '');

        let whatsappUrl = '';
        if (whatsappDigits) {
          const itemLines = order.items
            .map(
              (i) =>
                `- ${i.product_name} x${i.quantity} (${settings.currency_symbol}${i.line_total})`
            )
            .join('\n');
          const payableAfterPts = approvedRedeem.eligible
            ? Math.max(0, order.total_amount - approvedRedeem.discount_amount)
            : order.total_amount;
          const message = [
            `Hello ${settings.site_name}, I have placed an order:`,
            `Order ID: ${order.order_code}`,
            `Name: ${order.customer_name}`,
            `Phone: ${order.customer_phone}`,
            `Address: ${order.delivery_address}`,
            `Items:\n${itemLines}`,
            approvedRedeem.eligible
              ? `GENIE REWARDS Discount: -${settings.currency_symbol}${approvedRedeem.discount_amount.toFixed(2)} (${approvedRedeem.usable_points} pts)`
              : '',
            `Total: ${settings.currency_symbol}${payableAfterPts.toFixed(2)}`,
          ]
            .filter(Boolean)
            .join('\n\n');
          whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
            message
          )}`;
        }

        res.status(201).json({
          order,
          whatsapp_number: whatsappRaw,
          whatsapp_url: whatsappUrl,
          rewards_redeemed: approvedRedeem.eligible ? approvedRedeem : null,
          referral_status: referralStatus,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to place order.';
        const statusCode = message.includes('not created yet') ? 503 : 400;
        res.status(statusCode).json({ error: message });
      }
    })
  );

  // Customer Order Tracking (Requires BOTH Order ID + Customer Phone Number)
  app.post(
    '/api/orders/track',
    asyncHandler(async (req, res) => {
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

      const order = await dataStore.trackOrderVerified(orderCode, phone);
      if (!order) {
        res.status(404).json({
          error:
            'No matching order found. Please verify your Order ID and phone number.',
        });
        return;
      }

      res.json({ order });
    })
  );

  // Verify Customer Order ID for 3-Day Gaming Zone Unlock (no PII returned)
  app.post(
    '/api/gaming/verify-unlock',
    asyncHandler(async (req, res) => {
      const orderCode =
        typeof req.body?.order_code === 'string' ? req.body.order_code.trim() : '';

      if (orderCode.length < 4) {
        res.status(400).json({
          error: 'Please enter a valid Order ID received after ordering a product.',
        });
        return;
      }

      const result = await dataStore.verifyOrderForGaming(orderCode);
      if (!result) {
        res.status(404).json({
          error:
            'Order ID not found. Place an order in the shop to get an Order ID and unlock 3 days of Gaming Zone access.',
        });
        return;
      }

      if (!result.valid) {
        res.status(403).json({
          error: 'This Order ID was cancelled and cannot unlock Gaming Zone.',
        });
        return;
      }

      res.json({
        valid: true,
        order_code: result.order_code,
        unlock_days: 3,
      });
    })
  );

  // ================= ADMIN AUTHENTICATION (No Public Signup) =================

  app.get(
    '/api/admin/auth/status',
    asyncHandler(async (_req, res) => {
      const info = await dataStore.getPersistenceInfo(true);
      const needsBootstrap = await dataStore.needsAdminBootstrap();
      res.json({
        needsBootstrap,
        envConfigured: dataStore.isEnvAdminConfigured(),
        ephemeral: info.ephemeral,
        storageProvider: info.storageProvider,
        supabaseConfigured: info.supabaseConfigured,
        supabaseServiceRoleConfigured: info.supabaseServiceRoleConfigured,
        schemaPending: info.schemaPending,
      });
    })
  );

  app.post(
    '/api/admin/bootstrap',
    asyncHandler(async (req, res) => {
      const allowed = await dataStore.needsAdminBootstrap();
      if (!allowed) {
        const info = await dataStore.getPersistenceInfo(true);
        res.status(403).json({
          error:
            info.supabaseConfigured && !info.supabaseServiceRoleConfigured
              ? 'Server database credentials (SUPABASE_SERVICE_ROLE_KEY) must be configured before initializing admin.'
              : 'Admin account is already initialized.',
        });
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
        const result = await dataStore.bootstrapFirstAdmin(email, password);
        res.status(201).json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Bootstrap failed.';
        res.status(400).json({ error: message });
      }
    })
  );

  app.post(
    '/api/admin/login',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email.trim() || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const session = await dataStore.authenticateAdmin(email, password);
      if (!session) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      res.json(session);
    })
  );

  app.post(
    '/api/admin/forgot-password',
    asyncHandler(async (req, res) => {
      if (dataStore.isEnvAdminConfigured()) {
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

      const resetToken = await dataStore.startPasswordReset(email, recoveryKey);
      if (!resetToken) {
        res.status(401).json({ error: 'Invalid email or Master Recovery Key.' });
        return;
      }

      res.json({ resetToken });
    })
  );

  app.post(
    '/api/admin/reset-password',
    asyncHandler(async (req, res) => {
      if (dataStore.isEnvAdminConfigured()) {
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

      const ok = await dataStore.completePasswordReset(email, resetToken, newPassword);
      if (!ok) {
        res.status(400).json({ error: 'Reset token is invalid or has expired.' });
        return;
      }

      res.json({ ok: true });
    })
  );

  // ================= PROTECTED ADMIN ENDPOINTS =================

  app.get('/api/admin/me', dataStore.requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({ admin: req.admin });
  });

  app.post(
    '/api/admin/change-password',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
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

      const ok = await dataStore.changeAdminPassword(
        req.admin!.id,
        currentPassword,
        newPassword
      );
      if (!ok) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      const reAuth = await dataStore.authenticateAdmin(req.admin!.email, newPassword);
      res.json({ ok: true, token: reAuth?.token || '' });
    })
  );

  app.post(
    '/api/admin/rotate-recovery-key',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      if (req.admin?.mode === 'env') {
        res
          .status(400)
          .json({ error: 'Not available in environment-managed mode.' });
        return;
      }
      const recoveryKey = await dataStore.rotateRecoveryKey(req.admin!.id);
      if (!recoveryKey) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      res.json({ recoveryKey });
    })
  );

  app.post('/api/admin/upload', dataStore.requireAdmin, (req, res) => {
    upload.single('image')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Image upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      if (!isValidImageBuffer(req.file.buffer)) {
        res.status(400).json({
          error:
            'The selected file is not a valid PNG, JPG, GIF, or WebP image (it may be corrupted or an HTML webpage saved as an image). Please select a real image file.',
        });
        return;
      }
      try {
        const ext = MIME_TO_EXT[req.file.mimetype.toLowerCase()] || '.jpg';
        const mediaId = `${crypto.randomUUID()}${ext}`;
        await dataStore.saveMediaAsset(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await dataStore.canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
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

  app.get(
    '/api/admin/overview',
    dataStore.requireAdmin,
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
        analyticsSummary,
        customerRegistry,
      ] = await Promise.all([
        dataStore.getAdminStats(),
        dataStore.getAdminSettings(),
        dataStore.listCategories(false),
        dataStore.listHeroSlides(false),
        dataStore.listPromoSlides(false),
        dataStore.listProducts(false),
        dataStore.listAllOrders(),
        dataStore.listCustomers(),
        dataStore.getPublicAnalyticsSummary(),
        customerStore.getAdminRegisteredCustomersAndSubscribers(),
      ]);

      const persistence = await dataStore.getPersistenceInfo(true);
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
        registeredCustomers: customerRegistry.registeredCustomers,
        newsletterSubscribers: customerRegistry.newsletterSubscribers,
        emailLogs: customerRegistry.emailLogs,
        emailService: customerRegistry.emailService,
        customerSchemaTablesReady: customerRegistry.customerSchemaTablesReady,
        persistenceMode: persistence.persistenceMode,
        storageProvider: persistence.storageProvider,
        schemaPending: persistence.schemaPending,
        schemaDiagnostic: persistence.schemaDiagnostic,
      });
    })
  );

  app.get(
    '/api/admin/supabase-schema',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
      if (!fs.existsSync(schemaPath)) {
        res.status(404).json({ error: 'Schema file not found.' });
        return;
      }
      const sql = fs.readFileSync(schemaPath, 'utf8');
      res.json({ sql });
    })
  );

  app.get(
    '/api/admin/analytics',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const payload = await dataStore.getAdminAnalytics();
      res.json(payload);
    })
  );

  app.post(
    '/api/admin/analytics/reset-views',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const resetAt = await dataStore.resetViewCounter();
      void broadcastAnalytics();
      const analytics = await dataStore.getAdminAnalytics();
      res.json({ reset_at: resetAt, analytics });
    })
  );

  app.get(
    '/api/admin/settings',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const settings = await dataStore.getAdminSettings();
      res.json({ settings });
    })
  );

  app.put(
    '/api/admin/settings',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      if (
        typeof b.currency_symbol === 'string' &&
        /^[\d.,+\-\s]+$/.test(b.currency_symbol.trim()) &&
        b.currency_symbol.trim().length > 0
      ) {
        res.status(400).json({
          error:
            'Currency Symbol must be a currency sign (such as ৳, BDT, or $), not a number.',
        });
        return;
      }
      const next = await dataStore.updateSettings({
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
        gaming_zone_locked:
          b.gaming_zone_locked !== undefined
            ? Boolean(b.gaming_zone_locked)
            : undefined,
        github_releases_repo:
          typeof b.github_releases_repo === 'string'
            ? (() => {
                if (!isValidGitHubRepo(b.github_releases_repo)) {
                  throw Object.assign(
                    new Error(
                      'GitHub Releases repository must use the format owner/repo (for example: yourname/genie-bazar-app).'
                    ),
                    { status: 400 }
                  );
                }
                return normalizeGitHubRepo(b.github_releases_repo);
              })()
            : undefined,
      });
      if (typeof b.github_releases_repo === 'string') {
        clearAppReleaseCache();
      }
      const publicSettings = await dataStore.getPublicSettings();
      res.json({ settings: next, publicSettings });
    })
  );

  // Categories CRUD
  app.post(
    '/api/admin/categories',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const isActive = req.body?.is_active !== false;
      if (!name) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const categories = await dataStore.createCategory(name, description, isActive);
      res.status(201).json({ categories });
    })
  );

  app.put(
    '/api/admin/categories/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const isActive = req.body?.is_active !== false;
      if (!Number.isInteger(id) || !name) {
        res.status(400).json({ error: 'Valid category ID and name are required.' });
        return;
      }
      const categories = await dataStore.updateCategory(id, name, description, isActive);
      res.json({ categories });
    })
  );

  app.delete(
    '/api/admin/categories/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const categories = await dataStore.deleteCategory(id);
      res.json({ categories });
    })
  );

  // Hero Slides CRUD + Reorder
  app.post(
    '/api/admin/hero-slides',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const title = typeof b.title === 'string' ? b.title.trim() : '';
      const description =
        typeof b.description === 'string' ? b.description.trim() : '';
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const buttonText =
        typeof b.button_text === 'string' ? b.button_text.trim() : '';
      const buttonLink = sanitizeLinkUrl(b.button_link, true);
      const isActive = b.is_active !== false;

      if (!title || !imageUrl) {
        res.status(400).json({ error: 'Slide heading and image are required.' });
        return;
      }

      const heroSlides = await dataStore.createHeroSlide({
        title,
        description,
        image_url: imageUrl,
        button_text: buttonText,
        button_link: buttonLink,
        is_active: isActive,
      });
      res.status(201).json({ heroSlides });
    })
  );

  app.put(
    '/api/admin/hero-slides/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const title = typeof b.title === 'string' ? b.title.trim() : '';
      const description =
        typeof b.description === 'string' ? b.description.trim() : '';
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const buttonText =
        typeof b.button_text === 'string' ? b.button_text.trim() : '';
      const buttonLink = sanitizeLinkUrl(b.button_link, true);
      const isActive = b.is_active !== false;

      if (!Number.isInteger(id) || !title || !imageUrl) {
        res
          .status(400)
          .json({ error: 'Valid slide ID, heading, and image are required.' });
        return;
      }

      const heroSlides = await dataStore.updateHeroSlide(id, {
        title,
        description,
        image_url: imageUrl,
        button_text: buttonText,
        button_link: buttonLink,
        is_active: isActive,
      });
      res.json({ heroSlides });
    })
  );

  app.delete(
    '/api/admin/hero-slides/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const heroSlides = await dataStore.deleteHeroSlide(Number(req.params.id));
      res.json({ heroSlides });
    })
  );

  app.post(
    '/api/admin/hero-slides/reorder',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
      const heroSlides = await dataStore.reorderHeroSlides(ids);
      res.json({ heroSlides });
    })
  );

  // Promo Slides CRUD + Reorder
  app.post(
    '/api/admin/promo-slides',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const title = typeof b.title === 'string' ? b.title.trim() : '';
      const subtitle = typeof b.subtitle === 'string' ? b.subtitle.trim() : '';
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const linkUrl = sanitizeLinkUrl(b.link_url, true);
      const linkText = typeof b.link_text === 'string' ? b.link_text.trim() : '';
      const isActive = b.is_active !== false;

      if (!title || !imageUrl) {
        res.status(400).json({ error: 'Promo title and image are required.' });
        return;
      }

      const promoSlides = await dataStore.createPromoSlide({
        title,
        subtitle,
        image_url: imageUrl,
        link_url: linkUrl,
        link_text: linkText,
        is_active: isActive,
      });
      res.status(201).json({ promoSlides });
    })
  );

  app.put(
    '/api/admin/promo-slides/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const title = typeof b.title === 'string' ? b.title.trim() : '';
      const subtitle = typeof b.subtitle === 'string' ? b.subtitle.trim() : '';
      const imageUrl = sanitizeLinkUrl(b.image_url, false);
      const linkUrl = sanitizeLinkUrl(b.link_url, true);
      const linkText = typeof b.link_text === 'string' ? b.link_text.trim() : '';
      const isActive = b.is_active !== false;

      if (!Number.isInteger(id) || !title || !imageUrl) {
        res
          .status(400)
          .json({ error: 'Valid promo ID, title, and image are required.' });
        return;
      }

      const promoSlides = await dataStore.updatePromoSlide(id, {
        title,
        subtitle,
        image_url: imageUrl,
        link_url: linkUrl,
        link_text: linkText,
        is_active: isActive,
      });
      res.json({ promoSlides });
    })
  );

  app.delete(
    '/api/admin/promo-slides/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const promoSlides = await dataStore.deletePromoSlide(Number(req.params.id));
      res.json({ promoSlides });
    })
  );

  app.post(
    '/api/admin/promo-slides/reorder',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
      const promoSlides = await dataStore.reorderPromoSlides(ids);
      res.json({ promoSlides });
    })
  );

  // Products CRUD
  app.post(
    '/api/admin/products',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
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
      const externalUrl = sanitizeLinkUrl(b.external_url, false);
      const isFeatured = b.is_featured !== false;
      const isActive = b.is_active !== false;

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

      const result = await dataStore.createProduct({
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
        is_active: isActive,
      });

      const createdProduct = result.products
        .filter((p) => p.name === name)
        .sort((a, b) => b.id - a.id)[0];
      const appUrl = resolveAppUrl(
        req.headers.origin ||
          `${req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host || ''}`
      );
      const emailNotification = createdProduct
        ? await customerStore.notifySubscribersOnProductPublish(createdProduct, appUrl)
        : null;

      res.status(201).json({ ...result, emailNotification });
    })
  );

  app.put(
    '/api/admin/products/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const existing = await dataStore.getProductById(id, false);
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
        b.external_url !== undefined
          ? sanitizeLinkUrl(b.external_url, false)
          : existing.external_url;
      const isFeatured =
        b.is_featured !== undefined ? Boolean(b.is_featured) : existing.is_featured;
      const isActive =
        b.is_active !== undefined ? Boolean(b.is_active) : existing.is_active;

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

      const result = await dataStore.updateProduct(id, {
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
        is_active: isActive,
      });

      const updatedProduct = result.products.find((p) => p.id === id);
      const appUrl = resolveAppUrl(
        req.headers.origin ||
          `${req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host || ''}`
      );
      const emailNotification = updatedProduct
        ? await customerStore.notifySubscribersOnProductPublish(updatedProduct, appUrl)
        : null;

      res.json({ ...result, emailNotification });
    })
  );

  app.patch(
    '/api/admin/products/:id/stock',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const stock = Math.max(0, Math.floor(Number(req.body?.stock) || 0));
      const result = await dataStore.updateProductStock(id, stock);
      res.json(result);
    })
  );

  app.delete(
    '/api/admin/products/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const result = await dataStore.deleteProduct(Number(req.params.id));
      res.json(result);
    })
  );

  // Orders Management (Status updates supported; orders are never deleted from UI)
  app.get(
    '/api/admin/orders',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const orders = await dataStore.listAllOrders(search, status);
      res.json({ orders });
    })
  );

  app.patch(
    '/api/admin/orders/:id/status',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const status =
        typeof req.body?.status === 'string' ? (req.body.status as OrderStatus) : null;
      const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

      if (!status || !ORDER_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }

      try {
        const result = await dataStore.updateOrderStatus(id, status, note);
        await upgradeStore.handleOrderStatusSideEffects(result.order);
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update order status.';
        const code = msg.toLowerCase().includes('not found') ? 404 : 400;
        res.status(code).json({ error: msg });
      }
    })
  );

  app.get(
    '/api/admin/customers',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const customers = await dataStore.listCustomers();
      res.json({ customers });
    })
  );

  app.get(
    '/api/admin/registered-customers',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const registry = await customerStore.getAdminRegisteredCustomersAndSubscribers();
      res.json(registry);
    })
  );

  app.get(
    '/api/admin/registered-customers/:id/orders',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid customer ID.' });
        return;
      }
      try {
        const result = await customerStore.getAdminRegisteredCustomerOrders(id);
        res.json(result);
      } catch (err) {
        res.status(404).json({
          error: err instanceof Error ? err.message : 'Customer not found.',
        });
      }
    })
  );

  // ================= SMART SEARCH & ADMIN SEARCH ANALYTICS =================

  app.get(
    '/api/search',
    asyncHandler(async (req, res) => {
      const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
      const q = cleanSearchKeyword(rawQ);
      const rawCat = req.query.category ? Number(req.query.category) : null;
      const categoryId =
        rawCat !== null && Number.isInteger(rawCat) && rawCat > 0 ? rawCat : null;
      const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
      const sortBy: 'featured' | 'price-asc' | 'price-desc' =
        sortRaw === 'price-asc' || sortRaw === 'price-desc' ? sortRaw : 'featured';
      const limitRaw = req.query.limit ? Number(req.query.limit) : 40;
      const limit = Math.max(1, Math.min(100, Number.isFinite(limitRaw) ? limitRaw : 40));

      const [products, categories] = await Promise.all([
        dataStore.listProducts(true),
        dataStore.listCategories(true),
      ]);

      const { results, matchedCategory, topProduct } = searchProductsSmart(products, q, {
        categoryId,
        sortBy,
      });
      const matchedCategories = matchCategoriesSmart(categories, q).slice(0, 6);

      res.json({
        query: q,
        total: results.length,
        status: results.length > 0 ? 'Product Found' : 'No Product Found',
        matched_category: matchedCategory,
        top_product: topProduct
          ? { id: topProduct.id, name: topProduct.name }
          : null,
        categories: matchedCategories,
        products: results.slice(0, limit),
      });
    })
  );

  app.post(
    '/api/search/track',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const keyword = cleanSearchKeyword(typeof body.keyword === 'string' ? body.keyword : '');
      const keywordNorm = normalizeSearchText(keyword);

      if (!keywordNorm || keywordNorm.length < 1) {
        res.json({ tracked: false });
        return;
      }

      // Lightweight session/keyword dedupe throttle (never stores session or IP in DB)
      const dedupeRaw =
        typeof body.client_key === 'string'
          ? cleanSearchKeyword(body.client_key).slice(0, 32)
          : String(req.headers['user-agent'] || '').slice(0, 32);
      const dedupeKey = `${dedupeRaw}:${keywordNorm}`;
      if (searchAnalyticsStore.shouldThrottleSearchTrack(dedupeKey)) {
        res.json({ tracked: false, throttled: true });
        return;
      }

      // Verify actual matches against live active catalog server-side
      const [products, categories] = await Promise.all([
        dataStore.listProducts(true),
        dataStore.listCategories(true),
      ]);
      const { results, matchedCategory, topProduct } = searchProductsSmart(
        products,
        keyword
      );
      const matchedCats = matchCategoriesSmart(categories, keyword);
      const resolvedCategory =
        matchedCategory || (matchedCats[0]?.name ? matchedCats[0].name : '');

      // Wait briefly inside try/catch so serverless deployments (e.g. Vercel) flush the DB write.
      // Client already calls /api/search/track asynchronously with keepalive:true.
      try {
        await Promise.race([
          searchAnalyticsStore.recordSearchAnalytics({
            keyword,
            resultCount: results.length,
            categoryName: resolvedCategory,
            topProductId: topProduct ? topProduct.id : null,
            topProductName: topProduct ? topProduct.name : '',
          }),
          new Promise<void>((resolve) => setTimeout(resolve, 2500)),
        ]);
      } catch {
        // Non-fatal: never interrupt customer search experience
      }

      res.status(202).json({
        tracked: true,
        result_count: results.length,
        status: results.length > 0 ? 'Product Found' : 'No Product Found',
      });
    })
  );

  app.get(
    '/api/admin/search-analytics',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;

      const analytics = await searchAnalyticsStore.getAdminSearchAnalytics({
        from,
        to,
        q,
        status,
      });
      res.json(analytics);
    })
  );

  app.get(
    '/api/admin/search-analytics/export',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;

      const analytics = await searchAnalyticsStore.getAdminSearchAnalytics({
        from,
        to,
        q,
        status,
      });
      const csv = `\uFEFF${searchAnalyticsStore.buildSearchAnalyticsCsv(analytics)}`;
      const dateStamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="genie-bazar-search-analytics-${dateStamp}.csv"`
      );
      res.send(csv);
    })
  );

  app.delete(
    '/api/admin/search-analytics/keyword/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid keyword ID.' });
        return;
      }
      await searchAnalyticsStore.deleteSearchKeywordById(id);
      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/admin/search-analytics/event/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid event ID.' });
        return;
      }
      await searchAnalyticsStore.deleteSearchEventById(id);
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/admin/search-analytics/clear',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const requested = req.body?.mode ?? req.body?.scope;
      const mode: 'all' | 'no-result' = requested === 'no-result' ? 'no-result' : 'all';
      await searchAnalyticsStore.clearAllSearchAnalytics(mode);
      res.json({ ok: true, mode });
    })
  );

  // ================= PUBLIC CUSTOMER AUTHENTICATION & AUTOMATIC NEWSLETTER =================

  app.post(
    '/api/customer/signup',
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const appUrl = resolveAppUrl(
        req.headers.origin ||
          `${req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host || ''}`
      );
      try {
        const result = await customerStore.registerPublicCustomer({
          fullName: typeof b.full_name === 'string' ? b.full_name : '',
          email: typeof b.email === 'string' ? b.email : '',
          password: typeof b.password === 'string' ? b.password : '',
          confirmPassword: typeof b.confirm_password === 'string' ? b.confirm_password : '',
          appUrl,
        });
        customerStore.setCustomerSessionCookie(req, res, result.customer);
        res.status(201).json({ ok: true, ...result });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed.';
        const statusCode = /already exists/i.test(msg) ? 409 : 400;
        res.status(statusCode).json({ error: msg });
      }
    })
  );

  // ================= OFFICIAL GOOGLE & FACEBOOK OAUTH FOR CUSTOMERS =================

  app.get('/api/customer/oauth/providers', (_req, res) => {
    res.json(getOAuthProviderStatus());
  });

  app.get('/api/customer/oauth/:provider/url', (req, res) => {
    const rawProvider = String(req.params.provider || '').toLowerCase();
    if (rawProvider !== 'google' && rawProvider !== 'facebook') {
      res.status(404).json({ error: 'Unsupported social login provider.' });
      return;
    }
    const provider: OAuthProvider = rawProvider;
    const status = getOAuthProviderStatus();
    if (!status[provider].configured) {
      const secretNames =
        provider === 'google'
          ? 'GOOGLE_CLIENT_ID ও GOOGLE_CLIENT_SECRET'
          : 'FACEBOOK_CLIENT_ID ও FACEBOOK_CLIENT_SECRET';
      res.status(503).json({
        error: `${provider === 'google' ? 'Google' : 'Facebook'} OAuth এখনো সেটআপ করা হয়নি। Settings > Secrets-এ ${secretNames} যোগ করুন।`,
      });
      return;
    }

    const { state, nonce } = createOAuthState(provider);
    setOAuthStateCookie(req, res, nonce, provider);
    const redirectUri = getOAuthRedirectUri(provider);

    if (provider === 'google') {
      const params = new URLSearchParams({
        client_id: process.env['GOOGLE_CLIENT_ID']!.trim(),
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });
      res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
      return;
    }

    const params = new URLSearchParams({
      client_id: process.env['FACEBOOK_CLIENT_ID']!.trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'email,public_profile',
      state,
    });
    res.json({ url: `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}` });
  });

  app.get(
    ['/auth/google/callback', '/auth/google/callback/'],
    asyncHandler(async (req, res) => {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
      const stateNonce = parseCookieValue(req.headers.cookie, OAUTH_STATE_COOKIE_NAME);

      clearOAuthStateCookie(req, res, 'google');

      if (oauthError) {
        res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'google', `Google sign in cancelled: ${oauthError}`));
        return;
      }
      if (!consumeOAuthState(state, stateNonce, 'google')) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              'google',
              'Security state validation failed or expired. Please try signing in again.'
            )
          );
        return;
      }
      if (!code) {
        res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'google', 'Missing Google authorization code.'));
        return;
      }

      const clientId = process.env['GOOGLE_CLIENT_ID']?.trim();
      const clientSecret = process.env['GOOGLE_CLIENT_SECRET']?.trim();
      if (!clientId || !clientSecret) {
        res
          .status(500)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'google', 'Google OAuth credentials are not configured on the server.'));
        return;
      }

      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: getOAuthRedirectUri('google'),
            grant_type: 'authorization_code',
          }).toString(),
        });

        const tokenJson = (await tokenRes.json()) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };
        if (!tokenRes.ok || !tokenJson.access_token) {
          res
            .status(400)
            .type('html')
            .send(
              renderOAuthCallbackHtml(
                false,
                'google',
                tokenJson.error_description || tokenJson.error || 'Failed to exchange Google authorization code.'
              )
            );
          return;
        }

        const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        const profile = (await profileRes.json()) as {
          sub?: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
        };
        if (!profileRes.ok || !profile.email || profile.email_verified === false) {
          res
            .status(400)
            .type('html')
            .send(
              renderOAuthCallbackHtml(
                false,
                'google',
                'Google did not return a verified email address for this account.'
              )
            );
          return;
        }

        const result = await customerStore.loginOrCreateOAuthCustomer({
          provider: 'google',
          providerUserId: String(profile.sub || profile.email),
          email: profile.email,
          fullName: String(profile.name || profile.email.split('@')[0]),
          emailVerified: true,
        });

        customerStore.setCustomerSessionCookie(req, res, result.customer);
        res.status(200).type('html').send(renderOAuthCallbackHtml(true, 'google'));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unexpected error during Google authentication.';
        const status = (err as { status?: number })?.status === 403 ? 403 : 500;
        res.status(status).type('html').send(renderOAuthCallbackHtml(false, 'google', message));
      }
    })
  );

  app.get(
    ['/auth/facebook/callback', '/auth/facebook/callback/'],
    asyncHandler(async (req, res) => {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
      const stateNonce = parseCookieValue(req.headers.cookie, OAUTH_STATE_COOKIE_NAME);

      clearOAuthStateCookie(req, res, 'facebook');

      if (oauthError) {
        res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'facebook', `Facebook sign in cancelled: ${oauthError}`));
        return;
      }
      if (!consumeOAuthState(state, stateNonce, 'facebook')) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              'facebook',
              'Security state validation failed or expired. Please try signing in again.'
            )
          );
        return;
      }
      if (!code) {
        res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'facebook', 'Missing Facebook authorization code.'));
        return;
      }

      const clientId = process.env['FACEBOOK_CLIENT_ID']?.trim();
      const clientSecret = process.env['FACEBOOK_CLIENT_SECRET']?.trim();
      if (!clientId || !clientSecret) {
        res
          .status(500)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'facebook', 'Facebook OAuth credentials are not configured on the server.'));
        return;
      }

      try {
        const tokenParams = new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: getOAuthRedirectUri('facebook'),
          code,
        });
        const tokenRes = await fetch(
          `https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`
        );
        const tokenJson = (await tokenRes.json()) as {
          access_token?: string;
          error?: { message?: string };
        };
        if (!tokenRes.ok || !tokenJson.access_token) {
          res
            .status(400)
            .type('html')
            .send(
              renderOAuthCallbackHtml(
                false,
                'facebook',
                tokenJson.error?.message || 'Failed to exchange Facebook authorization code.'
              )
            );
          return;
        }

        const profileParams = new URLSearchParams({
          fields: 'id,name,email',
          access_token: tokenJson.access_token,
        });
        const profileRes = await fetch(
          `https://graph.facebook.com/v20.0/me?${profileParams.toString()}`
        );
        const profile = (await profileRes.json()) as {
          id?: string;
          name?: string;
          email?: string;
          error?: { message?: string };
        };
        if (!profileRes.ok || !profile.id) {
          res
            .status(400)
            .type('html')
            .send(
              renderOAuthCallbackHtml(
                false,
                'facebook',
                profile.error?.message || 'Could not retrieve Facebook user profile.'
              )
            );
          return;
        }
        if (!profile.email) {
          res
            .status(400)
            .type('html')
            .send(
              renderOAuthCallbackHtml(
                false,
                'facebook',
                'Facebook did not provide an email address. Please grant email permission or sign up with Email & Password.'
              )
            );
          return;
        }

        const result = await customerStore.loginOrCreateOAuthCustomer({
          provider: 'facebook',
          providerUserId: String(profile.id),
          email: profile.email,
          fullName: String(profile.name || profile.email.split('@')[0]),
          emailVerified: true,
        });

        customerStore.setCustomerSessionCookie(req, res, result.customer);
        res.status(200).type('html').send(renderOAuthCallbackHtml(true, 'facebook'));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unexpected error during Facebook authentication.';
        const status = (err as { status?: number })?.status === 403 ? 403 : 500;
        res.status(status).type('html').send(renderOAuthCallbackHtml(false, 'facebook', message));
      }
    })
  );

  app.post(
    '/api/customer/resend-verification',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const appUrl = resolveAppUrl(
        req.headers.origin ||
          `${req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host || ''}`
      );
      try {
        const result = await customerStore.resendCustomerVerification(email, appUrl);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not resend verification email.',
        });
      }
    })
  );

  app.post(
    '/api/customer/verify-email',
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      try {
        const result = await customerStore.verifyCustomerEmail({
          verifyToken: typeof b.verify_token === 'string' ? b.verify_token : undefined,
          tokenHash: typeof b.token_hash === 'string' ? b.token_hash : undefined,
          type: typeof b.type === 'string' ? b.type : undefined,
          accessToken: typeof b.access_token === 'string' ? b.access_token : undefined,
          code: typeof b.code === 'string' ? b.code : undefined,
        });
        customerStore.setCustomerSessionCookie(req, res, result.customer);
        res.json({
          ok: true,
          customer: result.customer,
          subscriber: result.subscriber,
          message:
            'Email verified successfully! Your customer account is now active and you are subscribed to product & offer updates.',
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Email verification failed.',
        });
      }
    })
  );

  app.post(
    '/api/customer/login',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      try {
        const result = await customerStore.loginCustomer({ email, password });
        customerStore.setCustomerSessionCookie(req, res, result.customer);
        res.json({ ok: true, customer: result.customer, subscriber: result.subscriber });
      } catch (err) {
        const typed = err as Error & { status?: number; code?: string };
        const statusCode = typed.status || 401;
        res.status(statusCode).json({
          error: typed.message || 'Sign in failed.',
          code: typed.code || '',
        });
      }
    })
  );

  app.post(
    '/api/customer/forgot-password',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const appUrl = resolveAppUrl(
        req.headers.origin ||
          `${req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host || ''}`
      );
      try {
        const result = await customerStore.startCustomerPasswordReset(email, appUrl);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to process password reset.',
        });
      }
    })
  );

  app.post(
    '/api/customer/reset-password',
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      try {
        await customerStore.completeCustomerPasswordReset({
          resetToken: typeof b.reset_token === 'string' ? b.reset_token : undefined,
          tokenHash: typeof b.token_hash === 'string' ? b.token_hash : undefined,
          accessToken: typeof b.access_token === 'string' ? b.access_token : undefined,
          newPassword: typeof b.new_password === 'string' ? b.new_password : '',
          confirmPassword: typeof b.confirm_password === 'string' ? b.confirm_password : '',
        });
        res.json({
          ok: true,
          message: 'Password updated successfully! You can now sign in with your new password.',
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Password reset failed.',
        });
      }
    })
  );

  app.post('/api/customer/logout', (req, res) => {
    if (!customerStore.verifyCookieCsrf(req)) {
      res.status(403).json({ error: 'Cross-site request validation failed.' });
      return;
    }
    customerStore.clearCustomerSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get(
    '/api/customer/me',
    asyncHandler(async (req, res) => {
      const state = await customerStore.getAuthenticatedCustomerState(req);
      if (!state) {
        res.json({ authenticated: false, customer: null, subscriber: null });
        return;
      }
      res.json({
        authenticated: true,
        customer: state.customer,
        subscriber: state.subscriber,
      });
    })
  );

  app.patch(
    '/api/customer/profile',
    customerStore.requireCustomer,
    asyncHandler(async (req: CustomerAuthRequest, res) => {
      const c = req.customer!;
      const b = req.body || {};
      try {
        const result = await customerStore.updateCustomerProfile(c.id, c.email.toLowerCase(), {
          full_name: typeof b.full_name === 'string' ? b.full_name : c.full_name,
          phone: typeof b.phone === 'string' ? b.phone : c.phone,
          delivery_address:
            typeof b.delivery_address === 'string' ? b.delivery_address : c.delivery_address,
        });
        res.json({ ok: true, customer: result.customer, subscriber: result.subscriber });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to update profile.',
        });
      }
    })
  );

  app.get(
    '/api/customer/orders',
    customerStore.requireCustomer,
    asyncHandler(async (req: CustomerAuthRequest, res) => {
      const orders = await customerStore.listOrdersForCustomer(req.customer!);
      res.json({ orders });
    })
  );

  app.post(
    '/api/customer/newsletter',
    customerStore.requireCustomer,
    asyncHandler(async (req: CustomerAuthRequest, res) => {
      const subscribe = Boolean(req.body?.subscribe);
      try {
        const subscriber = await customerStore.updateOwnNewsletterStatus(
          req.customer!,
          subscribe
        );
        res.json({ ok: true, subscriber });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to update subscription.',
        });
      }
    })
  );

  // ================= PUBLIC ONE-CLICK NEWSLETTER UNSUBSCRIBE & SUBSCRIBE =================

  app.post(
    '/api/newsletter/subscribe',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      try {
        const result = await customerStore.subscribePublicNewsletterEmail(email);
        res.status(result.alreadySubscribed ? 200 : 201).json(result);
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'সাবস্ক্রাইব করা যায়নি। অনুগ্রহ করে সঠিক ইমেইল দিন।',
        });
      }
    })
  );

  app.get(
    '/api/newsletter/unsubscribe',
    asyncHandler(async (req, res) => {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      try {
        const result = await customerStore.unsubscribeByToken(token);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unsubscribe failed.',
        });
      }
    })
  );

  app.post(
    '/api/newsletter/unsubscribe',
    asyncHandler(async (req, res) => {
      const token = typeof req.body?.token === 'string' ? req.body.token : '';
      try {
        const result = await customerStore.unsubscribeByToken(token);
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unsubscribe failed.',
        });
      }
    })
  );

  // ================= ADDITIVE 5-FEATURE ROUTES (PRAYER, QUIZ, WEATHER, PUZZLE, NEWS) =================

  app.get(
    '/api/features/flags',
    asyncHandler(async (_req, res) => {
      const flags = await communityStore.getFeatureFlags();
      res.json({ flags });
    })
  );

  app.get(
    '/api/features/quiz',
    asyncHandler(async (_req, res) => {
      const quiz = await communityStore.getDailyQuizPublic(false);
      res.json(quiz);
    })
  );

  app.get(
    '/api/features/puzzle',
    asyncHandler(async (_req, res) => {
      const puzzle = await communityStore.getDailyPuzzlePublic();
      res.json(puzzle);
    })
  );

  app.get(
    '/api/features/news',
    asyncHandler(async (_req, res) => {
      const news = await communityStore.getPublicDailyNews();
      res.json(news);
    })
  );

  app.get(
    '/api/features/news/tts',
    asyncHandler(async (req, res) => {
      const rawText = String(req.query.text || '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const rawLang = String(req.query.lang || 'bn').toLowerCase();
      const lang = rawLang === 'en' ? 'en' : 'bn';

      if (!rawText) {
        res.status(400).json({ error: 'Text is required.' });
        return;
      }

      const text = rawText.slice(0, 200);
      const encoded = encodeURIComponent(text);
      const upstreamUrls = [
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${lang}&q=${encoded}`,
        `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encoded}`,
      ];

      for (const upstreamUrl of upstreamUrls) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        try {
          const upstream = await fetch(upstreamUrl, {
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
              Referer: 'https://translate.google.com/',
              Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
            },
          });
          if (!upstream.ok) continue;
          const ct = (upstream.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('audio') && !ct.includes('mpeg') && !ct.includes('octet-stream')) {
            continue;
          }
          const arrayBuf = await upstream.arrayBuffer();
          if (arrayBuf.byteLength < 256) continue;

          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
          res.status(200).send(Buffer.from(arrayBuf));
          return;
        } catch {
          // try fallback endpoint
        } finally {
          clearTimeout(timer);
        }
      }

      res.status(502).json({ error: 'Voice audio service temporarily unavailable.' });
    })
  );

  app.get(
    '/api/features/news/:id',
    asyncHandler(async (req, res) => {
      const articleId = String(req.params.id || '').trim();
      const article = await communityStore.getPublishedNewsArticleById(articleId);
      if (!article) {
        res.status(404).json({ error: 'News article not found or expired.' });
        return;
      }
      res.json({ article });
    })
  );

  app.get(
    '/api/features/weather',
    asyncHandler(async (req, res) => {
      const flags = await communityStore.getFeatureFlags();
      if (!flags.weather_update_enabled) {
        res.status(403).json({ error: 'Weather Update is currently disabled by Admin.' });
        return;
      }
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
          lat.toFixed(4)
        )}&longitude=${encodeURIComponent(
          lng.toFixed(4)
        )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto`;

        const weatherRes = await fetch(forecastUrl, { signal: controller.signal });
        if (!weatherRes.ok) {
          res.status(502).json({
            error: `Weather service returned HTTP ${weatherRes.status}. Please retry shortly.`,
          });
          return;
        }
        const weatherData = await weatherRes.json();
        res.json({ weather: weatherData, fetchedAt: new Date().toISOString() });
      } catch {
        res.status(502).json({
          error: 'Unable to reach the live Weather API (Open-Meteo). Check network connectivity.',
        });
      } finally {
        clearTimeout(timer);
      }
    })
  );

  app.get(
    '/api/features/weather/search',
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length < 2) {
        res.json({ results: [] });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
            q
          )}&count=6&language=en&format=json`,
          { signal: controller.signal }
        );
        if (!geoRes.ok) {
          res.status(502).json({ error: 'City search API unavailable right now.' });
          return;
        }
        const data = (await geoRes.json()) as { results?: unknown[] };
        res.json({ results: Array.isArray(data.results) ? data.results : [] });
      } catch {
        res.status(502).json({ error: 'Unable to reach city search API.' });
      } finally {
        clearTimeout(timer);
      }
    })
  );

  // Admin Controls for the 5 Community Features
  app.get(
    '/api/admin/features',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const payload = await communityStore.getAdminCommunityOverview();
      res.json(payload);
    })
  );

  app.put(
    '/api/admin/features/flags',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const flags = await communityStore.updateFeatureFlags(req.body || {});
      res.json({ flags });
    })
  );

  app.post(
    '/api/admin/features/quiz/refresh',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const quiz = await communityStore.getDailyQuizPublic(true);
      res.json({ quiz });
    })
  );

  app.post(
    '/api/admin/features/quiz/question',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const question = typeof b.question === 'string' ? b.question.trim() : '';
      const options = Array.isArray(b.options)
        ? b.options.map((o: unknown) => String(o).trim()).filter(Boolean)
        : [];
      const correctIndex = Number(b.correctIndex) || 0;
      const category = b.category === 'Islamic' ? 'Islamic' : 'General Knowledge';
      const explanation = typeof b.explanation === 'string' ? b.explanation.trim() : '';

      if (!question || options.length < 2) {
        res.status(400).json({ error: 'Question and at least 2 options are required.' });
        return;
      }

      const quiz = await communityStore.addCustomQuizQuestion({
        category,
        question,
        options,
        correctIndex: Math.min(options.length - 1, Math.max(0, correctIndex)),
        explanation: explanation || `Correct Answer: ${options[correctIndex] || options[0]}`,
      });
      res.json({ quiz });
    })
  );

  app.post(
    '/api/admin/features/quiz/cleanup',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const quiz = await communityStore.cleanupOldQuizzes();
      res.json({ quiz });
    })
  );

  app.post(
    '/api/admin/features/puzzle/cleanup',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const puzzle = await communityStore.cleanupOldPuzzles();
      res.json({ puzzle });
    })
  );

  app.put(
    '/api/admin/features/news/config',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const config = await communityStore.updateNewsConfig(req.body || {});
      res.json({ config });
    })
  );

  app.post(
    '/api/admin/features/news/sources',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const url = typeof b.url === 'string' ? b.url.trim() : '';
      const name = typeof b.name === 'string' ? b.name.trim() : '';
      const trusted = b.trusted !== false;
      try {
        await communityStore.addNewsSource(name, url, trusted);
        const collected = await communityStore.collectApprovedNews(true);
        const overview = await communityStore.getAdminCommunityOverview();
        res.json({
          overview,
          collectedCount: collected.collected,
          publishedCount: collected.published,
          pendingCount: collected.pending,
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to add news source.',
        });
      }
    })
  );

  app.patch(
    '/api/admin/features/news/sources/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      await communityStore.toggleNewsSource(String(req.params.id), req.body || {});
      const overview = await communityStore.getAdminCommunityOverview();
      res.json({ overview });
    })
  );

  app.delete(
    '/api/admin/features/news/sources/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      await communityStore.deleteNewsSource(String(req.params.id));
      const overview = await communityStore.getAdminCommunityOverview();
      res.json({ overview });
    })
  );

  app.post(
    '/api/admin/features/news/collect',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const result = await communityStore.collectApprovedNews(true);
      const overview = await communityStore.getAdminCommunityOverview();
      res.json({
        overview,
        collectedCount: result.collected,
        publishedCount: result.published,
        pendingCount: result.pending,
      });
    })
  );

  app.post(
    '/api/admin/features/news/articles',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      try {
        const article = await communityStore.createManualNewsArticle({
          title: String(b.title || ''),
          summary: String(b.summary || ''),
          body: typeof b.body === 'string' ? b.body : undefined,
          image_url: typeof b.image_url === 'string' ? b.image_url : null,
          source_credit: typeof b.source_credit === 'string' ? b.source_credit : null,
          source_url: typeof b.source_url === 'string' ? b.source_url : null,
        });
        const overview = await communityStore.getAdminCommunityOverview();
        res.status(201).json({ article, overview });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to publish news article.',
        });
      }
    })
  );

  app.patch(
    '/api/admin/features/news/articles/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const action = req.body?.action;
      if (action !== 'publish' && action !== 'archive' && action !== 'delete') {
        res.status(400).json({ error: 'Invalid article action.' });
        return;
      }
      await communityStore.updateNewsArticleStatus(String(req.params.id), action);
      const overview = await communityStore.getAdminCommunityOverview();
      res.json({ overview });
    })
  );

  // ================= DYNAMIC PRODUCT SHARE PREVIEW (OG / TWITTER IMAGE) =================
  const handleProductSharePage = async (req: Request, res: Response) => {
    const pathMatch = /^\/p\/(\d+)\/?$/i.exec(req.path || '');
    const rawId = Number(req.params.id ?? pathMatch?.[1] ?? req.query.product);
    const baseHtml = readBuiltIndexHtml();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    const origin = resolvePublicOrigin(protoHeader, hostHeader);

    if (!Number.isInteger(rawId) || rawId <= 0) {
      if (baseHtml) {
        res.status(200).type('html').send(baseHtml);
      } else {
        res.redirect(302, `${origin}/`);
      }
      return;
    }

    try {
      await dataStore.syncBeforeRead();
      const [product, settings] = await Promise.all([
        dataStore.getProductById(rawId, true),
        dataStore.getPublicSettings(),
      ]);

      if (!product) {
        if (baseHtml) {
          res.status(200).type('html').send(baseHtml);
        } else {
          res.redirect(302, `${origin}/`);
        }
        return;
      }

      const og = buildProductOgMeta(product, settings, origin);
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
      if (baseHtml) {
        res.status(200).type('html').send(injectOgMetaIntoHtml(baseHtml, og));
      } else {
        const safeFallbackUrl = `${origin}/?product=${product.id}&og_skip=1`;
        res.status(200).type('html').send(renderFallbackProductHtml(og, safeFallbackUrl));
      }
    } catch {
      if (baseHtml) {
        res.status(200).type('html').send(baseHtml);
      } else {
        res.redirect(302, `${origin}/?product=${rawId}&og_skip=1`);
      }
    }
  };

  // ================= DYNAMIC NEWS ARTICLE SHARE PREVIEW (OG / TWITTER IMAGE) =================
  const handleNewsSharePage = async (req: Request, res: Response) => {
    const pathMatch = /^\/news\/([a-zA-Z0-9_-]+)\/?$/i.exec(req.path || '');
    const rawId = String(req.params.id ?? pathMatch?.[1] ?? req.query.article ?? '').trim();
    const baseHtml = readBuiltIndexHtml();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    const origin = resolvePublicOrigin(protoHeader, hostHeader);

    if (!rawId || !/^[a-zA-Z0-9_-]{3,100}$/.test(rawId)) {
      if (baseHtml) {
        res.status(200).type('html').send(baseHtml);
      } else {
        res.redirect(302, `${origin}/?view=news`);
      }
      return;
    }

    try {
      await dataStore.syncBeforeRead();
      const [article, settings] = await Promise.all([
        communityStore.getPublishedNewsArticleById(rawId),
        dataStore.getPublicSettings(),
      ]);

      if (!article) {
        if (baseHtml) {
          res.status(200).type('html').send(baseHtml);
        } else {
          res.redirect(302, `${origin}/?view=news`);
        }
        return;
      }

      const og = buildNewsOgMeta(article, settings.site_name, origin);
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
      if (baseHtml) {
        res.status(200).type('html').send(injectOgMetaIntoHtml(baseHtml, og));
      } else {
        const safeFallbackUrl = `${origin}/?view=news&article=${encodeURIComponent(article.id)}&og_skip=1`;
        res.status(200).type('html').send(renderFallbackProductHtml(og, safeFallbackUrl));
      }
    } catch {
      if (baseHtml) {
        res.status(200).type('html').send(baseHtml);
      } else {
        res.redirect(302, `${origin}/?view=news&article=${encodeURIComponent(rawId)}&og_skip=1`);
      }
    }
  };

  app.get('/p/:id', asyncHandler(async (req, res) => {
    await handleProductSharePage(req, res);
  }));

  app.get('/news/:id', asyncHandler(async (req, res) => {
    await handleNewsSharePage(req, res);
  }));

  app.get('/', (req, res, next) => {
    const productQuery = Number(req.query.product);
    if (Number.isInteger(productQuery) && productQuery > 0 && !req.query.og_skip) {
      handleProductSharePage(req, res).catch(next);
      return;
    }
    const viewQuery = String(req.query.view || '').trim().toLowerCase();
    const articleQuery = String(req.query.article || '').trim();
    if (viewQuery === 'news' && articleQuery && !req.query.og_skip) {
      handleNewsSharePage(req, res).catch(next);
      return;
    }
    next();
  });

  app.get('/api/share-product', asyncHandler(async (req, res) => {
    await handleProductSharePage(req, res);
  }));

  app.get('/api/share-product/:id', asyncHandler(async (req, res) => {
    await handleProductSharePage(req, res);
  }));

  app.get('/api/share-news', asyncHandler(async (req, res) => {
    await handleNewsSharePage(req, res);
  }));

  app.get('/api/share-news/:id', asyncHandler(async (req, res) => {
    await handleNewsSharePage(req, res);
  }));

  registerPlatformUpgradeRoutes(app);

  // Clean JSON error handler (never leaks raw stack traces to clients)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error(`[API Error] ${req.method} ${req.path}:`, err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'An unexpected server error occurred.';
      res.status(500).json({ error: message });
      return;
    }
    next(err);
  });

  return app;
}
