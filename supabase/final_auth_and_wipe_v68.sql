-- ============================================================================
-- SHINWARI HOTEL — FINAL 2-STEP GMAIL OTP AUTH & FULL WIPE (v68)
-- Safe, 100% Idempotent. Paste in Supabase Dashboard -> SQL Editor -> Run.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. ONE-SHOT COMPLETE TEST DATA WIPE (Fresh handover starting at #1001)
TRUNCATE TABLE
  public.order_logs,
  public.order_items,
  public.invoices,
  public.orders,
  public.complaints
RESTART IDENTITY CASCADE;

DELETE FROM public.riders;

ALTER SEQUENCE public.order_seq RESTART WITH 1001;
ALTER SEQUENCE public.invoice_seq RESTART WITH 1;

-- Clear old staff login sessions so everyone verifies once with the new OTP flow
DELETE FROM public.staff_sessions;

-- 2. Separate ID, Password, Phone, and Real Gmail columns for Staff & Riders
ALTER TABLE public.staff_secrets
  ADD COLUMN IF NOT EXISTS reception_email TEXT,
  ADD COLUMN IF NOT EXISTS reception_phone TEXT;

ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS login_id TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT;

-- 3. Update verify_staff_login to return otp_email (for 2-step Gmail OTP)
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
  v_otp_email TEXT := '';
BEGIN
  DELETE FROM public.staff_sessions WHERE expires_at < NOW();

  SELECT * INTO v_att FROM public.staff_login_attempts WHERE login_id = v_key;
  IF FOUND AND v_att.locked_until IS NOT NULL AND v_att.locked_until > NOW() THEN
    RETURN jsonb_build_object('ok', false, 'locked', true);
  END IF;

  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  IF v_key = LOWER(TRIM(v_sec.reception_login_id))
     OR (COALESCE(v_sec.reception_email, '') <> '' AND v_key = LOWER(TRIM(v_sec.reception_email))) THEN
    v_stored := TRIM(v_sec.reception_passcode);
    IF v_stored LIKE '$2%' THEN
      v_ok := (crypt(v_pass, v_stored) = v_stored);
    ELSE
      v_ok := (v_pass = v_stored);
    END IF;
  END IF;

  IF v_ok THEN
    DELETE FROM public.staff_login_attempts WHERE login_id = v_key;
    v_otp_email := COALESCE(
      NULLIF(LOWER(TRIM(v_sec.reception_email)), ''),
      CASE WHEN v_sec.reception_login_id LIKE '%@%' THEN LOWER(TRIM(v_sec.reception_login_id)) ELSE '' END
    );
    INSERT INTO public.staff_sessions (label, is_admin)
    VALUES ('Reception Desk', false)
    RETURNING token INTO v_token;
    RETURN jsonb_build_object(
      'ok', true,
      'staff_token', v_token,
      'label', 'Reception Desk',
      'otp_email', v_otp_email
    );
  END IF;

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

-- 4. Update rider_login so riders can log in via assigned ID, Phone, or Email
--    and returns their stored Gmail (otp_email) for 2-step OTP verification
CREATE OR REPLACE FUNCTION public.rider_login(p_phone TEXT, p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rider RECORD;
  v_token UUID := gen_random_uuid();
  v_key TEXT := LOWER(TRIM(COALESCE(p_phone, '')));
  v_pin TEXT := TRIM(COALESCE(p_pin, ''));
BEGIN
  SELECT * INTO v_rider
  FROM public.riders
  WHERE is_active = true
    AND pin_code = v_pin
    AND (
      LOWER(TRIM(phone)) = v_key
      OR LOWER(TRIM(COALESCE(login_id, ''))) = v_key
      OR LOWER(TRIM(COALESCE(email, ''))) = v_key
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE public.riders
  SET active_session_token = v_token
  WHERE id = v_rider.id;

  RETURN jsonb_build_object(
    'id', v_rider.id,
    'name', v_rider.name,
    'phone', v_rider.phone,
    'login_id', v_rider.login_id,
    'otp_email', COALESCE(LOWER(TRIM(v_rider.email)), ''),
    'session_token', v_token
  );
END;
$$;

-- 5. SET YOUR REAL RECEPTIONIST CREDENTIALS (Uncomment & replace before running)
--    Passwords are automatically hashed using bcrypt (pgcrypto)!
--
-- UPDATE public.staff_secrets
-- SET
--   reception_login_id = 'reception_id_here',
--   reception_passcode = crypt('YourStrongPasswordHere!', gen_salt('bf')),
--   reception_email    = 'your.real.gmail@gmail.com',
--   reception_phone    = '03001234567',
--   updated_at         = NOW()
-- WHERE id = 1;
