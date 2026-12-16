{
const { sb, ready, esc, img, money, $, $$, toast, store, C } = window.M;
let products = [], cat = 'Усі', cart = store.get('merch-cart', []), current = null, step = 'cart', buyer = null, receipt = null;

// Демо-товари показуються лише тоді, коли база не підключена
const DEMO = [
  { id:'d1', title:'Худі «Три кабани»', description:'Чорне худі з трьома кабанами.', category:'Худі', price:1400, sizes:['S','M','L','XL'], images:['img/merch/hoodie-boars.webp'] },
  { id:'d2', title:'Худі «Project»', description:'Чорне худі з білим написом Project і кабаном.', category:'Худі', price:1400, sizes:['S','M','L','XL'], images:['img/merch/hoodie-project.webp'] },
  { id:'d3', title:'Худі «Project» червоне', description:'Чорне худі з червоним написом і лісовими кабанчиками.', category:'Худі', price:1400, sizes:['S','M','L','XL'], images:['img/merch/hoodie-red.webp'] },
  { id:'d4', title:'Реглан «Проект табір»', description:'Молочний реглан із зеленими рукавами.', category:'Футболки', price:650, sizes:['XS','S','M','L','XL'], images:['img/merch/raglan.webp'], stock:{ XS:0, S:2, M:1, L:0, XL:3 } },
  { id:'d5', title:'Футболка Project Camp чорна', description:'Чорна футболка з жовтим кабаном.', category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-black.webp'] },
  { id:'d6', title:'Футболка «проект табір»', description:'Блакитна футболка з яскравим кабаном.', category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-blue.webp'] },
  { id:'d7', title:'Футболка «Хей, кабанчику!»', description:"М'ятна футболка зі списком справ на літо.", category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-mint.webp'] },
  { id:'d8', title:'Футболка Project Camp рожева', description:'Яскраво-рожева футболка з кабаном.', category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-pink.webp'], compare_price:690 },
  { id:'d9', title:'Футболка «Шкарпетка»', description:'Молочна футболка з маленькою шкарпеткою.', category:'Футболки', price:500, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-sock.webp'] },
  { id:'d10', title:'Футболка «Лінії»', description:'Біла футболка з лінійним малюнком.', category:'Футболки', price:500, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-lines.webp'] },
];

const pad = n => String(n).padStart(2, '0');
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Залишок: stock = null → не рахується; {"S":3} → по розмірах; {"":5} → без розміру
const tracked = p => p.stock && typeof p.stock === 'object';
const left = (p, size) => tracked(p) ? Math.max(0, +(p.stock[size || ''] ?? 0) || 0) : 99;
const leftAll = p => tracked(p) ? ((p.sizes || []).length ? p.sizes : ['']).reduce((s, z) => s + left(p, z), 0) : 99;
const onSale = p => p.compare_price != null && p.compare_price > p.price;
const salePct = p => Math.round((1 - p.price / p.compare_price) * 100);
const priceHtml = p => onSale(p) ? `<s>${money(p.compare_price)}</s> <b class="sale">${money(p.price)}</b>` : money(p.price);
const isOut = p => p.sold_out || leftAll(p) <= 0;
const inCart = (id, size) => cart.filter(l => l.id === id && l.size === size).reduce((s, l) => s + l.qty, 0);

async function load(){
  if (!ready) { products = DEMO; render(); toast('Демо-режим: база ще не підключена'); return; }
  const { data, error } = await sb.from('merch_products').select('*').eq('active', true)
    .order('sort', { ascending: true }).order('created_at', { ascending: false });
  if (error) { $('#grid').innerHTML = `<div class="empty"><b>Не вдалося завантажити товари.</b><span class="note">${esc(error.message)}</span><button class="btn" onclick="location.reload()">Спробувати ще</button></div>`; return; }
  products = data;
  cart = cart.filter(l => { const p = products.find(p => p.id === l.id); if (!p || isOut(p) || left(p, l.size) <= 0) return false; l.qty = Math.min(l.qty, left(p, l.size)); return true; });
  saveCart(); render();
}

function render(){
  renderGrid(); renderStrip();
  $('#dropInfo').textContent = `У наявності · ${products.length} ${plural(products.length, 'річ', 'речі', 'речей')}`;
}

function renderHero(){
  // Дві речі, яких лишилось найбільше (без обліку залишку — після тих, де він рахується)
  const rank = p => tracked(p) ? leftAll(p) : -1;
  const top = products.filter(p => p.images?.length && !isOut(p))
    .map((p, i) => ({ p, i })).sort((a, b) => rank(b.p) - rank(a.p) || a.i - b.i).map(x => x.p).slice(0, 2);
  top.forEach((p, i) => { const t = $(`[data-hero="${i}"]`), im = $(`#h${i}`); im.onload = () => im.classList.add('on'); im.src = img(p.images[0]); t.dataset.id = p.id; t.setAttribute('aria-label', p.title); });
}

// Обрізає білі поля навколо речі, щоб усі речі стояли рівно й були однакового розміру
const trimmed = new Map();
// Бере картинку через fetch (так браузер дозволяє читати пікселі навіть з Supabase) і обрізає поля
// ratio = ширина/висота плитки, fill = яку частку плитки займає річ
function trimSrc(url, ratio = 1, fill = .84){
  const key = url + '|' + ratio;
  if (trimmed.has(key)) return trimmed.get(key);
  const job = (async () => {
    try {
      const res = await fetch(url, { mode: 'cors', cache: 'no-cache' });
      if (!res.ok) return url;
      const bmp = await createImageBitmap(await res.blob());
      const k = Math.min(1, 360 / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, w, h);
      const d = cx.getImageData(0, 0, w, h).data;
      // фон = середнє з чотирьох кутів
      const corner = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
      const cs = [corner(1, 1), corner(w - 2, 1), corner(1, h - 2), corner(w - 2, h - 2)];
      const bg = [0, 1, 2].map(c => cs.reduce((s, v) => s + v[c], 0) / 4);
      const transparent = cs.every(v => v[3] < 20);
      const rows = new Uint32Array(h), cols = new Uint32Array(w);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const on = transparent ? d[i + 3] > 40
          : d[i + 3] > 40 && Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2])) > 28;
        if (on) { rows[y]++; cols[x]++; }
      }
      // рядок/стовпчик вважається річчю, якщо там помітна кількість «не-фону» (тіні й пил ігноруються)
      const rMin = Math.max(2, w * 0.03), cMin = Math.max(2, h * 0.03);
      let y0 = 0, y1 = h - 1, x0 = 0, x1 = w - 1;
      while (y0 < h && rows[y0] < rMin) y0++;
      while (y1 > y0 && rows[y1] < rMin) y1--;
      while (x0 < w && cols[x0] < cMin) x0++;
      while (x1 > x0 && cols[x1] < cMin) x1--;
      if (y0 >= y1 || x0 >= x1) return url;
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06);
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      // кладемо річ по центру плитки однакового розміру; поля заливаються фоном самого фото,
      // тому краї фото не видно, а всі речі стоять рівно і однакові за розміром
      const sx = x0 / k, sy = y0 / k, sw = (x1 - x0 + 1) / k, sh = (y1 - y0 + 1) / k;
      const OH = 700, OW = Math.round(OH * ratio);
      const sc = Math.min(OW * fill / sw, OH * fill / sh);
      const dw = sw * sc, dh = sh * sc;
      const out = document.createElement('canvas'); out.width = OW; out.height = OH;
      const ox = out.getContext('2d');
      // м'які краї, щоб не було видно межі обрізаного фото
      const tmp = document.createElement('canvas'); tmp.width = Math.round(dw); tmp.height = Math.round(dh);
      const tx = tmp.getContext('2d'); tx.imageSmoothingQuality = 'high';
      tx.drawImage(bmp, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
      if (!transparent) {
        tx.globalCompositeOperation = 'destination-in';
        const f = .06;
        let g = tx.createLinearGradient(0, 0, tmp.width, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(f, '#000'); g.addColorStop(1 - f, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
        tx.fillStyle = g; tx.fillRect(0, 0, tmp.width, tmp.height);
        g = tx.createLinearGradient(0, 0, 0, tmp.height);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(f, '#000'); g.addColorStop(1 - f, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
        tx.fillStyle = g; tx.fillRect(0, 0, tmp.width, tmp.height);
        ox.fillStyle = `rgb(${bg.map(Math.round).join(',')})`; ox.fillRect(0, 0, OW, OH);
      }
      ox.drawImage(tmp, Math.round((OW - dw) / 2), Math.round((OH - dh) / 2));
      // вирівнюємо фон: сірий фон фото стає білим (кольори речі лише трохи світлішають),
      // тож на сайті всі плитки однакового кольору
      if (!transparent && Math.min(...bg) > 170) {
        const od = ox.getImageData(0, 0, OW, OH), px = od.data, m = bg.map(v => 255 / v);
        for (let i = 0; i < px.length; i += 4) { px[i] *= m[0]; px[i + 1] *= m[1]; px[i + 2] *= m[2]; }
        ox.putImageData(od, 0, 0);
      }
      return out.toDataURL('image/webp', 0.9);
    } catch { return url; }
  })();
  trimmed.set(key, job);
  return job;
}
function applyTrim(root){
  $$('img[data-trim]', root).forEach(el => {
    const url = el.dataset.trim;
    trimSrc(url, +el.dataset.ratio || 1, +el.dataset.fill || .84).then(src => {
      if (el.dataset.trim !== url) return;
      el.src = src; el.classList.add('on'); el.classList.toggle('fit', src.startsWith('data:'));
    });
  });
}

// Біжуча стрічка лише з одягу
const CLOTHES = /худі|футбол|світшот|лонгслів|реглан|одяг|кофт|штан|шорт|сороч|куртк|шапк|tee|hoodie/i;
function renderStrip(){
  const list = products.filter(p => p.images?.length && CLOTHES.test(`${p.category || ''} ${p.title || ''}`));
  $('#stripSec').hidden = !list.length;
  if (!list.length) return;
  let base = list; while (base.length < 10) base = base.concat(list);
  const item = (p, hide) => `<button class="si" type="button" data-id="${esc(p.id)}" ${hide ? 'tabindex="-1" aria-hidden="true"' : ''} aria-label="${esc(p.title)}"><img data-trim="${esc(img(p.images[0]))}" alt=""></button>`;
  $('#strip').innerHTML = base.map((p, i) => item(p, i >= list.length)).join('') + base.map(p => item(p, true)).join('');
  $('#strip').style.animationDuration = `${base.length * 4}s`;
  applyTrim($('#strip'));
}

function renderGrid(){
  const cats = ['Усі', ...new Set(products.map(p => p.category).filter(Boolean))];
  if (!cats.includes(cat)) cat = 'Усі';
  const count = c => c === 'Усі' ? products.length : products.filter(p => p.category === c).length;
  $('#cats').innerHTML = cats.length > 2 ? cats.map(c => `<button class="tab" type="button" aria-pressed="${c === cat}" data-cat="${esc(c)}">${esc(c)}<sup>${count(c)}</sup></button>`).join('') : '';
  const list = products.filter(p => cat === 'Усі' || p.category === cat);
  $('#grid').innerHTML = list.length ? list.map(p => {
    const pics = p.images || [];
    const multi = (p.sizes || []).length > 1;
    const out = isOut(p), n = leftAll(p);
    const few = !out && tracked(p) && n <= 5;
    return `
    <div class="card${out ? ' is-sold' : ''}" data-id="${esc(p.id)}">
      <div class="ph">
        <img data-trim="${esc(img(pics[0]))}" data-ratio=".8" data-fill=".8" alt="">
        ${pics[1] ? `<img class="alt" loading="lazy" src="${esc(img(pics[1]))}" alt="">` : ''}
        ${out ? '<span class="badge">Немає</span>' : few ? `<span class="badge few">Залишилось ${n}</span>` : ''}
        ${onSale(p) && !out ? `<span class="badge sale">−${salePct(p)}%</span>` : ''}
        ${out ? '' : `<button class="quick" type="button" data-quick="${esc(p.id)}">${multi ? 'Обрати розмір' : '+ У кошик'}</button>`}
      </div>
      <button class="info" type="button" data-open="${esc(p.id)}">
        <span class="t">${esc(p.title)}</span><span class="price">${priceHtml(p)}</span>
        <span class="s">${esc((p.sizes || []).length ? p.sizes.join(' · ') : 'Один розмір')}</span>
      </button>
    </div>`;
  }).join('')
    : `<div class="empty" style="grid-column:1/-1"><img src="img/proj-kemp.webp" alt=""><h3>Поки порожньо</h3><span class="note">Нові речі вже готуються. Зазирни трохи пізніше.</span></div>`;
  applyTrim($('#grid'));
}

function quickAdd(id){
  const p = products.find(x => x.id === id); if (!p) return;
  if (isOut(p)) { toast('Цієї речі зараз немає'); return; }
  if ((p.sizes || []).length > 1) { openProduct(id, 'Обери розмір'); return; }
  addLine(p, p.sizes?.[0] || '', 1);
}
function addLine(p, size, qty){
  const room = Math.min(20, left(p, size)) - inCart(p.id, size);
  if (room <= 0) { toast(left(p, size) ? `Більше немає: усі ${left(p, size)} шт. уже в кошику` : 'Цього розміру вже немає'); return; }
  if (qty > room) qty = room;
  const ex = cart.find(l => l.id === p.id && l.size === size);
  if (ex) ex.qty += qty; else cart.push({ id: p.id, size, qty });
  saveCart(); toast(`${p.title}${size ? ', ' + size : ''} у кошику`);
  const b = $('#cartBtn'); b.classList.add('hot'); setTimeout(() => b.classList.remove('hot'), 500);
}

/* ---------- product modal ---------- */
function openProduct(id, hint){
  const p = products.find(x => x.id === id); if (!p) return;
  const idx = products.indexOf(p);
  const avail = (p.sizes || []).filter(z => left(p, z) > 0);
  current = { p, size: (p.sizes || []).length === 1 && avail.length ? p.sizes[0] : '', qty: 1 };
  const pics = (p.images || []).length ? p.images : [null];
  $('#pmodal').innerHTML = `
    <div class="pbar"><span>${esc(p.category || 'Мерч')} · ${pad(idx + 1)}/${pad(products.length)}</span>
      <div class="arrows"><button type="button" data-pp="-1" aria-label="Попередня річ">←</button><button type="button" data-pp="1" aria-label="Наступна річ">→</button><button class="x" type="button" data-close aria-label="Закрити">×</button></div></div>
    <div class="pm">
      <div class="gal">
        <div class="slides" id="slides">${pics.map((s, i) => `<div><img src="${esc(img(s))}" alt="${esc(p.title)}, фото ${i + 1}"></div>`).join('')}</div>
        <span class="cap" id="cap">${pics.length > 1 ? `1 / ${pics.length}` : ''}</span>
        ${pics.length > 1 ? `<div class="nav"><button type="button" data-step="-1" aria-label="Попереднє фото">‹</button><button type="button" data-step="1" aria-label="Наступне фото">›</button></div>` : ''}
      </div>
      ${pics.length > 1 ? `<div class="thumbs">${pics.map((s, i) => `<button type="button" data-th="${i}" class="${i ? '' : 'on'}" aria-label="Фото ${i + 1}"><img src="${esc(img(s))}" alt=""></button>`).join('')}</div>` : ''}
      <div class="body">
        <h2 id="pTitle">${esc(p.title)}</h2>
        <div class="price">${priceHtml(p)}${onSale(p) ? ` <span class="pct">−${salePct(p)}%</span>` : ''}</div>
        ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
        ${(p.sizes || []).length ? `<div><div class="lbl">Розмір</div><div class="sizes" id="sizes">${p.sizes.map(s => `<button type="button" aria-pressed="${s === current.size}" data-size="${esc(s)}" ${left(p, s) <= 0 ? 'disabled title="Немає"' : ''}>${esc(s)}</button>`).join('')}</div></div>` : ''}
        <p class="stockline" id="stockline">${stockText(p, current.size)}</p>
        <div><div class="lbl">Кількість</div><div class="qty"><button type="button" data-q="-1" aria-label="Менше">−</button><span id="qv">1</span><button type="button" data-q="1" aria-label="Більше">+</button></div></div>
        <div class="err" id="perr">${esc(hint || '')}</div>
        <button class="btn" type="button" id="addBtn" ${isOut(p) ? 'disabled' : ''}>${isOut(p) ? 'Немає в наявності' : 'Покласти в кошик'}</button>
      </div>
    </div>`;
  if (!$('#pmodal').classList.contains('on')) open('#pmodal');
  $('#pmodal').scrollTop = 0;
  const sl = $('#slides');
  sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); $('#cap').textContent = `${i + 1} / ${pics.length}`; $$('.thumbs button').forEach((b, k) => b.classList.toggle('on', k === i)); }, { passive: true });
}

function stockText(p, size){
  if (!tracked(p) || isOut(p)) return '';
  if ((p.sizes || []).length && !size) return '';
  const n = left(p, size);
  return n <= 0 ? 'Цього розміру немає' : `Залишилось ${n} шт.`;
}
function maxQty(){ return Math.max(1, Math.min(20, left(current.p, current.size) - inCart(current.p.id, current.size))); }

function slide(d){ const sl = $('#slides'); if (sl) sl.scrollBy({ left: d * sl.clientWidth, behavior: 'smooth' }); }

$('#pmodal').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !current) return;
  if (t.dataset.size !== undefined) { current.size = t.dataset.size; $$('#sizes button').forEach(b => b.setAttribute('aria-pressed', b === t)); $('#perr').textContent = ''; $('#stockline').textContent = stockText(current.p, current.size); current.qty = Math.min(current.qty, maxQty()); $('#qv').textContent = current.qty; }
  else if (t.dataset.q) { current.qty = Math.max(1, Math.min(maxQty(), current.qty + +t.dataset.q)); $('#qv').textContent = current.qty; }
  else if (t.dataset.step) slide(+t.dataset.step);
  else if (t.dataset.th) { const sl = $('#slides'); sl.scrollTo({ left: +t.dataset.th * sl.clientWidth, behavior: 'smooth' }); }
  else if (t.dataset.pp) { const i = products.indexOf(current.p), n = products.length; openProduct(products[(i + +t.dataset.pp + n) % n].id); }
  else if (t.id === 'addBtn') {
    const { p, size, qty } = current;
    if ((p.sizes || []).length && !size) { $('#perr').textContent = 'Обери розмір'; return; }
    addLine(p, size, qty); closeAll();
  }
});

