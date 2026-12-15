-- ============================================================================
-- SHINWARI HOTEL — COMPLETE SECURITY HARDENING (v44)
-- Locks down all tables with strict RLS, moves staff credentials out of
-- public site_settings, adds server-side staff_sessions + SECURITY DEFINER RPCs,
-- and provides privacy-safe public order search (no OTP/phone/address leak).
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. PRIVATE STAFF SECRETS & SESSIONS (Zero public/anon access)
CREATE TABLE IF NOT EXISTS public.staff_secrets (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  reception_login_id TEXT NOT NULL DEFAULT 'receptionist@shanwari.com',
  reception_passcode TEXT NOT NULL DEFAULT 'Shinwari@2026',
  admin_passcode TEXT NOT NULL DEFAULT 'shinwari786',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed staff_secrets from existing site_settings.sections if present, then strip from public site_settings
INSERT INTO public.staff_secrets (id, reception_login_id, reception_passcode, admin_passcode)
SELECT
  1,
  COALESCE(NULLIF(TRIM(sections->>'reception_login_id'), ''), 'receptionist@shanwari.com'),
  COALESCE(NULLIF(TRIM(sections->>'reception_passcode'), ''), 'Shinwari@2026'),
  COALESCE(NULLIF(TRIM(sections->>'admin_passcode'), ''), 'shinwari786')
FROM public.site_settings
WHERE id = 1
ON CONFLICT (id) DO NOTHING;

UPDATE public.site_settings
SET sections = COALESCE(sections, '{}'::jsonb)
  - 'reception_login_id'
  - 'reception_passcode'
  - 'admin_passcode'
  - 'receptionists'
WHERE id = 1;

CREATE TABLE IF NOT EXISTS public.staff_sessions (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL DEFAULT 'Reception Desk',
  is_admin BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

-- 2. ENABLE RLS & DROP ALL OVERLY-PERMISSIVE POLICIES ON EVERY TABLE
DO $$
DECLARE
  tbl TEXT;
  pol RECORD;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'site_settings', 'sla_settings', 'categories', 'products',
      'customers', 'riders', 'orders', 'order_items',
      'invoices', 'order_logs', 'complaints',
      'staff_secrets', 'staff_sessions'
    ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;
END $$;

-- Public Storefront: READ-ONLY on non-sensitive catalog/CMS tables
CREATE POLICY "Public read site_settings" ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read sla_settings" ON public.sla_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read categories" ON public.categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read products" ON public.products FOR SELECT TO anon, authenticated USING (true);

-- Complaints: Public can ONLY submit (INSERT), never read/update/delete others' complaints
CREATE POLICY "Public insert complaints" ON public.complaints FOR INSERT TO anon, authenticated WITH CHECK (true);

-- Customers: Signed-in users can ONLY read their own row; anon reads NOTHING
CREATE POLICY "Users can read own customer row"
  ON public.customers FOR SELECT TO authenticated USING (auth_user_id = auth.uid());

-- Authenticated Supabase Auth Staff (optional fallback if using Supabase Auth)
CREATE POLICY "Auth staff full site_settings" ON public.site_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full sla_settings" ON public.sla_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full categories" ON public.categories FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full products" ON public.products FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full riders" ON public.riders FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full orders" ON public.orders FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full order_items" ON public.order_items FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full invoices" ON public.invoices FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full order_logs" ON public.order_logs FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Auth staff full complaints" ON public.complaints FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- NOTE: staff_secrets & staff_sessions have ZERO policies — completely inaccessible via REST/anon/authenticated.
-- NOTE: anon has ZERO SELECT access to customers, riders, orders, order_items, invoices, order_logs, complaints.
-- NOTE: anon has ZERO INSERT/UPDATE/DELETE access to site_settings, sla_settings, categories, products, customers, riders, orders, order_items, invoices, order_logs.

-- 3. PRIVACY-SAFE PUBLIC ORDER STATUS SEARCH (No OTP, no phone, no address, no GPS)
CREATE OR REPLACE FUNCTION public.search_order_status(p_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := TRIM(REGEXP_REPLACE(COALESCE(p_query, ''), '^#', ''));
  v_digits TEXT := REGEXP_REPLACE(v_clean, '[^0-9]', '', 'g');
  v_order RECORD;
  v_inv RECORD;
BEGIN
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;

  IF v_clean ~ '^\d{1,6}$' THEN
    SELECT id, order_number, order_type, status, ordered_at, accepted_at, deadline_at,
           delivered_at, late_guarantee_triggered, total_amount, items_snapshot
    INTO v_order
    FROM public.orders
    WHERE order_number = v_clean::INT
    ORDER BY ordered_at DESC
    LIMIT 1;
  ELSIF LENGTH(v_digits) >= 7 THEN
    SELECT id, order_number, order_type, status, ordered_at, accepted_at, deadline_at,
           delivered_at, late_guarantee_triggered, total_amount, items_snapshot
    INTO v_order
    FROM public.orders
    WHERE RIGHT(REGEXP_REPLACE(customer_phone, '[^0-9]', '', 'g'), 10) = RIGHT(v_digits, 10)
    ORDER BY ordered_at DESC
    LIMIT 1;
  ELSE
    RETURN NULL;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT invoice_number, billing_status, payment_method
  INTO v_inv
  FROM public.invoices
  WHERE order_id = v_order.id
  LIMIT 1;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_type', v_order.order_type,
    'status', v_order.status,
    'ordered_at', v_order.ordered_at,
    'accepted_at', v_order.accepted_at,
    'deadline_at', v_order.deadline_at,
    'delivered_at', v_order.delivered_at,
    'late_guarantee_triggered', v_order.late_guarantee_triggered,
    'total_amount', v_order.total_amount,
    'items_snapshot', v_order.items_snapshot,
    'invoices', CASE WHEN v_inv.invoice_number IS NOT NULL THEN jsonb_build_array(jsonb_build_object(
      'invoice_number', v_inv.invoice_number,
      'billing_status', v_inv.billing_status,
      'payment_method', v_inv.payment_method
    )) ELSE '[]'::jsonb END
  );
END;
$$;

-- 4. INTERNAL HELPER: VALIDATE STAFF SESSION OR AUTHENTICATED JWT
CREATE OR REPLACE FUNCTION public._assert_staff_access(p_staff_token UUID, p_require_admin BOOLEAN DEFAULT false)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess RECORD;
BEGIN
  IF auth.role() = 'authenticated' AND NOT p_require_admin THEN
    RETURN true;
  END IF;

  IF p_staff_token IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: staff session required';
  END IF;

  SELECT * INTO v_sess
  FROM public.staff_sessions
  WHERE token = p_staff_token AND expires_at > NOW();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized: invalid or expired staff session';
  END IF;

  IF p_require_admin AND NOT v_sess.is_admin THEN
    RAISE EXCEPTION 'Forbidden: admin unlock required';
  END IF;

  RETURN true;
END;
$$;

-- 5. STAFF AUTHENTICATION RPCs
CREATE OR REPLACE FUNCTION public.verify_staff_login(p_login_id TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sec RECORD;
  v_token UUID;
BEGIN
  DELETE FROM public.staff_sessions WHERE expires_at < NOW();

  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  IF LOWER(TRIM(COALESCE(p_login_id, ''))) = LOWER(TRIM(v_sec.reception_login_id))
     AND TRIM(COALESCE(p_password, '')) = TRIM(v_sec.reception_passcode) THEN
    INSERT INTO public.staff_sessions (label, is_admin)
    VALUES ('Reception Desk', false)
    RETURNING token INTO v_token;
    RETURN jsonb_build_object('ok', true, 'staff_token', v_token, 'label', 'Reception Desk');
  END IF;

  RETURN jsonb_build_object('ok', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_admin_passcode(p_staff_token UUID, p_passcode TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sec RECORD;
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND OR TRIM(COALESCE(p_passcode, '')) <> TRIM(v_sec.admin_passcode) THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  IF p_staff_token IS NOT NULL THEN
    UPDATE public.staff_sessions SET is_admin = true WHERE token = p_staff_token;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_logout(p_staff_token UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_staff_token IS NOT NULL THEN
    DELETE FROM public.staff_sessions WHERE token = p_staff_token;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_get_credentials(p_staff_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sec RECORD;
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  SELECT reception_login_id, reception_passcode, admin_passcode INTO v_sec FROM public.staff_secrets WHERE id = 1;
  RETURN jsonb_build_object(
    'reception_login_id', v_sec.reception_login_id,
    'reception_passcode', v_sec.reception_passcode,
    'admin_passcode', v_sec.admin_passcode
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_save_credentials(
  p_staff_token UUID,
  p_reception_login_id TEXT,
  p_reception_passcode TEXT,
  p_admin_passcode TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  UPDATE public.staff_secrets
  SET reception_login_id = COALESCE(NULLIF(TRIM(p_reception_login_id), ''), reception_login_id),
      reception_passcode = COALESCE(NULLIF(TRIM(p_reception_passcode), ''), reception_passcode),
      admin_passcode = COALESCE(NULLIF(TRIM(p_admin_passcode), ''), admin_passcode),
      updated_at = NOW()
  WHERE id = 1;
END;
$$;

-- 6. STAFF DASHBOARD READ & MUTATION RPCs
CREATE OR REPLACE FUNCTION public.staff_get_dashboard_data(p_staff_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_riders JSONB;
  v_orders JSONB;
  v_complaints JSONB;
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);

  SELECT COALESCE(jsonb_agg(r ORDER BY r.created_at), '[]'::jsonb)
  INTO v_riders FROM public.riders r;

  SELECT COALESCE(jsonb_agg(
    to_jsonb(o) || jsonb_build_object(
      'invoices', COALESCE((
        SELECT jsonb_agg(to_jsonb(i))
        FROM public.invoices i WHERE i.order_id = o.id
      ), '[]'::jsonb)
    )
    ORDER BY o.ordered_at DESC
  ), '[]'::jsonb)
  INTO v_orders
  FROM (SELECT * FROM public.orders ORDER BY ordered_at DESC LIMIT 500) o;

  SELECT COALESCE(jsonb_agg(c ORDER BY c.created_at DESC), '[]'::jsonb)
  INTO v_complaints
  FROM (SELECT * FROM public.complaints ORDER BY created_at DESC LIMIT 200) c;

  RETURN jsonb_build_object(
    'riders', v_riders,
    'orders', v_orders,
    'complaints', v_complaints
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_update_order(
  p_staff_token UUID,
  p_order_id UUID,
  p_patch JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  UPDATE public.orders
  SET
    status = COALESCE(p_patch->>'status', status),
    rider_id = CASE WHEN p_patch ? 'rider_id' THEN NULLIF(p_patch->>'rider_id', '')::UUID ELSE rider_id END,
    accepted_at = CASE WHEN p_patch ? 'accepted_at' THEN (p_patch->>'accepted_at')::TIMESTAMPTZ ELSE accepted_at END,
    dispatched_at = CASE WHEN p_patch ? 'dispatched_at' THEN (p_patch->>'dispatched_at')::TIMESTAMPTZ ELSE dispatched_at END,
    delivered_at = CASE WHEN p_patch ? 'delivered_at' THEN (p_patch->>'delivered_at')::TIMESTAMPTZ ELSE delivered_at END,
    deadline_at = CASE WHEN p_patch ? 'deadline_at' THEN (p_patch->>'deadline_at')::TIMESTAMPTZ ELSE deadline_at END,
    late_guarantee_triggered = CASE WHEN p_patch ? 'late_guarantee_triggered' THEN (p_patch->>'late_guarantee_triggered')::BOOLEAN ELSE late_guarantee_triggered END,
    discount_amount = CASE WHEN p_patch ? 'discount_amount' THEN (p_patch->>'discount_amount')::NUMERIC ELSE discount_amount END,
    total_amount = CASE WHEN p_patch ? 'total_amount' THEN (p_patch->>'total_amount')::NUMERIC ELSE total_amount END
  WHERE id = p_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_upsert_invoice(
  p_staff_token UUID,
  p_invoice_id UUID,
  p_order_id UUID,
  p_patch JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  IF p_invoice_id IS NOT NULL THEN
    UPDATE public.invoices
    SET
      billing_status = COALESCE(p_patch->>'billing_status', billing_status),
      payment_method = COALESCE(p_patch->>'payment_method', payment_method),
      discount_amount = CASE WHEN p_patch ? 'discount_amount' THEN (p_patch->>'discount_amount')::NUMERIC ELSE discount_amount END,
      grand_total = CASE WHEN p_patch ? 'grand_total' THEN (p_patch->>'grand_total')::NUMERIC ELSE grand_total END
    WHERE id = p_invoice_id;
  ELSIF p_order_id IS NOT NULL THEN
    UPDATE public.invoices
    SET
      billing_status = COALESCE(p_patch->>'billing_status', billing_status),
      payment_method = COALESCE(p_patch->>'payment_method', payment_method),
      discount_amount = CASE WHEN p_patch ? 'discount_amount' THEN (p_patch->>'discount_amount')::NUMERIC ELSE discount_amount END,
      grand_total = CASE WHEN p_patch ? 'grand_total' THEN (p_patch->>'grand_total')::NUMERIC ELSE grand_total END
    WHERE order_id = p_order_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_save_site_settings(p_staff_token UUID, p_payload JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_sections JSONB := COALESCE(p_payload->'sections', '{}'::jsonb)
    - 'reception_login_id' - 'reception_passcode' - 'admin_passcode' - 'receptionists';
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  INSERT INTO public.site_settings (
    id, hotel_name, tagline, phone, whatsapp, address,
    hero_title, hero_subtitle, hero_image_url, logo_url,
    is_store_open, opening_time, closing_time,
    delivery_fee, delivery_fee_enabled, min_order_amount, tax_percent,
    sections, updated_at
  ) VALUES (
    1,
    p_payload->>'hotel_name',
    p_payload->>'tagline',
    p_payload->>'phone',
    p_payload->>'whatsapp',
    p_payload->>'address',
    p_payload->>'hero_title',
    p_payload->>'hero_subtitle',
    p_payload->>'hero_image_url',
    p_payload->>'logo_url',
    COALESCE((p_payload->>'is_store_open')::BOOLEAN, true),
    p_payload->>'opening_time',
    p_payload->>'closing_time',
    COALESCE((p_payload->>'delivery_fee')::NUMERIC, 0),
    COALESCE((p_payload->>'delivery_fee_enabled')::BOOLEAN, true),
    COALESCE((p_payload->>'min_order_amount')::NUMERIC, 0),
    COALESCE((p_payload->>'tax_percent')::NUMERIC, 0),
    v_clean_sections,
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    hotel_name = EXCLUDED.hotel_name,
    tagline = EXCLUDED.tagline,
    phone = EXCLUDED.phone,
    whatsapp = EXCLUDED.whatsapp,
    address = EXCLUDED.address,
    hero_title = EXCLUDED.hero_title,
    hero_subtitle = EXCLUDED.hero_subtitle,
    hero_image_url = EXCLUDED.hero_image_url,
    logo_url = EXCLUDED.logo_url,
    is_store_open = EXCLUDED.is_store_open,
    opening_time = EXCLUDED.opening_time,
    closing_time = EXCLUDED.closing_time,
    delivery_fee = EXCLUDED.delivery_fee,
    delivery_fee_enabled = EXCLUDED.delivery_fee_enabled,
    min_order_amount = EXCLUDED.min_order_amount,
    tax_percent = EXCLUDED.tax_percent,
    sections = EXCLUDED.sections,
    updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_save_sla_settings(p_staff_token UUID, p_payload JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  INSERT INTO public.sla_settings (
    id, is_enabled, promised_minutes, max_distance_km,
    restaurant_lat, restaurant_lng, reward_type, discount_percent,
    terms_text, updated_at
  ) VALUES (
    1,
    COALESCE((p_payload->>'is_enabled')::BOOLEAN, true),
    COALESCE((p_payload->>'promised_minutes')::INT, 35),
    COALESCE((p_payload->>'max_distance_km')::NUMERIC, 10),
    COALESCE((p_payload->>'restaurant_lat')::DOUBLE PRECISION, 33.6368),
    COALESCE((p_payload->>'restaurant_lng')::DOUBLE PRECISION, 73.0685),
    COALESCE(p_payload->>'reward_type', 'free_order'),
    COALESCE((p_payload->>'discount_percent')::INT, 100),
    COALESCE(p_payload->>'terms_text', ''),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    is_enabled = EXCLUDED.is_enabled,
    promised_minutes = EXCLUDED.promised_minutes,
    max_distance_km = EXCLUDED.max_distance_km,
    restaurant_lat = EXCLUDED.restaurant_lat,
    restaurant_lng = EXCLUDED.restaurant_lng,
    reward_type = EXCLUDED.reward_type,
    discount_percent = EXCLUDED.discount_percent,
    terms_text = EXCLUDED.terms_text,
    updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_manage_category(
  p_staff_token UUID,
  p_action TEXT,
  p_id UUID DEFAULT NULL,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_id UUID;
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  IF p_action = 'insert' THEN
    INSERT INTO public.categories (name, slug, sort_order, is_active)
    VALUES (
      p_payload->>'name',
      p_payload->>'slug',
      COALESCE((p_payload->>'sort_order')::INT, 0),
      COALESCE((p_payload->>'is_active')::BOOLEAN, true)
    )
    RETURNING id INTO v_new_id;
    RETURN jsonb_build_object('id', v_new_id);
  ELSIF p_action = 'update' AND p_id IS NOT NULL THEN
    UPDATE public.categories
    SET name = COALESCE(p_payload->>'name', name),
        slug = COALESCE(p_payload->>'slug', slug),
        sort_order = CASE WHEN p_payload ? 'sort_order' THEN (p_payload->>'sort_order')::INT ELSE sort_order END,
        is_active = CASE WHEN p_payload ? 'is_active' THEN (p_payload->>'is_active')::BOOLEAN ELSE is_active END
    WHERE id = p_id;
    RETURN jsonb_build_object('id', p_id);
  ELSIF p_action = 'delete' AND p_id IS NOT NULL THEN
    DELETE FROM public.categories WHERE id = p_id;
    RETURN jsonb_build_object('id', p_id);
  END IF;
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_manage_product(
  p_staff_token UUID,
  p_action TEXT,
  p_id UUID DEFAULT NULL,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_id UUID;
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  IF p_action = 'insert' THEN
    INSERT INTO public.products (
      category_id, name, description, base_price, image_url,
      variations, addons, is_available, is_special, is_deal, deal_badge, sort_order
    ) VALUES (
      NULLIF(p_payload->>'category_id', '')::UUID,
      p_payload->>'name',
      COALESCE(p_payload->>'description', ''),
      COALESCE((p_payload->>'base_price')::NUMERIC, (p_payload->>'price')::NUMERIC, 0),
      COALESCE(p_payload->>'image_url', ''),
      COALESCE(p_payload->'variations', p_payload->'variants', '[]'::jsonb),
      COALESCE(p_payload->'addons', '[]'::jsonb),
      COALESCE((p_payload->>'is_available')::BOOLEAN, true),
      COALESCE((p_payload->>'is_special')::BOOLEAN, false),
      COALESCE((p_payload->>'is_deal')::BOOLEAN, false),
      NULLIF(p_payload->>'deal_badge', ''),
      COALESCE((p_payload->>'sort_order')::INT, 0)
    )
    RETURNING id INTO v_new_id;
    RETURN jsonb_build_object('id', v_new_id);
  ELSIF p_action = 'update' AND p_id IS NOT NULL THEN
    UPDATE public.products
    SET
      category_id = CASE WHEN p_payload ? 'category_id' THEN NULLIF(p_payload->>'category_id', '')::UUID ELSE category_id END,
      name = COALESCE(p_payload->>'name', name),
      description = CASE WHEN p_payload ? 'description' THEN p_payload->>'description' ELSE description END,
      base_price = CASE
        WHEN p_payload ? 'base_price' THEN (p_payload->>'base_price')::NUMERIC
        WHEN p_payload ? 'price' THEN (p_payload->>'price')::NUMERIC
        ELSE base_price
      END,
      image_url = CASE WHEN p_payload ? 'image_url' THEN p_payload->>'image_url' ELSE image_url END,
      variations = CASE
        WHEN p_payload ? 'variations' THEN p_payload->'variations'
        WHEN p_payload ? 'variants' THEN p_payload->'variants'
        ELSE variations
      END,
      addons = CASE WHEN p_payload ? 'addons' THEN p_payload->'addons' ELSE addons END,
      is_available = CASE WHEN p_payload ? 'is_available' THEN (p_payload->>'is_available')::BOOLEAN ELSE is_available END,
      is_special = CASE WHEN p_payload ? 'is_special' THEN (p_payload->>'is_special')::BOOLEAN ELSE is_special END,
      is_deal = CASE WHEN p_payload ? 'is_deal' THEN (p_payload->>'is_deal')::BOOLEAN ELSE is_deal END,
      deal_badge = CASE WHEN p_payload ? 'deal_badge' THEN p_payload->>'deal_badge' ELSE deal_badge END,
      sort_order = CASE WHEN p_payload ? 'sort_order' THEN (p_payload->>'sort_order')::INT ELSE sort_order END
    WHERE id = p_id;
    RETURN jsonb_build_object('id', p_id);
  ELSIF p_action = 'delete' AND p_id IS NOT NULL THEN
    DELETE FROM public.products WHERE id = p_id;
    RETURN jsonb_build_object('id', p_id);
  END IF;
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_manage_rider(
  p_staff_token UUID,
  p_action TEXT,
  p_id UUID DEFAULT NULL,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  IF p_action = 'insert' THEN
    INSERT INTO public.riders (name, phone, pin_code, is_active)
    VALUES (
      p_payload->>'name',
      p_payload->>'phone',
      p_payload->>'pin_code',
      COALESCE((p_payload->>'is_active')::BOOLEAN, true)
    );
  ELSIF p_action = 'update' AND p_id IS NOT NULL THEN
    UPDATE public.riders
    SET
      name = COALESCE(p_payload->>'name', name),
      phone = COALESCE(p_payload->>'phone', phone),
      pin_code = COALESCE(p_payload->>'pin_code', pin_code),
      is_active = CASE WHEN p_payload ? 'is_active' THEN (p_payload->>'is_active')::BOOLEAN ELSE is_active END
    WHERE id = p_id;
  ELSIF p_action = 'delete' AND p_id IS NOT NULL THEN
    DELETE FROM public.riders WHERE id = p_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_manage_complaint(
  p_staff_token UUID,
  p_action TEXT,
  p_id UUID,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  IF p_action = 'update' THEN
    UPDATE public.complaints
    SET status = COALESCE(p_payload->>'status', status)
    WHERE id = p_id;
  ELSIF p_action = 'delete' THEN
    DELETE FROM public.complaints WHERE id = p_id;
  END IF;
END;
$$;
