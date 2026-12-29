import { $, api, calendarButtons, dayPicker, fmtDate, h, theme } from './common.js';

const site = JSON.parse($('#data').textContent), c = site.content;
theme(c.accent);
const phone = matchMedia('(max-width: 760px)');
const pickService = name => { $('#service').value = name; $('#book').scrollIntoView(); };
document.addEventListener('click', e => { const a = e.target.closest('[data-book]'); if (a && $('#service')) { e.preventDefault(); pickService(a.dataset.book); } });
/* phones: long lists start short, answers fold away, and the bottom bar steps aside while booking or typing */
let tiresOpen = false, moreTires = null;
const tireList = $('#top #tireList');
if (tireList?.children.length > 5 && !$('main.sub')) {
  tireList.classList.add('few');
  moreTires = h('button', { type: 'button', class: 'btn line more', onclick: () => { tiresOpen = true; tireList.classList.add('all'); moreTires.hidden = true; tireList.children[4].querySelector('a')?.focus({ preventScroll: true }); } }, `Show all ${tireList.children.length} tires`);
  tireList.after(moreTires);
}
if (phone.matches) document.querySelectorAll('.faq > div').forEach((d, i) => d.replaceWith(h('details', { open: i === 0 }, h('summary', {}, d.firstElementChild), d.lastElementChild)));
const menu = $('.menu');
if (menu) {
  document.addEventListener('click', e => { if (menu.open && (!menu.contains(e.target) || e.target.closest('.menu a'))) menu.open = false; });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { menu.open = false; $('summary', menu).focus(); } });
}
const dock = { booking: false, typing: false, set(k, v) { this[k] = v; document.body.classList.toggle('nodock', this.booking || this.typing); } };
if ($('#book')) new IntersectionObserver(([x]) => dock.set('booking', x.isIntersecting), { rootMargin: '-30% 0px -25%' }).observe($('#book'));
const types = e => !!e.target.closest?.('input, textarea');
addEventListener('focusin', e => dock.set('typing', types(e))); addEventListener('focusout', () => dock.set('typing', false));
if ($('#tireFind')) $('#tireFind').oninput = e => { const q = e.target.value.trim().toLowerCase(); let n = 0; for (const li of $('#tireList').children) { li.hidden = !li.textContent.toLowerCase().includes(q); n += !li.hidden; } $('#tireNone').hidden = n > 0; $('#tireList').classList.toggle('all', !!q || tiresOpen); if (moreTires) moreTires.hidden = !!q || tiresOpen; };
$(`[data-day="${new Date(site.today + 'T12:00').getDay() || 7}"]`)?.classList.add('now');
function form(el, send) {
  el?.addEventListener('submit', async e => {
    e.preventDefault(); const err = $('.error', el), btn = $('button.btn', el); err.textContent = ''; btn.disabled = true;
    try { await send(Object.fromEntries(new FormData(el))); } catch (x) { err.textContent = x.message; }
    btn.disabled = false;
  });
}

/* booking */
let slot = null, picker;
if ($('#picker')) {
  picker = dayPicker($('#picker'), { today: site.today, start: site.next?.date, daysAhead: site.daysAhead, onPick(s) { slot = s; $('#tWhen').textContent = `${fmtDate(s.date, { weekday: 'short', month: 'short', day: 'numeric' })}, ${s.label}`; if (phone.matches) $('#bookForm').scrollIntoView(); } });
  const want = new URLSearchParams(location.search).get('service'); if (want && [...$('#service').options].some(o => o.value === want)) $('#service').value = want;
}
form($('#bookForm'), async f => {
  if (!slot) throw new Error('Pick a day and time first.');
  let b;
  try { b = await api('/bookings', 'POST', { ...f, service: $('#service').value, start: slot.start }); }
  catch (e) { if (e.status === 409) { slot = null; $('#tWhen').textContent = 'Pick a time'; picker.clear(); } throw e; }
  const done = $('#done');
  done.replaceChildren(h('div', { class: 'thead' }, h('b', {}, 'You’re booked'), h('span', {}, b.ref)), h('p', { class: 'big' }, b.when), h('p', {}, `${b.service}. Bring your vehicle to ${c.address}.`),
    b.demo && h('p', {}, h('b', {}, 'This is a demo. The shop has not received this booking.')), h('p', {}, b.emailed ? `We’ve sent a confirmation to ${f.email}.` : 'Save this to your calendar now, and keep the link below to change it.'),
    h('h3', {}, 'Add to your calendar'), calendarButtons(b), h('a', { href: `/manage.html?t=${b.token}` }, 'Change or cancel this appointment'));
  done.hidden = false; requestAnimationFrame(() => { $('#flip').classList.add('on'); done.focus({ preventScroll: true }); if (phone.matches) $('#flip').scrollIntoView(); }); picker.clear();
});

/* reviews and questions */
if ($('.stars')) for (let i = 5; i; i--) $('.stars').append(h('input', { type: 'radio', name: 'rating', value: i, id: `s${i}` }), h('label', { for: `s${i}`, 'aria-label': `${i} star${i > 1 ? 's' : ''}` }, '★'));
form($('#reviewForm'), async f => {
  const r = await api('/reviews', 'POST', f);
  $('#reviewForm').replaceChildren(h('h3', {}, 'Thank you'), h('p', {}, r.demo ? 'This is a demo, so the shop won’t see it. On the full site the owner checks each review first. You can post a real one on Google.' : 'Your review will show here once the shop has checked it. If you have a minute, it helps to post it on Google too.'), h('a', { class: 'btn', href: r.googleUrl, target: '_blank', rel: 'noopener' }, 'Review us on Google'));
});

