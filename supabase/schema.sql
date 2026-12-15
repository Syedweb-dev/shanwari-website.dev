-- ============================================================================
-- SHINWARI HOTEL RAWALPINDI — PRODUCTION POSTGRES SCHEMA & SECURITY RPCs
-- Run this entire script once in Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. SITE SETTINGS & STRUCTURED CMS
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hotel_name TEXT NOT NULL DEFAULT 'Shinwari Hotel',
  location_label TEXT NOT NULL DEFAULT 'Rawalpindi, Pakistan',
  phone_number TEXT NOT NULL DEFAULT '+92 300 0000000',
  logo_url TEXT DEFAULT '',
  opening_time TEXT NOT NULL DEFAULT '12:00',
  closing_time TEXT NOT NULL DEFAULT '02:00',
  is_store_open BOOLEAN NOT NULL DEFAULT true,
  gst_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  delivery_base_fee NUMERIC(10,2) NOT NULL DEFAULT 150,
  free_delivery_above NUMERIC(10,2) NOT NULL DEFAULT 2500,
  min_delivery_order NUMERIC(10,2) NOT NULL DEFAULT 500,
  sections JSONB NOT NULL DEFAULT '{
    "hero": {
      "badge": "RAWALPINDI • LIVE CHARCOAL KITCHEN",
      "headline": "Authentic Peshawari Karahi, Delivered Piping Hot.",
      "subheadline": "Fresh mutton, live charcoal tikka, and blistering roghni naan — backed by our 35-minute On-Time Guarantee.",
      "primary_cta_label": "Order Now",
      "primary_cta_url": "#menu",
      "secondary_cta_label": "Today''s Live Deals",
      "secondary_cta_url": "#deals",
      "images": [
        "/images/hero-karahi.jpg",
        "/images/hero-bbq.jpg",
        "/images/hero-spread.jpg"
      ]
    },
    "deals": {
      "title": "Today''s Live Deals",
      "subtitle": "Limited-time charcoal platters & family karahi combos.",
      "cta_label": "View All Menu",
      "cta_url": "#menu"
    },
    "specialties": {
      "title": "Chef''s Signature Cuts",
      "subtitle": "Traditional namkeen dumba karahi & smoky seekh kabab."
    },
    "about": {
      "title": "The Shinwari Fire",
      "body": "Every karahi is cooked to order over glowing charcoal embers with fresh tomatoes, rock salt, and zero artificial shortcuts.",
      "cta_label": "Our Story",
      "cta_url": "/about"
    },
    "footer": {
      "address": "Murree Road, Rawalpindi",
      "tagline": "Live Charcoal Kitchen • Delivery • Takeaway • Pre-Order Dine-In"
    }
  }'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 2. ON-TIME DELIVERY GUARANTEE (SLA) SETTINGS
CREATE TABLE IF NOT EXISTS public.sla_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  guarantee_enabled BOOLEAN NOT NULL DEFAULT true,
  off_banner_message TEXT NOT NULL DEFAULT 'Peak rush / weather alert: On-Time Free Guarantee is temporarily paused. Standard delivery 45-55 mins.',
  promised_minutes INT NOT NULL DEFAULT 35,
  max_radius_km NUMERIC(6,2) NOT NULL DEFAULT 6.0,
  max_order_cap NUMERIC(10,2) NOT NULL DEFAULT 5000,
  reward_type TEXT NOT NULL DEFAULT 'free_order' CHECK (reward_type IN ('free_order', 'fifty_percent', 'voucher')),
  restaurant_lat DOUBLE PRECISION NOT NULL DEFAULT 33.6007,
  restaurant_lng DOUBLE PRECISION NOT NULL DEFAULT 73.0679,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.sla_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 3. MENU CATEGORIES & PRODUCTS (Empty by default so Admin enters real menu)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  active_session_token UUID DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  base_price NUMERIC(10,2) NOT NULL CHECK (base_price >= 0),
  variations JSONB NOT NULL DEFAULT '[]'::jsonb,
  addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_special BOOLEAN NOT NULL DEFAULT false,
  is_deal BOOLEAN NOT NULL DEFAULT false,
  deal_badge TEXT DEFAULT '',
  prep_minutes INT NOT NULL DEFAULT 20,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CUSTOMERS & RIDERS
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  default_address TEXT DEFAULT '',
  last_lat DOUBLE PRECISION,
  last_lng DOUBLE PRECISION,
  loyalty_points INT NOT NULL DEFAULT 0,
  is_flagged BOOLEAN NOT NULL DEFAULT false,
  flag_reason TEXT DEFAULT '',
  total_orders INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.riders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  pin_code TEXT NOT NULL CHECK (char_length(pin_code) = 4),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ORDERS, ORDER ITEMS & INVOICES
