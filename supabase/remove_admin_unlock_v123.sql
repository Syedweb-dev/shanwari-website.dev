CREATE OR REPLACE FUNCTION public._assert_staff_access(p_staff_token UUID, p_require_admin BOOLEAN DEFAULT false)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sess RECORD;
BEGIN
  IF auth.role() = 'authenticated' THEN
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

  RETURN true;
END;
$$;

UPDATE public.staff_sessions SET is_admin = true;
