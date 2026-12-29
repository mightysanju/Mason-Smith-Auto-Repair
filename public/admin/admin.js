import { $, addDays, api as call, clock, dayPicker, fmtDate, h, theme } from '/common.js';

const app = $('#app'), dlg = $('#dlg');
const api = async (p, ...a) => { try { return await call('/admin' + p, ...a); } catch (e) { if (e.status === 401 && p !== '/login') boot(); throw e; } };
let status, timer;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3200); };
const tryIt = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
const open = (...kids) => { dlg.replaceChildren(h('div', { class: 'rows' }, ...kids)); if (!dlg.open) dlg.showModal(); };
const shut = () => dlg.close();
const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint));
const btn = (t, fn, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick: tryIt(fn) }, t);
const input = (value = '', o = {}) => h('input', { value: value ?? '', ...o });
const check = (label, checked, onchange) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, onchange }), label);
const ago = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const bar = (title, ...x) => h('div', { class: 'bar' }, h('h1', {}, title), ...x);
const ask = (title, text, yes, fn, cls = '') => open(h('h2', {}, title), h('p', {}, text), h('div', { class: 'row' }, btn(yes, async () => { await fn(); if (dlg.dataset.keep) delete dlg.dataset.keep; else shut(); }, cls), btn('Back', shut, 'line')));

const pages = { calendar: ['Calendar', calendar], messages: ['Messages', messages], reviews: ['Reviews', reviews], banners: ['Banners', banners], website: ['Website', website], hours: ['Hours and holidays', hours], connections: ['Connections', connections], email: ['Email log', emailLog] };

async function boot() {
  const s = await call('/admin/session');
  if (s.signedIn) return route();
  const pass = input('', { type: 'password', autocomplete: s.needsSetup ? 'new-password' : 'current-password', required: true }), code = input(), err = h('p', { class: 'error', role: 'alert' });
  app.replaceChildren(h('form', { class: 'gate card', onsubmit: async e => { e.preventDefault(); try { await call(s.needsSetup ? '/admin/setup' : '/admin/login', 'POST', { password: pass.value, code: code.value }); route(); } catch (x) { err.textContent = x.message; } } },
    h('h1', {}, s.needsSetup ? 'Create the owner password' : s.shopName), s.needsSetup && h('p', {}, 'This is the first visit. Whoever sets this password runs the site.'),
    field('Password', pass, s.needsSetup && 'At least 10 characters'), s.needsSetup && s.needsCode && field('Setup code', code, 'From SETUP_CODE in the server settings'), err, h('button', { class: 'btn' }, s.needsSetup ? 'Create and sign in' : 'Sign in')));
}
async function route() {
  const key = location.hash.slice(1) in pages ? location.hash.slice(1) : 'calendar';
  try { status = await api('/status'); } catch { return; }
  const n = { messages: status.counts.messages, reviews: status.counts.reviews };
  const main = h('main', { class: 'main' });
  const waiting = (n.messages || 0) + (n.reviews || 0), shell = h('div', { class: 'shell' });
  const burger = h('button', { type: 'button', class: 'burger', 'aria-expanded': 'false', onclick: () => burger.setAttribute('aria-expanded', String(shell.classList.toggle('menuon'))) }, 'Menu', waiting ? h('i', { 'aria-label': `${waiting} waiting` }, String(waiting)) : null);
  shell.append(h('div', { class: 'mobar' }, h('b', {}, 'Shop admin'), burger), h('nav', { class: 'side', 'aria-label': 'Admin', onclick: e => { if (e.target.closest('a[aria-current]')) burger.click(); } }, h('b', {}, 'Shop admin'),
    ...Object.entries(pages).map(([k, [t]]) => h('a', { href: '#' + k, 'aria-current': k === key ? 'page' : null }, t, n[k] ? h('i', { 'aria-label': `${n[k]} waiting` }, String(n[k])) : null)),
    h('a', { class: 'end', href: '/', target: '_blank' }, 'View site'), h('button', { onclick: tryIt(async () => { await api('/logout', 'POST', {}); boot(); }) }, 'Sign out')), main); app.replaceChildren(shell); scrollTo(0, 0);
  document.title = `${pages[key][0]} | Shop admin`;
  const e = new URLSearchParams(location.search).get('error');
  if (e) { main.append(h('div', { class: 'notice bad' }, e)); history.replaceState(null, '', '/admin/' + location.hash); }
  if (!status.connection && key !== 'connections') main.append(h('div', { class: 'notice' }, 'No email account is connected, so confirmations are being held and not sent. ', h('a', { href: '#connections' }, 'Connect one')));
  else if (status.syncError) main.append(h('div', { class: 'notice bad' }, `Last sync had a problem. ${status.syncError.message}`));
  const body = h('div'); main.append(body);
  try { await pages[key][1](body); } catch (x) { body.append(h('p', { class: 'error' }, x.message)); }
}
addEventListener('hashchange', route);

