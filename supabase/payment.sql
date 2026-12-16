-- Оплата: накладений платіж або передплата з квитанцією.
-- Запустіть цей файл один раз у Supabase → SQL Editor → Run. Нічого не видаляє, можна запускати повторно.

-- payment: 'cod' = накладений платіж, 'prepay' = передплата. receipt_path = файл квитанції в бакеті receipts.
alter table public.merch_orders add column if not exists payment text not null default 'cod';
alter table public.merch_orders add column if not exists receipt_path text;
alter table public.merch_orders drop constraint if exists merch_orders_payment_check;
alter table public.merch_orders add constraint merch_orders_payment_check check (payment in ('cod', 'prepay'));

-- Квитанції: приватний бакет. Покупець може лише завантажити файл, дивитися і видаляти можуть тільки адміни.
-- Через місяць адмінка сама видаляє старі квитанції, коли її відкривають.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists merch_receipts_upload on storage.objects;
drop policy if exists merch_receipts_admin_read on storage.objects;
drop policy if exists merch_receipts_admin_delete on storage.objects;
create policy merch_receipts_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'receipts' and name ~ '^r/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif|pdf)$');
create policy merch_receipts_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (select public.is_merch_admin()));
create policy merch_receipts_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (select public.is_merch_admin()));

-- Оформлення замовлення тепер приймає спосіб оплати і квитанцію.
drop function if exists public.merch_place_order(text,text,text,text,text,jsonb);
create or replace function public.merch_place_order(
  p_name text, p_phone text, p_contact text, p_delivery text, p_comment text, p_items jsonb,
  p_payment text default 'cod', p_receipt text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  it jsonb; prod public.merch_products; q int; sz text; avail int;
  clean jsonb := '[]'::jsonb; tot int := 0; num bigint;
begin
  if coalesce(length(trim(p_name)),0) < 2 or coalesce(length(trim(p_phone)),0) < 7 then
    raise exception 'Вкажіть ім''я і телефон';
  end if;
  if coalesce(p_payment, 'cod') not in ('cod', 'prepay') then raise exception 'Оберіть спосіб оплати'; end if;
  if p_payment = 'prepay' then
    if p_receipt is null or p_receipt !~ '^r/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif|pdf)$'
       or not exists (select 1 from storage.objects where bucket_id = 'receipts' and name = p_receipt) then
      raise exception 'Додайте квитанцію про передплату';
    end if;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Кошик порожній';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into prod from public.merch_products
      where id = (it->>'product_id')::uuid and active and not sold_out
      for update;
    if not found then raise exception 'Товар більше недоступний'; end if;
    q := greatest(1, least(20, coalesce((it->>'qty')::int, 1)));
    sz := coalesce(it->>'size', '');
    if cardinality(prod.sizes) > 0 and not (sz = any(prod.sizes)) then
      raise exception 'Оберіть розмір для «%»', prod.title;
    end if;
    if prod.stock is not null then
      avail := coalesce((prod.stock->>sz)::int, 0);
      if avail <= 0 then
        raise exception '% закінчився', prod.title || case when sz <> '' then ' (' || sz || ')' else '' end;
      elsif avail < q then
        raise exception '%: залишилось лише % шт.', prod.title || case when sz <> '' then ' (' || sz || ')' else '' end, avail;
      end if;
      update public.merch_products set stock = jsonb_set(stock, array[sz], to_jsonb(avail - q))
        where id = prod.id;
    end if;
    clean := clean || jsonb_build_object('product_id', prod.id, 'title', prod.title,
      'size', sz, 'qty', q, 'price', prod.price, 'image', prod.images[1]);
    tot := tot + q * prod.price;
  end loop;
  insert into public.merch_orders (name, phone, contact, delivery, comment, items, total, payment, receipt_path)
  values (left(trim(p_name),100), left(trim(p_phone),40), left(coalesce(p_contact,''),100),
          left(coalesce(p_delivery,''),300), left(coalesce(p_comment,''),1000), clean, tot,
          coalesce(p_payment, 'cod'), case when p_payment = 'prepay' then p_receipt end)
  returning number into num;
  return num;
end $$;

revoke all on function public.merch_place_order(text,text,text,text,text,jsonb,text,text) from public;
grant execute on function public.merch_place_order(text,text,text,text,text,jsonb,text,text) to anon, authenticated;

