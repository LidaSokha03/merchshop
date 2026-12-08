// Спільне для вітрини і адмінки
(function(){
  const C = window.MERCH_CONFIG || {};
  const ready = C.url && !/YOUR-/.test(C.url) && C.key && !/YOUR-/.test(C.key);
  const sb = ready ? window.supabase.createClient(C.url, C.key) : null;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const img = p => !p ? 'img/boar-flowers.webp'
    : /^(https?:|img\/|blob:|data:)/.test(p) ? p
    : `${C.url}/storage/v1/object/public/${C.bucket || 'merch'}/${p.split('/').map(encodeURIComponent).join('/')}`;
  const money = n => `${Number(n || 0).toLocaleString('uk-UA')} ${C.currency || '₴'}`;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let tt;
  const toast = msg => { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); };
  const store = {
    get(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  window.M = { C, sb, ready, esc, img, money, $, $$, toast, store };
})();
