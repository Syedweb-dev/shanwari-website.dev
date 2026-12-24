-- ============================================================================
-- SHINWARI HOTEL — GOOGLE AUTHENTICATOR (TOTP) + SINGLE ACTIVE DEVICE (v71)
-- Zero Brevo / Zero Resend / Zero Email needed. 100% Free & Offline 2FA.
-- Safe: Does NOT touch orders, menu, categories, settings, or site design.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Add TOTP columns to staff_secrets
ALTER TABLE public.staff_secrets
  ADD COLUMN IF NOT EXISTS reception_totp_secret TEXT,
  ADD COLUMN IF NOT EXISTS reception_totp_enabled BOOLEAN NOT NULL DEFAULT false;

-- 2. Base32 Decoder (RFC 4648, used for Google Authenticator secrets)
CREATE OR REPLACE FUNCTION public._base32_decode(p_input TEXT)
RETURNS BYTEA
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT := UPPER(REGEXP_REPLACE(COALESCE(p_input, ''), '[^A-Z2-7]', '', 'g'));
  v_alphabet CONSTANT TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  v_len INT := LENGTH(v_clean);
  v_buffer INT := 0;
  v_bits INT := 0;
  v_val INT;
  v_out BYTEA := ''::bytea;
  v_i INT;
BEGIN
  FOR v_i IN 1..v_len LOOP
    v_val := STRPOS(v_alphabet, SUBSTR(v_clean, v_i, 1)) - 1;
    IF v_val < 0 THEN
      CONTINUE;
    END IF;
    v_buffer := (v_buffer << 5) | v_val;
    v_bits := v_bits + 5;
    IF v_bits >= 8 THEN
      v_bits := v_bits - 8;
      v_out := v_out || SET_BYTE('\x00'::bytea, 0, (v_buffer >> v_bits) & 255);
      v_buffer := v_buffer & ((1 << v_bits) - 1);
    END IF;
  END LOOP;
  RETURN v_out;
END;
$$;

-- 3. Generate random 20-byte (32-char Base32) Google Authenticator Secret
CREATE OR REPLACE FUNCTION public._generate_totp_secret()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_bytes BYTEA := extensions.gen_random_bytes(20);
  v_alphabet CONSTANT TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  v_buffer INT := 0;
  v_bits INT := 0;
  v_out TEXT := '';
  v_i INT;
BEGIN
  FOR v_i IN 0..19 LOOP
    v_buffer := (v_buffer << 8) | GET_BYTE(v_bytes, v_i);
    v_bits := v_bits + 8;
    WHILE v_bits >= 5 LOOP
      v_bits := v_bits - 5;
      v_out := v_out || SUBSTR(v_alphabet, ((v_buffer >> v_bits) & 31) + 1, 1);
    END LOOP;
  END LOOP;
  RETURN v_out;
END;
$$;

