-- Мерчшоп Проект табору: товари, замовлення, фото.
-- Для окремого проєкту Supabase. Вставте весь файл у SQL Editor і натисніть Run.
-- Перший, хто зареєструється на сторінці /adminprojectsecret, автоматично стає адміном.
-- Далі нових адмінів додають у розділі «Адміни» за email.

create table if not exists public.merch_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);
alter table public.merch_admins enable row level security;

create or replace function public.is_merch_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.merch_admins where user_id = (select auth.uid()));
$$;
grant execute on function public.is_merch_admin() to anon, authenticated;

drop policy if exists merch_admins_read on public.merch_admins;
create policy merch_admins_read on public.merch_admins
  for select to authenticated using ((select public.is_merch_admin()));
grant select on public.merch_admins to authenticated;

-- Перший зареєстрований користувач стає адміном.
create or replace function public.merch_first_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.merch_admins) then
    insert into public.merch_admins (user_id, email) values (new.id, coalesce(new.email,''));
  end if;
  return new;
end $$;
drop trigger if exists merch_first_admin on auth.users;
create trigger merch_first_admin after insert on auth.users
for each row execute function public.merch_first_admin();

-- Додати адміна за email (людина має спершу зареєструватися на /adminprojectsecret).
create or replace function public.merch_add_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare u record;
begin
  if not public.is_merch_admin() then raise exception 'Лише для адмінів'; end if;
  select id, email into u from auth.users where lower(email) = lower(trim(p_email));
  if not found then raise exception 'Спершу ця людина має зареєструватися на сторінці адмінки'; end if;
  insert into public.merch_admins (user_id, email) values (u.id, u.email) on conflict do nothing;
  return u.email;
end $$;

create or replace function public.merch_remove_admin(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_merch_admin() then raise exception 'Лише для адмінів'; end if;
  if p_user = auth.uid() then raise exception 'Не можна прибрати себе'; end if;
  delete from public.merch_admins where user_id = p_user;
end $$;
revoke all on function public.merch_add_admin(text) from public, anon;
revoke all on function public.merch_remove_admin(uuid) from public, anon;
grant execute on function public.merch_add_admin(text) to authenticated;
grant execute on function public.merch_remove_admin(uuid) to authenticated;

create table if not exists public.merch_products (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 1 and 120),
  description text not null default '',
  category    text not null default 'Інше',
  price       integer not null default 0 check (price >= 0),   -- гривні
  sizes       text[] not null default '{}',                    -- порожньо = без розміру
  images      text[] not null default '{}',                    -- шляхи у бакеті merch, перше = обкладинка
  active      boolean not null default false,                  -- показувати у вітрині
  sold_out    boolean not null default false,
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.merch_orders (
  id          uuid primary key default gen_random_uuid(),
  number      bigint generated always as identity,
  created_at  timestamptz not null default now(),
  name        text not null,
  phone       text not null,
  contact     text not null default '',   -- телеграм / інстаграм
  delivery    text not null default '',   -- самовивіз або НП: місто, відділення
  comment     text not null default '',
  items       jsonb not null,              -- [{product_id,title,size,qty,price}]
  total       integer not null,
  status      text not null default 'new' check (status in ('new','confirmed','paid','sent','done','cancelled')),
  admin_note  text not null default ''
);

create index if not exists merch_orders_created_idx on public.merch_orders (created_at desc);

create or replace function public.merch_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists merch_products_touch on public.merch_products;
create trigger merch_products_touch before update on public.merch_products
for each row execute function public.merch_touch();

alter table public.merch_products enable row level security;
alter table public.merch_orders   enable row level security;

drop policy if exists merch_products_read  on public.merch_products;
drop policy if exists merch_products_admin on public.merch_products;
create policy merch_products_read on public.merch_products
  for select to anon, authenticated using (active or (select public.is_merch_admin()));
create policy merch_products_admin on public.merch_products
  for all to authenticated using ((select public.is_merch_admin())) with check ((select public.is_merch_admin()));

drop policy if exists merch_orders_admin on public.merch_orders;
create policy merch_orders_admin on public.merch_orders
  for all to authenticated using ((select public.is_merch_admin())) with check ((select public.is_merch_admin()));
-- Покупці не читають і не пишуть merch_orders напряму, лише через merch_place_order.

grant select on public.merch_products to anon, authenticated;
grant insert, update, delete on public.merch_products to authenticated;
grant select, update, delete on public.merch_orders to authenticated;

-- Знижка: compare_price — стара ціна до знижки (null = без знижки).
alter table public.merch_products add column if not exists compare_price integer
  check (compare_price is null or compare_price >= 0);

-- Залишок: stock = null → не рахується; {"S":3,"M":5} → штук кожного розміру; {"":10} → без розміру.
alter table public.merch_products add column if not exists stock jsonb;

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

-- Фото товарів: публічний бакет, писати можуть лише адміни.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('merch', 'merch', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

drop policy if exists merch_storage_admin_insert on storage.objects;
drop policy if exists merch_storage_admin_update on storage.objects;
drop policy if exists merch_storage_admin_delete on storage.objects;
create policy merch_storage_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'merch' and (select public.is_merch_admin()));
create policy merch_storage_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'merch' and (select public.is_merch_admin()));
create policy merch_storage_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'merch' and (select public.is_merch_admin()));