/* ---------- calendar ---------- */
let weekFrom = '', dayOn = '';
async function calendar(root) {
  const w = await api('/week?from=' + weekFrom); weekFrom = w.from;
  const redo = () => { root.replaceChildren(); return calendar(root); };
  const open_ = Object.values(w.hours).filter(Boolean), mins = t => t.split(':').reduce((a, b) => a * 60 + +b, 0);
  const lo = Math.floor(Math.min(...open_.map(x => mins(x.open)), 540, ...w.bookings.map(b => b.minutes)) / 60) * 60, hi = Math.ceil(Math.max(...open_.map(x => mins(x.close)), 1020, ...w.bookings.map(b => b.minutes + b.length)) / 60) * 60;
  const px = Math.max(1, 46 / w.slotMinutes), H = (hi - lo) * px;
  const nav = n => btn(n < 0 ? '←' : '→', () => { weekFrom = addDays(weekFrom, n); return redo(); }, 'small line');
  let justDragged = false;
  // Follows the mouse directly. On touch screens, tapping an appointment and choosing Move does the same job.
  function grab(e, b) {
    if (e.pointerType === 'touch' || e.button) return;
    const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY; let on = false, over = null; justDragged = false;
    const step = v => {
      if (!on && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return;
      if (!on) { on = true; el.classList.add('drag'); }
      el.style.transform = `translate(${v.clientX - x0}px, ${v.clientY - y0}px)`;
      const hit = document.elementsFromPoint(v.clientX, v.clientY).find(n => n.slot_) || null;
      if (hit !== over) { over?.classList.remove('over'); hit?.classList.add('over'); over = hit; }
    };
    const end = v => {
      removeEventListener('pointermove', step); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      el.classList.remove('drag'); el.style.transform = ''; over?.classList.remove('over');
      if (!on) return; justDragged = true; setTimeout(() => { justDragged = false; });
      const s = v.type === 'pointerup' && over?.slot_;
      if (s && s.start !== b.start) ask(`Move to ${s.label}?`, told(b), 'Move it', () => doMove(b, s.start, s.label));
    };
    addEventListener('pointermove', step); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  const move = (b, start, force) => api(`/bookings/${b.id}/move`, 'POST', { start, force });
  const told = b => b.email ? `${b.name} will be emailed the new time and an updated calendar invite.` : `There is no email for ${b.name}. Call ${b.phone} to tell them.`;
  async function doMove(b, start, label) {
    try { await move(b, start); toast(`Moved to ${label}`); await redo(); }
    catch (e) { if (!e.canForce) throw e; dlg.dataset.keep = 1; ask('That time is taken', `${e.message} Move ${b.name} there anyway?`, 'Move anyway', async () => { await move(b, start, true); toast(`Moved to ${label}`); await redo(); }); }
  }
  const col = (d, i) => {
    const cells = d.slots.map(s => {
      const m = localMin(s.label), label = `${fmtDate(d.date, { weekday: 'long', month: 'short', day: 'numeric' })}, ${s.label}`;
      const past = s.start < new Date().toISOString();
      return h('button', { type: 'button', class: 'cell', disabled: past || !s.free, slot_: past ? null : { start: s.start, label }, 'aria-label': `Add booking, ${label}`, style: `top:${(m - lo) * px}px;height:${w.slotMinutes * px}px`, onclick: () => add(s.start, label) }, 'Add');
    });
    const list = w.bookings.filter(b => b.date === d.date);
    const appts = list.map(b => {
      const same = list.filter(x => x.start < b.end && x.end > b.start), n = same.length, j = same.indexOf(b);
      return h('button', { type: 'button', class: 'appt', style: `top:${(b.minutes - lo) * px + 1}px;height:${b.length * px - 2}px;left:calc(${j / n * 100}% + 3px);width:calc(${100 / n}% - 6px)`, title: `${b.time} ${b.name}, ${b.service}`,
        onpointerdown: e => grab(e, b), onclick: () => { if (!justDragged) detail(b); } },
        h('b', {}, b.name), b.service);
    });
    return h('div', { 'data-date': d.date, class: 'col day-col' + (d.closed ? ' off' : ''), style: `height:${H}px` }, cells, appts);
  };
  const localMin = l => { const [, a, b, p] = l.match(/(\d+):(\d+) (AM|PM)/); return (a % 12 + (p === 'PM' ? 12 : 0)) * 60 + +b; };
  function detail(b) {
    open(h('h2', {}, `${b.name}, ${b.time}`), h('dl', {}, ...[['Day', fmtDate(b.date)], ['Service', b.service], ['Vehicle', b.vehicle], ['Phone', b.phone], ['Email', b.email], ['Notes', b.notes], ['Booked', b.source === 'phone' ? 'By the shop' : 'Online'], ['Reference', b.ref]].filter(x => x[1]).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, k === 'Phone' ? h('a', { href: 'tel:' + v }, v) : v)])),
      h('div', { class: 'row' }, btn('Move', () => {
        const p = h('div'), go = btn('Move to this time', async () => { const s = p.s; shut(); await doMove(b, s.start, `${fmtDate(s.date, { weekday: 'long', month: 'short', day: 'numeric' })}, ${s.label}`); }); go.disabled = true;
        open(h('h2', {}, `Move ${b.name}`), h('p', {}, told(b)), p, h('div', { class: 'row' }, go, btn('Back', () => detail(b), 'line')));
        dayPicker(p, { endpoint: `/admin/availability?except=${b.id}`, today: w.today, start: b.date > w.today ? b.date : w.today, daysAhead: 365, onPick(s) { p.s = s; go.disabled = false; } });
      }), b.email && btn('Message', () => { shut(); thread = b.ref; location.hash = 'messages'; }, 'line'),
      btn('Cancel appointment', () => ask('Cancel this appointment?', b.email ? `${b.name} will be emailed.` : `There is no email for ${b.name}. Call ${b.phone} to tell them.`, 'Cancel appointment', async () => { await api(`/bookings/${b.id}/cancel`, 'POST', {}); toast('Appointment cancelled'); await redo(); }), 'line danger'), btn('Close', shut, 'line')));
  }
  async function add(start, label) {
    const c = await api('/content'), f = { name: input('', { required: true }), phone: input('', { type: 'tel', required: true }), email: input('', { type: 'email' }), vehicle: input(), service: h('select', {}, ...c.services.map(s => h('option', {}, s.name)), h('option', {}, 'Something else')), notes: h('textarea') };
    let when = start; const p = h('div'), err = h('p', { class: 'error', role: 'alert' });
    open(h('h2', {}, start ? `Add booking: ${label}` : 'Add a phone booking'), !start && p, h('div', { class: 'row' }, field('Name', f.name), field('Phone', f.phone)), h('div', { class: 'row' }, field('Email (optional)', f.email, 'They get a confirmation if you add one'), field('Vehicle', f.vehicle)), field('Service', f.service), field('Notes', f.notes), err,
      h('div', { class: 'row' }, btn('Add booking', async () => { err.textContent = ''; try { if (!when) throw new Error('Pick a time first.'); await api('/bookings', 'POST', { start: when, ...Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.value])) }); shut(); toast('Booking added'); await redo(); } catch (e) { err.textContent = e.message; } }), btn('Back', shut, 'line')));
    if (!start) dayPicker(p, { endpoint: '/admin/availability', today: w.today, daysAhead: 365, onPick(s) { when = s.start; } });
  }
  // Phones show one day at a time, picked from this strip.
  if (!w.days.some(d => d.date === dayOn)) dayOn = (w.days.find(d => d.date === w.today) || w.days.find(d => !d.closed) || w.days[0]).date;
  const strip = h('div', { class: 'strip', role: 'group', 'aria-label': 'Day' }, w.days.map(d => { const n = w.bookings.filter(b => b.date === d.date).length; return h('button', { type: 'button', 'data-date': d.date, class: (d.date === w.today ? 'today ' : '') + (d.closed ? 'shut' : ''), 'aria-label': `${fmtDate(d.date)}, ${n} booked`, onclick: () => { dayOn = d.date; pickDay(); } }, h('span', {}, fmtDate(d.date, { weekday: 'short' })), h('b', {}, String(+d.date.slice(8))), h('small', {}, n || (d.closed ? '–' : '0'))); }));
  const pickDay = () => { for (const el of root.querySelectorAll('[data-date]')) { const on = el.dataset.date === dayOn; el.classList.toggle('on', on); if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(on)); } const d = w.days.find(x => x.date === dayOn); dayNote.textContent = `${fmtDate(dayOn)}${d.closed ? `. ${d.reason}` : ''}`; };
  const dayNote = h('p', { class: 'daynote', role: 'status' });
  const hrs = h('div', { class: 'col', style: `height:${H}px;border:0` }); for (let m = lo + 60; m < hi; m += 60) hrs.append(h('span', { class: 'hour', style: `top:${(m - lo) * px}px` }, clock(`${m / 60}:00`).replace(':00', '')));
  root.append(bar(`${fmtDate(w.from, { month: 'long', day: 'numeric' })} to ${fmtDate(addDays(w.from, 6), { month: 'long', day: 'numeric' })}`, nav(-7), btn('Today', () => { weekFrom = ''; return redo(); }, 'small line'), nav(7), btn('Add phone booking', () => add(), 'small')),
    strip, dayNote, h('div', { class: 'week' }, h('div', { class: 'dh', style: 'border-left:0' }), w.days.map(d => h('div', { class: 'dh' + (d.date === w.today ? ' today' : '') }, h('b', {}, fmtDate(d.date, { weekday: 'short', day: 'numeric' })), h('small', {}, d.closed ? d.reason.replace('Not open for booking', 'Past') : `${w.bookings.filter(b => b.date === d.date).length} booked`))), hrs, w.days.map(col)),
    h('p', { class: 'muted wide', style: 'margin-top:.8rem' }, 'Drag an appointment to another time to move it, or select it for details.'), h('p', { class: 'muted narrow', style: 'margin-top:.8rem' }, 'Tap an appointment to move, message or cancel it. Tap an empty time to add a booking.'));
  pickDay();
}

