-- ============================================================================
-- SHINWARI HOTEL — RIDER & RECEPTIONIST REAL GMAIL OTP SUPPORT (v67)
-- Safe, 100% Idempotent. Paste in Supabase Dashboard -> SQL Editor -> Run.
-- ============================================================================

-- 1. Add optional real Gmail column to riders table (existing riders stay safe)
ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS email TEXT;

-- 2. Private table to track verified device sessions per email (zero public access)
CREATE TABLE IF NOT EXISTS public.verified_login_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('receptionist', 'admin', 'rider')),
  device_label TEXT NOT NULL DEFAULT 'Trusted Device',
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

ALTER TABLE public.verified_login_devices ENABLE ROW LEVEL SECURITY;

-- 3. Helper: Set real Gmail for Receptionist login in staff_secrets
--    Uncomment and replace email when ready:
--    UPDATE public.staff_secrets
--    SET reception_login_id = 'yourrealgmail@gmail.com', updated_at = NOW()
--    WHERE id = 1;
