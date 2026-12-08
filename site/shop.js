{
const { sb, ready, esc, img, money, $, $$, toast, store, C } = window.M;
let products = [], cat = 'Усі', cart = store.get('merch-cart', []), current = null, step = 'cart';

// Демо-товари показуються лише тоді, коли база не підключена
const DEMO = [
  { id:'d1', title:'Худі «Три кабани»', description:'Чорне худі з трьома кабанами.', category:'Худі', price:1400, sizes:['S','M','L','XL'], images:['img/merch/hoodie-boars.webp'] },
  { id:'d2', title:'Худі «Project»', description:'Чорне худі з білим написом Project і кабаном.', category:'Худі', price:1400, sizes:['S','M','L','XL'], images:['img/merch/hoodie-project.webp'] },
  { id:'d3', title:'Худі «Project» червоне', description:'Чорне худі з червоним написом і лісовими кабанчиками.', category:'Худі', price:1400, sizes:['S','M','L','XL'], images:['img/merch/hoodie-red.webp'] },
  { id:'d4', title:'Реглан «Проект табір»', description:'Молочний реглан із зеленими рукавами.', category:'Футболки', price:650, sizes:['XS','S','M','L','XL'], images:['img/merch/raglan.webp'] },
  { id:'d5', title:'Футболка Project Camp чорна', description:'Чорна футболка з жовтим кабаном.', category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-black.webp'] },
  { id:'d6', title:'Футболка «проект табір»', description:'Блакитна футболка з яскравим кабаном.', category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-blue.webp'] },
  { id:'d7', title:'Футболка «Хей, кабанчику!»', description:"М'ятна футболка зі списком справ на літо.", category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-mint.webp'] },
  { id:'d8', title:'Футболка Project Camp рожева', description:'Яскраво-рожева футболка з кабаном.', category:'Футболки', price:550, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-pink.webp'] },
  { id:'d9', title:'Футболка «Шкарпетка»', description:'Молочна футболка з маленькою шкарпеткою.', category:'Футболки', price:500, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-sock.webp'] },
  { id:'d10', title:'Футболка «Лінії»', description:'Біла футболка з лінійним малюнком.', category:'Футболки', price:500, sizes:['XS','S','M','L','XL'], images:['img/merch/tee-lines.webp'] },
];

const pad = n => String(n).padStart(2, '0');
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function load(){
  if (!ready) { products = DEMO; render(); toast('Демо-режим: база ще не підключена'); return; }
  const { data, error } = await sb.from('merch_products').select('*').eq('active', true)
    .order('sort', { ascending: true }).order('created_at', { ascending: false });
  if (error) { $('#grid').innerHTML = `<div class="empty"><b>Не вдалося завантажити товари.</b><span class="note">${esc(error.message)}</span><button class="btn" onclick="location.reload()">Спробувати ще</button></div>`; return; }
  products = data;
  cart = cart.filter(l => products.some(p => p.id === l.id && !p.sold_out));
  saveCart(); render();
}

function render(){
  buildRail(); renderStats(); renderGrid();
  $('#dropInfo').textContent = `Дроп 01 · ${products.length} ${plural(products.length, 'річ', 'речі', 'речей')} на рейці`;
}

function renderStats(){
  const by = {};
  products.forEach(p => { const c = p.category || 'Інше'; by[c] = (by[c] || 0) + 1; });
  $('#stats').innerHTML = Object.entries(by).map(([c, n]) => `
    <button class="stat" type="button" data-jump="${esc(c)}"><b>${n}</b><span>${esc(c)}</span></button>`).join('');
}

function renderGrid(){
  const cats = ['Усі', ...new Set(products.map(p => p.category).filter(Boolean))];
  if (!cats.includes(cat)) cat = 'Усі';
  $('#cats').innerHTML = cats.length > 2 ? cats.map(c => `<button class="chip" type="button" aria-pressed="${c === cat}" data-cat="${esc(c)}">${esc(c)}</button>`).join('') : '';
  const list = products.filter(p => cat === 'Усі' || p.category === cat);
  $('#grid').innerHTML = list.length ? list.map(p => `
    <button class="card" type="button" data-id="${esc(p.id)}">
      <div class="ph"><img loading="lazy" src="${esc(img(p.images?.[0]))}" alt=""></div>
      <div class="info">
        <div class="meta"><span class="num">${pad(products.indexOf(p) + 1)}</span><span>${esc(p.category || '')}</span>${p.sold_out ? '<span class="sold">Немає</span>' : ''}</div>
        <div class="price">${money(p.price)}</div>
        <h3>${esc(p.title)}</h3>
        <p class="desc">${esc((p.sizes || []).length ? 'Розміри: ' + p.sizes.join(', ') : 'Один розмір')}</p>
      </div>
    </button>`).join('')
    : `<div class="empty" style="grid-column:1/-1"><img src="img/proj-kemp.webp" alt=""><h3>Рейка поки порожня</h3><span class="note">Нові речі вже готуються. Зазирни трохи пізніше.</span></div>`;
}

/* ---------- rail ---------- */
// Вішак: гачок над рейкою, плечики і дві прищіпки, на яких висить бирка з річчю
const HOOK = `<svg class="hook" viewBox="0 0 200 72" aria-hidden="true" preserveAspectRatio="xMidYMin meet">
  <path d="M100 36 C100 27 111 25 111 15 C111 7 106 3 100 3 C94 3 89 7 89 13" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M100 34 L18 62 Q8 66 14 70 L186 70 Q192 66 182 62 Z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/>
  <circle cx="100" cy="35" r="4" fill="currentColor"/>
</svg>`;
const rail = { x: 0, W: 0, speed: 38, paused: false, mode: null, tween: null };

function buildRail(){
  const track = $('#track'), el = $('#railEl');
  if (!products.length) { track.innerHTML = ''; el.style.display = 'none'; $('.railctl').style.display = 'none'; return; }
  el.style.display = ''; $('.railctl').style.display = '';
  const tag = (p, i) => `
    <button class="item${p.sold_out ? ' sold' : ''}" type="button" data-id="${esc(p.id)}" ${i >= products.length ? 'tabindex="-1" aria-hidden="true"' : ''} aria-label="${esc(p.title)}, ${esc(money(p.price))}">
      ${HOOK}
      <img class="gar" src="${esc(img(p.images?.[0]))}" alt="" draggable="false">
      <span class="ptag"><span class="num">${pad(products.indexOf(p) + 1)}</span><b>${esc(p.title)}</b><span>${p.sold_out ? 'Немає' : esc(money(p.price))}</span></span>
    </button>`;
  // Повторюємо товари, щоб рейка була довша за екран, а потім дублюємо для безшовного кола
  let base = [...products];
  track.innerHTML = base.map(tag).join('');
  const one = () => track.scrollWidth;
  let guard = 0;
  while (one() < innerWidth * 1.2 && guard++ < 12) { base = base.concat(products); track.innerHTML = base.map(tag).join(''); }
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  rail.W = track.scrollWidth + gap;
  track.innerHTML = base.concat(base).map((p, i) => tag(p, i)).join('');
  rail.x = 0; place();
}

function place(){
  if (rail.W) rail.x = ((rail.x % rail.W) - rail.W) % rail.W;
  $('#track').style.transform = `translate3d(${rail.x}px,0,0)`;
}

let last = performance.now();
function tick(t){
  const dt = Math.min(64, t - last) / 1000; last = t;
  if (rail.tween) {
    const k = Math.min(1, (t - rail.tween.t0) / 380), e = 1 - (1 - k) ** 3;
    rail.x = rail.tween.from + rail.tween.d * e; if (k >= 1) rail.tween = null; place();
  } else if (!rail.paused && !rail.mode && !reduce && !document.hidden && !$('.modal.on, .drawer.on')) {
    rail.x -= rail.speed * dt; place();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

function nudge(dir){
  const it = $('#track .item'); if (!it) return;
  const step = it.offsetWidth + (parseFloat(getComputedStyle($('#track')).columnGap) || 0);
  rail.tween = { from: rail.x, d: -dir * step, t0: performance.now() };
}
$('#prev').onclick = () => nudge(-1);
$('#next').onclick = () => nudge(1);

const railEl = $('#railEl');
railEl.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest('.item')) rail.paused = true; });
railEl.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget?.closest?.('.item')) rail.paused = false; });

let drag = null, suppressClick = false;
railEl.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  drag = { sx: e.clientX, sy: e.clientY, x0: rail.x, item: e.target.closest('.item'), type: e.pointerType, id: e.pointerId };
  rail.tween = null;
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!rail.mode) {
    if (Math.hypot(dx, dy) < 7) return;
    if (drag.type === 'mouse' && drag.item && Math.abs(dy) > Math.abs(dx)) startLift(drag.item);
    else if (Math.abs(dx) >= Math.abs(dy)) { rail.mode = 'scroll'; railEl.classList.add('dragging'); try { railEl.setPointerCapture(e.pointerId); } catch {} }
    else { drag = null; return; }
  }
  if (rail.mode === 'scroll') { rail.x = drag.x0 + dx; place(); }
  else if (rail.mode === 'lift') moveLift(e.clientX, e.clientY);
});
const endDrag = e => {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  if (rail.mode) suppressClick = true;
  if (rail.mode === 'lift') endLift();
  rail.mode = null; drag = null; railEl.classList.remove('dragging');
  setTimeout(() => suppressClick = false, 0);
};
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