/* ---------- messages ---------- */
let thread = null;
async function messages(root) {
  const list = await api('/threads'), left = h('div', { class: 'list' }), right = h('div', { class: 'card' }), split = h('div', { class: 'split' }, left, right);
  if (!list.length && !thread) return root.append(bar('Messages'), h('p', { class: 'muted' }, 'No messages yet. Enquiries and booking notes will show here.'));
  const tags = { new: ['Needs reply', 'warn'], open: ['Booking note', ''], replied: ['Replied', 'ok'], closed: ['Closed', ''] };
  const draw = () => left.replaceChildren(...list.map(t => h('button', { type: 'button', 'aria-current': t.ref === thread ? 'true' : null, onclick: tryIt(async () => { await show(t.ref); split.classList.add('reading'); if (matchMedia('(max-width: 860px)').matches) scrollTo(0, 0); }) }, h('span', { class: 'top' }, h('b', {}, t.name), h('span', { class: 'tag ' + tags[t.status][1] }, tags[t.status][0])), h('span', { class: 'clip' }, t.last), h('small', { class: 'muted' }, ago(t.at)))));
  async function show(ref) {
    thread = ref; draw(); const { thread: t, messages: m } = await api('/threads/' + ref), box = h('textarea', { 'aria-label': 'Your reply', placeholder: `Write to ${t.name}` });
    right.replaceChildren(h('button', { type: 'button', class: 'btn small line back', onclick: () => { split.classList.remove('reading'); thread = null; draw(); } }, '← All messages'), h('h2', {}, t.name), h('p', { class: 'muted' }, [t.booking && `${t.service}, ${t.booking}`, t.vehicle, t.phone, t.email].filter(Boolean).join(' · ')),
      h('div', { class: 'msgs' }, m.map(x => h('div', { class: 'msg ' + x.direction }, x.body, h('small', {}, `${x.author}, ${ago(x.created)}${x.via === 'email' ? ', by email' : ''}`)))),
      t.email ? h('div', { class: 'rows' }, box, h('div', { class: 'row' }, btn('Send reply', async () => { const r = await api('/threads/' + ref, 'POST', { body: box.value }); toast(r.sent ? 'Reply sent' : 'Saved. It will send once email is connected.'); route(); }), ref[0] === 'E' && t.status !== 'closed' && btn('Close enquiry', async () => { await api(`/threads/${ref}/close`, 'POST', {}); route(); }, 'line')))
        : h('p', {}, 'No email address on file. Call ', h('a', { href: 'tel:' + t.phone }, t.phone)));
  }
  root.append(bar('Messages', btn('Check for replies', async () => { await api('/sync', 'POST', {}); route(); }, 'small line')), split);
  split.classList.toggle('reading', !!thread);
  const picked = thread; await show(picked || list[0].ref);
  if (!picked && matchMedia('(max-width: 860px)').matches) { thread = null; draw(); }
}