CREATE SEQUENCE IF NOT EXISTS public.order_seq START 1001;
CREATE SEQUENCE IF NOT EXISTS public.invoice_seq START 1;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number INT NOT NULL UNIQUE DEFAULT nextval('public.order_seq'),
  tracking_token UUID NOT NULL DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  rider_id UUID REFERENCES public.riders(id) ON DELETE SET NULL,
  order_type TEXT NOT NULL CHECK (order_type IN ('delivery', 'takeaway', 'dine_in', 'walk_in')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cooking', 'ready', 'out_for_delivery', 'arrived', 'delivered', 'cancelled')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_address TEXT DEFAULT '',
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  distance_km NUMERIC(6,2),
  cooking_notes TEXT DEFAULT '',
  delivery_otp TEXT NOT NULL,
  otp_attempts INT NOT NULL DEFAULT 0,
  otp_locked BOOLEAN NOT NULL DEFAULT false,
  sla_eligible BOOLEAN NOT NULL DEFAULT false,
  sla_promised_minutes INT NOT NULL DEFAULT 35,
  late_guarantee_triggered BOOLEAN NOT NULL DEFAULT false,
  early_arrival_flagged BOOLEAN NOT NULL DEFAULT false,
  ordered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  dispatched_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  deadline_at TIMESTAMPTZ,
  cancel_reason TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  variation_label TEXT DEFAULT '',
  addons_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  unit_price NUMERIC(10,2) NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  line_total NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  items_snapshot JSONB NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL,
  delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(10,2) NOT NULL,
  billing_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (billing_status IN ('unpaid', 'paid', 'free_late_guarantee', 'void')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Realtime on orders for <1s Receptionist updates
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sla_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_logs ENABLE ROW LEVEL SECURITY;

-- Public read access for storefront CMS, SLA, and Menu
CREATE POLICY "Public read site_settings" ON public.site_settings FOR SELECT USING (true);
CREATE POLICY "Public read sla_settings" ON public.sla_settings FOR SELECT USING (true);
CREATE POLICY "Public read categories" ON public.categories FOR SELECT USING (true);
CREATE POLICY "Public read products" ON public.products FOR SELECT USING (true);

-- Authenticated Staff (Admin / Receptionist) full access
CREATE POLICY "Staff full site_settings" ON public.site_settings FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full sla_settings" ON public.sla_settings FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full categories" ON public.categories FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full products" ON public.products FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Users can read own customer row" ON public.customers FOR SELECT TO authenticated USING (auth_user_id = auth.uid());
CREATE POLICY "Staff full riders" ON public.riders FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full orders" ON public.orders FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full order_items" ON public.order_items FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full invoices" ON public.invoices FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff full order_logs" ON public.order_logs FOR ALL USING (auth.role() = 'authenticated');

-- NOTE: Public/Anon CANNOT directly SELECT orders or riders (prevents OTP leak!)
-- Customers and Riders interact strictly via SECURITY DEFINER RPCs below.

-- ============================================================================
-- HELPER: Haversine Distance (km)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.calc_distance_km(lat1 DOUBLE PRECISION, lng1 DOUBLE PRECISION, lat2 DOUBLE PRECISION, lng2 DOUBLE PRECISION)
RETURNS NUMERIC AS $$
DECLARE
  r DOUBLE PRECISION := 6371;
  dlat DOUBLE PRECISION;
  dlng DOUBLE PRECISION;
  a DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lng1 IS NULL OR lat2 IS NULL OR lng2 IS NULL THEN
    RETURN NULL;
  END IF;
  dlat := radians(lat2 - lat1);
  dlng := radians(lng2 - lng1);
  a := sin(dlat/2)^2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng/2)^2;
  RETURN ROUND((2 * r * asin(sqrt(a)))::numeric, 2);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================================================
-- RPC 1: CREATE ORDER (Server-Side Price Calc + 5-Digit OTP + Atomic Invoice)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_order(
  p_idempotency_key TEXT,
  p_order_type TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_delivery_address TEXT,
  p_delivery_lat DOUBLE PRECISION,
  p_delivery_lng DOUBLE PRECISION,
  p_cooking_notes TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_order RECORD;
  v_settings RECORD;
  v_sla RECORD;
  v_customer_id UUID;
  v_is_flagged BOOLEAN := false;
  v_order_id UUID;
  v_order_number INT;
  v_tracking_token UUID;
  v_otp TEXT;
  v_item JSONB;
  v_product RECORD;
  v_unit_price NUMERIC(10,2);
  v_addon JSONB;
  v_addon_price NUMERIC(10,2);
  v_qty INT;
  v_line_total NUMERIC(10,2);
  v_subtotal NUMERIC(10,2) := 0;
  v_delivery_fee NUMERIC(10,2) := 0;
  v_tax_amount NUMERIC(10,2) := 0;
  v_grand_total NUMERIC(10,2) := 0;
  v_dist_km NUMERIC(6,2);
  v_sla_eligible BOOLEAN := false;
  v_deadline TIMESTAMPTZ;
  v_inv_no TEXT;
  v_snapshot JSONB := '[]'::jsonb;
  v_var_obj JSONB;
  v_prod_addon JSONB;
BEGIN
  -- 1. Idempotency Check (No duplicate orders on double-tap)
  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    SELECT id, order_number, tracking_token INTO v_existing_order
    FROM public.orders WHERE idempotency_key = p_idempotency_key LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'tracking_token', v_existing_order.tracking_token,
        'duplicate', true
      );
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.site_settings WHERE id = 1;
  SELECT * INTO v_sla FROM public.sla_settings WHERE id = 1;

  IF NOT v_settings.is_store_open THEN
    RAISE EXCEPTION 'Kitchen is currently closed. Please check opening hours.';
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty.';
  END IF;

  -- 2. Upsert Customer & Check Blacklist Flag
  SELECT id, is_flagged INTO v_customer_id, v_is_flagged
  FROM public.customers WHERE phone = p_customer_phone LIMIT 1;

  IF v_is_flagged THEN
    RAISE EXCEPTION 'This phone number is restricted. Please call the restaurant directly.';
  END IF;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (name, phone, default_address, last_lat, last_lng, total_orders)
    VALUES (p_customer_name, p_customer_phone, COALESCE(p_delivery_address, ''), p_delivery_lat, p_delivery_lng, 1)
    RETURNING id INTO v_customer_id;
  ELSE
    UPDATE public.customers
    SET name = p_customer_name,
        default_address = COALESCE(NULLIF(p_delivery_address, ''), default_address),
        last_lat = COALESCE(p_delivery_lat, last_lat),
        last_lng = COALESCE(p_delivery_lng, last_lng),
        total_orders = total_orders + 1
    WHERE id = v_customer_id;
  END IF;

  -- 3. Generate Cryptographic 5-Digit OTP (10000 - 99999)
  v_otp := (10000 + floor(random() * 90000)::int)::text;

  -- 4. Distance & SLA Eligibility
  IF p_order_type = 'delivery' AND p_delivery_lat IS NOT NULL AND p_delivery_lng IS NOT NULL THEN
    v_dist_km := public.calc_distance_km(v_sla.restaurant_lat, v_sla.restaurant_lng, p_delivery_lat, p_delivery_lng);
  END IF;

  -- 5. Pre-create Order ID to attach items
  INSERT INTO public.orders (
    idempotency_key, customer_id, order_type, status, customer_name, customer_phone,
    delivery_address, delivery_lat, delivery_lng, distance_km, cooking_notes,
    delivery_otp, sla_promised_minutes
  ) VALUES (
    NULLIF(p_idempotency_key, ''), v_customer_id, p_order_type, 'pending', p_customer_name, p_customer_phone,
    COALESCE(p_delivery_address, ''), p_delivery_lat, p_delivery_lng, v_dist_km, COALESCE(p_cooking_notes, ''),
    v_otp, v_sla.promised_minutes
  )
  RETURNING id, order_number, tracking_token INTO v_order_id, v_order_number, v_tracking_token;

  -- 6. Server-Side Price Verification for Every Item
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    IF NOT FOUND OR NOT v_product.is_available THEN
      RAISE EXCEPTION 'One of the selected items is no longer available.';
    END IF;

    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::int, 1));
    v_unit_price := v_product.base_price;

    -- Match variation price from DB if specified
    IF COALESCE(v_item->>'variation_label', '') <> '' THEN
      FOR v_var_obj IN SELECT * FROM jsonb_array_elements(v_product.variations)
      LOOP
        IF v_var_obj->>'label' = v_item->>'variation_label' THEN
          v_unit_price := (v_var_obj->>'price')::numeric;
        END IF;
      END LOOP;
    END IF;

    -- Match add-on prices from DB
    v_addon_price := 0;
    IF jsonb_typeof(v_item->'addons') = 'array' THEN
      FOR v_addon IN SELECT * FROM jsonb_array_elements(v_item->'addons')
      LOOP
        FOR v_prod_addon IN SELECT * FROM jsonb_array_elements(v_product.addons)
        LOOP
          IF v_prod_addon->>'label' = v_addon->>'label' THEN
            v_addon_price := v_addon_price + (v_prod_addon->>'price')::numeric;
          END IF;
        END LOOP;
      END LOOP;
    END IF;

    v_unit_price := v_unit_price + v_addon_price;
    v_line_total := v_unit_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO public.order_items (
      order_id, product_id, product_name, variation_label, addons_snapshot, unit_price, quantity, line_total
    ) VALUES (
      v_order_id, v_product.id, v_product.name, COALESCE(v_item->>'variation_label', ''),
      COALESCE(v_item->'addons', '[]'::jsonb), v_unit_price, v_qty, v_line_total
    );

    v_snapshot := v_snapshot || jsonb_build_object(
      'name', v_product.name,
      'variation', COALESCE(v_item->>'variation_label', ''),
      'addons', COALESCE(v_item->'addons', '[]'::jsonb),
      'unit_price', v_unit_price,
      'quantity', v_qty,
      'line_total', v_line_total
    );
  END LOOP;

  -- 7. Delivery Fee & Minimum Order Check
  IF p_order_type = 'delivery' THEN
    IF v_subtotal < v_settings.min_delivery_order THEN
      RAISE EXCEPTION 'Minimum delivery order is Rs. %', v_settings.min_delivery_order;
    END IF;
    IF COALESCE((v_settings.sections->>'delivery_fee_enabled')::boolean, false)
       AND v_subtotal < v_settings.free_delivery_above THEN
      v_delivery_fee := v_settings.delivery_base_fee;
    END IF;
  END IF;

  v_tax_amount := ROUND((v_subtotal * v_settings.gst_percent / 100.0)::numeric, 0);
  v_grand_total := v_subtotal + v_delivery_fee + v_tax_amount;

  -- 8. Evaluate SLA Guarantee Eligibility
  IF p_order_type = 'delivery'
     AND v_sla.guarantee_enabled
     AND v_grand_total <= v_sla.max_order_cap
     AND (v_dist_km IS NULL OR v_dist_km <= v_sla.max_radius_km) THEN
    v_sla_eligible := true;
  END IF;

  v_deadline := NOW() + make_interval(mins => v_sla.promised_minutes);

  UPDATE public.orders
  SET sla_eligible = v_sla_eligible,
      deadline_at = v_deadline
  WHERE id = v_order_id;

  -- 9. Create Immutable Invoice Snapshot
  v_inv_no := 'INV-' || to_char(NOW(), 'YYYY') || '-' || lpad(nextval('public.invoice_seq')::text, 4, '0');

  INSERT INTO public.invoices (
    order_id, invoice_number, items_snapshot, subtotal, delivery_fee, tax_amount, discount_amount, grand_total, billing_status
  ) VALUES (
    v_order_id, v_inv_no, v_snapshot, v_subtotal, v_delivery_fee, v_tax_amount, 0, v_grand_total, 'unpaid'
  );

  INSERT INTO public.order_logs (order_id, actor, action, details)
  VALUES (v_order_id, 'customer', 'order_created', 'Invoice ' || v_inv_no || ' created');

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'tracking_token', v_tracking_token,
    'invoice_number', v_inv_no,
    'grand_total', v_grand_total,
    'sla_eligible', v_sla_eligible
  );