let ghost = null, overBag = false;
function startLift(item){
  rail.mode = 'lift';
  ghost = document.createElement('div'); ghost.className = 'ghostdrag';
  ghost.innerHTML = `<img src="${esc(item.querySelector('img').src)}" alt="">`;
  ghost.dataset.id = item.dataset.id;
  document.body.appendChild(ghost);
  $('#dropzone').classList.add('on');
}
function hit(el, x, y){ const r = el.getBoundingClientRect(); return x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12; }
function moveLift(x, y){
  ghost.style.left = x + 'px'; ghost.style.top = y + 'px';
  overBag = hit($('#dropzone'), x, y) || hit($('#cartBtn'), x, y);
  $('#dropzone').classList.toggle('over', overBag); $('#cartBtn').classList.toggle('over', overBag);
}
function endLift(){
  const id = ghost?.dataset.id;
  ghost?.remove(); ghost = null;
  $('#dropzone').classList.remove('on', 'over'); $('#cartBtn').classList.remove('over');
  if (overBag && id) quickAdd(id);
  overBag = false;
}

function quickAdd(id){
  const p = products.find(x => x.id === id); if (!p) return;
  if (p.sold_out) { toast('Цієї речі зараз немає'); return; }
  if ((p.sizes || []).length > 1) { openProduct(id, 'Обери розмір, і річ полетить у кошик'); return; }
  addLine(p, p.sizes?.[0] || '', 1);
}
function addLine(p, size, qty){
  const ex = cart.find(l => l.id === p.id && l.size === size);
  if (ex) ex.qty = Math.min(20, ex.qty + qty); else cart.push({ id: p.id, size, qty });
  saveCart(); toast(`${p.title}${size ? ', ' + size : ''} у кошику`);
  const b = $('#cartBtn'); b.classList.add('hot'); setTimeout(() => b.classList.remove('hot'), 500);
}

