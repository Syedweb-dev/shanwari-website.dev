-- ============================================================================
-- SHINWARI HOTEL — CLEAN ZERO-BASE RECEPTIONIST LOGIN RESET (v70)
-- Safe: Does NOT touch orders, menu, categories, settings, or site design.
-- Only clears old staff login sessions/attempts and creates 1 clean login.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Ensure Gmail/Phone columns exist
ALTER TABLE public.staff_secrets
  ADD COLUMN IF NOT EXISTS reception_email TEXT,
  ADD COLUMN IF NOT EXISTS reception_phone TEXT;

-- 2. Wipe old staff logins, sessions & lockout attempts (fresh start)
DELETE FROM public.staff_sessions;
DELETE FROM public.staff_login_attempts;
DELETE FROM public.staff_secrets;

-- 3. Insert ONE clean Receptionist + Admin login
INSERT INTO public.staff_secrets (
  id,
  reception_login_id,
  reception_passcode,
  admin_passcode,
  reception_email,
  updated_at
)
VALUES (
  1,
  'reception',
  extensions.crypt('Shinwari@2026', extensions.gen_salt('bf')),
  extensions.crypt('shinwari786', extensions.gen_salt('bf')),
  'syedghazi0001@gmail.com',
  NOW()
);

-- 4. Clean verify_staff_login function (with extensions schema + staff_token + otp_email)
CREATE OR REPLACE FUNCTION public.verify_staff_login(p_login_id TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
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

-- 5. Grant public API execution permissions & reload schema cache
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_staff_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rider_login(TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- 6. Instant verification check (should return ok: true, staff_token, otp_email)
SELECT public.verify_staff_login('reception', 'Shinwari@2026');