/* ---------- reviews ---------- */
async function reviews(root) {
  const list = await api('/reviews'), g = status.google;
  root.append(bar('Reviews'), h('div', { class: 'stack' },
    h('p', {}, g.connected && g.live ? `Google: ${g.rating} from ${g.count} reviews, updated ${ago(g.at)}.` : 'Google reviews are not syncing yet. ', !(g.connected && g.live) && h('a', { href: '#connections' }, 'Set it up')),
    h('p', { class: 'muted' }, 'Hide spam and abuse only. Hiding honest reviews because they are negative can break US consumer protection rules.'),
    ...(list.length ? list.map(r => { const reply = input(r.reply, { placeholder: 'Reply in public (optional)', 'aria-label': 'Public reply' }), set = s => async () => { await api('/reviews/' + r.id, 'PUT', { status: s, reply: reply.value }); toast('Saved'); route(); };
      return h('div', { class: 'card rows' }, h('div', { class: 'bar', style: 'margin:0' }, h('b', { style: 'margin-right:auto' }, `${r.name}, ${r.rating} of 5`), h('span', { class: 'tag ' + { pending: 'warn', published: 'ok', hidden: '' }[r.status] }, { pending: 'Waiting', published: 'On the site', hidden: 'Hidden' }[r.status])), h('p', {}, r.body), reply,
        h('div', { class: 'row' }, btn(r.status === 'published' ? 'Save reply' : 'Publish', set('published'), 'small'), r.status !== 'hidden' && btn('Hide', set('hidden'), 'small line'))); }) : [h('p', {}, 'No website reviews yet.')])));
}

