export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k.endsWith('_')) el[k] = v;
    else if (k === 'class') el.className = v;
    else if (k in el && !k.startsWith('aria') && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export async function api(path, method = 'GET', body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw new Error('No connection. Check your internet and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status, ...j });
  return j;
}
const at = d => new Date(d + 'T12:00:00');
export const fmtDate = (d, o = { weekday: 'long', month: 'long', day: 'numeric' }) => at(d).toLocaleDateString('en-US', o);
export const addDays = (d, n) => { const x = at(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const clock = t => { const [a, b] = t.split(':').map(Number); return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'AM' : 'PM'}`; };
export function theme(accent) {
  if (!/^#[0-9a-f]{6}$/i.test(accent)) return;
  const l = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16) / 255).map(c => c <= .04 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  const lum = .2126 * l[0] + .7152 * l[1] + .0722 * l[2];
  document.documentElement.style.setProperty('--red', accent);
  document.documentElement.style.setProperty('--on-red', lum > .24 ? '#101314' : '#fff');
}
// Seven days at a time, then the times in the chosen day.
export function dayPicker(root, { endpoint = '/availability', today, start, daysAhead = 60, onPick }) {
  let from = start || today, chosen = start || null, picked = null, data = [], turn = 0;
  const nav = h('div', { class: 'picknav' }), days = h('div', { class: 'days' }), slots = h('div', { class: 'slots' }), note = h('p', { class: 'error', role: 'status' });
  root.replaceChildren(nav, days, note, slots);
  async function load(first) {
    const my = ++turn;
    try { data = await api(`${endpoint}${endpoint.includes('?') ? '&' : '?'}from=${from}&days=7`); if (my !== turn) return; note.textContent = ''; }
    catch (e) { note.textContent = e.message; return; }
    if (!data.some(d => d.date === chosen && d.slots.some(s => s.free))) chosen = data.find(d => d.slots.some(s => s.free))?.date || null;
    draw();
  }
  const go = n => { from = addDays(from, n); if (from < today) from = today; chosen = null; load(); };
  function draw() {
    nav.replaceChildren(
      h('button', { type: 'button', 'aria-label': 'Earlier days', disabled: from <= today, onclick: () => go(-7) }, '←'),
      h('span', {}, `${fmtDate(from, { month: 'short', day: 'numeric' })} to ${fmtDate(addDays(from, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`),
      h('button', { type: 'button', 'aria-label': 'Later days', disabled: addDays(from, 7) > addDays(today, daysAhead), onclick: () => go(7) }, '→'));
    days.replaceChildren(...data.map(d => {
      const n = d.slots.filter(s => s.free).length;
      return h('button', { type: 'button', class: 'day', disabled: !n, 'aria-pressed': String(d.date === chosen), onclick: () => { chosen = d.date; draw(); } },
        h('span', {}, fmtDate(d.date, { weekday: 'short' })), h('b', {}, String(+d.date.slice(8))), h('em', {}, d.closed ? d.reason : n ? `${n} open` : 'Full'));
    }));
    const day = data.find(d => d.date === chosen);
    slots.replaceChildren(...(day ? day.slots.map(s => h('button', { type: 'button', class: 'slot', disabled: !s.free, 'aria-pressed': String(s.start === picked), onclick: () => { picked = s.start; draw(); onPick({ ...s, date: day.date }); } }, s.label))
      : [h('p', { style: 'grid-column:1/-1' }, 'Nothing open these seven days. Try later dates.')]));
  }
  load();
  return { reload: load, clear() { picked = null; load(); } };
}
export function calendarButtons(b) {
  return h('div', { class: 'cal' }, h('a', { class: 'btn small line', href: b.links.google, target: '_blank', rel: 'noopener' }, 'Google Calendar'),
    h('a', { class: 'btn small line', href: b.links.outlook, target: '_blank', rel: 'noopener' }, 'Outlook'), h('a', { class: 'btn small line', href: b.links.ics }, 'Apple or other'));
}
