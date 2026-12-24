-- ============================================================================
-- SHINWARI HOTEL — FINAL v74: PER-RIDER GMAIL OTP, RECEPTIONIST GMAIL EDIT,
-- UNIFIED FORGOT PASSWORD (STAFF + RIDERS) & BCRYPT SECURITY HARDENING
-- Safe: Does NOT touch orders, menu, categories, settings, or site design.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Ensure Gmail / Login ID columns exist
ALTER TABLE public.staff_secrets
  ADD COLUMN IF NOT EXISTS reception_email TEXT,
  ADD COLUMN IF NOT EXISTS reception_phone TEXT;

ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS login_id TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT;

-- 2. Admin Panel: get Receptionist Login ID + Gmail (never exposes password hashes!)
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
  SELECT reception_login_id, reception_email INTO v_sec FROM public.staff_secrets WHERE id = 1;
  RETURN jsonb_build_object(
    'reception_login_id', COALESCE(v_sec.reception_login_id, ''),
    'reception_email', COALESCE(v_sec.reception_email, ''),
    'reception_passcode', '',
    'admin_passcode', ''
  );
END;
$$;

-- 3. Admin Panel: save Receptionist Login ID, Gmail, and optional new bcrypt Passwords
CREATE OR REPLACE FUNCTION public.staff_save_credentials(
  p_staff_token UUID,
  p_reception_login_id TEXT,
  p_reception_passcode TEXT,
  p_admin_passcode TEXT,
  p_reception_email TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._assert_staff_access(p_staff_token, true);
  UPDATE public.staff_secrets
  SET reception_login_id = COALESCE(NULLIF(TRIM(p_reception_login_id), ''), reception_login_id),
      reception_email = CASE
        WHEN p_reception_email IS NOT NULL THEN LOWER(TRIM(p_reception_email))
        ELSE reception_email
      END,
      reception_passcode = CASE
        WHEN NULLIF(TRIM(COALESCE(p_reception_passcode, '')), '') IS NOT NULL
        THEN extensions.crypt(TRIM(p_reception_passcode), extensions.gen_salt('bf'))
        ELSE reception_passcode
      END,
      admin_passcode = CASE
        WHEN NULLIF(TRIM(COALESCE(p_admin_passcode, '')), '') IS NOT NULL
        THEN extensions.crypt(TRIM(p_admin_passcode), extensions.gen_salt('bf'))
        ELSE admin_passcode
      END,
      updated_at = NOW()
  WHERE id = 1;
END;
$$;

-- 4. Rider Management: supports Name, Phone, Login ID, Gmail (for OTP), and PIN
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
    INSERT INTO public.riders (name, phone, login_id, email, pin_code, is_active)
    VALUES (
      TRIM(COALESCE(p_payload->>'name', '')),
      TRIM(COALESCE(p_payload->>'phone', '')),
      NULLIF(LOWER(TRIM(COALESCE(p_payload->>'login_id', ''))), ''),
      NULLIF(LOWER(TRIM(COALESCE(p_payload->>'email', ''))), ''),
      TRIM(COALESCE(p_payload->>'pin_code', '')),
      COALESCE((p_payload->>'is_active')::BOOLEAN, true)
    );
  ELSIF p_action = 'update' AND p_id IS NOT NULL THEN
    UPDATE public.riders
    SET
      name = COALESCE(NULLIF(TRIM(p_payload->>'name'), ''), name),
      phone = COALESCE(NULLIF(TRIM(p_payload->>'phone'), ''), phone),
      login_id = CASE WHEN p_payload ? 'login_id' THEN NULLIF(LOWER(TRIM(COALESCE(p_payload->>'login_id', ''))), '') ELSE login_id END,
      email = CASE WHEN p_payload ? 'email' THEN NULLIF(LOWER(TRIM(COALESCE(p_payload->>'email', ''))), '') ELSE email END,
      pin_code = COALESCE(NULLIF(TRIM(p_payload->>'pin_code'), ''), pin_code),
      is_active = CASE WHEN p_payload ? 'is_active' THEN (p_payload->>'is_active')::BOOLEAN ELSE is_active END
    WHERE id = p_id;
  ELSIF p_action = 'delete' AND p_id IS NOT NULL THEN
    DELETE FROM public.riders WHERE id = p_id;
  END IF;
END;
$$;

-- 5. Unified Forgot Password lookup (Receptionist OR Rider by Login ID / Phone / Email)
CREATE OR REPLACE FUNCTION public.get_account_recovery_email(p_login_id TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT := LOWER(TRIM(COALESCE(p_login_id, '')));
  v_sec RECORD;
  v_rider RECORD;
  v_email TEXT := '';
BEGIN
  -- 1. Check Receptionist (if blank OR matches reception login_id / email)
  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF FOUND THEN
    IF v_key = ''
       OR v_key = LOWER(TRIM(COALESCE(v_sec.reception_login_id, '')))
       OR (COALESCE(v_sec.reception_email, '') <> '' AND v_key = LOWER(TRIM(v_sec.reception_email))) THEN
      v_email := COALESCE(
        NULLIF(LOWER(TRIM(v_sec.reception_email)), ''),
        CASE WHEN v_sec.reception_login_id LIKE '%@%' THEN LOWER(TRIM(v_sec.reception_login_id)) ELSE '' END
      );
      IF v_email <> '' THEN
        RETURN jsonb_build_object(
          'ok', true,
          'role', 'staff',
          'email', v_email,
          'label', 'Reception Desk'
        );
      END IF;
      RETURN jsonb_build_object('ok', false, 'error', 'Receptionist Gmail set nahi hai.');
    END IF;
  END IF;

  -- 2. Check Rider (by phone, login_id, or email)
  SELECT * INTO v_rider FROM public.riders
  WHERE LOWER(TRIM(COALESCE(phone, ''))) = v_key
     OR LOWER(TRIM(COALESCE(login_id, ''))) = v_key
     OR LOWER(TRIM(COALESCE(email, ''))) = v_key
  LIMIT 1;

  IF FOUND THEN
    v_email := LOWER(TRIM(COALESCE(v_rider.email, '')));
    IF v_email = '' OR POSITION('@' IN v_email) = 0 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Is rider ki Gmail add nahi hui. Admin Panel -> Riders se Gmail add karein.'
      );
    END IF;
    RETURN jsonb_build_object(
      'ok', true,
      'role', 'rider',
      'rider_id', v_rider.id,
      'email', v_email,
      'label', v_rider.name
    );
  END IF;

  RETURN jsonb_build_object('ok', false, 'error', 'Is User ID / Phone / Email ka koi account nahi mila.');
END;
$$;

-- 6. Reset Password / Rider PIN after server-side Gmail OTP verification
CREATE OR REPLACE FUNCTION public.reset_account_password_with_otp(
  p_role TEXT,
  p_rider_id UUID DEFAULT NULL,
  p_new_password TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_new TEXT := TRIM(COALESCE(p_new_password, ''));
BEGIN
  IF p_role = 'rider' AND p_rider_id IS NOT NULL THEN
    IF LENGTH(v_new) < 4 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Rider PIN kam az kam 4 characters ka hona chahiye.');
    END IF;
    UPDATE public.riders
    SET pin_code = v_new,
        active_session_token = NULL
    WHERE id = p_rider_id;
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF LENGTH(v_new) < 6 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Password kam az kam 6 characters ka hona chahiye.');
  END IF;

  UPDATE public.staff_secrets
  SET reception_passcode = extensions.crypt(v_new, extensions.gen_salt('bf')),
      updated_at = NOW()
  WHERE id = 1;

  DELETE FROM public.staff_login_attempts WHERE login_id IS NOT NULL;
  DELETE FROM public.staff_sessions WHERE token IS NOT NULL;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 7. Grant API execution & refresh schema cache
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_get_credentials(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_save_credentials(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_manage_rider(UUID, TEXT, UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_account_recovery_email(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_account_password_with_otp(TEXT, UUID, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