form($('#askForm'), async f => { const r = await api('/enquiries', 'POST', f); $('#askForm').replaceChildren(h('h3', {}, 'Question sent'), h('p', {}, r.demo ? `This is a demo. The shop has not received your question, so call ${c.phone}.` : `We’ll reply to ${f.email}. If it’s urgent, call ${c.phone}.`)); });

/* the wheel */
if ($('#stage')) (async () => {
const stage = $('#stage'), hero = $('#hero'), point = $('#point'), names = { spring: 'Suspension', hub: 'Hub and bearings', rotor: 'Brakes', rim: 'Wheels', tire: 'Tires' };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const labels = {};
for (const [k, name] of Object.entries(names)) {
  const list = c.services.filter(s => s.part === k); if (!list.length) continue;
  labels[k] = h('button', { type: 'button', class: 'label', onclick: () => pickService(list[0].name), onpointerenter: () => wheel?.hot(k), onpointerleave: () => wheel?.hot(null), onfocus: () => wheel?.hot(k), onblur: () => wheel?.hot(null) },
    h('b', {}, name), list.slice(0, 2).map(s => h('span', {}, `${s.name}, ${s.price}`)), h('u', {}, 'Book this'), h('i'));
  $('#labels')?.append(labels[k]);
}
let wheel = null;
try {
  if (navigator.connection?.saveData) throw new Error('data saver is on');
  // The words are readable first; the 3D arrives after. Lettering is drawn onto the tire, so wait briefly for the font.
  const [{ createWheel }] = await Promise.all([import('./wheel.min.js'), Promise.race([Promise.all([document.fonts.load('italic 900 40px Saira'), document.fonts.load('700 40px Saira')]), new Promise(r => setTimeout(r, 1500))])]);
  wheel = createWheel($('#wheel'), { accent: c.accent, still, name: c.shopName.split(/\s+/).slice(0, 2).join(' '), place: site.place || c.shopName }); stage.classList.add('ready');
} catch (e) { console.warn('3D is not available here:', e.message); stage.classList.add('short', 'flat'); }
if (wheel) {
  const sideways = matchMedia('(max-height: 500px) and (orientation: landscape)');
  const fit = () => { stage.style.setProperty('--ban', `${$('#banners').offsetHeight}px`); wheel.room((hero.offsetTop + 6) / $('.pin').clientHeight); }; addEventListener('resize', fit); fit();
  const onScroll = () => {
    const room = stage.offsetHeight - innerHeight, y = c.show.wheel && !sideways.matches ? Math.min(1, Math.max(0, -stage.getBoundingClientRect().top / Math.max(1, room))) : 0;
    wheel.progress((y - .08) / .5); const out = Math.min(1, Math.max(0, 1 - (y - .07) / .16)); hero.style.opacity = out; hero.style.visibility = out ? 'visible' : 'hidden';
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
  const box = $('.pin');
  box.addEventListener('pointermove', e => { const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; wheel.pointer(x / b.width * 2 - 1, y / b.height * 2 - 1); if (e.target.id === 'wheel' && wheel.exploded()) { const k = wheel.pick(x, y); wheel.hot(k); e.target.style.cursor = labels[k] ? 'pointer' : ''; } });
  const rest = e => { if (e.pointerType === 'touch') { wheel.hot(null); wheel.pointer(0, 0); } }; box.addEventListener('pointerup', rest); box.addEventListener('pointercancel', rest);
  $('#wheel').addEventListener('click', e => { if (!wheel.exploded()) return; const b = box.getBoundingClientRect(), k = wheel.pick(e.clientX - b.left, e.clientY - b.top); labels[k]?.click(); });
  wheel.frame((e, project) => {
    const o = Math.max(0, (e - .8) / .2), W = box.clientWidth, H = box.clientHeight, tall = W <= 1000 && H > W; if (point) point.style.opacity = o;
    let floor = H - 78; // phones: labels stack bottom to top without touching
    Object.entries(labels).forEach(([k, el]) => {
      el.style.opacity = o; el.style.visibility = o ? 'visible' : 'hidden'; if (!o) return;
      const p = project(k), up = ['hub', 'rim'].includes(k), lh = el.offsetHeight;
      if (tall) { el.className = 'label'; const y = Math.min(p.y - lh / 2, floor - lh - 10); floor = y; el.style.transform = `translate(${W * .61}px, ${y}px)`; return; }
      const y = up ? H * .2 : Math.min(H - lh - 16, H * .8), lead = up ? p.y - p.r - y - lh - 6 : y - p.y - p.r - 6;
      el.className = `label ${up ? 'up' : 'down'}`; el.style.setProperty('--lead', `${Math.max(0, lead)}px`);
      el.style.transform = `translate(${Math.min(W - 190, Math.max(12, p.x))}px, ${y}px)`;
    });
  });
}
})();
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