/* ---------- banners ---------- */
async function banners(root) {
  const list = await api('/banners');
  const edit = (b = { kind: 'offer', active: 1 }) => {
    const f = { kind: h('select', {}, h('option', { value: 'offer', selected: b.kind === 'offer' }, 'Offer (red)'), h('option', { value: 'news', selected: b.kind === 'news' }, 'News (grey)')), text: input(b.text, { maxLength: 160 }), link_label: input(b.link_label, { placeholder: 'Book now' }), link_url: input(b.link_url, { placeholder: '#book' }), starts: input(b.starts, { type: 'date' }), ends: input(b.ends, { type: 'date' }) }, on = check('Turned on', !!b.active);
    open(h('h2', {}, b.id ? 'Edit banner' : 'New banner'), field('Message', f.text), field('Type', f.kind), h('div', { class: 'row' }, field('Link text (optional)', f.link_label), field('Link to', f.link_url, 'https://… or #book, #tires, #visit')), h('div', { class: 'row' }, field('First day (optional)', f.starts), field('Last day (optional)', f.ends)), on,
      h('div', { class: 'row' }, btn('Save banner', async () => { await api('/banners' + (b.id ? '/' + b.id : ''), b.id ? 'PUT' : 'POST', { ...Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.value])), active: $('input', on).checked }); shut(); toast('Banner saved'); route(); }), btn('Back', shut, 'line')));
  };
  root.append(bar('Banners', btn('New banner', () => edit(), 'small')), h('div', { class: 'stack' }, list.length ? list.map(b => h('div', { class: 'card bar', style: 'margin:0' }, h('div', { style: 'margin-right:auto' }, h('b', {}, b.text), h('div', { class: 'muted' }, [b.kind === 'offer' ? 'Offer' : 'News', b.starts && `from ${b.starts}`, b.ends && `until ${b.ends}`].filter(Boolean).join(', '))),
    h('span', { class: 'tag ' + (b.live ? 'ok' : '') }, b.live ? 'Showing now' : b.active ? 'Outside its dates' : 'Off'), btn('Edit', () => edit(b), 'small line'), btn('Delete', () => ask('Delete this banner?', b.text, 'Delete banner', async () => { await api('/banners/' + b.id, 'DELETE'); route(); }), 'small line danger'))) : h('p', { class: 'muted' }, 'No banners. Add one to announce an offer or news at the top of the site.')));
}

