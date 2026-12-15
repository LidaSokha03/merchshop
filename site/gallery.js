{
const { sb, ready, esc, img, $ } = window.M;
const DEMO = [1, 2, 3, 4, 5, 6].map(i => ({ path: `img/gallery/camp-0${i}.webp` }));
let pics = [], cur = 0;

async function load(){
  if (ready) {
    const { data, error } = await sb.from('merch_gallery').select('path').order('sort').order('created_at');
    pics = error ? DEMO : data; // якщо gallery.sql ще не запущено — показуємо вбудовані фото
  } else pics = DEMO;
  $('#gal').innerHTML = pics.length
    ? pics.map((p, i) => `<button type="button" data-i="${i}" aria-label="Відкрити фото ${i + 1}"><img src="${esc(img(p.path))}" alt="Фото з табору ${i + 1}" loading="lazy"></button>`).join('')
    : '<p class="note">Тут скоро будуть фото.</p>';
}

function show(i){
  cur = (i + pics.length) % pics.length;
  $('#lbImg').src = img(pics[cur].path);
  $('#lbCount').textContent = `${cur + 1} / ${pics.length}`;
}
function openLb(i){ show(i); $('#lb').classList.add('on'); document.body.style.overflow = 'hidden'; $('.lx').focus(); }
function closeLb(){ $('#lb').classList.remove('on'); document.body.style.overflow = ''; }

$('#gal').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) openLb(+b.dataset.i); });
$('#lb').addEventListener('click', e => {
  const b = e.target.closest('[data-lb]');
  if (b) { b.dataset.lb === 'x' ? closeLb() : show(cur + +b.dataset.lb); }
  else if (e.target.id === 'lb') closeLb();
});
document.addEventListener('keydown', e => {
  if (!$('#lb.on')) return;
  if (e.key === 'Escape') closeLb();
  if (e.key === 'ArrowLeft') show(cur - 1);
  if (e.key === 'ArrowRight') show(cur + 1);
});
let sx = null;
$('#lb').addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
$('#lb').addEventListener('touchend', e => { if (sx == null) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 40) show(cur + (d < 0 ? 1 : -1)); sx = null; });

load();
}
