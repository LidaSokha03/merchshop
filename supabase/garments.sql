-- Замінює старі чернетки (макети) на чернетки з фото одягу.
-- Видаляє ЛИШЕ приховані товари зі старими картинками img/seed/... Ваші власні товари не чіпає.
-- Нові чернетки приховані і з ціною 0: поставте ціну і ввімкніть «Показувати» в адмінці.
delete from public.merch_products
where active = false and images[1] like 'img/seed/%';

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
where not exists (select 1 from public.merch_products p where p.title = v.title);
