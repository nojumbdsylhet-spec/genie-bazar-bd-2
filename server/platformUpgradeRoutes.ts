import crypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import type { ReelSourceType, ReviewStatus } from '../src/types.ts';
import * as customerStore from './customerStore.ts';
import * as dataStore from './dataStore.ts';
import { UPLOADS_DIR } from './db.ts';
import * as upgradeStore from './platformUpgradeStore.ts';

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const VIDEO_MIME_TO_EXT: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/ogg': '.ogg',
  'video/quicktime': '.mov',
};

function isValidImageBufferLocal(buf: Buffer): boolean {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a') return true;
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return true;
  return false;
}

const reviewPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = Object.keys(IMAGE_MIME_TO_EXT);
    if (!allowed.includes(file.mimetype.toLowerCase())) {
      cb(new Error('Only PNG, JPG, GIF, or WebP images are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const reelVideoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = Object.keys(VIDEO_MIME_TO_EXT);
    if (!allowed.includes(file.mimetype.toLowerCase())) {
      cb(new Error('Only MP4, WebM, MOV, or OGG video files are allowed (max 25 MB).'));
      return;
    }
    cb(null, true);
  },
});

// Simple in-memory rate limit for growth events (prevents spam floods)
const growthRateMap = new Map<string, { count: number; resetAt: number }>();
function checkGrowthRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = growthRateMap.get(key);
  if (!entry || entry.resetAt < now) {
    growthRateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}