/* ---------- cart ---------- */
function saveCart(){ store.set('merch-cart', cart); $('#cartCount').textContent = cart.reduce((s, l) => s + l.qty, 0); }
const lines = () => cart.map(l => ({ ...l, p: products.find(p => p.id === l.id) })).filter(l => l.p);
const total = () => lines().reduce((s, l) => s + l.qty * l.p.price, 0);

function drawCart(){
  const ls = lines();
  if (step === 'done') return;
  if (!ls.length) {
    $('#dBody').innerHTML = `<div class="done"><img src="img/pink-boar.webp" alt=""><h3>Кошик порожній</h3><span class="note">Обери щось у каталозі.</span></div>`;
    $('#dFoot').innerHTML = `<button class="btn" type="button" data-close>До товарів</button>`; return;
  }
  if (step === 'cart') {
    $('#dBody').innerHTML = ls.map((l, i) => `
      <div class="line">
        <img src="${esc(img(l.p.images?.[0]))}" alt="">
        <div><div class="t">${esc(l.p.title)}</div><div class="s">${l.size ? 'Розмір ' + esc(l.size) + ' · ' : ''}${money(l.p.price)}</div>
          <button class="link" type="button" data-rm="${i}">Прибрати</button></div>
        <div class="r"><div class="qty"><button type="button" data-cq="${i}" data-d="-1" aria-label="Менше">−</button><span>${l.qty}</span><button type="button" data-cq="${i}" data-d="1" aria-label="Більше">+</button></div><b>${money(l.qty * l.p.price)}</b></div>
      </div>`).join('');
    $('#dFoot').innerHTML = `<div class="sum"><span>Разом</span><span>${money(total())}</span></div><button class="btn" type="button" id="toCheckout">Оформити замовлення</button>`;
  } else if (step === 'form') {
    const f = buyer || store.get('merch-buyer', {});
    const pay = f.pay || 'cod';
    $('#dBody').innerHTML = `
      <form class="form" id="orderForm" novalidate>
        <label>Ім'я та прізвище<input name="name" autocomplete="name" required value="${esc(f.name)}"></label>
        <label>Телефон<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required placeholder="+380" value="${esc(f.phone)}"></label>
        <label>Телеграм або інстаграм<input name="contact" placeholder="@нік" value="${esc(f.contact)}"></label>
        <label>Місто і відділення Нової пошти<input name="np" required value="${esc(f.np)}" placeholder="Київ, відділення 12"></label>
        <fieldset class="paychoice"><legend>Оплата</legend>
          <label><input type="radio" name="pay" value="cod" ${pay === 'cod' ? 'checked' : ''}><span><b>Накладений платіж</b><small>Оплата на Новій пошті під час отримання</small></span></label>
          <label><input type="radio" name="pay" value="prepay" ${pay === 'prepay' ? 'checked' : ''}><span><b>Передплата</b><small>Переказ на рахунок і квитанція на наступному кроці</small></span></label>
        </fieldset>
        <label>Коментар<textarea name="comment" placeholder="Побажання, зручний час для дзвінка">${esc(f.comment)}</textarea></label>
        <p class="note">${esc(C.contactNote || '')}</p>
        <div class="err" id="oerr"></div>
      </form>`;
    const btnText = () => $('#orderForm').pay.value === 'prepay' ? 'Далі: оплата' : 'Підтвердити замовлення';
    $('#dFoot').innerHTML = `<div class="sum"><span>До сплати</span><span>${money(total())}</span></div>
      <button class="btn" type="submit" form="orderForm" id="sendBtn">${btnText()}</button>
      <button class="btn ghost" type="button" id="backCart">Назад до кошика</button>`;
    $('#orderForm').addEventListener('change', () => { $('#sendBtn').textContent = btnText(); });
  } else if (step === 'pay') {
    const P = C.payee || {};
    const purpose = `Оплата за мерч, ${buyer.name.trim()}`;
    const row = (k, v, shown) => `<div class="req"><div><span>${k}</span><b>${esc(shown || v)}</b></div><button type="button" class="copy" data-copy="${esc(v)}">Копіювати</button></div>`;
    $('#dBody').innerHTML = `
      <div class="paycard">
        <div class="amt"><span>Сума передоплати</span><strong>${money(total())}</strong></div>
        <div class="reqs">
          <h4>Реквізити для оплати</h4>
          ${row('Отримувач', P.name || '')}
          ${row('IBAN', P.iban || '', (P.iban || '').replace(/(.{4})/g, '$1 ').trim())}
          ${row('ІПН / ЄДРПОУ', P.code || '')}
          ${row('Банк', P.bank || '')}
          ${P.mfo ? row('МФО', P.mfo) : ''}
          ${P.bankCode ? row('ЄДРПОУ банку', P.bankCode) : ''}
          ${row('Призначення платежу', purpose)}
        </div>
      </div>
      <div class="upl">
        <h4>Квитанція про передплату</h4>
        <label class="rdrop${receipt ? ' has' : ''}">
          <input type="file" id="rcpt" accept="image/*,application/pdf">
          ${receipt
            ? `${receipt.preview ? `<img src="${esc(receipt.preview)}" alt="">` : '<span class="ico">PDF</span>'}<span><b>${esc(receipt.file.name)}</b><small>Натисни, щоб замінити</small></span>`
            : `<span class="ico">+</span><span><b>Завантажити фото або PDF</b><small>Скрін чи фото квитанції, до 10 МБ</small></span>`}
        </label>
        <div class="err" id="oerr"></div>
      </div>`;
    $('#dFoot').innerHTML = `<div class="sum"><span>До сплати</span><span>${money(total())}</span></div>
      <button class="btn" type="button" id="payBtn">Надіслати замовлення</button>
      <button class="btn ghost" type="button" id="backForm">Назад</button>`;
    $('#rcpt').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      if (file.size > 10 * 1024 * 1024) { $('#oerr').textContent = 'Файл більший за 10 МБ'; return; }
      if (receipt?.preview) URL.revokeObjectURL(receipt.preview);
      receipt = { file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null };
      drawCart();
    });
  }
}

