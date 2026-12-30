CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read"
  ON public.products FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "products_admin_insert" ON public.products;
CREATE POLICY "products_admin_insert"
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "products_admin_update" ON public.products;
CREATE POLICY "products_admin_update"
  ON public.products FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "products_admin_delete" ON public.products;
CREATE POLICY "products_admin_delete"
  ON public.products FOR DELETE
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "orders_select_own_or_admin" ON public.orders;
CREATE POLICY "orders_select_own_or_admin"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "orders_admin_update" ON public.orders;
CREATE POLICY "orders_admin_update"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "orders_insert_via_rpc_or_admin" ON public.orders;
DROP POLICY IF EXISTS "orders_admin_insert" ON public.orders;
CREATE POLICY "orders_admin_insert"
  ON public.orders FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "orders_admin_delete" ON public.orders;
CREATE POLICY "orders_admin_delete"
  ON public.orders FOR DELETE
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "questions_public_read" ON public.product_questions;
CREATE POLICY "questions_public_read"
  ON public.product_questions FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP VIEW IF EXISTS public.public_product_questions;
CREATE VIEW public.public_product_questions
WITH (security_invoker = false)
AS
  SELECT
    id,
    product_id,
    product_title,
    customer_name,
    question,
    answer,
    answered_by,
    created_at
  FROM public.product_questions;

REVOKE ALL ON public.public_product_questions FROM PUBLIC;
GRANT SELECT ON public.public_product_questions TO anon, authenticated;

DROP POLICY IF EXISTS "questions_public_insert" ON public.product_questions;
CREATE POLICY "questions_public_insert"
  ON public.product_questions FOR INSERT
  WITH CHECK (
    char_length(btrim(customer_name)) BETWEEN 2 AND 80
    AND char_length(btrim(question)) BETWEEN 10 AND 1000
    AND (
      customer_email IS NULL
      OR (
        char_length(btrim(customer_email)) BETWEEN 5 AND 254
        AND btrim(customer_email) ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
        AND position('..' in customer_email) = 0
      )
    )
    AND answer IS NULL
    AND answered_by IS NULL
  );

DROP POLICY IF EXISTS "questions_admin_update" ON public.product_questions;
CREATE POLICY "questions_admin_update"
  ON public.product_questions FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "questions_admin_delete" ON public.product_questions;
CREATE POLICY "questions_admin_delete"
  ON public.product_questions FOR DELETE
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "product_images_public_read" ON storage.objects;
CREATE POLICY "product_images_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_admin_insert" ON storage.objects;
CREATE POLICY "product_images_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

DROP POLICY IF EXISTS "product_images_admin_delete" ON storage.objects;
CREATE POLICY "product_images_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin());

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'card';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'pending';

DROP FUNCTION IF EXISTS public.create_order_atomic(text, text, text, text, jsonb);

CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_user_email text,
  p_customer_name text,
  p_phone text,
  p_shipping_address text,
  p_items jsonb,
  p_payment_method text DEFAULT 'card'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_product record;
  v_qty integer;
  v_mult numeric;
  v_stock_needed integer;
  v_unit_price numeric;
  v_subtotal numeric := 0;
  v_shipping numeric := 0;
  v_total numeric := 0;
  v_payment_method text;
  v_payment_status text;
  v_normalized_items jsonb := '[]'::jsonb;
  v_order public.orders;
  v_jwt_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Sepet boş olamaz.';
  END IF;

  IF jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Tek siparişte en fazla 100 ürün kalemi bulunabilir.';
  END IF;

  v_jwt_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  IF NOT public.is_admin() AND (v_jwt_email = '' OR lower(COALESCE(p_user_email, '')) <> v_jwt_email) THEN
    RAISE EXCEPTION 'Sadece kendi e-posta adresinizle sipariş oluşturabilirsiniz.';
  END IF;

  v_payment_method := CASE
    WHEN lower(btrim(COALESCE(p_payment_method, 'card'))) = 'cash_on_delivery' THEN 'cash_on_delivery'
    ELSE 'card'
  END;

  v_payment_status := CASE
    WHEN v_payment_method = 'card' THEN 'paid'
    ELSE 'pending'
  END;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item ->> 'quantity')::integer, 0);
    IF v_qty < 1 OR v_qty > 1000 THEN
      RAISE EXCEPTION 'Geçersiz ürün adedi: %', v_qty;
    END IF;

    v_mult := COALESCE((v_item ->> 'multiplier')::numeric, 1);
    IF v_mult NOT IN (1, 2, 2.5, 3) THEN
      RAISE EXCEPTION 'Geçersiz birim çarpanı: %', v_mult;
    END IF;

    v_stock_needed := CEIL(v_qty * v_mult)::integer;

    SELECT id, title, price, stock, category, thumbnail
      INTO v_product
      FROM public.products
      WHERE id = (v_item ->> 'id')::bigint
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ürün bulunamadı (id: %)', v_item ->> 'id';
    END IF;

    IF v_product.stock < v_stock_needed THEN
      RAISE EXCEPTION 'Yetersiz stok: % (mevcut: %, istenen: %)',
        v_product.title, v_product.stock, v_stock_needed;
    END IF;

    UPDATE public.products
      SET stock = stock - v_stock_needed
      WHERE id = v_product.id;

    v_unit_price := round((v_product.price * v_mult)::numeric, 2);
    v_subtotal := v_subtotal + (v_unit_price * v_qty);

    v_normalized_items := v_normalized_items || jsonb_build_object(
      'id', v_product.id,
      'title', v_product.title,
      'price', v_unit_price,
      'basePrice', v_product.price,
      'quantity', v_qty,
      'multiplier', v_mult,
      'stockUnits', v_stock_needed,
      'thumbnail', v_product.thumbnail,
      'category', v_product.category,
      'variant', v_item ->> 'variant',
      'variantLabel', v_item ->> 'variantLabel',
      'isCancelled', false
    );
  END LOOP;

  v_shipping := CASE WHEN v_subtotal > 0 AND v_subtotal < 20 THEN 0 ELSE 4.99 END;
  IF v_subtotal <= 0 THEN
    v_shipping := 0;
  END IF;
  v_total := round((v_subtotal + v_shipping)::numeric, 2);

  INSERT INTO public.orders (
    user_email,
    customer_name,
    phone,
    shipping_address,
    items,
    total_amount,
    shipping_cost,
    payment_method,
    payment_status,
    status
  )
  VALUES (
    lower(btrim(p_user_email)),
    btrim(p_customer_name),
    NULLIF(btrim(COALESCE(p_phone, '')), ''),
    NULLIF(btrim(COALESCE(p_shipping_address, '')), ''),
    v_normalized_items,
    v_total,
    v_shipping,
    v_payment_method,
    v_payment_status,
    'Hazırlanıyor'
  )
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_atomic(text, text, text, text, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order_atomic(text, text, text, text, jsonb, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_order_or_item(
  p_order_id bigint,
  p_item_index integer DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_jwt_email text;
  v_items jsonb;
  v_new_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_idx integer := 0;
  v_active_count integer := 0;
  v_cancelled_count integer := 0;
  v_subtotal numeric := 0;
  v_shipping numeric := 0;
  v_total numeric := 0;
  v_status text;
  v_payment_status text;
  v_restore integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.';
  END IF;

  SELECT * INTO v_order
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sipariş bulunamadı.';
  END IF;

  v_jwt_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  IF NOT public.is_admin() AND (v_jwt_email = '' OR lower(COALESCE(v_order.user_email, '')) <> v_jwt_email) THEN
    RAISE EXCEPTION 'Bu siparişi iptal etme yetkiniz yok.';
  END IF;

  IF v_order.status NOT IN ('Hazırlanıyor', 'Kısmen İptal Edildi') THEN
    RAISE EXCEPTION 'Bu durumdaki sipariş iptal edilemez (%).', v_order.status;
  END IF;

  v_items := COALESCE(v_order.items, '[]'::jsonb);

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    IF NOT COALESCE((v_item ->> 'isCancelled')::boolean, false)
       AND (p_item_index IS NULL OR v_idx = p_item_index)
    THEN
      v_restore := GREATEST(
        1,
        COALESCE(
          (v_item ->> 'stockUnits')::integer,
          CEIL(
            COALESCE((v_item ->> 'quantity')::numeric, 1) *
            COALESCE((v_item ->> 'multiplier')::numeric, 1)
          )::integer
        )
      );

      UPDATE public.products
        SET stock = stock + v_restore
        WHERE id = (v_item ->> 'id')::bigint;

      v_item := v_item || '{"isCancelled": true}'::jsonb;
    END IF;

    IF COALESCE((v_item ->> 'isCancelled')::boolean, false) THEN
      v_cancelled_count := v_cancelled_count + 1;
    ELSE
      v_active_count := v_active_count + 1;
      v_subtotal := v_subtotal +
        (COALESCE((v_item ->> 'price')::numeric, 0) *
         COALESCE((v_item ->> 'quantity')::numeric, 0));
    END IF;

    v_new_items := v_new_items || v_item;
    v_idx := v_idx + 1;
  END LOOP;

  IF v_active_count = 0 THEN
    v_status := 'İptal Edildi';
    v_payment_status := 'refunded';
    v_shipping := 0;
    v_total := 0;
  ELSE
    v_status := CASE WHEN v_cancelled_count > 0 THEN 'Kısmen İptal Edildi' ELSE 'Hazırlanıyor' END;
    v_payment_status := COALESCE(
      v_order.payment_status,
      CASE WHEN v_order.payment_method = 'cash_on_delivery' THEN 'pending' ELSE 'paid' END
    );
    v_shipping := CASE WHEN v_subtotal < 20 THEN 0 ELSE 4.99 END;
    v_total := round((v_subtotal + v_shipping)::numeric, 2);
  END IF;

  UPDATE public.orders
    SET items = v_new_items,
        shipping_cost = v_shipping,
        total_amount = v_total,
        payment_status = v_payment_status,
        status = v_status
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_order_or_item(bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_order_or_item(bigint, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_answered_questions()
RETURNS TABLE (
  id bigint,
  product_id bigint,
  product_title text,
  question text,
  answer text,
  answered_by text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Oturum gerekli.';
  END IF;

  v_jwt_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
  IF v_jwt_email = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT
      q.id,
      q.product_id,
      q.product_title,
      q.question,
      q.answer,
      q.answered_by,
      q.created_at
    FROM public.product_questions q
    WHERE lower(COALESCE(q.customer_email, '')) = v_jwt_email
      AND q.answer IS NOT NULL
      AND btrim(q.answer) <> ''
    ORDER BY q.created_at DESC
    LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_answered_questions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_answered_questions() TO authenticated;
