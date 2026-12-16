-- УВАГА: цей файл уже застарів. Після payment.sql його НЕ запускайте повторно, бо оформлення замовлення зламається.
-- Залишок мерчу. Запустіть цей файл один раз у Supabase → SQL Editor → Run.
-- Нічого не видаляє: додає колонку stock і оновлює оформлення замовлення.
-- stock = null → кількість не рахується (як раніше).
-- stock = {"S":3,"M":5} → скільки штук кожного розміру; {"":10} → для товару без розміру.

alter table public.merch_products add column if not exists stock jsonb;

-- Оформлення замовлення: ціни і назви беруться з бази, залишок зменшується одразу.
create or replace function public.merch_place_order(
  p_name text, p_phone text, p_contact text, p_delivery text, p_comment text, p_items jsonb
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  it jsonb; prod public.merch_products; q int; sz text; avail int;
  clean jsonb := '[]'::jsonb; tot int := 0; num bigint;
begin
  if coalesce(length(trim(p_name)),0) < 2 or coalesce(length(trim(p_phone)),0) < 7 then
    raise exception 'Вкажіть ім''я і телефон';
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
  insert into public.merch_orders (name, phone, contact, delivery, comment, items, total)
  values (left(trim(p_name),100), left(trim(p_phone),40), left(coalesce(p_contact,''),100),
          left(coalesce(p_delivery,''),300), left(coalesce(p_comment,''),1000), clean, tot)
  returning number into num;
  return num;
end $$;

revoke all on function public.merch_place_order(text,text,text,text,text,jsonb) from public;
grant execute on function public.merch_place_order(text,text,text,text,text,jsonb) to anon, authenticated;

-- Скасували замовлення в адмінці → речі повертаються в залишок. Відновили → знову віднімаються.
create or replace function public.merch_order_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare it jsonb; sgn int; sz text;
begin
  if new.status is distinct from old.status and (new.status = 'cancelled' or old.status = 'cancelled') then
    sgn := case when new.status = 'cancelled' then 1 else -1 end;
    for it in select * from jsonb_array_elements(new.items) loop
      sz := coalesce(it->>'size', '');
      update public.merch_products
        set stock = jsonb_set(stock, array[sz],
              to_jsonb(greatest(0, coalesce((stock->>sz)::int, 0) + sgn * coalesce((it->>'qty')::int, 0))))
        where id = (it->>'product_id')::uuid and stock is not null;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists merch_order_stock on public.merch_orders;
create trigger merch_order_stock after update of status on public.merch_orders
for each row execute function public.merch_order_stock();
