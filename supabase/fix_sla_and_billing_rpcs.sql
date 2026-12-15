-- ============================================================================
-- SLA Late Guarantee, Rider "Late But Paid" Override & Billing Audit Patch (v40)
-- Run this once in Supabase SQL Editor -> Run
-- ============================================================================

-- 1. Ensure sla_settings row id=1 exists with free_order default
INSERT INTO public.sla_settings (id, guarantee_enabled, promised_minutes, max_order_cap, max_radius_km, reward_type)
VALUES (1, true, 35, 10000, 6.0, 'free_order')
ON CONFLICT (id) DO UPDATE
SET reward_type = COALESCE(public.sla_settings.reward_type, 'free_order');

-- 2. Drop old 4-arg verify_delivery_otp overload if present so 5-arg default version is unambiguous
DROP FUNCTION IF EXISTS public.verify_delivery_otp(UUID, UUID, TEXT, TEXT);

-- 3. Create updated verify_delivery_otp with p_mark_paid_despite_late override
--    Note: Even when customer pays despite being late, late_guarantee_triggered stays TRUE
--    so the rider's late delivery count is always accurately tracked.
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

-- 4. Backfill any existing delivered orders that crossed deadline_at without late_guarantee_triggered
UPDATE public.orders o
SET late_guarantee_triggered = true
WHERE o.status = 'delivered'
  AND o.sla_eligible = true
  AND o.deadline_at IS NOT NULL
  AND COALESCE(o.arrived_at, o.delivered_at) > o.deadline_at
  AND o.late_guarantee_triggered = false;

-- Only mark billing_status = 'free_late_guarantee' if it wasn't already explicitly paid
UPDATE public.invoices i
SET billing_status = 'free_late_guarantee'
FROM public.orders o
WHERE i.order_id = o.id
  AND o.late_guarantee_triggered = true
  AND i.billing_status NOT IN ('free_late_guarantee', 'paid');
