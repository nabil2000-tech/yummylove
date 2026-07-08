
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;
SELECT setval(pg_get_serial_sequence('public.all_products','id'), (SELECT MAX(id) FROM public.all_products));
SELECT setval(pg_get_serial_sequence('public.orders','id'), (SELECT MAX(id) FROM public.orders));
SELECT setval(pg_get_serial_sequence('public.categories','id'), (SELECT MAX(id) FROM public.categories));
SELECT setval(pg_get_serial_sequence('public.promo_codes','id'), (SELECT MAX(id) FROM public.promo_codes));
SELECT setval(pg_get_serial_sequence('public.reviews','id'), (SELECT MAX(id) FROM public.reviews));
