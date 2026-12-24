-- ============================================================================
-- SHINWARI HOTEL — ONE-SHOT COMPLETE TEST DATA WIPE (v64)
-- Deletes ALL orders (pending, active, completed, cancelled, incomplete),
-- invoices, order_items, order_logs, complaints, AND riders.
-- Keeps: Menu (products), Categories, Site Settings, SLA Settings, Staff Logins.
-- Paste in Supabase Dashboard -> SQL Editor -> Run.
-- ============================================================================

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

-- Clear active browser/local cache note:
-- Customers/testers just refresh once; LiveTrackModal automatically removes
-- deleted orders from localStorage on its next sync.
