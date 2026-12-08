{
const { sb, ready, esc, img, money, $, $$, toast, store, C } = window.M;
let products = [], cat = 'Усі', cart = store.get('merch-cart', []), current = null, step = 'cart';

const DEMO = [
  { id:'d1', title:'Худі «Проект табір»', description:'Худі з кабанчиком і написом Project Camp.', category:'Одяг', price:1200, sizes:['S','M','L','XL'], images:['img/seed/hoodie-black.webp','img/boar.webp'] },
  { id:'d2', title:'Футболка ніжно-фіолетова', description:'Ніжно-фіолетова футболка з крилатим кабаном.', category:'Одяг', price:550, sizes:['XS','S','M','L'], images:['img/seed/tee-lilac.webp','img/flower-boar.webp'] },
  { id:'d3', title:'Футболка Project Camp', description:'Чорна футболка з червоним логотипом.', category:'Одяг', price:550, sizes:['S','M','L','XL'], images:['img/seed/tee-black.webp'] },
  { id:'d4', title:'Пляшка 500 мл', description:'Пляшка з весняним кабанчиком.', category:'Аксесуари', price:350, sizes:[], images:['img/seed/bottle.webp'] },
  { id:'d5', title:'Попсокет', description:'Попсокет з кабаном у квітах.', category:'Аксесуари', price:150, sizes:[], images:['img/seed/popsocket.webp'], sold_out:true },
];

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
  const cats = ['Усі', ...new Set(products.map(p => p.category).filter(Boolean))];
  if (!cats.includes(cat)) cat = 'Усі';
  $('#cats').innerHTML = cats.length > 2 ? cats.map(c => `<button class="chip" type="button" aria-pressed="${c === cat}" data-cat="${esc(c)}">${esc(c)}</button>`).join('') : '';
  const list = products.filter(p => cat === 'Усі' || p.category === cat);
  $('#grid').innerHTML = list.length ? list.map(p => `
    <button class="card" type="button" data-id="${esc(p.id)}">
      <div class="ph"><img loading="lazy" src="${esc(img(p.images?.[0]))}" alt=""></div>
      <div class="info">
        <h3>${esc(p.title)}</h3>
        <div class="meta"><span>${p.sold_out ? '<span class="sold">Немає в наявності</span>' : esc((p.sizes || []).join(' · ') || p.category || '')}</span><span class="price">${money(p.price)}</span></div>
      </div>
    </button>`).join('')
    : `<div class="empty" style="grid-column:1/-1"><img src="img/proj-kemp.webp" alt=""><b class="hand" style="font-size:34px">Скоро тут буде мерч</b><span class="note">Товари ще готуються. Зазирни трохи пізніше.</span></div>`;
}

/* ---------- product modal ---------- */
function openProduct(id){
  const p = products.find(x => x.id === id); if (!p) return;
  current = { p, size: (p.sizes || []).length === 1 ? p.sizes[0] : '', qty: 1 };
  const pics = (p.images || []).length ? p.images : [null];
  $('#pmodal').innerHTML = `
    <button class="x" type="button" data-close aria-label="Закрити">×</button>
    <div class="pm">
      <div class="gal">
        <div class="slides" id="slides">${pics.map((s, i) => `<div><img src="${esc(img(s))}" alt="${esc(p.title)}, фото ${i + 1}"></div>`).join('')}</div>
        ${pics.length > 1 ? `<div class="nav"><button type="button" data-step="-1" aria-label="Попереднє фото">‹</button><span class="dots">${pics.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</span><button type="button" data-step="1" aria-label="Наступне фото">›</button></div>` : ''}
      </div>
      <div class="body">
        <h2 id="pTitle">${esc(p.title)}</h2>
        <div class="price" style="font-size:26px">${money(p.price)}</div>
        ${p.description ? `<div class="desc">${esc(p.description)}</div>` : ''}
        ${(p.sizes || []).length ? `<div><div class="lbl">Розмір</div><div class="sizes" id="sizes">${p.sizes.map(s => `<button type="button" aria-pressed="${s === current.size}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
        <div><div class="lbl">Кількість</div><div class="qty"><button type="button" data-q="-1" aria-label="Менше">−</button><span id="qv">1</span><button type="button" data-q="1" aria-label="Більше">+</button></div></div>
        <div class="err" id="perr"></div>
        <button class="btn alt" type="button" id="addBtn" ${p.sold_out ? 'disabled' : ''}>${p.sold_out ? 'Немає в наявності' : 'Додати в кошик'}</button>
      </div>
    </div>`;
  open('#pmodal');
  const sl = $('#slides');
  sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); $$('.dots i', $('#pmodal')).forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
}

function slide(d){ const sl = $('#slides'); if (sl) sl.scrollBy({ left: d * sl.clientWidth, behavior: 'smooth' }); }

$('#pmodal').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || !current) return;
  if (t.dataset.size !== undefined) { current.size = t.dataset.size; $$('#sizes button').forEach(b => b.setAttribute('aria-pressed', b === t)); $('#perr').textContent = ''; }
  else if (t.dataset.q) { current.qty = Math.max(1, Math.min(20, current.qty + +t.dataset.q)); $('#qv').textContent = current.qty; }
  else if (t.dataset.step) slide(+t.dataset.step);
  else if (t.id === 'addBtn') {
    const { p, size, qty } = current;
    if ((p.sizes || []).length && !size) { $('#perr').textContent = 'Обери розмір'; return; }
    const ex = cart.find(l => l.id === p.id && l.size === size);
    if (ex) ex.qty = Math.min(20, ex.qty + qty); else cart.push({ id: p.id, size, qty });
    saveCart(); closeAll(); toast('Додано в кошик');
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
    $('#dFoot').innerHTML = `<div class="sum"><span>Разом</span><span>${money(total())}</span></div><button class="btn alt" type="button" id="toCheckout">Оформити замовлення</button>`;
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
      <button class="btn alt" type="submit" form="orderForm" id="sendBtn">Підтвердити замовлення</button>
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
  const card = e.target.closest('.card'); if (card) openProduct(card.dataset.id);
  const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; render(); }
});
$('#cartBtn').addEventListener('click', () => { step = 'cart'; drawCart(); open('#drawer'); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAll();
  if ($('#pmodal.on') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) slide(e.key === 'ArrowLeft' ? -1 : 1);
});

saveCart(); load();
}
