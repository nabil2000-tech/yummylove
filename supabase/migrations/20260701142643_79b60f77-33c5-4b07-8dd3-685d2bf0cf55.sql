
DROP VIEW public.products;
CREATE VIEW public.products WITH (security_invoker=on) AS SELECT * FROM public.all_products;
GRANT SELECT ON public.products TO anon, authenticated;

-- Allow public read on the product-images bucket via storage.objects
CREATE POLICY "product-images public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'product-images');

CREATE POLICY "product-images auth write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'product-images');

CREATE POLICY "product-images auth update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'product-images');

CREATE POLICY "product-images auth delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'product-images');