/* ---------- product modal ---------- */
function openProduct(id, hint){
  const p = products.find(x => x.id === id); if (!p) return;
  const idx = products.indexOf(p);
  current = { p, size: (p.sizes || []).length === 1 ? p.sizes[0] : '', qty: 1 };
  const pics = (p.images || []).length ? p.images : [null];
  $('#pmodal').innerHTML = `
    <div class="pm">
      <div class="gal">
        <div class="slides" id="slides">${pics.map((s, i) => `<div><img src="${esc(img(s))}" alt="${esc(p.title)}, фото ${i + 1}"></div>`).join('')}</div>
        <span class="cap" id="cap">Фото 1 / ${pics.length}</span>
        ${pics.length > 1 ? `<div class="nav"><button type="button" data-step="-1" aria-label="Попереднє фото">‹</button><button type="button" data-step="1" aria-label="Наступне фото">›</button></div>` : ''}
      </div>
      ${pics.length > 1 ? `<div class="thumbs">${pics.map((s, i) => `<button type="button" data-th="${i}" class="${i ? '' : 'on'}" aria-label="Фото ${i + 1}"><b>${pad(i + 1)}</b><img src="${esc(img(s))}" alt=""></button>`).join('')}</div>` : ''}
      <div class="body">
        <div class="ctr"><span>${pad(idx + 1)} / ${pad(products.length)} · ${esc(p.category || '')}</span>
          <div class="arrows"><button type="button" data-pp="-1" aria-label="Попередня річ">←</button><button type="button" data-pp="1" aria-label="Наступна річ">→</button><button class="x" type="button" data-close aria-label="Закрити">×</button></div></div>
        <h2 id="pTitle">${esc(p.title)}</h2>
        <div class="price" style="font-size:24px">${money(p.price)}</div>
        ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
        ${(p.sizes || []).length ? `<div><div class="lbl">Розмір</div><div class="sizes" id="sizes">${p.sizes.map(s => `<button type="button" aria-pressed="${s === current.size}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
        <div><div class="lbl">Кількість</div><div class="qty"><button type="button" data-q="-1" aria-label="Менше">−</button><span id="qv">1</span><button type="button" data-q="1" aria-label="Більше">+</button></div></div>
        <div class="err" id="perr">${esc(hint || '')}</div>
        <button class="btn" type="button" id="addBtn" ${p.sold_out ? 'disabled' : ''}>${p.sold_out ? 'Немає в наявності' : 'Покласти в кошик'}</button>
      </div>
    </div>`;
  if (!$('#pmodal').classList.contains('on')) open('#pmodal');
  const sl = $('#slides');
  sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); $('#cap').textContent = `Фото ${i + 1} / ${pics.length}`; $$('.thumbs button').forEach((b, k) => b.classList.toggle('on', k === i)); }, { passive: true });
}

