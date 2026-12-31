REVOKE EXECUTE ON FUNCTION public.reset_account_password_with_otp(TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_account_password_with_otp(TEXT, UUID, TEXT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.issue_staff_session_after_otp(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_staff_session_after_otp(TEXT, TEXT) TO service_role;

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
  v_rows INT := 0;
BEGIN
  IF p_role = 'rider' THEN
    IF p_rider_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Invalid account request.');
    END IF;
    IF LENGTH(v_new) < 6 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Rider PIN kam az kam 6 characters ka hona chahiye.');
    END IF;
    UPDATE public.riders
    SET pin_code = v_new,
        active_session_token = NULL
    WHERE id = p_rider_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Account not found.');
    END IF;
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF p_role = 'staff' THEN
    IF LENGTH(v_new) < 10 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Staff password kam az kam 10 characters ka hona chahiye.');
    END IF;
    UPDATE public.staff_secrets
    SET reception_passcode = extensions.crypt(v_new, extensions.gen_salt('bf')),
        updated_at = NOW()
    WHERE id = 1;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Account not found.');
    END IF;
    DELETE FROM public.staff_login_attempts WHERE login_id IS NOT NULL;
    DELETE FROM public.staff_sessions WHERE token IS NOT NULL;
    RETURN jsonb_build_object('ok', true);
  END IF;

  RETURN jsonb_build_object('ok', false, 'error', 'Invalid role.');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reset_account_password_with_otp(TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_account_password_with_otp(TEXT, UUID, TEXT) TO service_role;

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
  v_local TEXT := '';
  v_domain TEXT := '';
  v_masked TEXT := '';
BEGIN
  IF v_key = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'User ID darj karein.');
  END IF;

  SELECT * INTO v_sec FROM public.staff_secrets WHERE id = 1;
  IF FOUND THEN
    IF v_key = LOWER(TRIM(COALESCE(v_sec.reception_login_id, '')))
       OR (COALESCE(v_sec.reception_email, '') <> '' AND v_key = LOWER(TRIM(v_sec.reception_email))) THEN
      v_email := COALESCE(
        NULLIF(LOWER(TRIM(v_sec.reception_email)), ''),
        CASE WHEN v_sec.reception_login_id LIKE '%@%' THEN LOWER(TRIM(v_sec.reception_login_id)) ELSE '' END
      );
      IF v_email <> '' AND POSITION('@' IN v_email) > 1 THEN
        v_local := split_part(v_email, '@', 1);
        v_domain := split_part(v_email, '@', 2);
        v_masked := LEFT(v_local, 2) || '***@' || v_domain;
        RETURN jsonb_build_object(
          'ok', true,
          'role', 'staff',
          'email', v_masked,
          'label', 'Reception Desk'
        );
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_rider FROM public.riders
  WHERE LOWER(TRIM(COALESCE(phone, ''))) = v_key
     OR LOWER(TRIM(COALESCE(login_id, ''))) = v_key
     OR LOWER(TRIM(COALESCE(email, ''))) = v_key
  LIMIT 1;

  IF FOUND THEN
    v_email := LOWER(TRIM(COALESCE(v_rider.email, '')));
    IF v_email <> '' AND POSITION('@' IN v_email) > 1 THEN
      v_local := split_part(v_email, '@', 1);
      v_domain := split_part(v_email, '@', 2);
      v_masked := LEFT(v_local, 2) || '***@' || v_domain;
      RETURN jsonb_build_object(
        'ok', true,
        'role', 'rider',
        'rider_id', v_rider.id,
        'email', v_masked,
        'label', v_rider.name
      );
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', false, 'error', 'Agar account maujood hai aur recovery Gmail set hai, to code bheja jayega.');
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_account_recovery_email(TEXT) TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.order_rate_limits (
  id BIGSERIAL PRIMARY KEY,
  phone_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.order_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_order_rate_limits_phone_ts
  ON public.order_rate_limits (phone_key, created_at DESC);

CREATE OR REPLACE FUNCTION public.guard_order_spam_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT := regexp_replace(COALESCE(NEW.customer_phone, ''), '[^0-9]', '', 'g');
  v_recent INT := 0;
BEGIN
  IF NEW.order_type IN ('delivery', 'takeaway') THEN
    IF LENGTH(v_phone) < 10 THEN
      RAISE EXCEPTION 'Please enter a valid phone number.';
    END IF;

    DELETE FROM public.order_rate_limits
    WHERE created_at < NOW() - INTERVAL '1 hour';

    SELECT COUNT(*) INTO v_recent
    FROM public.order_rate_limits
    WHERE phone_key = v_phone
      AND created_at > NOW() - INTERVAL '10 minutes';

    IF v_recent >= 6 THEN
      RAISE EXCEPTION 'Too many orders placed recently. Please wait a few minutes.';
    END IF;

    INSERT INTO public.order_rate_limits (phone_key) VALUES (v_phone);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_spam ON public.orders;
CREATE TRIGGER trg_guard_order_spam
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_order_spam_trigger();

CREATE OR REPLACE FUNCTION public.guard_order_items_qty_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.quantity IS NULL OR NEW.quantity < 1 OR NEW.quantity > 25 THEN
    RAISE EXCEPTION 'Item quantity must be between 1 and 25.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_items_qty ON public.order_items;
CREATE TRIGGER trg_guard_order_items_qty
  BEFORE INSERT ON public.order_items
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_order_items_qty_trigger();

NOTIFY pgrst, 'reload schema';