/* ---------- website ---------- */
async function website(root) {
  const c = await api('/content');
  const bind = (o, k, x = {}) => input(o[k], { ...x, oninput: e => { o[k] = e.target.value; } });
  const area = k => h('textarea', { value: c[k], oninput: e => { c[k] = e.target.value; } });
  const partOpts = [['', 'None'], ['tire', 'Tires'], ['rim', 'Wheels'], ['rotor', 'Brakes'], ['hub', 'Hub and bearings'], ['spring', 'Suspension']];
  const table = (key, cols, blank) => { const box = h('div', { class: 'scroll' }); const draw = () => box.replaceChildren(h('table', { class: 'edit' }, h('thead', {}, h('tr', {}, cols.map(x => h('th', {}, x[1])), h('th', {}, ''))), h('tbody', {}, c[key].map((r, i) => h('tr', {}, cols.map(([k, l]) => h('td', { 'data-label': l }, k === 'part' ? h('select', { 'aria-label': l, onchange: e => { r.part = e.target.value; } }, partOpts.map(([v, t]) => h('option', { value: v, selected: r.part === v }, t))) : bind(r, k, { 'aria-label': l }))), h('td', {}, btn('Remove', () => { c[key].splice(i, 1); draw(); }, 'small line danger'))))))); draw(); return h('div', { class: 'rows' }, box, h('div', {}, btn('Add row', () => { c[key].push({ ...blank }); draw(); }, 'small line'))); };
  const save = () => btn('Save changes', async () => { await api('/content', 'PUT', c); theme(c.accent); toast('Saved. The site is updated.'); });
  root.append(bar('Website', h('a', { class: 'btn small line', href: '/', target: '_blank' }, 'View site'), save()), h('div', { class: 'stack', style: 'max-width:1100px' },
    h('section', { class: 'card rows' }, h('h2', {}, 'Opening screen'), field('Shop name', bind(c, 'shopName')), field('Headline', bind(c, 'headline')), field('Text under the headline', area('subhead')), h('div', {}, field('Accent color', input(c.accent, { type: 'color', style: 'width:80px;height:46px', oninput: e => { c.accent = e.target.value; } }), 'Also colors the tire lettering, brake caliper and spring'))),
    h('section', { class: 'card rows' }, h('h2', {}, 'Contact and about'), h('div', { class: 'row' }, field('Phone', bind(c, 'phone')), field('Email shown on the site', bind(c, 'email'))), field('Address', bind(c, 'address')), h('div', { class: 'row' }, field('Google Maps link', bind(c, 'mapsUrl')), field('Facebook link', bind(c, 'facebookUrl'))), field('About the shop', area('about'))),
    h('section', { class: 'card' }, h('h2', {}, 'Sections to show'), h('div', { class: 'row' }, [['wheel', '3D take-apart wheel'], ['tires', 'Tires in stock'], ['reviews', 'Reviews'], ['enquiry', 'Question form']].map(([k, t]) => check(t, c.show[k], e => { c.show[k] = e.target.checked; })))),
    h('section', { class: 'card rows' }, h('h2', {}, 'Services and prices'), h('p', { class: 'muted' }, 'Wheel part is where the service shows on the 3D wheel.'), table('services', [['name', 'Service'], ['group', 'Group'], ['price', 'Price'], ['note', 'Note'], ['part', 'Wheel part']], { name: '', group: 'Extras', price: '', note: '', part: '' })),
    h('section', { class: 'card rows' }, h('h2', {}, 'Tires in stock'), table('tires', [['size', 'Size'], ['name', 'Tire'], ['price', 'Price'], ['warranty', 'Warranty'], ['fits', 'Fits']], { size: '', name: '', price: '', warranty: '', fits: '' })), h('section', { class: 'card rows' }, h('h2', {}, 'Common questions'), h('p', { class: 'muted' }, 'Questions about address, hours and prices are answered automatically. Add any others here.'), table('faq', [['q', 'Question'], ['a', 'Answer']], { q: '', a: '' })),
    h('section', { class: 'card rows' }, h('h2', {}, 'Search and sharing'), field('Title in search results', bind(c, 'seoTitle', { maxLength: 120 }), 'Aim for 60 characters or fewer'), field('Description in search results', area('seoDescription'), 'Aim for 155 characters or fewer'), field('Share image', bind(c, 'shareImage'), 'Shown when the link is shared. 1200 by 630 pixels')), h('div', { class: 'savebar' }, save())));
}