-- 4. Compute RFC 6238 6-digit TOTP code for a given 30-second time step
CREATE OR REPLACE FUNCTION public._totp_code(p_secret_b32 TEXT, p_step BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions
AS $$
DECLARE
  v_key BYTEA := public._base32_decode(p_secret_b32);
  v_msg BYTEA := INT8SEND(p_step);
  v_hash BYTEA;
  v_offset INT;
  v_bin BIGINT;
BEGIN
  v_hash := extensions.hmac(v_msg, v_key, 'sha1');
  v_offset := GET_BYTE(v_hash, 19) & 15;
  v_bin := ((GET_BYTE(v_hash, v_offset) & 127)::BIGINT << 24)
         | (GET_BYTE(v_hash, v_offset + 1)::BIGINT << 16)
         | (GET_BYTE(v_hash, v_offset + 2)::BIGINT << 8)
         | (GET_BYTE(v_hash, v_offset + 3)::BIGINT);
  RETURN LPAD((v_bin % 1000000)::TEXT, 6, '0');
END;
$$;

-- 5. Verify 6-digit TOTP code (+/- 1 step = +/- 30s clock tolerance)
CREATE OR REPLACE FUNCTION public._verify_totp(p_secret_b32 TEXT, p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = public, extensions
AS $$
DECLARE
  v_clean TEXT := REGEXP_REPLACE(COALESCE(p_code, ''), '\D', '', 'g');
  v_step BIGINT := FLOOR(EXTRACT(EPOCH FROM NOW()) / 30)::BIGINT;
BEGIN
  IF LENGTH(v_clean) <> 6 OR COALESCE(TRIM(p_secret_b32), '') = '' THEN
    RETURN false;
  END IF;
  RETURN v_clean = public._totp_code(p_secret_b32, v_step)
      OR v_clean = public._totp_code(p_secret_b32, v_step - 1)
      OR v_clean = public._totp_code(p_secret_b32, v_step + 1);
END;
$$;

-- 6. Step 1 Login: Verify ID + Password ONLY (NO live session token returned yet!)
--    Returns either requires_totp_setup (first-time QR) OR requires_totp (6-digit code)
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
  v_secret TEXT;
  v_uri TEXT;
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
    -- First-time Google Authenticator setup
    IF NOT COALESCE(v_sec.reception_totp_enabled, false) THEN
      v_secret := NULLIF(TRIM(COALESCE(v_sec.reception_totp_secret, '')), '');
      IF v_secret IS NULL THEN
        v_secret := public._generate_totp_secret();
        UPDATE public.staff_secrets
        SET reception_totp_secret = v_secret, updated_at = NOW()
        WHERE id = 1;
      END IF;
      v_uri := 'otpauth://totp/Shinwari%20Hotel:' || v_sec.reception_login_id
               || '?secret=' || v_secret
               || '&issuer=Shinwari%20Hotel&algorithm=SHA1&digits=6&period=30';
      RETURN jsonb_build_object(
        'ok', true,
        'requires_totp_setup', true,
        'totp_secret', v_secret,
        'otpauth_uri', v_uri,
        'label', 'Reception Desk'
      );
    END IF;

    -- Already paired: ask for 6-digit code (NEVER return secret!)
    RETURN jsonb_build_object(
      'ok', true,
      'requires_totp', true,
      'label', 'Reception Desk'
    );
  END IF;

  -- Failed password -> count attempt (5 tries = 15 min lock)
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

-- 7. Step 2 Login: Verify Google Authenticator 6-digit code + SINGLE ACTIVE DEVICE
--    Kills ALL previous sessions atomically so old laptop/browser auto-logs out!
CREATE OR REPLACE FUNCTION public.confirm_staff_totp_login(
  p_login_id TEXT,
  p_password TEXT,
  p_code TEXT
)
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
BEGIN
  SELECT * INTO v_att FROM public.staff_login_attempts WHERE login_id = v_key;
  IF FOUND AND v_att.locked_until IS NOT NULL AND v_att.locked_until > NOW() THEN
    RETURN jsonb_build_object('ok', false, 'locked', true);
  END IF;

  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Staff account not found.');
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
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid credentials.');
  END IF;

  IF NOT public._verify_totp(v_sec.reception_totp_secret, p_code) THEN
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
    RETURN jsonb_build_object('ok', false, 'error', 'Ghalat 6-digit Google Authenticator code.');
  END IF;

  -- Mark Authenticator as paired permanently (until Admin resets it via SQL)
  UPDATE public.staff_secrets
  SET reception_totp_enabled = true, updated_at = NOW()
  WHERE id = 1;

  -- Reset failed attempts
  DELETE FROM public.staff_login_attempts WHERE login_id = v_key;

  -- STRICT SINGLE ACTIVE DEVICE: Kick ALL previously logged-in browsers/devices!
  DELETE FROM public.staff_sessions WHERE token IS NOT NULL;

  -- Issue 1 fresh session token for THIS device only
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

-- 8. Fast single-device session heartbeat check
CREATE OR REPLACE FUNCTION public.check_staff_session(p_staff_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_staff_token IS NULL THEN
    RETURN jsonb_build_object('valid', false);
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.staff_sessions
    WHERE token = p_staff_token AND expires_at > NOW()
  ) THEN
    RETURN jsonb_build_object('valid', true);
  END IF;
  RETURN jsonb_build_object('valid', false);
END;
$$;

-- 9. Clear old sessions so fresh Google Authenticator pairing starts cleanly
DELETE FROM public.staff_sessions WHERE token IS NOT NULL;
DELETE FROM public.staff_login_attempts WHERE login_id IS NOT NULL;

-- 10. Grant API execution & refresh schema cache
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_staff_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_staff_totp_login(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_staff_session(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rider_login(TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Verify step 1 works (should show requires_totp_setup: true on first run)
SELECT public.verify_staff_login('reception', 'Shinwari@2026');
