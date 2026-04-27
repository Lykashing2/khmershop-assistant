-- KhmerShop Assistant — Supabase Schema
-- Run via: npm run setup-db

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────────
-- ENUM TYPES
-- ─────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM (
    'new',
    'pending_payment',
    'payment_uploaded',
    'payment_verified',
    'shipped',
    'completed',
    'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_source AS ENUM (
    'telegram',
    'manual'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ─────────────────────────────────────────────
-- TABLES
-- ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sellers (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_name               TEXT NOT NULL,
  telegram_chat_id        BIGINT UNIQUE NOT NULL,
  telegram_seller_chat_id BIGINT NOT NULL,
  delivery_info           JSONB DEFAULT '{"standard": "2-3 days", "express": "same day +$2"}',
  created_at              TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id   UUID REFERENCES sellers(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  name_khmer  TEXT,
  price_usd   NUMERIC(10,2) NOT NULL,
  stock_count INTEGER DEFAULT 0,
  image_url   TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id           UUID REFERENCES sellers(id) ON DELETE CASCADE,
  buyer_name          TEXT,
  buyer_telegram_id   BIGINT,
  product_description TEXT NOT NULL,
  amount_due          NUMERIC(10,2),
  status              order_status DEFAULT 'new',
  source              order_source DEFAULT 'telegram',
  screenshot_url      TEXT,
  ocr_data            JSONB DEFAULT '{}',
  created_at          TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quick_replies (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id     UUID REFERENCES sellers(id) ON DELETE CASCADE,
  intent        TEXT NOT NULL,
  reply_khmer   TEXT NOT NULL,
  reply_english TEXT,
  is_active     BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id   UUID REFERENCES sellers(id) ON DELETE CASCADE,
  used_date   DATE DEFAULT CURRENT_DATE,
  call_count  INTEGER DEFAULT 0,
  UNIQUE(seller_id, used_date)
);

-- ─────────────────────────────────────────────
-- INDEXES
-- ─────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_orders_seller_status   ON orders(seller_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_telegram  ON orders(buyer_telegram_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at      ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_seller        ON products(seller_id);
CREATE INDEX IF NOT EXISTS idx_quick_replies_seller   ON quick_replies(seller_id, intent);
CREATE INDEX IF NOT EXISTS idx_ai_usage_seller_date   ON ai_usage(seller_id, used_date);

-- ─────────────────────────────────────────────
-- ATOMIC RATE-LIMITING FUNCTION
-- ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION increment_ai_usage(p_seller_id UUID)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO ai_usage (seller_id, used_date, call_count)
  VALUES (p_seller_id, CURRENT_DATE, 1)
  ON CONFLICT (seller_id, used_date)
  DO UPDATE SET call_count = ai_usage.call_count + 1
  RETURNING call_count INTO v_count;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─────────────────────────────────────────────
-- ROW LEVEL SECURITY
-- ─────────────────────────────────────────────

ALTER TABLE sellers      ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders       ENABLE ROW LEVEL SECURITY;
ALTER TABLE products     ENABLE ROW LEVEL SECURITY;
ALTER TABLE quick_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage     ENABLE ROW LEVEL SECURITY;

-- Sellers: read own row only
CREATE POLICY IF NOT EXISTS "sellers_select_own" ON sellers
  FOR SELECT USING (id = auth.uid());

-- Orders: sellers see only their own orders
CREATE POLICY IF NOT EXISTS "orders_select_own" ON orders
  FOR SELECT USING (seller_id = auth.uid());

CREATE POLICY IF NOT EXISTS "orders_insert_own" ON orders
  FOR INSERT WITH CHECK (seller_id = auth.uid());

CREATE POLICY IF NOT EXISTS "orders_update_own" ON orders
  FOR UPDATE USING (seller_id = auth.uid());

-- Products: sellers see only their own products
CREATE POLICY IF NOT EXISTS "products_select_own" ON products
  FOR SELECT USING (seller_id = auth.uid());

CREATE POLICY IF NOT EXISTS "products_all_own" ON products
  FOR ALL USING (seller_id = auth.uid());

-- Quick replies: sellers see only their own
CREATE POLICY IF NOT EXISTS "quick_replies_all_own" ON quick_replies
  FOR ALL USING (seller_id = auth.uid());

-- AI usage: sellers see only their own
CREATE POLICY IF NOT EXISTS "ai_usage_all_own" ON ai_usage
  FOR ALL USING (seller_id = auth.uid());

-- ─────────────────────────────────────────────
-- DEFAULT QUICK REPLY SEED DATA
-- (seller_id = NULL means these are global defaults, seeded per seller on registration)
-- ─────────────────────────────────────────────

-- These are inserted per seller in setupDatabase.js after seller creation.
-- The schema defines the structure; seeding is done programmatically.

-- ─────────────────────────────────────────────
-- SUPABASE REALTIME
-- ─────────────────────────────────────────────

-- Enable realtime on orders table (run in Supabase dashboard or via API)
-- ALTER PUBLICATION supabase_realtime ADD TABLE orders;
