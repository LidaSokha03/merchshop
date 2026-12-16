{
const { sb, ready, esc, img, money, $, $$, toast, C } = window.M;
const app = $('#app');
const SIZE_PRESETS = ['XS','S','M','L','XL','XXL','3XL','One size'];
const STATUSES = { new:'Нове', confirmed:'Підтверджено', paid:'Оплачено', sent:'Відправлено', done:'Виконано', cancelled:'Скасовано' };
const recovering = /type=recovery/.test(location.hash);
let tab = 'products', products = [], orders = [], ofilter = 'active', me = null, ed = null;

if (!ready) {
  app.innerHTML = `<div class="login"><img src="img/proj-kemp.webp" alt=""><h1>База не підключена</h1><p>Впиши Project URL і publishable key у файл <b>config.js</b>, а потім онови сторінку.</p></div>`;
} else init();

async function init(){
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.reload(); if (ev === 'PASSWORD_RECOVERY') newPasswordView(); });
  if (recovering && session) return newPasswordView();
  if (!session) return loginView();
  me = session.user;
  const { data: isAdmin, error } = await sb.rpc('is_merch_admin');
  $('#logout').hidden = false;
  if (error) { app.innerHTML = `<div class="login"><h1>Помилка</h1><p>${esc(error.message)}</p><p class="note">Перевір, чи виконано SQL-файл у Supabase.</p></div>`; return; }
  if (!isAdmin) { app.innerHTML = `<div class="login"><img src="img/pink-boar.webp" alt=""><h1>Ще не адмін</h1><p>Ти увійшла як <b>${esc(me.email)}</b>. Попроси когось з адмінів додати цей email у розділі «Адміни».</p></div>`; return; }
  shell();
}
$('#logout').addEventListener('click', () => sb.auth.signOut());

/* ---------- login ---------- */
function loginView(mode = 'in'){
  app.innerHTML = `
    <form class="login form" id="lf" novalidate>
      <img src="img/boar-flowers.webp" alt="">
      <h1>${mode === 'in' ? 'Вхід в адмінку' : 'Реєстрація'}</h1>
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Пароль<input name="password" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" minlength="6" required></label>
      ${mode === 'up' ? '<p class="note">Перша людина, яка зареєструється, автоматично стає адміном. Інших адмінів потім додають у розділі «Адміни».</p>' : ''}
      <div class="err" id="lerr"></div>
      <button class="btn alt" type="submit">${mode === 'in' ? 'Увійти' : 'Зареєструватися'}</button>
      <button class="link" type="button" id="swap">${mode === 'in' ? 'Ще немає акаунта? Зареєструватися' : 'Вже є акаунт? Увійти'}</button>
      ${mode === 'in' ? '<button class="link" type="button" id="forgot">Забула пароль?</button>' : ''}
    </form>`;
  $('#swap').onclick = () => loginView(mode === 'in' ? 'up' : 'in');
  if ($('#forgot')) $('#forgot').onclick = resetView;
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.target));
    const err = $('#lerr'); err.textContent = '';
    if (!email || password.length < 6) { err.textContent = 'Email і пароль від 6 символів'; return; }
    const fn = mode === 'in' ? sb.auth.signInWithPassword({ email, password }) : sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } });
    const { data, error } = await fn;
    if (error) { err.textContent = error.message === 'Invalid login credentials' ? 'Невірний email або пароль' : error.message; return; }
    if (mode === 'up' && !data.session) { app.innerHTML = `<div class="login"><img src="img/heart.webp" alt=""><h1>Перевір пошту</h1><p>Ми надіслали лист на <b>${esc(email)}</b>. Підтверди адресу і повертайся сюди, щоб увійти.</p></div>`; return; }
    location.reload();
  };
}

