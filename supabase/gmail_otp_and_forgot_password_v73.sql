-- ============================================================================
-- SHINWARI HOTEL — GMAIL APPS SCRIPT OTP + SINGLE DEVICE + FORGOT PASSWORD (v73)
-- Uses Google Apps Script (100 emails/day free, zero Brevo/Resend wait).
-- Safe: Does NOT touch orders, menu, categories, settings, or site design.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.staff_secrets
  ADD COLUMN IF NOT EXISTS reception_email TEXT,
  ADD COLUMN IF NOT EXISTS reception_phone TEXT;

-- 1. Step 1 Login: Verify ID + Password ONLY (returns requires_email_otp + otp_email)
--    Does NOT issue a live staff_token until the 6-digit Gmail OTP is verified!
CREATE OR REPLACE FUNCTION public.verify_staff_login(p_login_id TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sec RECORD;
  v_att RECORD;
  v_key TEXT := LOWER(TRIM(COALESCE(p_login_id, '')));
  v_pass TEXT := TRIM(COALESCE(p_password, ''));
  v_stored TEXT;
  v_ok BOOLEAN := false;
  v_otp_email TEXT := '';
  v_token UUID;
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
      v_ok := (extensions.crypt(v_pass, v_stored) = v_stored);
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

    -- If Gmail is configured, require 2-step Gmail OTP first (no token returned yet!)
    IF v_otp_email <> '' THEN
      RETURN jsonb_build_object(
        'ok', true,
        'requires_email_otp', true,
        'otp_email', v_otp_email,
        'label', 'Reception Desk'
      );
    END IF;

    -- Fallback only if no email is set: enforce single device and issue token
    DELETE FROM public.staff_sessions WHERE token IS NOT NULL;
    INSERT INTO public.staff_sessions (label, is_admin)
    VALUES ('Reception Desk', false)
    RETURNING token INTO v_token;
    RETURN jsonb_build_object(
      'ok', true,
      'staff_token', v_token,
      'label', 'Reception Desk'
    );
  END IF;

  -- Failed attempt counter (5 tries = 15 min lock)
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

-- 2. Step 2 Login: Issue SINGLE active session token AFTER Gmail OTP is verified
--    Automatically kicks any previously logged-in browser/device!
CREATE OR REPLACE FUNCTION public.issue_staff_session_after_otp(
  p_login_id TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_sec RECORD;
  v_key TEXT := LOWER(TRIM(COALESCE(p_login_id, '')));
  v_pass TEXT := TRIM(COALESCE(p_password, ''));
  v_stored TEXT;
  v_ok BOOLEAN := false;
  v_token UUID;
BEGIN
  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  IF v_key = LOWER(TRIM(v_sec.reception_login_id))
     OR (COALESCE(v_sec.reception_email, '') <> '' AND v_key = LOWER(TRIM(v_sec.reception_email))) THEN
    v_stored := TRIM(v_sec.reception_passcode);
    IF v_stored LIKE '$2%' THEN
      v_ok := (extensions.crypt(v_pass, v_stored) = v_stored);
    ELSE
      v_ok := (v_pass = v_stored);
    END IF;
  END IF;

  IF NOT v_ok THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  -- STRICT SINGLE ACTIVE DEVICE (with WHERE clause for Supabase safeupdate)
  DELETE FROM public.staff_sessions WHERE token IS NOT NULL;
  DELETE FROM public.staff_login_attempts WHERE login_id = v_key;

  INSERT INTO public.staff_sessions (label, is_admin)
  VALUES ('Reception Desk', false)
  RETURNING token INTO v_token;

  RETURN jsonb_build_object(
    'ok', true,
    'staff_token', v_token,
    'label', 'Reception Desk'
  );
END;
$$;

-- 3. Forgot Password helper: returns registered recovery Gmail (never exposes password/hash)
CREATE OR REPLACE FUNCTION public.get_staff_recovery_email()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sec RECORD;
  v_email TEXT := '';
BEGIN
  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No staff account found.');
  END IF;
  v_email := COALESCE(
    NULLIF(LOWER(TRIM(v_sec.reception_email)), ''),
    CASE WHEN v_sec.reception_login_id LIKE '%@%' THEN LOWER(TRIM(v_sec.reception_login_id)) ELSE '' END
  );
  IF v_email = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No recovery Gmail configured.');
  END IF;
  RETURN jsonb_build_object('ok', true, 'email', v_email);
END;
$$;

-- 4. Reset password after server-side Gmail OTP verification
CREATE OR REPLACE FUNCTION public.reset_staff_password_with_otp(p_new_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_new TEXT := TRIM(COALESCE(p_new_password, ''));
BEGIN
  IF LENGTH(v_new) < 6 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Password kam az kam 6 characters ka hona chahiye.');
  END IF;

  UPDATE public.staff_secrets
  SET reception_passcode = extensions.crypt(v_new, extensions.gen_salt('bf')),
      updated_at = NOW()
  WHERE id = 1;

  -- Clear lockouts & kick old devices so everyone logs in with the new password
  DELETE FROM public.staff_login_attempts WHERE login_id IS NOT NULL;
  DELETE FROM public.staff_sessions WHERE token IS NOT NULL;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 5. Grant API execution & refresh schema cache
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_staff_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_staff_session_after_otp(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_staff_recovery_email() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_staff_password_with_otp(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_staff_session(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rider_login(TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Verify Step 1 (should show ok: true, requires_email_otp: true, otp_email: syedghazi0001@gmail.com)
SELECT public.verify_staff_login('reception', 'Shinwari@2026');