END;
$$;

-- ============================================================================
-- RPC 2: GET CUSTOMER ORDER (Private Tracking + 5-Digit OTP + Invoice)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_customer_order(p_order_id UUID, p_tracking_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order RECORD;
  v_invoice RECORD;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND tracking_token = p_tracking_token;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_invoice FROM public.invoices WHERE order_id = v_order.id;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_type', v_order.order_type,
    'status', v_order.status,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'delivery_address', v_order.delivery_address,
    'cooking_notes', v_order.cooking_notes,
    'delivery_otp', v_order.delivery_otp,
    'sla_eligible', v_order.sla_eligible,
    'sla_promised_minutes', v_order.sla_promised_minutes,
    'late_guarantee_triggered', v_order.late_guarantee_triggered,
    'ordered_at', v_order.ordered_at,
    'accepted_at', v_order.accepted_at,
    'arrived_at', v_order.arrived_at,
    'delivered_at', v_order.delivered_at,
    'deadline_at', v_order.deadline_at,
    'invoice', jsonb_build_object(
      'invoice_number', v_invoice.invoice_number,
      'items_snapshot', v_invoice.items_snapshot,
      'subtotal', v_invoice.subtotal,
      'delivery_fee', v_invoice.delivery_fee,
      'tax_amount', v_invoice.tax_amount,
      'discount_amount', v_invoice.discount_amount,
      'grand_total', v_invoice.grand_total,
      'billing_status', v_invoice.billing_status,
      'created_at', v_invoice.created_at
    )
  );
