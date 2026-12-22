-- =====================================================================
-- GENIE BAZAR — Incremental, Backward-Compatible Upgrade Schema (v2)
-- Safe to run on top of existing supabase/schema.sql.
-- Contains NO DROP/TRUNCATE/ALTER statements on existing tables.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.gb_wishlists (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  saved_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  last_known_stock INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (customer_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_gb_wishlists_customer ON public.gb_wishlists(customer_id);
CREATE INDEX IF NOT EXISTS idx_gb_wishlists_product ON public.gb_wishlists(product_id);

CREATE TABLE IF NOT EXISTS public.gb_loyalty_accounts (
  customer_id BIGINT PRIMARY KEY,
  balance_points INTEGER NOT NULL DEFAULT 0 CHECK (balance_points >= 0),
  lifetime_earned INTEGER NOT NULL DEFAULT 0,
  lifetime_redeemed INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gb_loyalty_transactions (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('earn', 'redeem', 'revoke', 'adjust', 'referral', 'expire')),
  points INTEGER NOT NULL,
  order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
  order_code TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gb_loyalty_tx_customer ON public.gb_loyalty_transactions(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.gb_shopping_reels (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL CHECK (source_type IN ('upload', 'youtube')),
  video_url TEXT NOT NULL DEFAULT '',
  youtube_id TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  likes_count INTEGER NOT NULL DEFAULT 0,
  shares_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gb_reels_published ON public.gb_shopping_reels(is_published, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.gb_product_reviews (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_code TEXT NOT NULL DEFAULT '',
  customer_id BIGINT NOT NULL,
  reviewer_name TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_purchase BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  reports_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, order_id, customer_id)
);
CREATE INDEX IF NOT EXISTS idx_gb_reviews_product ON public.gb_product_reviews(product_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.gb_review_reports (
  id BIGSERIAL PRIMARY KEY,
  review_id BIGINT NOT NULL REFERENCES public.gb_product_reviews(id) ON DELETE CASCADE,
  reporter_key TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (review_id, reporter_key)
);

CREATE TABLE IF NOT EXISTS public.gb_referral_codes (
  customer_id BIGINT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gb_referrals (
  id BIGSERIAL PRIMARY KEY,
  referrer_customer_id BIGINT NOT NULL,
  referred_customer_id BIGINT,
  referred_display_name TEXT NOT NULL DEFAULT '',
  referred_email_norm TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL,
  qualifying_order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
  qualifying_order_code TEXT NOT NULL DEFAULT '',
  qualifying_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rewarded', 'voided')),
  referrer_reward_points INTEGER NOT NULL DEFAULT 0,
  referred_reward_points INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  rewarded_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gb_referrals_referrer ON public.gb_referrals(referrer_customer_id);
CREATE INDEX IF NOT EXISTS idx_gb_referrals_order ON public.gb_referrals(qualifying_order_id);

CREATE TABLE IF NOT EXISTS public.gb_growth_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN ('product_view', 'cart_add', 'wishlist_add', 'reel_view', 'reel_like', 'share_click')),
  product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  category_name TEXT NOT NULL DEFAULT '',
  visitor_id TEXT NOT NULL,
  session_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gb_growth_events_type_time ON public.gb_growth_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gb_growth_events_product ON public.gb_growth_events(product_id);

-- Row-Level Security (backend uses service_role key exclusively)
ALTER TABLE public.gb_wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_shopping_reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_review_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gb_growth_events ENABLE ROW LEVEL SECURITY;