// Фото квитанції зменшуємо до 2000 px, щоб швидше завантажувалось. PDF і те, що браузер не відкриє, йде як є.
async function packReceipt(file){
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (file.type === 'application/pdf') return { blob: file, ext: 'pdf', type: 'application/pdf' };
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .88));
    if (blob) return { blob, ext: 'jpg', type: 'image/jpeg' };
  } catch {}
  const ok = ['jpg','jpeg','png','webp','heic','heif'].includes(ext) ? ext : 'jpg';
  return { blob: file, ext: ok, type: file.type || 'image/jpeg' };
}
const uuid = () => crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));

function readForm(form){
  const fd = Object.fromEntries(new FormData(form));
  const err = $('#oerr');
  if ((fd.name || '').trim().length < 2) { err.textContent = "Вкажи ім'я"; return null; }
  if ((fd.phone || '').replace(/\D/g, '').length < 9) { err.textContent = 'Вкажи номер телефону'; return null; }
  if ((fd.np || '').trim().length < 3) { err.textContent = 'Вкажи місто і відділення'; return null; }
  store.set('merch-buyer', { name: fd.name, phone: fd.phone, contact: fd.contact, np: fd.np, pay: fd.pay });
  return fd;
}

async function submitOrder(form){
  const fd = readForm(form); if (!fd) return;
  buyer = fd;
  if (fd.pay === 'prepay') { step = 'pay'; drawCart(); $('#dBody').scrollTop = 0; return; }
  placeOrder($('#sendBtn'), 'Підтвердити замовлення');
}