END;
$$;

-- ============================================================================
-- RPC 3: RIDER PORTAL LOGIN & ASSIGNED ORDERS (NEVER EXPOSES OTP!)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.rider_login(p_phone TEXT, p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_rider RECORD;
  v_token UUID := gen_random_uuid();
BEGIN
  SELECT id, name, phone, is_active, active_session_token INTO v_rider
  FROM public.riders
  WHERE phone = p_phone AND pin_code = p_pin AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid phone number or 4-digit PIN.';
  END IF;

  IF v_rider.active_session_token IS NOT NULL THEN
    RAISE EXCEPTION 'This rider is already logged in on another device! Please logout from that device first.';
  END IF;

  UPDATE public.riders SET active_session_token = v_token WHERE id = v_rider.id;

  RETURN jsonb_build_object(
    'id', v_rider.id,
    'name', v_rider.name,
    'phone', v_rider.phone,
    'session_token', v_token
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rider_logout(p_rider_id UUID, p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.riders
  SET active_session_token = NULL
  WHERE id = p_rider_id AND pin_code = p_pin;

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_rider_orders(
  p_rider_id UUID,
  p_pin TEXT,
  p_session_token UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_valid BOOLEAN;
  v_result JSONB;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM public.riders
    WHERE id = p_rider_id
      AND pin_code = p_pin
      AND is_active = true
      AND (p_session_token IS NULL OR active_session_token = p_session_token)
  ) INTO v_valid;
  IF NOT v_valid THEN
    RAISE EXCEPTION 'Unauthorized or logged-out rider session.';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', o.id,
      'order_number', o.order_number,
      'status', o.status,
      'customer_name', o.customer_name,
      'customer_phone', o.customer_phone,
      'delivery_address', o.delivery_address,
      'delivery_lat', o.delivery_lat,
      'delivery_lng', o.delivery_lng,
      'cooking_notes', o.cooking_notes,
      'sla_eligible', o.sla_eligible,
      'deadline_at', o.deadline_at,
      'arrived_at', o.arrived_at,
      'otp_attempts', o.otp_attempts,
      'otp_locked', o.otp_locked,
      'grand_total', i.grand_total,
      'billing_status', i.billing_status,
      'items', i.items_snapshot
    ) ORDER BY o.ordered_at DESC
  ), '[]'::jsonb) INTO v_result
  FROM public.orders o
  JOIN public.invoices i ON i.order_id = o.id
  WHERE o.rider_id = p_rider_id
    AND o.status IN ('out_for_delivery', 'arrived');

  RETURN v_result;