export function registerPlatformUpgradeRoutes(app: Express): void {
  // ================= 1. WISHLIST ROUTES =================

  app.get(
    '/api/customer/wishlist',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const items = await upgradeStore.getCustomerWishlist(req.customer!.id);
      res.json({ items });
    })
  );

  app.post(
    '/api/customer/wishlist/toggle',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const productId = Number(req.body?.product_id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      try {
        const result = await upgradeStore.toggleCustomerWishlist(req.customer!.id, productId);
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to update wishlist.' });
      }
    })
  );

  app.delete(
    '/api/customer/wishlist/:productId',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const productId = Number(req.params.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const items = await upgradeStore.removeCustomerWishlistItem(req.customer!.id, productId);
      res.json({ items });
    })
  );

  app.post(
    '/api/customer/wishlist/sync',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const productIds = Array.isArray(req.body?.product_ids) ? req.body.product_ids : [];
      const items = await upgradeStore.syncGuestWishlistToCustomer(req.customer!.id, productIds);
      res.json({ items });
    })
  );

  // ================= 2. GENIE REWARDS (LOYALTY) ROUTES =================

  app.get(
    '/api/customer/rewards',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const summary = await upgradeStore.getCustomerLoyaltySummary(req.customer!.id);
      res.json(summary);
    })
  );

  app.post(
    '/api/customer/rewards/preview',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const pointsRequested = Number(req.body?.points || 0);
      const subtotal = Number(req.body?.subtotal || 0);
      const preview = await upgradeStore.previewPointsRedemption(
        req.customer!.id,
        pointsRequested,
        subtotal
      );
      res.json(preview);
    })
  );

  // ================= 3. SHOPPING REELS ROUTES =================

  app.get(
    '/api/reels',
    asyncHandler(async (req, res) => {
      const signedIn = await customerStore.getAuthenticatedCustomerState(req);
      const visitorHeader = String(req.headers['x-visitor-id'] || req.query.visitor_id || '').trim();
      const viewerKey = signedIn?.customer
        ? `cust_${signedIn.customer.id}`
        : /^[a-zA-Z0-9_-]{8,64}$/.test(visitorHeader)
        ? `vis_${visitorHeader}`
        : '';
      const reels = await upgradeStore.listShoppingReels(true, viewerKey);
      res.json({ reels });
    })
  );

  app.post(
    '/api/reels/:id/like',
    asyncHandler(async (req, res) => {
      const reelId = Number(req.params.id);
      if (!Number.isInteger(reelId) || reelId <= 0) {
        res.status(400).json({ error: 'Invalid reel ID.' });
        return;
      }
      const signedIn = await customerStore.getAuthenticatedCustomerState(req);
      const rawVisitor = typeof req.body?.visitor_id === 'string' ? req.body.visitor_id.trim() : '';
      const viewerKey = signedIn?.customer
        ? `cust_${signedIn.customer.id}`
        : /^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitor)
        ? `vis_${rawVisitor}`
        : '';
      if (!viewerKey) {
        res.status(400).json({ error: 'Visitor ID required to like a reel.' });
        return;
      }
      try {
        const result = await upgradeStore.toggleReelLike(reelId, viewerKey);
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to like reel.' });
      }
    })
  );

  app.post(
    '/api/reels/:id/share',
    asyncHandler(async (req, res) => {
      const reelId = Number(req.params.id);
      if (!Number.isInteger(reelId) || reelId <= 0) {
        res.status(400).json({ error: 'Invalid reel ID.' });
        return;
      }
      const shares = await upgradeStore.incrementReelShare(reelId);
      res.json({ shares_count: shares });
    })
  );

  // Admin Reels CRUD & Video Upload
  app.get(
    '/api/admin/reels',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const reels = await upgradeStore.listShoppingReels(false);
      res.json({ reels });
    })
  );

  app.post('/api/admin/reels/upload-video', dataStore.requireAdmin, (req, res) => {
    reelVideoUpload.single('video')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Video upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No video file provided.' });
        return;
      }
      if (!upgradeStore.isValidVideoBuffer(req.file.buffer)) {
        res.status(400).json({
          error: 'The selected file is not a valid MP4, WebM, MOV, or OGG video.',
        });
        return;
      }
      try {
        const ext = VIDEO_MIME_TO_EXT[req.file.mimetype.toLowerCase()] || '.mp4';
        const mediaId = `${crypto.randomUUID()}${ext}`;
        await dataStore.saveMediaAsset(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await dataStore.canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
          fs.writeFileSync(path.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error: saveErr instanceof Error ? saveErr.message : 'Unable to save video.',
        });
      }
    });
  });

  app.post(
    '/api/admin/reels',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      try {
        const reel = await upgradeStore.createShoppingReel({
          title: String(b.title || ''),
          description: typeof b.description === 'string' ? b.description : '',
          source_type: (b.source_type === 'youtube' ? 'youtube' : 'upload') as ReelSourceType,
          video_url: String(b.video_url || ''),
          thumbnail_url: typeof b.thumbnail_url === 'string' ? b.thumbnail_url : '',
          product_id: b.product_id ? Number(b.product_id) : null,
          sort_order: b.sort_order !== undefined ? Number(b.sort_order) : undefined,
          is_published: b.is_published !== false,
        });
        res.status(201).json({ reel });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create reel.' });
      }
    })
  );

  app.put(
    '/api/admin/reels/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid reel ID.' });
        return;
      }
      const b = req.body || {};
      try {
        const reel = await upgradeStore.updateShoppingReel(id, {
          title: typeof b.title === 'string' ? b.title : undefined,
          description: typeof b.description === 'string' ? b.description : undefined,
          source_type:
            b.source_type === 'youtube' || b.source_type === 'upload'
              ? b.source_type
              : undefined,
          video_url: typeof b.video_url === 'string' ? b.video_url : undefined,
          thumbnail_url: typeof b.thumbnail_url === 'string' ? b.thumbnail_url : undefined,
          product_id:
            b.product_id === null
              ? null
              : b.product_id !== undefined
              ? Number(b.product_id)
              : undefined,
          sort_order: b.sort_order !== undefined ? Number(b.sort_order) : undefined,
          is_published: b.is_published !== undefined ? Boolean(b.is_published) : undefined,
        });
        res.json({ reel });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update reel.' });
      }
    })
  );

  app.delete(
    '/api/admin/reels/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid reel ID.' });
        return;
      }
      await upgradeStore.deleteShoppingReel(id);
      res.json({ ok: true });
    })
  );

  // ================= 4. VERIFIED CUSTOMER REVIEWS ROUTES =================

  app.get(
    '/api/reviews/ratings-map',
    asyncHandler(async (_req, res) => {
      const ratings = await upgradeStore.getRatingsMapForProducts();
      res.json({ ratings });
    })
  );

  app.get(
    '/api/products/:id/reviews',
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const [publicData, signedIn] = await Promise.all([
        upgradeStore.getProductReviewsPublic(productId),
        customerStore.getAuthenticatedCustomerState(req),
      ]);
      const eligibleOrders = signedIn?.customer
        ? await upgradeStore.getEligibleReviewOrders(signedIn.customer, productId)
        : [];
      res.json({
        ...publicData,
        eligible_orders: eligibleOrders,
      });
    })
  );

  app.post('/api/customer/reviews/upload-photo', customerStore.requireCustomer, (req, res) => {
    reviewPhotoUpload.single('image')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Image upload failed.' });
        return;
      }
      if (!req.file || !isValidImageBufferLocal(req.file.buffer)) {
        res.status(400).json({ error: 'Please select a valid PNG, JPG, GIF, or WebP image.' });
        return;
      }
      try {
        const ext = IMAGE_MIME_TO_EXT[req.file.mimetype.toLowerCase()] || '.jpg';
        const mediaId = `${crypto.randomUUID()}${ext}`;
        await dataStore.saveMediaAsset(mediaId, req.file.mimetype, req.file.buffer);
        const usingSupabase = await dataStore.canUseSupabase();
        if (!process.env.VERCEL && !usingSupabase) {
          fs.writeFileSync(path.resolve(UPLOADS_DIR, mediaId), req.file.buffer);
        }
        res.json({ url: `/api/media/${mediaId}` });
      } catch (saveErr) {
        res.status(500).json({
          error: saveErr instanceof Error ? saveErr.message : 'Unable to save review photo.',
        });
      }
    });
  });

  app.post(
    '/api/products/:id/reviews',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const b = req.body || {};
      try {
        const review = await upgradeStore.submitVerifiedReview(req.customer!, {
          product_id: productId,
          order_id: Number(b.order_id),
          rating: Number(b.rating),
          title: typeof b.title === 'string' ? b.title : '',
          comment: String(b.comment || ''),
          photos: Array.isArray(b.photos) ? b.photos : [],
        });
        res.status(201).json({ review });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to submit review.';
        const status = msg.toLowerCase().includes('only customers') ? 403 : 400;
        res.status(status).json({ error: msg });
      }
    })
  );

  app.post(
    '/api/reviews/:id/report',
    asyncHandler(async (req, res) => {
      const reviewId = Number(req.params.id);
      if (!Number.isInteger(reviewId) || reviewId <= 0) {
        res.status(400).json({ error: 'Invalid review ID.' });
        return;
      }
      const signedIn = await customerStore.getAuthenticatedCustomerState(req);
      const rawVisitor = typeof req.body?.visitor_id === 'string' ? req.body.visitor_id.trim() : '';
      const reporterKey = signedIn?.customer
        ? `cust_${signedIn.customer.id}`
        : /^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitor)
        ? `vis_${rawVisitor}`
        : `ip_${String(req.ip || 'anon').slice(0, 40)}`;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      try {
        const result = await upgradeStore.reportProductReview(reviewId, reporterKey, reason);
        res.json(result);
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : 'Review not found.' });
      }
    })
  );

  app.get(
    '/api/admin/reviews',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const reviews = await upgradeStore.listAdminReviews();
      res.json({ reviews });
    })
  );

  app.patch(
    '/api/admin/reviews/:id',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const action = req.body?.status;
      if (!Number.isInteger(id) || id <= 0 || !['published', 'hidden', 'delete'].includes(action)) {
        res.status(400).json({ error: 'Invalid moderation request.' });
        return;
      }
      try {
        await upgradeStore.moderateReview(id, action as ReviewStatus | 'delete');
        res.json({ ok: true });
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : 'Review not found.' });
      }
    })
  );

  // ================= 5. REFER & EARN ROUTES =================

  app.get(
    '/api/customer/referrals',
    customerStore.requireCustomer,
    asyncHandler(async (req: customerStore.CustomerAuthRequest, res) => {
      const summary = await upgradeStore.getCustomerReferralSummary(req.customer!.id);
      res.json(summary);
    })
  );

  app.get(
    '/api/admin/loyalty',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const payload = await upgradeStore.getAdminLoyaltyOverview();
      res.json(payload);
    })
  );

  app.put(
    '/api/admin/loyalty/config',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const config = await upgradeStore.updateLoyaltyConfig(req.body || {});
      res.json({ config });
    })
  );

  app.put(
    '/api/admin/referrals/config',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const config = await upgradeStore.updateReferralConfig(req.body || {});
      res.json({ config });
    })
  );

  app.post(
    '/api/admin/loyalty/adjust',
    dataStore.requireAdmin,
    asyncHandler(async (req, res) => {
      const customerId = Number(req.body?.customer_id);
      const points = Number(req.body?.points);
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      if (!Number.isInteger(customerId) || customerId <= 0) {
        res.status(400).json({ error: 'Valid customer ID required.' });
        return;
      }
      try {
        const summary = await upgradeStore.adminAdjustCustomerPoints({
          customer_id: customerId,
          points,
          note,
        });
        res.json({ summary });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to adjust points.' });
      }
    })
  );

  // ================= 6. GROWTH CENTER ANALYTICS ROUTES =================

  app.post(
    '/api/growth/event',
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const visitorId = typeof b.visitor_id === 'string' ? b.visitor_id.trim() : '';
      const rateKey = `${visitorId || req.ip || 'anon'}`;
      if (!checkGrowthRateLimit(rateKey)) {
        res.status(429).json({ ok: false });
        return;
      }
      await upgradeStore.recordGrowthEvent({
        event_type: String(b.event_type || ''),
        product_id: b.product_id ? Number(b.product_id) : null,
        category_name: typeof b.category_name === 'string' ? b.category_name : '',
        visitor_id: visitorId || 'anon',
        session_id: typeof b.session_id === 'string' ? b.session_id : '',
      });
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/growth-center',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const payload = await upgradeStore.getAdminGrowthCenter();
      res.json(payload);
    })
  );

  app.get(
    '/api/admin/supabase-schema-v2',
    dataStore.requireAdmin,
    asyncHandler(async (_req, res) => {
      const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema_upgrade_v2.sql');
      if (!fs.existsSync(schemaPath)) {
        res.status(404).json({ error: 'Upgrade schema file not found.' });
        return;
      }
      res.json({ sql: fs.readFileSync(schemaPath, 'utf8') });
    })
  );
}
