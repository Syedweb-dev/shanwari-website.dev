TRUNCATE TABLE
  public.order_logs,
  public.order_items,
  public.invoices,
  public.orders,
  public.complaints
RESTART IDENTITY CASCADE;

DELETE FROM public.riders;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'order_rate_limits'
  ) THEN
    TRUNCATE TABLE public.order_rate_limits RESTART IDENTITY;
  END IF;
END;
$$;

ALTER SEQUENCE public.order_seq RESTART WITH 1001;
ALTER SEQUENCE public.invoice_seq RESTART WITH 1;

NOTIFY pgrst, 'reload schema';
