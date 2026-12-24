-- ============================================================================
-- SHINWARI HOTEL — HANDOVER SECURITY, RECEPTIONIST PERMISSIONS & RESET (v63)
-- Safe, 100% Idempotent. Paste in Supabase SQL Editor -> Run.
-- ============================================================================

-- [OPTIONAL] ONE-SHOT WIPE ALL TEST ORDERS & RESET SEQUENCES TO 1001 / 1
-- Uncomment the block below ONLY when you want to wipe test data before handover.
-- (Menu, categories, settings, SLA rules, and staff logins stay completely safe!)
--
-- TRUNCATE TABLE
--   public.order_logs,
--   public.order_items,
--   public.invoices,
--   public.orders
-- RESTART IDENTITY CASCADE;
-- ALTER SEQUENCE public.order_seq RESTART WITH 1001;
-- ALTER SEQUENCE public.invoice_seq RESTART WITH 1;
--
-- To ALSO wipe test riders (optional), uncomment this line too:
-- DELETE FROM public.riders;

-- 1. Allow Receptionist to update 35m SLA & Fees WITHOUT requiring Admin unlock
CREATE OR REPLACE FUNCTION public.staff_save_sla_settings(p_staff_token UUID, p_payload JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  UPDATE public.sla_settings
  SET
    guarantee_enabled = COALESCE((p_payload->>'guarantee_enabled')::BOOLEAN, guarantee_enabled),
    off_banner_message = COALESCE(p_payload->>'off_banner_message', off_banner_message),
    promised_minutes = COALESCE((p_payload->>'promised_minutes')::INT, promised_minutes),
    max_radius_km = COALESCE((p_payload->>'max_radius_km')::NUMERIC, max_radius_km),
    max_order_cap = COALESCE((p_payload->>'max_order_cap')::NUMERIC, max_order_cap),
    reward_type = COALESCE(p_payload->>'reward_type', reward_type),
    restaurant_lat = COALESCE((p_payload->>'restaurant_lat')::DOUBLE PRECISION, restaurant_lat),
    restaurant_lng = COALESCE((p_payload->>'restaurant_lng')::DOUBLE PRECISION, restaurant_lng),
    updated_at = NOW()
  WHERE id = 1;
END;
$$;

-- 2. Dedicated safe RPC: allow Receptionist to toggle Kitchen Open/Closed status
--    without giving Receptionist Admin rights to overwrite CMS/Hero/Footer/Staff.
CREATE OR REPLACE FUNCTION public.staff_set_store_status(
  p_staff_token UUID,
  p_is_open BOOLEAN,
  p_reason TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, false);
  UPDATE public.site_settings
  SET
    is_store_open = p_is_open,
    sections = jsonb_set(
      COALESCE(sections, '{}'::jsonb),
      '{store_closed_reason}',
      to_jsonb(COALESCE(TRIM(p_reason), '')),
      true
    ),
    updated_at = NOW()
  WHERE id = 1;
END;
$$;

-- 3. Extend trusted desk session lifetime to 30 days (for Desktop App single-device login)
ALTER TABLE public.staff_sessions
  ALTER COLUMN expires_at SET DEFAULT (NOW() + INTERVAL '30 days');