function slide(d){ const sl = $('#slides'); if (sl) sl.scrollBy({ left: d * sl.clientWidth, behavior: 'smooth' }); }

$('#pmodal').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !current) return;
  if (t.dataset.size !== undefined) { current.size = t.dataset.size; $$('#sizes button').forEach(b => b.setAttribute('aria-pressed', b === t)); $('#perr').textContent = ''; }
  else if (t.dataset.q) { current.qty = Math.max(1, Math.min(20, current.qty + +t.dataset.q)); $('#qv').textContent = current.qty; }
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
  } else {
    const f = store.get('merch-buyer', {});
    $('#dBody').innerHTML = `
      <form class="form" id="orderForm" novalidate>
        <label>Ім'я та прізвище<input name="name" autocomplete="name" required value="${esc(f.name)}"></label>
        <label>Телефон<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required placeholder="+380" value="${esc(f.phone)}"></label>
        <label>Телеграм або інстаграм<input name="contact" placeholder="@нік" value="${esc(f.contact)}"></label>
        <div><div class="lbl">Як отримати</div><div class="radio">
          <label><input type="radio" name="how" value="pickup" ${f.how !== 'np' ? 'checked' : ''}>Самовивіз</label>
          <label><input type="radio" name="how" value="np" ${f.how === 'np' ? 'checked' : ''}>Нова пошта</label></div></div>
        <label id="npRow" ${f.how === 'np' ? '' : 'hidden'}>Місто і відділення Нової пошти<input name="np" value="${esc(f.np)}" placeholder="Київ, відділення 12"></label>
        <label>Коментар<textarea name="comment" placeholder="Побажання, зручний час для дзвінка"></textarea></label>
        <p class="note">${esc(C.contactNote || '')}</p>
        <div class="err" id="oerr"></div>
      </form>`;
    $('#dFoot').innerHTML = `<div class="sum"><span>До сплати</span><span>${money(total())}</span></div>
      <button class="btn" type="submit" form="orderForm" id="sendBtn">Підтвердити замовлення</button>
      <button class="btn ghost" type="button" id="backCart">Назад до кошика</button>`;
  }
}

