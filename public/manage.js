import { $, api, calendarButtons, dayPicker, h, theme } from './common.js';
const t = encodeURIComponent(new URLSearchParams(location.search).get('t') || ''), card = $('#card');
const site = await api('/site'); theme(site.content.accent); $('.mark').textContent = site.content.shopName;
const show = (b, note) => {
  const err = h('p', { class: 'error', role: 'alert' }), area = h('div');
  const act = async (path, body, msg) => { try { show(await api(`/bookings/${t}/${path}`, 'POST', body || {}), msg); } catch (e) { err.textContent = e.message; } };
  const off = b.status === 'cancelled';
  card.replaceChildren(...[h('div', { class: 'thead' }, h('b', {}, off ? 'Cancelled' : 'Your appointment'), h('span', {}, b.ref)), b.demo && h('p', {}, h('b', {}, 'This is a demo. The shop has no record of this appointment.')), note && h('p', { role: 'status' }, h('b', {}, note)), h('h2', {}, b.when), h('p', {}, [b.service, b.vehicle].filter(Boolean).join(', ')), h('p', {}, site.content.address),
    ...(off ? [h('a', { class: 'btn', href: '/#book' }, 'Book another time')] : [h('h3', {}, 'Add to your calendar'), calendarButtons(b),
      ...(b.past ? [] : [h('div', { class: 'cal' },
        h('button', { class: 'btn', onclick() { let s; const go = h('button', { class: 'btn', disabled: true, style: 'margin-top:1rem', onclick: () => act('move', { start: s.start }, 'Moved. The old time no longer applies.') }, 'Move to this time'), p = h('div'); area.replaceChildren(p, go); dayPicker(p, { today: site.today, start: site.next?.date, daysAhead: site.daysAhead, onPick(x) { s = x; go.disabled = false; } }); } }, 'Move it'),
        h('button', { class: 'btn line', onclick() { area.replaceChildren(h('p', {}, 'Cancel this appointment? Someone else may take the time.'), h('div', { class: 'cal', style: 'margin-top:.6rem' }, h('button', { class: 'btn', onclick: () => act('cancel') }, 'Cancel appointment'), h('button', { class: 'btn line', onclick: () => area.replaceChildren() }, 'Keep it'))); } }, 'Cancel it'))])]), err, area].filter(Boolean));
};
try { show(await api('/bookings/' + t)); } catch (e) { card.replaceChildren(h('div', { class: 'thead' }, h('b', {}, 'Appointment not found')), h('p', {}, `Check the link in your email, or call ${site.content.phone}.`)); }