-- Чернетки товарів з фото одягу (приховані, ціна 0). Відредагуйте в адмінці і ввімкніть «Показувати».
insert into public.merch_products (title, description, category, price, sizes, images, active, sort)
select * from (values
  ('Худі «Три кабани»', 'Чорне худі з трьома кабанами.', 'Худі', 0, array['S','M','L','XL'], array['img/merch/hoodie-boars.webp'], false, 1),
  ('Худі «Project»', 'Чорне худі з білим написом Project і кабаном.', 'Худі', 0, array['S','M','L','XL'], array['img/merch/hoodie-project.webp'], false, 2),
  ('Худі «Project» червоне', 'Чорне худі з червоним написом і лісовими кабанчиками.', 'Худі', 0, array['S','M','L','XL'], array['img/merch/hoodie-red.webp'], false, 3),
  ('Реглан «Проект табір»', 'Молочний реглан із зеленими рукавами.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/raglan.webp'], false, 4),
  ('Футболка Project Camp чорна', 'Чорна футболка з жовтим кабаном.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/tee-black.webp'], false, 5),
  ('Футболка «проект табір»', 'Блакитна футболка з яскравим кабаном.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/tee-blue.webp'], false, 6),
  ('Футболка «Хей, кабанчику!»', 'М''ятна футболка зі списком справ на літо.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/tee-mint.webp'], false, 7),
  ('Футболка Project Camp рожева', 'Яскраво-рожева футболка з кабаном.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/tee-pink.webp'], false, 8),
  ('Футболка «Шкарпетка»', 'Молочна футболка з маленькою шкарпеткою.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/tee-sock.webp'], false, 9),
  ('Футболка «Лінії»', 'Біла футболка з лінійним малюнком.', 'Футболки', 0, array['XS','S','M','L','XL'], array['img/merch/tee-lines.webp'], false, 10)
) v(title, description, category, price, sizes, images, active, sort)
where not exists (select 1 from public.merch_products);

-- Галерея
create table if not exists public.merch_gallery (
  id         uuid primary key default gen_random_uuid(),
  path       text not null,
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.merch_gallery enable row level security;
drop policy if exists merch_gallery_read  on public.merch_gallery;
drop policy if exists merch_gallery_admin on public.merch_gallery;
create policy merch_gallery_read on public.merch_gallery
  for select to anon, authenticated using (true);
create policy merch_gallery_admin on public.merch_gallery
  for all to authenticated using ((select public.is_merch_admin())) with check ((select public.is_merch_admin()));
grant select on public.merch_gallery to anon, authenticated;
grant insert, update, delete on public.merch_gallery to authenticated;

-- Перші фото з табору (лише якщо галерея ще порожня).
insert into public.merch_gallery (path, sort)
select * from (values
  ('img/gallery/camp-01.webp', 1), ('img/gallery/camp-02.webp', 2), ('img/gallery/camp-03.webp', 3),
  ('img/gallery/camp-04.webp', 4), ('img/gallery/camp-05.webp', 5), ('img/gallery/camp-06.webp', 6)
) v(path, sort)
where not exists (select 1 from public.merch_gallery);

-- Оплата: накладений платіж або передплата з квитанцією.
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