async function placeOrder(btn, label){
  const err = $('#oerr');
  const prepay = buyer.pay === 'prepay';
  if (prepay && !receipt) { err.textContent = 'Додай квитанцію про оплату'; return; }
  const delivery = 'Нова пошта: ' + buyer.np.trim();
  const items = lines().map(l => ({ product_id: l.id, size: l.size, qty: l.qty }));
  btn.disabled = true; btn.textContent = 'Надсилаємо…'; err.textContent = '';
  const fail = msg => { err.textContent = msg; btn.disabled = false; btn.textContent = label; };
  let num;
  if (!ready) num = 'ДЕМО';
  else {
    let path = null;
    if (prepay) {
      try {
        const r = await packReceipt(receipt.file);
        path = `r/${uuid()}.${r.ext}`;
        const { error } = await sb.storage.from('receipts').upload(path, r.blob, { contentType: r.type });
        if (error) return fail('Не вдалося завантажити квитанцію: ' + error.message);
      } catch (e) { return fail('Не вдалося завантажити квитанцію. Перевір інтернет і спробуй ще раз.'); }
    }
    const { data, error } = await sb.rpc('merch_place_order', { p_name: buyer.name, p_phone: buyer.phone, p_contact: buyer.contact, p_delivery: delivery, p_comment: buyer.comment, p_items: items, p_payment: prepay ? 'prepay' : 'cod', p_receipt: path });
    if (error) { fail(error.message); load(); return; }
    num = data;
  }
  cart = []; saveCart(); step = 'done'; receipt = null;
  if (ready) load();
  $('#dBody').innerHTML = `<div class="done"><img src="img/boar-flowers.webp" alt=""><h3>Дякуємо!</h3><p>Замовлення <b>№${esc(num)}</b> прийнято.</p><p class="note">${prepay ? 'Ми перевіримо оплату і напишемо, коли відправимо замовлення.' : esc(C.contactNote || '')}</p></div>`;
  $('#dFoot').innerHTML = `<button class="btn" type="button" data-close>Готово</button>`;
}

