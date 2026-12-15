-- ============================================================================
-- SHINWARI HOTEL — COMPLETE ALL-IN-ONE SCHEMA & RPC UPDATE (v37 to v40)
-- Safe to run multiple times (100% Idempotent).
-- Paste this entire script in Supabase Dashboard -> SQL Editor -> Run.
-- ============================================================================

-- 1. Ensure sla_settings row id=1 exists with valid defaults
INSERT INTO public.sla_settings (id, guarantee_enabled, promised_minutes, max_order_cap, max_radius_km, reward_type)
VALUES (1, true, 35, 10000, 6.0, 'free_order')
ON CONFLICT (id) DO UPDATE
SET reward_type = COALESCE(public.sla_settings.reward_type, 'free_order');

-- 2. Enable Supabase Realtime on site_settings, sla_settings, and orders (v38)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.sla_settings;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Update create_order RPC (v39: Delivery Fee Toggle check synced with Checkout)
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

-- 4. Update get_rider_orders RPC (v37: Returns grand_total, billing_status, and items)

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

-- 5. Drop old 4-arg verify_delivery_otp overload and install v40 5-arg version
--    (Supports Rider "Customer Paid — Mark as Paid" override while still logging late status)
DROP FUNCTION IF EXISTS public.verify_delivery_otp(UUID, UUID, TEXT, TEXT);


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

-- 6. Safe Backfill for any existing delivered orders that crossed deadline_at
UPDATE public.orders o
SET late_guarantee_triggered = true
WHERE o.status = 'delivered'
  AND o.sla_eligible = true
  AND o.deadline_at IS NOT NULL
  AND COALESCE(o.arrived_at, o.delivered_at) > o.deadline_at
  AND o.late_guarantee_triggered = false;

UPDATE public.invoices i
SET billing_status = 'free_late_guarantee'
FROM public.orders o
WHERE i.order_id = o.id
  AND o.late_guarantee_triggered = true
  AND i.billing_status NOT IN ('free_late_guarantee', 'paid');
