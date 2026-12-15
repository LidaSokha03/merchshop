-- Знижки. Запустіть цей файл один раз у Supabase → SQL Editor → Run. Нічого не видаляє.
-- price — ціна, за якою продається зараз; compare_price — стара ціна до знижки (null = без знижки).
alter table public.merch_products add column if not exists compare_price integer
  check (compare_price is null or compare_price >= 0);