/* ---------- hours ---------- */
async function hours(root) {
  const { settings: s, holidays } = await api('/settings'), n = (k, o) => input(s[k], { type: 'number', oninput: e => { s[k] = e.target.value; }, ...o });
  const day = (name, i) => { const row = h('div', { class: 'row dayrow' }); const draw = () => { const x = s.hours[i]; row.replaceChildren(h('div', { class: 'dayname' }, check(name, !!x, e => { s.hours[i] = e.target.checked ? { open: '08:00', close: '17:00' } : null; draw(); })), ...(x ? [field('Opens', input(x.open, { type: 'time', 'aria-label': `${name} opens`, oninput: e => { x.open = e.target.value; } })), field('Closes', input(x.close, { type: 'time', 'aria-label': `${name} closes`, oninput: e => { x.close = e.target.value; } }))] : [h('p', { class: 'muted', style: 'padding:.6rem 0' }, 'Closed')])); }; draw(); return row; };
  const d1 = input('', { type: 'date' }), d2 = input('', { type: 'date' }), nm = input('', { placeholder: 'Christmas, vacation' });
  const after = r => { if (r.clash.length) open(h('h2', {}, `${r.clash.length} appointment${r.clash.length > 1 ? 's are' : ' is'} on a day you just closed`), h('ul', {}, r.clash.map(b => h('li', {}, `${b.name}, ${fmtDate(b.date)} at ${b.time}`))), h('p', {}, 'They are still booked. Move or cancel them in the calendar.'), h('div', { class: 'row' }, btn('Go to that week', () => { weekFrom = r.clash[0].date; shut(); location.hash = 'calendar'; }), btn('Later', () => { shut(); route(); }, 'line'))); else { toast('Closure added'); route(); } };
  root.append(bar('Hours and holidays'), h('div', { class: 'stack' },
    h('section', { class: 'card rows' }, h('h2', {}, 'Opening hours'), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((x, i) => day(x, i + 1)),
      h('h2', { style: 'margin-top:.8rem' }, 'Booking slots'), h('div', { class: 'row' }, field('Slot length (minutes)', n('slotMinutes', { min: 10, max: 480, step: 5 })), field('Cars per slot', n('carsPerSlot', { min: 1, max: 20 })), field('Notice needed (hours)', n('minNoticeHours', { min: 0, max: 168 })), field('Book up to (days ahead)', n('daysAhead', { min: 1, max: 365 }))),
      field('Send shop notices to', input(s.notifyEmail, { type: 'email', placeholder: 'The connected email account', oninput: e => { s.notifyEmail = e.target.value; } }), 'Leave empty to use the connected account. Replies sent from any other mailbox reach the customer but do not show in Messages.'),
      h('div', {}, btn('Save hours and slots', async () => { await api('/settings', 'PUT', s); toast('Saved. New times are live.'); }))),
    h('section', { class: 'card rows' }, h('h2', {}, 'Holidays and closures'), h('div', { class: 'row' }, field('First day', d1), field('Last day (optional)', d2), field('Name', nm), btn('Add closure', async () => after(await api('/holidays', 'POST', { date: d1.value, to: d2.value, name: nm.value })))),
      h('div', {}, btn('Add major US holidays', async () => after(await api('/holidays/major', 'POST', {})), 'small line')),
      holidays.length ? h('table', {}, h('tbody', {}, holidays.map(x => h('tr', {}, h('td', {}, fmtDate(x.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })), h('td', {}, x.name), h('td', { style: 'text-align:right' }, btn('Remove', async () => { await api('/holidays/' + x.date, 'DELETE'); route(); }, 'small line')))))) : h('p', { class: 'muted' }, 'No closures.'))));
}

