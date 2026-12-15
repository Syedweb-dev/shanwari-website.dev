-- Shinwari Hotel: Single Receptionist + Admin Passcode + Full Operational Access Setup
-- Paste and run this in Supabase SQL Editor.

-- 1. Set Single Receptionist Login ID, Password, and Admin Passcode inside site_settings.sections
UPDATE public.site_settings
SET sections = COALESCE(sections, '{}'::jsonb)
  || jsonb_build_object(
       'reception_login_id', 'receptionist@shanwari.com',
       'reception_passcode', 'Shinwari@2026',
       'admin_passcode', 'shinwari786',
       'receptionists', '[]'::jsonb
     )
WHERE id = 1;

-- 2. Ensure complaints table exists
CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  ticket_id text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  order_number text,
  message text NOT NULL,
  status text DEFAULT 'open',
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

-- 3. Grant full operational read/write policies so Receptionist & Admin work even after changing Login ID/Password
DO $$
DECLARE
  tbl text;
  pol text;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'site_settings', 'sla_settings', 'categories', 'products',
      'riders', 'orders', 'order_items',
      'invoices', 'order_logs', 'complaints'
    ])
  LOOP
    pol := 'Allow operational access ' || tbl;
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Staff full ' || tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol, tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', pol, tbl);
  END LOOP;
END $$;

-- 4. Lock down customers table: anon reads nothing, authenticated users read only their own row
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow operational access customers" ON public.customers;
DROP POLICY IF EXISTS "Staff full customers" ON public.customers;
DROP POLICY IF EXISTS "Users can read own customer row" ON public.customers;
CREATE POLICY "Users can read own customer row"
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid());