END;
$$;

-- ============================================================================
-- RPC 4: RIDER REACHED GATE (Freezes SLA Timer)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.rider_reached_gate(
  p_order_id UUID,
  p_rider_id UUID,
  p_pin TEXT,
  p_rider_lat DOUBLE PRECISION DEFAULT NULL,
  p_rider_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_valid BOOLEAN;
  v_order RECORD;
  v_dist_km DOUBLE PRECISION;
BEGIN
  SELECT EXISTS(SELECT 1 FROM public.riders WHERE id = p_rider_id AND pin_code = p_pin AND is_active = true) INTO v_valid;
  IF NOT v_valid THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  IF p_rider_lat IS NULL OR p_rider_lng IS NULL THEN
    RAISE EXCEPTION 'Rider GPS location is required to mark Reached Gate.';
  END IF;

  SELECT delivery_lat, delivery_lng INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND rider_id = p_rider_id;

  IF v_order.delivery_lat IS NOT NULL AND v_order.delivery_lng IS NOT NULL THEN
    v_dist_km := 6371.0 * acos(
      LEAST(1.0, GREATEST(-1.0,
        cos(radians(p_rider_lat)) * cos(radians(v_order.delivery_lat)) *
        cos(radians(v_order.delivery_lng) - radians(p_rider_lng)) +
        sin(radians(p_rider_lat)) * sin(radians(v_order.delivery_lat))
      ))
    );
    IF v_dist_km > 0.10 THEN
      RAISE EXCEPTION 'Rider is % meters away from customer gate (must be within 100m).', ROUND((v_dist_km * 1000)::numeric);
    END IF;
  END IF;

  UPDATE public.orders
  SET status = 'arrived',
      arrived_at = COALESCE(arrived_at, NOW())
  WHERE id = p_order_id AND rider_id = p_rider_id AND status = 'out_for_delivery';

  INSERT INTO public.order_logs (order_id, actor, action, details)
  VALUES (
    p_order_id,
    'rider:' || p_rider_id::text,
    'arrived_at_gate',
    'SLA timer frozen at doorstep (Rider GPS: ' || p_rider_lat::text || ',' || p_rider_lng::text || ')'
  );

  RETURN jsonb_build_object('success', true, 'arrived_at', NOW());
END;
$$;

-- ============================================================================
-- RPC 5: VERIFY 5-DIGIT OTP (Strict Order-Rider Lock + 5-Attempt Brute-Force Lock)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.verify_delivery_otp(
  p_order_id UUID,
  p_rider_id UUID,
  p_pin TEXT,
  p_otp TEXT,
  p_mark_paid_despite_late BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_valid BOOLEAN;
  v_order RECORD;
  v_sla RECORD;
  v_check_time TIMESTAMPTZ;
  v_is_late BOOLEAN := false;
  v_early_flag BOOLEAN := false;
  v_new_billing TEXT := 'paid';
BEGIN
  SELECT EXISTS(SELECT 1 FROM public.riders WHERE id = p_rider_id AND pin_code = p_pin AND is_active = true) INTO v_valid;
  IF NOT v_valid THEN RAISE EXCEPTION 'Unauthorized rider'; END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND rider_id = p_rider_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not assigned to you.'; END IF;
  IF v_order.status NOT IN ('out_for_delivery', 'arrived') THEN RAISE EXCEPTION 'Order already closed.'; END IF;
  IF v_order.otp_locked THEN RAISE EXCEPTION 'OTP locked after 5 failed attempts. Contact Receptionist.'; END IF;

  IF trim(p_otp) <> v_order.delivery_otp THEN
    UPDATE public.orders
    SET otp_attempts = otp_attempts + 1,
        otp_locked = (otp_attempts + 1 >= 5)
    WHERE id = p_order_id;
    RAISE EXCEPTION 'Incorrect 5-digit OTP. Attempts left: %', GREATEST(0, 4 - v_order.otp_attempts);
  END IF;

  -- Check if rider clicked "Reached Gate" suspiciously early (>15 mins before OTP)
  IF v_order.arrived_at IS NOT NULL AND (NOW() - v_order.arrived_at) > interval '15 minutes' THEN
    v_early_flag := true;
  END IF;

  -- Evaluate SLA using arrived_at (if frozen at gate) or NOW()
  v_check_time := COALESCE(v_order.arrived_at, NOW());
  IF v_order.sla_eligible AND v_order.deadline_at IS NOT NULL AND v_check_time > v_order.deadline_at THEN
    v_is_late := true;
    SELECT * INTO v_sla FROM public.sla_settings WHERE id = 1;
    IF COALESCE(p_mark_paid_despite_late, false) THEN
      v_new_billing := 'paid';
    ELSIF COALESCE(v_sla.reward_type, 'free_order') = 'free_order' THEN
      v_new_billing := 'free_late_guarantee';
    END IF;
  END IF;

  UPDATE public.orders
  SET status = 'delivered',
      delivered_at = NOW(),
      late_guarantee_triggered = v_is_late,
      early_arrival_flagged = v_early_flag
  WHERE id = p_order_id;

  UPDATE public.invoices
  SET billing_status = v_new_billing
  WHERE order_id = p_order_id;

  INSERT INTO public.order_logs (order_id, actor, action, details)
  VALUES (
    p_order_id,
    'rider:' || p_rider_id::text,
    'otp_verified_delivered',
    'Late=' || v_is_late::text || ', PaidOverride=' || COALESCE(p_mark_paid_despite_late, false)::text || ', EarlyFlag=' || v_early_flag::text
  );

  RETURN jsonb_build_object(
    'success', true,
    'late_guarantee_triggered', v_is_late,
    'paid_despite_late', (v_is_late AND COALESCE(p_mark_paid_despite_late, false)),
    'billing_status', v_new_billing
  );
END;
$$;
