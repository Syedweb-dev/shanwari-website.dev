CREATE OR REPLACE FUNCTION public.get_public_bootstrap_bundle()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings JSONB;
  v_sla JSONB;
  v_categories JSONB;
  v_products JSONB;
BEGIN
  SELECT to_jsonb(s) INTO v_settings
  FROM public.site_settings s
  WHERE s.id = 1
  LIMIT 1;

  SELECT to_jsonb(sl) INTO v_sla
  FROM public.sla_settings sl
  WHERE sl.id = 1
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.sort_order), '[]'::jsonb)
  INTO v_categories
  FROM public.categories c
  WHERE c.is_active = true;

  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.sort_order), '[]'::jsonb)
  INTO v_products
  FROM public.products p;

  RETURN jsonb_build_object(
    'settings', v_settings,
    'sla', v_sla,
    'categories', v_categories,
    'products', v_products,
    'server_ts', EXTRACT(EPOCH FROM NOW())::BIGINT
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_bootstrap_bundle() TO anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_orders_status_ordered_at
  ON public.orders (status, ordered_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_phone_ordered_at
  ON public.orders (customer_phone, ordered_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_active_queue
  ON public.orders (ordered_at DESC)
  WHERE status IN ('pending', 'cooking', 'ready', 'out_for_delivery', 'arrived');

CREATE INDEX IF NOT EXISTS idx_orders_rider_status
  ON public.orders (rider_id, status)
  WHERE rider_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_products_cat_sort
  ON public.products (category_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_products_available_sort
  ON public.products (sort_order)
  WHERE is_available = true;

CREATE INDEX IF NOT EXISTS idx_categories_active_sort
  ON public.categories (sort_order)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_staff_sessions_token_exp
  ON public.staff_sessions (token, expires_at);

ANALYZE public.orders;
ANALYZE public.order_items;
ANALYZE public.products;
ANALYZE public.categories;
ANALYZE public.site_settings;
ANALYZE public.sla_settings;
ANALYZE public.staff_sessions;
