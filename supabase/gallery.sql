-- Галерея. Запустіть цей файл один раз у Supabase → SQL Editor → Run. Нічого не видаляє.
-- Фото галереї: path — шлях у бакеті merch (gallery/...) або вбудована картинка сайту (img/gallery/...).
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