function resetView(){
  app.innerHTML = `
    <form class="login form" id="rf" novalidate>
      <img src="img/heart.webp" alt="">
      <h1>Новий пароль</h1>
      <p class="note">Впиши email від адмінки. Ми надішлемо лист з посиланням, де можна задати новий пароль.</p>
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <div class="err" id="rerr"></div>
      <button class="btn alt" type="submit">Надіслати лист</button>
      <button class="link" type="button" id="back">Назад до входу</button>
    </form>`;
  $('#back').onclick = () => loginView();
  $('#rf').onsubmit = async e => {
    e.preventDefault();
    const email = new FormData(e.target).get('email').trim();
    if (!email) { $('#rerr').textContent = 'Впиши email'; return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
    if (error) { $('#rerr').textContent = error.message; return; }
    app.innerHTML = `<div class="login"><img src="img/heart.webp" alt=""><h1>Перевір пошту</h1><p>Якщо <b>${esc(email)}</b> є серед акаунтів, туди прийде лист. Відкрий посилання з листа, і тут з'явиться поле для нового пароля.</p></div>`;
  };
}

function newPasswordView(){
  $('#logout').hidden = true;
  app.innerHTML = `
    <form class="login form" id="nf" novalidate>
      <img src="img/heart.webp" alt="">
      <h1>Задай новий пароль</h1>
      <label>Новий пароль<input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
      <div class="err" id="nerr"></div>
      <button class="btn alt" type="submit">Зберегти пароль</button>
    </form>`;
  $('#nf').onsubmit = async e => {
    e.preventDefault();
    const password = new FormData(e.target).get('password');
    if (password.length < 6) { $('#nerr').textContent = 'Пароль від 6 символів'; return; }
    const { error } = await sb.auth.updateUser({ password });
    if (error) { $('#nerr').textContent = error.message; return; }
    history.replaceState(null, '', location.pathname);
    toast('Пароль змінено'); setTimeout(() => location.reload(), 600);
  };
}

/* ---------- shell ---------- */
function shell(){
  app.innerHTML = `<div class="adm">
    <div class="tabs" role="tablist">
      <button class="chip" data-tab="products" type="button">Товари</button>
      <button class="chip" data-tab="orders" type="button">Замовлення <span class="count" id="newCount" hidden></span></button>
      <button class="chip" data-tab="gallery" type="button">Галерея</button>
      <button class="chip" data-tab="admins" type="button">Адміни</button>
    </div>
    <div id="view"></div></div>`;
  $$('[data-tab]').forEach(b => b.onclick = () => show(b.dataset.tab));
  const h = location.hash.slice(1);
  show(['products','orders','gallery','admins'].includes(h) ? h : 'products');
  refreshNew();
}
function show(t){
  tab = t; history.replaceState(null, '', '#' + t);
  $$('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  ({ products: loadProducts, orders: loadOrders, gallery: loadGallery, admins: loadAdmins })[t]();
}
async function refreshNew(){
  const { count } = await sb.from('merch_orders').select('id', { count: 'exact', head: true }).eq('status', 'new');
  const c = $('#newCount'); if (c) { c.hidden = !count; c.textContent = count || ''; }
}

/* ---------- products ---------- */
async function loadProducts(){
  const v = $('#view'); v.innerHTML = '<p class="note">Завантаження…</p>';
  const { data, error } = await sb.from('merch_products').select('*').order('sort').order('created_at', { ascending: false });
  if (error) { v.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  products = data;
  v.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:14px">
      <h1 style="font-size:clamp(28px,3.4vw,40px)">Товари <span class="note" style="font-size:15px;text-transform:none;font-weight:500;letter-spacing:0">${products.filter(p => p.active).length} у магазині з ${products.length}</span></h1>
      <button class="btn alt" type="button" id="addP">+ Новий товар</button>
    </div>
    <div class="rows">${products.length ? products.map(p => `
      <div class="row">
        <img src="${esc(img(p.images?.[0]))}" alt="">
        <div><div class="t">${esc(p.title)}</div>
          <div class="s">${esc(p.category)} · ${p.sizes?.length ? esc(p.sizes.join(', ')) : 'без розміру'} · ${p.images?.length || 0} фото</div>
          ${p.stock ? `<div class="s">Залишок: ${Object.entries(p.stock).map(([k, v]) => (k ? esc(k) + ' — ' : '') + esc(v)).join(' · ')}</div>` : ''}
          <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap"><span class="pill ${p.active ? 'on' : 'off'}">${p.active ? 'У магазині' : 'Приховано'}</span>${p.sold_out ? '<span class="pill">Немає в наявності</span>' : ''}</div></div>
        <span class="price">${p.compare_price > p.price ? `<s class="note">${money(p.compare_price)}</s> ` : ''}${money(p.price)}</span>
        <button class="btn ghost small" type="button" data-edit="${esc(p.id)}">Редагувати</button>
      </div>`).join('') : `<div class="empty"><img src="img/proj-kemp.webp" alt=""><b>Ще немає товарів</b><span class="note">Додай перший товар кнопкою вище.</span></div>`}</div>`;
  $('#addP').onclick = () => editor(null);
  $$('[data-edit]').forEach(b => b.onclick = () => editor(products.find(p => p.id === b.dataset.edit)));
}

function editor(p){
  ed = {
    id: p?.id || null,
    images: (p?.images || []).map(path => ({ path })),
    removed: [],
    sizes: [...(p?.sizes || [])],
    stock: p?.stock && typeof p.stock === 'object' ? { ...p.stock } : null,
    hadStock: !!p?.stock,
    hadSale: p?.compare_price != null
  };
  const onSale = p?.compare_price != null && p.compare_price > p.price;
  const regular = onSale ? p.compare_price : p?.price;
  const pct0 = onSale ? Math.round((1 - p.price / p.compare_price) * 100) : '';
  const cats = [...new Set(products.map(x => x.category).filter(Boolean).concat(['Одяг', 'Аксесуари', 'Наліпки']))];
  $('#emodal').innerHTML = `
    <button class="x" type="button" data-close aria-label="Закрити">×</button>
    <form class="editor form" id="ef" style="padding:clamp(18px,3vw,32px)" novalidate>
      <h2 id="eTitle" style="font-size:44px">${p ? 'Редагувати товар' : 'Новий товар'}</h2>
      <label>Назва<input name="title" required maxlength="120" value="${esc(p?.title)}" placeholder="Худі «Проект табір»"></label>
      <div class="two">
        <label>Ціна, ${esc(C.currency || '₴')}<input name="price" type="number" min="0" step="1" inputmode="numeric" required value="${esc(regular ?? '')}"></label>
        <label>Категорія<input name="category" list="catlist" value="${esc(p?.category || 'Одяг')}"><datalist id="catlist">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      </div>
      <div class="salebox">
        <label class="switch"><input type="checkbox" id="hasSale" ${onSale ? 'checked' : ''}>Додати знижку</label>
        <div class="two" id="saleFields" ${onSale ? '' : 'hidden'}>
          <label>Нова ціна, ${esc(C.currency || '₴')}<input name="sale_price" type="number" min="0" step="1" inputmode="numeric" value="${esc(onSale ? p.price : '')}"></label>
          <label>Знижка, %<input name="sale_pct" type="number" min="1" max="99" step="1" inputmode="numeric" value="${esc(pct0)}"></label>
        </div>
      </div>
      <label>Опис<textarea name="description" placeholder="Матеріал, посадка, принт">${esc(p?.description)}</textarea></label>
      <div><div class="lbl">Розміри <span class="note">(нічого не обрано = товар без розміру)</span></div>
        <div class="sizechips" id="sizes"></div></div>
      <div><div class="lbl">Скільки є, шт. <span class="note">(після кожного замовлення стає менше саме; при скасуванні замовлення повертається)</span></div>
        <label class="switch" style="margin-bottom:10px"><input type="checkbox" id="trackStock" ${ed.stock ? 'checked' : ''}>Рахувати залишок</label>
        <div class="stockgrid" id="stock"></div></div>
      <div><div class="lbl">Фото <span class="note">(перше фото — обкладинка; стрілками можна міняти порядок)</span></div>
        <div class="photos" id="photos"></div>
        <input type="file" id="files" accept="image/*" multiple hidden></div>
      <div class="two">
        <label class="switch"><input type="checkbox" name="active" ${p?.active ? 'checked' : ''}>Показувати в магазині</label>
        <label class="switch"><input type="checkbox" name="sold_out" ${p?.sold_out ? 'checked' : ''}>Немає в наявності</label>
      </div>
      <label style="max-width:200px">Порядок у списку<input name="sort" type="number" step="1" value="${esc(p?.sort ?? 0)}"></label>
      <div class="err" id="eerr"></div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between">
        <button class="btn alt" type="submit" id="saveBtn">Зберегти</button>
        ${p ? '<button class="btn ghost" type="button" id="delBtn">Видалити товар</button>' : ''}
      </div>
    </form>`;
  drawSizes(); drawPhotos();
  const fEl = n => $(`input[name=${n}]`, $('#emodal'));
  const reg = () => parseInt(fEl('price').value, 10);
  $('#hasSale').onchange = e => { $('#saleFields').hidden = !e.target.checked; if (e.target.checked) fEl('sale_pct').focus(); };
  fEl('sale_pct').oninput = () => { const k = parseFloat(fEl('sale_pct').value); if (reg() > 0 && k > 0 && k < 100) fEl('sale_price').value = Math.round(reg() * (1 - k / 100)); };
  fEl('sale_price').oninput = () => { const v = parseInt(fEl('sale_price').value, 10); if (reg() > 0 && v >= 0 && v < reg()) fEl('sale_pct').value = Math.round((1 - v / reg()) * 100); };
  fEl('price').addEventListener('input', () => { if ($('#hasSale').checked) fEl('sale_pct').oninput(); });
  $('#trackStock').onchange = e => { ed.stock = e.target.checked ? (ed.stock || {}) : null; drawStock(); };
  $('#scrim').classList.add('on'); $('#emodal').classList.add('on'); document.body.style.overflow = 'hidden';
  $('input[name=title]', $('#emodal')).focus();
  $('#files').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  $('#ef').onsubmit = e => { e.preventDefault(); save(e.target); };
  const del = $('#delBtn');
  if (del) del.onclick = async () => {
    if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'Точно видалити? Натисни ще раз'; return; }
    del.disabled = true;
    const { error } = await sb.from('merch_products').delete().eq('id', ed.id);
    if (error) { $('#eerr').textContent = error.message; del.disabled = false; return; }
    const paths = ed.images.filter(i => i.path && !/^(https?:|img\/)/.test(i.path)).map(i => i.path).concat(ed.removed);
    if (paths.length) await sb.storage.from(C.bucket).remove(paths);
    closeEd(); toast('Товар видалено'); loadProducts();
  };
}

function drawSizes(){
  const all = [...new Set(SIZE_PRESETS.concat(ed.sizes))];
  $('#sizes').innerHTML = all.map(s => `<button type="button" aria-pressed="${ed.sizes.includes(s)}" data-s="${esc(s)}">${esc(s)}</button>`).join('')
    + `<input id="customSize" placeholder="Свій розмір" maxlength="20"><button type="button" id="addSize">Додати</button>`;
  $$('#sizes [data-s]').forEach(b => b.onclick = () => {
    const s = b.dataset.s;
    ed.sizes = ed.sizes.includes(s) ? ed.sizes.filter(x => x !== s) : all.filter(x => x === s || ed.sizes.includes(x));
    drawSizes();
  });
  const add = () => { const v = $('#customSize').value.trim(); if (v && !ed.sizes.includes(v)) { ed.sizes.push(v); drawSizes(); } };
  $('#addSize').onclick = add;
  $('#customSize').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  drawStock();
}

function drawStock(){
  const box = $('#stock'); if (!box) return;
  if (!ed.stock) { box.innerHTML = '<span class="note">Не рахується: товар можна замовляти без обмежень.</span>'; return; }
  const keys = ed.sizes.length ? ed.sizes : [''];
  box.innerHTML = keys.map(k => `<label>${k ? esc(k) : 'Штук'}<input type="number" min="0" step="1" inputmode="numeric" data-st="${esc(k)}" value="${esc(ed.stock[k] ?? '')}" placeholder="0"></label>`).join('');
  $$('#stock [data-st]').forEach(i => i.oninput = () => { ed.stock[i.dataset.st] = i.value === '' ? '' : Math.max(0, parseInt(i.value, 10) || 0); });
}

function drawPhotos(){
  const n = ed.images.length;
  $('#photos').innerHTML = ed.images.map((im, i) => `
    <div class="photo">
      <img src="${esc(im.preview || img(im.path))}" alt="Фото ${i + 1}">
      ${i === 0 ? '<span class="cover">Обкладинка</span>' : ''}
      <div class="bar">
        <button type="button" data-mv="${i}" data-d="-1" aria-label="Раніше" ${i === 0 ? 'disabled' : ''}>←</button>
        <button type="button" data-del="${i}" aria-label="Видалити фото">✕</button>
        <button type="button" data-mv="${i}" data-d="1" aria-label="Пізніше" ${i === n - 1 ? 'disabled' : ''}>→</button>
      </div>
    </div>`).join('') + `<div class="drop" id="drop" role="button" tabindex="0">+ Додати фото<br><span class="note">або перетягни сюди</span></div>`;
  const drop = $('#drop');
  drop.onclick = () => $('#files').click();
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#files').click(); } };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };
  $$('#photos [data-mv]').forEach(b => b.onclick = () => {
    const i = +b.dataset.mv, j = i + +b.dataset.d; [ed.images[i], ed.images[j]] = [ed.images[j], ed.images[i]]; drawPhotos();
  });
  $$('#photos [data-del]').forEach(b => b.onclick = () => {
    const [im] = ed.images.splice(+b.dataset.del, 1);
    if (im.path && !/^(https?:|img\/)/.test(im.path)) ed.removed.push(im.path);
    drawPhotos();
  });
}

function addFiles(list){
  [...list].filter(f => f.type.startsWith('image/')).forEach(file => ed.images.push({ file, preview: URL.createObjectURL(file) }));
  drawPhotos();
}

// Повторює запит, якщо зв'язок з базою на мить обірвався (Failed to fetch)
const netErr = e => /failed to fetch|networkerror|load failed|network request failed/i.test(String(e?.message || e || ''));
async function retry(fn, tries = 3){
  let last;
  for (let i = 0; i < tries; i++) {
    try { const r = await fn(); if (r?.error && netErr(r.error)) { last = r.error; } else return r; }
    catch (e) { if (!netErr(e)) throw e; last = e; }
    await new Promise(r => setTimeout(r, 800 * (i + 1)));
  }
  return { error: last };
}
const friendly = e => netErr(e) ? "Немає зв'язку з базою. Перевір інтернет, вимкни VPN або блокувальник реклами для цього сайту і натисни «Зберегти» ще раз. Уже завантажені фото збережуться." : (e?.message || String(e));

// Зменшує фото до 1600px і стискає в WebP, щоб сайт вантажився швидко
async function shrink(file){
  if (file.type === 'image/gif') return { blob: file, ext: 'gif', type: file.type };
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const ctx = cv.getContext('2d');
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.86));
    if (blob && blob.type === 'image/webp') return { blob, ext: 'webp', type: 'image/webp' };
  } catch {}
  return { blob: file, ext: (file.name.split('.').pop() || 'jpg').toLowerCase(), type: file.type };
}

async function save(form){
  const fd = new FormData(form), err = $('#eerr'), btn = $('#saveBtn');
  const title = fd.get('title').trim(), price = parseInt(fd.get('price'), 10);
  if (!title) { err.textContent = 'Вкажи назву'; return; }
  if (!(price >= 0)) { err.textContent = 'Вкажи ціну'; return; }
  const sale = $('#hasSale').checked, salePrice = parseInt(fd.get('sale_price'), 10);
  if (sale && !(salePrice >= 0 && salePrice < price)) { err.textContent = 'Нова ціна має бути меншою за звичайну'; return; }
  btn.disabled = true; err.textContent = '';
  const id = ed.id || crypto.randomUUID();
  try {
    const paths = [];
    for (let i = 0; i < ed.images.length; i++) {
      const im = ed.images[i];
      if (!im.file) { paths.push(im.path); continue; }
      btn.textContent = `Завантажуємо фото ${i + 1} з ${ed.images.length}…`;
      const { blob, ext, type } = await shrink(im.file);
      let path;
      // Без upsert: він вимагає ще й права читати storage, якого в адмінів немає (звідси «row-level security»)
      const { error } = await retry(() => { path = `products/${id}/${Date.now()}-${i}.${ext}`; return sb.storage.from(C.bucket).upload(path, blob, { contentType: type, cacheControl: '31536000' }); });
      if (error) throw error;
      im.path = path; delete im.file; paths.push(path);
    }
    btn.textContent = 'Зберігаємо…';
    const row = {
      id, title, price: sale ? salePrice : price, compare_price: sale ? price : null,
      category: fd.get('category').trim() || 'Інше',
      description: fd.get('description').trim(),
      sizes: ed.sizes, images: paths,
      stock: ed.stock ? Object.fromEntries((ed.sizes.length ? ed.sizes : ['']).map(k => [k, Math.max(0, parseInt(ed.stock[k], 10) || 0)])) : null,
      active: !!fd.get('active'), sold_out: !!fd.get('sold_out'),
      sort: parseInt(fd.get('sort'), 10) || 0
    };
    if (row.stock === null && !ed.hadStock) delete row.stock;
    if (row.compare_price === null && !ed.hadSale) delete row.compare_price; // працює і до запуску discount.sql // працює і до запуску stock.sql
    const { error } = await retry(() => sb.from('merch_products').upsert(row));
    if (error) throw error;
    if (ed.removed.length) await sb.storage.from(C.bucket).remove(ed.removed);
    closeEd(); toast('Збережено'); loadProducts();
  } catch (e) {
    err.textContent = friendly(e); btn.disabled = false; btn.textContent = 'Зберегти';
  }
}

function closeEd(){ $('#emodal').classList.remove('on'); $('#scrim').classList.remove('on'); document.body.style.overflow = ''; ed = null; }
document.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target.id === 'scrim') closeEd(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ed) closeEd(); });

/* ---------- orders ---------- */
async function loadOrders(){
  const v = $('#view'); v.innerHTML = '<p class="note">Завантаження…</p>';
  const { data, error } = await sb.from('merch_orders').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) { v.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  orders = data;
  // посилання на квитанції (діють годину)
  const paths = orders.map(o => o.receipt_path).filter(Boolean);
  receiptUrls = {};
  if (paths.length) {
    const { data: urls } = await sb.storage.from('receipts').createSignedUrls(paths, 3600);
    (urls || []).forEach(u => { if (u.signedUrl) receiptUrls[u.path] = u.signedUrl; });
  }
  drawOrders();
  cleanReceipts();
}
let receiptUrls = {}, cleaned = false;
// Квитанції зберігаються місяць: старші видаляються, коли адмін відкриває замовлення
async function cleanReceipts(){
  if (cleaned) return; cleaned = true;
  try {
    const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
    const { data: files } = await sb.storage.from('receipts').list('r', { limit: 1000, sortBy: { column: 'created_at', order: 'asc' } });
    const old = (files || []).filter(f => f.name && f.created_at && Date.parse(f.created_at) < cutoff).map(f => 'r/' + f.name);
    if (old.length) await sb.storage.from('receipts').remove(old);
    const { data: stale } = await sb.from('merch_orders').select('id').not('receipt_path', 'is', null).lt('created_at', new Date(cutoff).toISOString());
    if (stale?.length) await sb.from('merch_orders').update({ receipt_path: null }).in('id', stale.map(o => o.id));
  } catch {}
}
function drawOrders(){
  const f = { active: o => !['done','cancelled'].includes(o.status), all: () => true, prepay: o => o.payment === 'prepay', cod: o => o.payment !== 'prepay', ...Object.fromEntries(Object.keys(STATUSES).map(s => [s, o => o.status === s])) };
  const list = orders.filter(f[ofilter]);
  const sum = list.filter(o => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0);
  $('#view').innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:14px">
      <h1 style="font-size:clamp(28px,3.4vw,40px)">Замовлення</h1>
      <label class="form" style="display:flex;gap:8px;align-items:center;font-weight:700">Показати
        <select id="of">${[['active','Активні'],['all','Усі'],['prepay','Передплата'],['cod','Накладений платіж'],...Object.entries(STATUSES)].map(([k, t]) => `<option value="${k}" ${k === ofilter ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    </div>
    <p class="note">${list.length} замовлень на ${money(sum)}</p>
    <div class="rows">${list.length ? list.map(o => `
      <div class="order">
        <div class="hd"><b>№${esc(o.number)} · ${esc(o.name)}</b><span class="pills">${o.payment === 'prepay' ? '<span class="pill pay-pre">Передплата</span>' : '<span class="pill pay-cod">Накладений платіж</span>'}<span class="pill st-${esc(o.status)}">${esc(STATUSES[o.status] || o.status)}</span></span></div>
        <div class="s note">${new Date(o.created_at).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' })}</div>
        <div><a href="tel:${esc(o.phone.replace(/[^\d+]/g, ''))}">${esc(o.phone)}</a>${o.contact ? ' · ' + esc(o.contact) : ''}<br>${esc(o.delivery)}</div>
        <ul>${(o.items || []).map(it => `<li>${esc(it.title)}${it.size ? ', ' + esc(it.size) : ''} × ${esc(it.qty)} = ${money(it.qty * it.price)}</li>`).join('')}</ul>
        ${o.comment ? `<div class="note">«${esc(o.comment)}»</div>` : ''}
        <div class="price">Разом ${money(o.total)}</div>
        ${o.payment === 'prepay' ? (o.receipt_path && receiptUrls[o.receipt_path]
          ? `<a class="rcpt" href="${esc(receiptUrls[o.receipt_path])}" target="_blank" rel="noopener">${/\.pdf$/i.test(o.receipt_path) ? '<span class="ico">PDF</span>' : `<img src="${esc(receiptUrls[o.receipt_path])}" alt="">`}<span><b>Квитанція</b><small>Відкрити в новій вкладці</small></span></a>`
          : `<div class="note">Квитанції немає${o.receipt_path ? '' : ' (видалена через місяць або не додана)'}</div>`) : ''}
        <div class="acts">
          <select data-st="${esc(o.id)}" aria-label="Статус">${Object.entries(STATUSES).map(([k, t]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <input class="form" data-note="${esc(o.id)}" value="${esc(o.admin_note)}" placeholder="Нотатка (ТТН, оплата…)" style="flex:1;min-width:180px;min-height:40px;border:2px solid var(--line);border-radius:10px;padding:6px 10px;background:var(--field)">
        </div>
      </div>`).join('') : `<div class="empty"><img src="img/stars.webp" alt=""><b>Тут поки порожньо</b></div>`}</div>`;
  $('#of').onchange = e => { ofilter = e.target.value; drawOrders(); };
  $$('[data-st]').forEach(s => s.onchange = () => updOrder(s.dataset.st, { status: s.value }, true));
  $$('[data-note]').forEach(i => i.onchange = () => updOrder(i.dataset.note, { admin_note: i.value }));
}
async function updOrder(id, patch, redraw){
  const { error } = await sb.from('merch_orders').update(patch).eq('id', id);
  if (error) return toast('Помилка: ' + error.message);
  Object.assign(orders.find(o => o.id === id), patch); toast('Збережено'); refreshNew();
  if (redraw) drawOrders();
}

/* ---------- admins ---------- */
/* ---------- gallery ---------- */
async function loadGallery(){
  const v = $('#view'); v.innerHTML = '<p class="note">Завантаження…</p>';
  const { data, error } = await sb.from('merch_gallery').select('*').order('sort').order('created_at');
  if (error) { v.innerHTML = `<p class="err">${esc(error.message)}</p><p class="note">Схоже, ще не запущено файл gallery.sql у Supabase → SQL Editor.</p>`; return; }
  const n = data.length;
  v.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:14px">
      <h1 style="font-size:clamp(28px,3.4vw,40px)">Галерея <span class="note" style="font-size:15px;font-weight:500">${n} фото · <a href="gallery.html" target="_blank" rel="noopener">відкрити сторінку</a></span></h1>
      <button class="btn alt" type="button" id="gAdd">+ Додати фото</button>
    </div>
    <input type="file" id="gFiles" accept="image/*" multiple hidden>
    <p class="err" id="gErr"></p>
    <div class="gphotos">${data.map((g, i) => `
      <div class="photo">
        <img src="${esc(img(g.path))}" alt="Фото ${i + 1}" loading="lazy">
        <div class="bar">
          <button type="button" data-gmv="${i}" data-d="-1" aria-label="Раніше" ${i === 0 ? 'disabled' : ''}>←</button>
          <button type="button" data-gdel="${i}" aria-label="Видалити фото">✕</button>
          <button type="button" data-gmv="${i}" data-d="1" aria-label="Пізніше" ${i === n - 1 ? 'disabled' : ''}>→</button>
        </div>
      </div>`).join('')}
      <div class="drop" id="gDrop" role="button" tabindex="0">+ Додати фото<br><span class="note">або перетягни сюди</span></div>
    </div>`;
  const pick = () => $('#gFiles').click();
  $('#gAdd').onclick = pick;
  const drop = $('#gDrop');
  drop.onclick = pick;
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); galleryUpload(e.dataTransfer.files, data); };
  $('#gFiles').onchange = e => { galleryUpload(e.target.files, data); e.target.value = ''; };
  $$('[data-gdel]').forEach(b => b.onclick = async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно?'; return; }
    const g = data[+b.dataset.gdel]; b.disabled = true;
    const { error } = await retry(() => sb.from('merch_gallery').delete().eq('id', g.id));
    if (error) { $('#gErr').textContent = friendly(error); b.disabled = false; return; }
    if (!/^(https?:|img\/)/.test(g.path)) await sb.storage.from(C.bucket).remove([g.path]);
    toast('Фото видалено'); loadGallery();
  });
  $$('[data-gmv]').forEach(b => b.onclick = async () => {
    const i = +b.dataset.gmv, j = i + +b.dataset.d; [data[i], data[j]] = [data[j], data[i]];
    const { error } = await retry(() => sb.from('merch_gallery').upsert(data.map((g, k) => ({ id: g.id, path: g.path, sort: k + 1 }))));
    if (error) $('#gErr').textContent = friendly(error);
    loadGallery();
  });
}

async function galleryUpload(list, data){
  const files = [...list].filter(f => f.type.startsWith('image/')); if (!files.length) return;
  const btn = $('#gAdd'), err = $('#gErr'); btn.disabled = true; err.textContent = '';
  let sort = data.reduce((m, g) => Math.max(m, g.sort || 0), 0);
  try {
    for (let i = 0; i < files.length; i++) {
      btn.textContent = `Завантажуємо ${i + 1} з ${files.length}…`;
      const { blob, ext, type } = await shrink(files[i]);
      let path;
      const up = await retry(() => { path = `gallery/${Date.now()}-${i}.${ext}`; return sb.storage.from(C.bucket).upload(path, blob, { contentType: type, cacheControl: '31536000' }); });
      if (up.error) throw up.error;
      const ins = await retry(() => sb.from('merch_gallery').insert({ path, sort: ++sort }));
      if (ins.error) throw ins.error;
    }
    toast('Фото додано'); loadGallery();
  } catch (e) { err.textContent = friendly(e); btn.disabled = false; btn.textContent = '+ Додати фото'; }
}

async function loadAdmins(){
  const v = $('#view');
  const { data, error } = await sb.from('merch_admins').select('*').order('created_at');
  if (error) { v.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  v.innerHTML = `
    <h1 style="font-size:clamp(28px,3.4vw,40px);margin-bottom:6px">Адміни</h1>
    <p class="note">Щоб додати адміна: людина реєструється на цій сторінці, а ти вписуєш її email нижче.</p>
    <div class="rows" style="max-width:640px;margin:14px 0">${data.map(a => `
      <div class="row" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="t">${esc(a.email)}</div><div class="s">${a.user_id === me.id ? 'це ти' : 'з ' + new Date(a.created_at).toLocaleDateString('uk-UA')}</div></div>
      ${a.user_id === me.id ? '' : `<button class="btn ghost small" type="button" data-rm="${esc(a.user_id)}">Прибрати</button>`}</div>`).join('')}</div>
    <form class="form" id="af" style="max-width:640px;display:flex;flex-wrap:wrap;gap:10px;align-items:end">
      <label style="flex:1;min-width:220px">Email нового адміна<input name="email" type="email" required></label>
      <button class="btn alt" type="submit">Додати</button>
    </form>`;
  $('#af').onsubmit = async e => {
    e.preventDefault();
    const { error } = await sb.rpc('merch_add_admin', { p_email: new FormData(e.target).get('email') });
    if (error) return toast(error.message);
    toast('Адміна додано'); loadAdmins();
  };
  $$('[data-rm]').forEach(b => b.onclick = async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно?'; return; }
    const { error } = await sb.rpc('merch_remove_admin', { p_user: b.dataset.rm });
    if (error) return toast(error.message);
    loadAdmins();
  });
}
}