/* ---------- connections ---------- */
async function connections(root) {
  const s = status, c = s.connection, label = { google: 'Google', microsoft: 'Microsoft', smtp: 'Email' };
  const one = (k, title, text) => h('div', { class: 'card conn' }, h('h2', {}, title), h('p', {}, text), s.oauth[k].ready ? h('a', { class: 'btn', href: `/api/admin/oauth/${k}/start` }, `Connect ${label[k]}`) : btn('Set up first', () => open(h('h2', {}, `Turn on ${label[k]} sign-in`), h('p', {}, `This is a one-time job for whoever runs the server. After it, connecting is one click.`), h('ol', { class: 'rows', style: 'list-style:decimal;padding-left:1.2rem' }, h('li', {}, k === 'google' ? 'In Google Cloud, create a web OAuth client and turn on the Gmail and Calendar APIs.' : 'In Microsoft Entra, register a web app that allows personal and work accounts.'), h('li', {}, 'Add this redirect address: ', h('code', {}, s.oauth[k].redirect)), h('li', {}, 'Put the client ID and secret in the ', h('code', {}, '.env'), ' file and restart.')), btn('Close', shut, 'line')), 'line'));
  const f = { preset: h('select', {}, [['yahoo', 'Yahoo'], ['icloud', 'iCloud'], ['zoho', 'Zoho'], ['godaddy', 'GoDaddy Workspace'], ['other', 'Another provider']].map(([v, t]) => h('option', { value: v }, t))), user: input('', { type: 'email', autocomplete: 'off' }), pass: input('', { type: 'password', autocomplete: 'off' }), smtp: input('', { placeholder: 'smtp.example.com' }), smtpPort: input('465', { type: 'number' }), imap: input('', { placeholder: 'imap.example.com' }) };
  const more = h('div', { class: 'row', hidden: true }, field('Outgoing server', f.smtp), field('Port', f.smtpPort), field('Incoming server', f.imap)); f.preset.onchange = () => { more.hidden = f.preset.value !== 'other'; };
  const key = input('', { type: 'password', autocomplete: 'off' });
  root.append(bar('Connections', c && btn('Sync now', async () => { await api('/sync', 'POST', {}); route(); }, 'small line')), h('div', { class: 'stack' }, h('h2', {}, 'Email and calendar'),
    ...(c ? [h('div', { class: 'card rows' }, h('div', { class: 'bar', style: 'margin:0' }, h('b', { style: 'margin-right:auto' }, c.email), h('span', { class: 'tag ' + (s.syncError ? 'bad' : 'ok') }, s.syncError ? 'Problem' : 'Connected')), h('p', {}, `${label[c.provider]}. ${c.calendar ? 'Appointments go into this calendar automatically.' : 'For a calendar, subscribe to the link below.'}`), h('p', { class: 'muted' }, s.syncError ? s.syncError.message : s.mailSync ? `Checked for replies ${ago(s.mailSync.at)}. Checks every minute.` : 'First check is running.'),
      h('div', { class: 'row' }, s.counts.held > 0 && h('a', { class: 'btn small', href: '#email' }, `${s.counts.held} unsent emails`), btn('Disconnect', () => ask('Disconnect this account?', 'Emails will be held until you connect another one.', 'Disconnect', async () => { await api('/disconnect', 'POST', {}); route(); }), 'small line danger')))]
      : [one('google', 'Google', 'Gmail or Google Workspace, with Google Calendar.'), one('microsoft', 'Microsoft', 'Outlook, Hotmail or Microsoft 365, with its calendar.'),
        h('div', { class: 'card rows' }, h('h2', {}, 'Any other email'), h('p', {}, 'Uses an app password, which you create in your email account’s security settings. Do not use your normal password.'), h('div', { class: 'row' }, field('Provider', f.preset), field('Email address', f.user), field('App password', f.pass)), more, h('div', {}, btn('Connect email', async () => { toast('Checking the account'); await api('/connect/smtp', 'POST', Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.value]))); toast('Connected'); route(); })))]),
    h('div', { class: 'card rows' }, h('h2', {}, 'Calendar link'), h('p', {}, 'Works with Apple, Google, Outlook and any other calendar. Add it as a subscription and moves show up by themselves, usually within a few hours. Anyone with this link can see customer details.'), h('code', {}, s.feed), h('div', { class: 'row' }, btn('Copy link', async () => { await navigator.clipboard.writeText(s.feed); toast('Link copied'); }, 'small line'), btn('Make a new link', () => ask('Make a new link?', 'The old link stops working everywhere it is used.', 'Make new link', async () => { await api('/feed/reset', 'POST', {}); route(); }), 'small line'))),
    h('h2', {}, 'Google reviews'), h('div', { class: 'card rows' }, ...(s.google.connected ? [h('p', {}, s.google.live ? `Syncing. ${s.google.rating} from ${s.google.count} reviews, updated ${ago(s.google.at)}.` : `Google said: ${s.google.error || 'waiting for the first sync'}`), h('div', {}, btn('Disconnect reviews', async () => { await api('/google-reviews', 'DELETE'); route(); }, 'small line'))]
      : [h('p', {}, 'Paste a Google Places API key. The rating, the review count and the five reviews Google shares refresh every six hours.'), h('div', { class: 'row' }, field('API key', key), btn('Connect reviews', async () => { await api('/google-reviews', 'POST', { key: key.value }); toast('Reviews are syncing'); route(); }))]))));
}

/* ---------- email log ---------- */
async function emailLog(root) {
  const list = await api('/outbox');
  root.append(bar('Email log'), h('p', { class: 'muted', style: 'margin-bottom:1rem' }, 'Every email the site has written. Older unsent ones may be out of date, so check before sending.'),
    list.length ? h('div', { class: 'card scroll' }, h('table', { class: 'cards' }, h('thead', {}, h('tr', {}, ['Written', 'To', 'Subject', 'Status', ''].map(x => h('th', {}, x)))), h('tbody', {}, list.map(m => h('tr', {}, h('td', { style: 'white-space:nowrap' }, ago(m.created)), h('td', {}, m.rcpt === 'owner' ? 'You' : m.rcpt), h('td', {}, m.subject, m.error && h('div', { class: 'error' }, m.error)), h('td', {}, h('span', { class: 'tag ' + { sent: 'ok', held: 'warn', failed: 'bad' }[m.status] }, { sent: 'Sent', held: 'Held', failed: 'Failed' }[m.status])),
      h('td', { style: 'white-space:nowrap' }, btn('View', () => open(h('h2', {}, m.subject), m.ics ? h('p', { class: 'muted' }, 'Has a calendar invite attached') : null, h('iframe', { srcdoc: m.html, sandbox: '', title: 'Email preview' }), btn('Close', shut, 'line')), 'small line'), ' ', m.status !== 'sent' && status.connection && btn('Send', async () => { await api(`/outbox/${m.id}/send`, 'POST', {}); toast('Sent'); route(); }, 'small'))))))) : h('p', {}, 'Nothing yet.'));
}
boot();