async function submitOrder(form){
  const fd = Object.fromEntries(new FormData(form));
  const err = $('#oerr');
  if (fd.name.trim().length < 2) { err.textContent = "Вкажи ім'я"; return; }
  if (fd.phone.replace(/\D/g, '').length < 9) { err.textContent = 'Вкажи номер телефону'; return; }
  if (fd.how === 'np' && fd.np.trim().length < 3) { err.textContent = 'Вкажи місто і відділення'; return; }
  store.set('merch-buyer', { name: fd.name, phone: fd.phone, contact: fd.contact, how: fd.how, np: fd.np });
  const delivery = fd.how === 'np' ? 'Нова пошта: ' + fd.np.trim() : 'Самовивіз';
  const items = lines().map(l => ({ product_id: l.id, size: l.size, qty: l.qty }));
  const btn = $('#sendBtn'); btn.disabled = true; btn.textContent = 'Надсилаємо…'; err.textContent = '';
  let num;
  if (!ready) num = 'ДЕМО';
  else {
    const { data, error } = await sb.rpc('merch_place_order', { p_name: fd.name, p_phone: fd.phone, p_contact: fd.contact, p_delivery: delivery, p_comment: fd.comment, p_items: items });
    if (error) { err.textContent = error.message; btn.disabled = false; btn.textContent = 'Підтвердити замовлення'; return; }
    num = data;
  }
  cart = []; saveCart(); step = 'done';
  $('#dBody').innerHTML = `<div class="done"><img src="img/boar-flowers.webp" alt=""><h3>Дякуємо!</h3><p>Замовлення <b>№${esc(num)}</b> прийнято.</p><p class="note">${esc(C.contactNote || '')}</p></div>`;
  $('#dFoot').innerHTML = `<button class="btn" type="button" data-close>Готово</button>`;
}

$('#drawer').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.rm !== undefined) { cart.splice(+t.dataset.rm, 1); saveCart(); drawCart(); }
  else if (t.dataset.cq !== undefined) { const l = cart[+t.dataset.cq]; l.qty = Math.max(1, Math.min(20, l.qty + +t.dataset.d)); saveCart(); drawCart(); }
  else if (t.id === 'toCheckout') { step = 'form'; drawCart(); }
  else if (t.id === 'backCart') { step = 'cart'; drawCart(); }
});
$('#drawer').addEventListener('change', e => { if (e.target.name === 'how') $('#npRow').hidden = e.target.value !== 'np'; });
$('#drawer').addEventListener('submit', e => { e.preventDefault(); submitOrder(e.target); });

/* ---------- open / close ---------- */
let lastFocus;
function open(sel){ lastFocus = document.activeElement; $('#scrim').classList.add('on'); const el = $(sel); el.classList.add('on'); el.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; setTimeout(() => el.querySelector('button, input')?.focus(), 30); }
function closeAll(){ $$('.modal.on, .drawer.on').forEach(el => { el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); }); $('#scrim').classList.remove('on'); document.body.style.overflow = ''; current = null; lastFocus?.focus?.(); }

document.addEventListener('click', e => {
  if (e.target.closest('[data-close]') || e.target.id === 'scrim') { closeAll(); return; }
  const card = e.target.closest('.card, .item'); if (card) { if (!suppressClick) openProduct(card.dataset.id); return; }
  const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; renderGrid(); return; }
  const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); cat = j.dataset.jump; renderGrid(); $('#shop').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
});
const openCart = () => { step = 'cart'; drawCart(); open('#drawer'); };
$('#cartBtn').addEventListener('click', openCart);
$('#openCart2').addEventListener('click', openCart);
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (products.length) buildRail(); }, 200); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAll();
  if ($('#pmodal.on') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) slide(e.key === 'ArrowLeft' ? -1 : 1);
  if (e.key === 'Escape' && ghost) { overBag = false; endDrag(); }
});

saveCart(); load();
}