$('#drawer').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.rm !== undefined) { cart.splice(+t.dataset.rm, 1); saveCart(); drawCart(); }
  else if (t.dataset.cq !== undefined) { const l = cart[+t.dataset.cq]; const p = products.find(x => x.id === l.id); const mx = Math.min(20, p ? left(p, l.size) : 20); if (+t.dataset.d > 0 && l.qty >= mx) toast(`Залишилось лише ${mx} шт.`); l.qty = Math.max(1, Math.min(mx, l.qty + +t.dataset.d)); saveCart(); drawCart(); }
  else if (t.id === 'toCheckout') { step = 'form'; drawCart(); }
  else if (t.id === 'backCart') { const f = $('#orderForm'); if (f) buyer = Object.fromEntries(new FormData(f)); step = 'cart'; drawCart(); }
  else if (t.id === 'backForm') { step = 'form'; drawCart(); }
  else if (t.id === 'payBtn') placeOrder(t, 'Надіслати замовлення');
  else if (t.dataset.copy !== undefined) {
    const v = t.dataset.copy, done = () => { t.textContent = 'Скопійовано'; t.classList.add('ok'); setTimeout(() => { t.textContent = 'Копіювати'; t.classList.remove('ok'); }, 1600); };
    (navigator.clipboard?.writeText(v) || Promise.reject()).then(done, () => {
      const ta = document.createElement('textarea'); ta.value = v; document.body.append(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch { toast(v); } ta.remove();
    });
  }
});
$('#drawer').addEventListener('submit', e => { e.preventDefault(); submitOrder(e.target); });

