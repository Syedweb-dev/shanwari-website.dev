-- ============================================================================
-- SHINWARI HOTEL — SECURITY & LOGIC FIX PATCH (v59)
-- Safe, 100% Idempotent, Zero-Downtime (keeps existing staff logins working!)
-- Paste in Supabase Dashboard -> SQL Editor -> Run.
-- ============================================================================

-- 1. Enable pgcrypto for password hashing (built-in Supabase extension)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Brute-force protection table for staff login (zero public access)
CREATE TABLE IF NOT EXISTS public.staff_login_attempts (
  login_id TEXT PRIMARY KEY,
  failed_count INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.staff_login_attempts ENABLE ROW LEVEL SECURITY;

-- 3. Strict Supabase Auth staff verification helper
--    Prevents random public signups from getting staff access even if signup is enabled.
CREATE OR REPLACE FUNCTION public._is_verified_supabase_staff()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_role TEXT;
BEGIN
  IF auth.role() <> 'authenticated' THEN
    RETURN false;
  END IF;

  v_role := COALESCE(auth.jwt()->'app_metadata'->>'role', '');
  IF v_role IN ('staff', 'admin', 'receptionist') THEN
    RETURN true;
  END IF;

  v_email := LOWER(TRIM(COALESCE(auth.jwt()->>'email', '')));
  IF v_email <> '' AND EXISTS (
    SELECT 1 FROM public.staff_secrets
    WHERE id = 1 AND LOWER(TRIM(reception_login_id)) = v_email
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- 4. Tighten RLS policies on staff-managed tables (replaces overly-broad USING (true))
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'site_settings', 'sla_settings', 'categories', 'products',
    'riders', 'orders', 'order_items', 'invoices', 'order_logs', 'complaints'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Auth staff full %s" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Auth staff full %s" ON public.%I FOR ALL TO authenticated USING (public._is_verified_supabase_staff()) WITH CHECK (public._is_verified_supabase_staff())',
      tbl, tbl
    );
  END LOOP;
END $$;

-- 5. Update _assert_staff_access to use _is_verified_supabase_staff()
CREATE OR REPLACE FUNCTION public._assert_staff_access(p_staff_token UUID, p_require_admin BOOLEAN DEFAULT false)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess RECORD;
BEGIN
  IF public._is_verified_supabase_staff() AND NOT p_require_admin THEN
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

-- 6. Hardened verify_staff_login (supports bcrypt hashed OR legacy plaintext + 5-try lockout)
CREATE OR REPLACE FUNCTION public.verify_staff_login(p_login_id TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sec RECORD;
  v_att RECORD;
  v_token UUID;
  v_key TEXT := LOWER(TRIM(COALESCE(p_login_id, '')));
  v_pass TEXT := TRIM(COALESCE(p_password, ''));
  v_stored TEXT;
  v_ok BOOLEAN := false;
BEGIN
  DELETE FROM public.staff_sessions WHERE expires_at < NOW();

  -- Check brute-force lockout
  SELECT * INTO v_att FROM public.staff_login_attempts WHERE login_id = v_key;
  IF FOUND AND v_att.locked_until IS NOT NULL AND v_att.locked_until > NOW() THEN
    RETURN jsonb_build_object('ok', false, 'locked', true);
  END IF;

  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  IF v_key = LOWER(TRIM(v_sec.reception_login_id)) THEN
    v_stored := TRIM(v_sec.reception_passcode);
    IF v_stored LIKE '$2%' THEN
      v_ok := (crypt(v_pass, v_stored) = v_stored);
    ELSE
      v_ok := (v_pass = v_stored);
    END IF;
  END IF;

  IF v_ok THEN
    DELETE FROM public.staff_login_attempts WHERE login_id = v_key;
    INSERT INTO public.staff_sessions (label, is_admin)
    VALUES ('Reception Desk', false)
    RETURNING token INTO v_token;
    RETURN jsonb_build_object('ok', true, 'staff_token', v_token, 'label', 'Reception Desk');
  END IF;

  -- Record failed attempt (5 fails -> 15 min lock)
  INSERT INTO public.staff_login_attempts (login_id, failed_count, locked_until, updated_at)
  VALUES (v_key, 1, NULL, NOW())
  ON CONFLICT (login_id) DO UPDATE
  SET failed_count = CASE
        WHEN staff_login_attempts.locked_until IS NOT NULL AND staff_login_attempts.locked_until <= NOW() THEN 1
        ELSE staff_login_attempts.failed_count + 1
      END,
      locked_until = CASE
        WHEN (CASE
                WHEN staff_login_attempts.locked_until IS NOT NULL AND staff_login_attempts.locked_until <= NOW() THEN 1
                ELSE staff_login_attempts.failed_count + 1
              END) >= 5 THEN NOW() + INTERVAL '15 minutes'
        ELSE NULL
      END,
      updated_at = NOW();

  RETURN jsonb_build_object('ok', false);
END;
$$;

-- 7. Hardened verify_admin_passcode (supports bcrypt hashed OR legacy plaintext)
CREATE OR REPLACE FUNCTION public.verify_admin_passcode(p_staff_token UUID, p_passcode TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sec RECORD;
  v_stored TEXT;
  v_pass TEXT := TRIM(COALESCE(p_passcode, ''));
  v_ok BOOLEAN := false;
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  v_stored := TRIM(v_sec.admin_passcode);
  IF v_stored LIKE '$2%' THEN
    v_ok := (crypt(v_pass, v_stored) = v_stored);
  ELSE
    v_ok := (v_pass = v_stored);
  END IF;

  IF NOT v_ok THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  IF p_staff_token IS NOT NULL THEN
    UPDATE public.staff_sessions SET is_admin = true WHERE token = p_staff_token;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 8. Optional helper to hash passwords immediately in DB without breaking login
--    Uncomment & replace values to rotate defaults safely:
--    UPDATE public.staff_secrets
--    SET reception_passcode = crypt('YourNewReceptionPass!', gen_salt('bf')),
--        admin_passcode = crypt('YourNewAdminPin!', gen_salt('bf')),
--        updated_at = NOW()
--    WHERE id = 1;

-- 9. Fix create_order: only set deadline_at when order is actually SLA-eligible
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
SET search_path = public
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
  v_deadline TIMESTAMPTZ := NULL;
  v_inv_no TEXT;
  v_snapshot JSONB := '[]'::jsonb;
  v_var_obj JSONB;
  v_prod_addon JSONB;
BEGIN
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

  v_otp := (10000 + floor(random() * 90000)::int)::text;

  IF p_order_type = 'delivery' AND p_delivery_lat IS NOT NULL AND p_delivery_lng IS NOT NULL THEN
    v_dist_km := public.calc_distance_km(v_sla.restaurant_lat, v_sla.restaurant_lng, p_delivery_lat, p_delivery_lng);
  END IF;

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

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    IF NOT FOUND OR NOT v_product.is_available THEN
      RAISE EXCEPTION 'One of the selected items is no longer available.';
    END IF;

    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::int, 1));
    v_unit_price := v_product.base_price;

    IF COALESCE(v_item->>'variation_label', '') <> '' THEN
      FOR v_var_obj IN SELECT * FROM jsonb_array_elements(v_product.variations)
      LOOP
        IF v_var_obj->>'label' = v_item->>'variation_label' THEN
          v_unit_price := (v_var_obj->>'price')::numeric;
        END IF;
      END LOOP;
    END IF;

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

  IF p_order_type = 'delivery'
     AND v_sla.guarantee_enabled
     AND v_grand_total <= v_sla.max_order_cap
     AND (v_dist_km IS NULL OR v_dist_km <= v_sla.max_radius_km) THEN
    v_sla_eligible := true;
    v_deadline := NOW() + make_interval(mins => v_sla.promised_minutes);
  END IF;

  UPDATE public.orders
  SET sla_eligible = v_sla_eligible,
      deadline_at = v_deadline
  WHERE id = v_order_id;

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

-- 10. Fix verify_delivery_otp: respect live sla_settings.guarantee_enabled
DROP FUNCTION IF EXISTS public.verify_delivery_otp(UUID, UUID, TEXT, TEXT);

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
SET search_path = public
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

  IF v_order.arrived_at IS NOT NULL AND (NOW() - v_order.arrived_at) > interval '15 minutes' THEN
    v_early_flag := true;
  END IF;

  SELECT * INTO v_sla FROM public.sla_settings WHERE id = 1;
  v_check_time := COALESCE(v_order.arrived_at, NOW());

  IF COALESCE(v_sla.guarantee_enabled, false)
     AND v_order.sla_eligible
     AND v_order.deadline_at IS NOT NULL
     AND v_check_time > v_order.deadline_at THEN
    v_is_late := true;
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