/* ---------- open / close ---------- */
let lastFocus;
function open(sel){ lastFocus = document.activeElement; $('#scrim').classList.add('on'); const el = $(sel); el.classList.add('on'); el.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; setTimeout(() => el.querySelector('button, input')?.focus({ preventScroll: true }), 30); }
function closeAll(){ $$('.modal.on, .drawer.on').forEach(el => { el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); }); $('#scrim').classList.remove('on'); document.body.style.overflow = ''; current = null; lastFocus?.focus?.(); }

document.addEventListener('click', e => {
  if (e.target.closest('[data-close]') || e.target.id === 'scrim') { closeAll(); return; }
  const q = e.target.closest('[data-quick]'); if (q) { quickAdd(q.dataset.quick); return; }
  const h = e.target.closest('[data-hero]'); if (h && h.dataset.id) { e.preventDefault(); openProduct(h.dataset.id); return; }
  const card = e.target.closest('.card, .si'); if (card) { openProduct(card.dataset.id); return; }
  const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; renderGrid(); return; }
});
const openCart = () => { step = 'cart'; drawCart(); open('#drawer'); };
$('#cartBtn').addEventListener('click', openCart);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAll();
  if ($('#pmodal.on') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) slide(e.key === 'ArrowLeft' ? -1 : 1);
});

saveCart(); load();
}
