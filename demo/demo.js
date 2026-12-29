// Runs the shop's own booking rules, page templates and emails inside the browser, so a static host can show the whole site.
import { DateTime } from 'luxon';
import { majorHolidays } from '../lib/seed.js';
import { bookingsOn, findSlot, local, nextFree, range, when } from '../lib/slots.js';
import { addLinks, calendar, event } from '../lib/ics.js';
import * as M from '../lib/mail.js';
import { render } from '../lib/render.js';
import { add, all, content, data, fresh, now, ref, reset, save, settings, token } from './store.js';

class Bad extends Error { constructor(m, status = 400, extra) { super(m); Object.assign(this, { status, extra }); } }
const str = (v, max, label, need) => { v = typeof v === 'string' ? v.trim() : ''; if (need && !v) throw new Bad(`${label} is missing`); if (v.length > max) throw new Bad(`${label} is too long`); return v; };
const email = (v, need = true) => { v = str(v, 200, 'Email', need); if (v && !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(v)) throw new Bad('That email address does not look right'); return v; };
const link = v => { v = str(v, 500, 'Link'); if (v && !/^(https?:\/\/|\/(?!\/)|#|tel:|mailto:)/i.test(v)) throw new Bad('Links must start with https://, / or #'); return v; };
const date = v => { v = str(v, 10, 'Date'); if (v && !(/^\d{4}-\d\d-\d\d$/.test(v) && DateTime.fromISO(v).isValid)) throw new Bad('That date is not valid'); return v; };
const today = () => DateTime.now().setZone(settings().timezone).toISODate();
const byId = (t, id) => data[t].find(x => x.id === +id) || (() => { throw new Bad('Not found', 404); })();
const newest = t => [...data[t]].sort((a, b) => b.id - a.id);
const NO = 'This is a showcase, so accounts can’t be connected here. It works on the full site.';

const say = (r, direction, author, body, via) => { add('messages', { ref: r, direction, author, body, via, created: now() }); const e = data.enquiries.find(x => x.ref === r); if (e) { e.status = direction === 'in' ? 'new' : 'replied'; save(); } };
function book(b, source, opt) {
  const f = { name: str(b.name, 100, 'Name', true), email: email(b.email, source === 'web'), phone: str(b.phone, 40, 'Phone', true), vehicle: str(b.vehicle, 120, 'Vehicle'), service: str(b.service, 120, 'Service', true), notes: str(b.notes, 2000, 'Notes') };
  const slot = findSlot(b.start, opt); if (!slot?.free) throw new Bad('That time has just been taken. Pick another one.', 409);
  const row = add('bookings', { ref: ref('B'), token: token(), ...f, start: slot.start, end: slot.end, status: 'confirmed', source, seq: 0, created: now() });
  if (f.notes) say(row.ref, 'in', f.name, f.notes, source);
  M.bookingChanged(row, 'created'); return row;
}
function move(b, start, { force = false, ...opt } = {}) {
  if (b.status !== 'confirmed') throw new Bad('This appointment is cancelled', 409);
  let slot = findSlot(start, { ...opt, exceptId: b.id });
  if (!slot?.free) {
    if (!force) throw new Bad(opt.ignoreNotice ? 'That time is full, in the past or outside opening hours.' : 'That time has just been taken. Pick another one.', 409, { canForce: !!opt.ignoreNotice });
    const a = DateTime.fromISO(String(start)); slot = { start: a.toUTC().toISO(), end: a.plus({ minutes: settings().slotMinutes }).toUTC().toISO() };
  }
  if (slot.start !== b.start) { Object.assign(b, { start: slot.start, end: slot.end, seq: b.seq + 1 }); save(); M.bookingChanged(b, 'moved'); }
  return b;
}
function cancel(b) { if (b.status !== 'cancelled') { b.status = 'cancelled'; b.seq++; save(); M.bookingChanged(b, 'cancelled'); } return b; }

// Made-up customers, so the admin panel has something to show.
if (fresh) {
  const free = range(today(), 12, { ignoreNotice: true }).flatMap(d => d.slots.filter(s => s.free).filter((_, i) => i % 3 === 1));
  [['Sample Alder', '2016 Ford F-150', 'Front brake pads and rotors', 'Grinding noise when I stop'], ['Sample Birch', '2012 Honda CR-V', 'Tire rotation', ''], ['Sample Cedar', '2019 Chevy Equinox', 'Check engine light', 'Light came on Sunday'], ['Sample Maple', '2014 Toyota Camry', 'Full synthetic oil change', ''], ['Sample Oak', '2018 Jeep Cherokee', 'Wheel balance', '']]
    .forEach(([name, vehicle, service, notes], i) => { if (free[i]) book({ name, vehicle, service, notes, email: `sample${i + 1}@example.com`, phone: '555-0100', start: free[i].start }, 'web', { ignoreNotice: true }); });
  const e = add('enquiries', { ref: ref('E'), name: 'Sample Willow', email: 'willow@example.com', phone: '', vehicle: '2014 Toyota Corolla', status: 'new', created: now() });
  say(e.ref, 'in', e.name, 'Do you have two tires for a 2014 Corolla, and could you fit them this week?', 'web');
  add('reviews', { name: 'Sample review', rating: 5, body: 'This is a made-up review that shows how the owner approves one before it goes on the site.', status: 'pending', reply: '', created: now() });
  add('banners', { kind: 'offer', text: 'Buy 4 tires, get free rotations for life', link_label: 'See tires', link_url: '#tires', starts: '', ends: '', active: 1 });
  save();
}

const live = () => { const d = today(); return newest('banners').filter(b => b.active && (!b.starts || b.starts <= d) && (!b.ends || b.ends >= d)); };
function siteData() {
  const s = settings(), t = today(), { googleSnapshot, ...c } = content();
  return { content: c, hours: s.hours, daysAhead: s.daysAhead, timezone: s.timezone, today: t, banners: live(), holidays: all('SELECT * FROM holidays').filter(h => h.date >= t).slice(0, 6), next: nextFree(),
    google: { live: false, ...googleSnapshot, url: c.mapsUrl }, reviews: newest('reviews').filter(r => r.status === 'published').slice(0, 30) };
}
const publicBooking = b => ({ ref: b.ref, token: b.token, name: b.name, service: b.service, vehicle: b.vehicle, start: b.start, end: b.end, when: when(b.start), status: b.status, past: b.start < now(), links: addLinks(b), emailed: false, demo: true });
const adminBooking = b => ({ ...b, date: local(b.start).toISODate(), time: local(b.start).toFormat('h:mm a'), minutes: local(b.start).hour * 60 + local(b.start).minute, length: (Date.parse(b.end) - Date.parse(b.start)) / 60e3 });
const mine = t => data.bookings.find(b => b.token === t) || (() => { throw new Bad('We cannot find that appointment', 404); })();
const open = b => { if (b.start < now()) throw new Bad('This appointment has already started. Call us instead.', 409); return b; };
const talk = r => data.enquiries.find(x => x.ref === r) || data.bookings.find(x => x.ref === r) || (() => { throw new Bad('Not found', 404); })();
const said = r => data.messages.filter(m => m.ref === r);
const status = () => ({ connection: null, mailSync: null, syncError: null, oauth: Object.fromEntries(['google', 'microsoft'].map(k => [k, { ready: false, redirect: `https://your-site/api/admin/oauth/${k}/callback` }])), google: { connected: false },
  feed: 'The full site shows a private calendar link here.', counts: { messages: data.enquiries.filter(e => e.status === 'new').length, reviews: data.reviews.filter(r => r.status === 'pending').length, held: data.outbox.length } });
const bannerIn = b => ({ kind: b.kind === 'offer' ? 'offer' : 'news', text: str(b.text, 160, 'Banner text', true), link_label: str(b.link_label, 40, 'Button text'), link_url: link(b.link_url), starts: date(b.starts), ends: date(b.ends), active: b.active ? 1 : 0 });
const closed = days => { save(); return { clash: days.flatMap(d => bookingsOn(d).map(adminBooking)) }; };
const ok = { ok: true };

const routes = [
  ['GET /site', () => siteData()],
  ['GET /availability', (p, b, q) => range(q.get('from') || '', Math.min(Math.max(+q.get('days') || 14, 1), 42))],
  ['POST /bookings', (p, b) => publicBooking(book(b, 'web'))],
  ['GET /bookings/:t', p => publicBooking(mine(p.t))],
  ['POST /bookings/:t/move', (p, b) => publicBooking(move(open(mine(p.t)), b.start))],
  ['POST /bookings/:t/cancel', p => publicBooking(cancel(open(mine(p.t))))],
  ['POST /enquiries', (p, b) => { const e = { ref: ref('E'), name: str(b.name, 100, 'Name', true), email: email(b.email), phone: str(b.phone, 40, 'Phone'), vehicle: str(b.vehicle, 120, 'Vehicle') }, text = str(b.message, 4000, 'Message', true); add('enquiries', { ...e, status: 'new', created: now() }); say(e.ref, 'in', e.name, text, 'web'); M.enquiryReceived(e, text); return { ok: true, demo: true }; }],
  ['POST /reviews', (p, b) => { const r = { name: str(b.name, 80, 'Name', true), rating: Math.round(+b.rating), body: str(b.body, 2000, 'Review', true) }; if (!(r.rating >= 1 && r.rating <= 5)) throw new Bad('Pick a star rating'); add('reviews', { ...r, status: 'pending', reply: '', created: now() }); M.reviewReceived(r); return { ok: true, demo: true, googleUrl: content().mapsUrl }; }],
  ['GET /admin/session', () => ({ signedIn: true, needsSetup: false, needsCode: false, shopName: content().shopName })],
  ['POST /admin/logout', () => { location.href = '/'; return new Promise(() => {}); }],
  ['GET /admin/status', status],
  ['GET /admin/week', (p, b, q) => { const s = settings(); let d = DateTime.fromISO(q.get('from') || '', { zone: s.timezone }); if (!d.isValid) d = DateTime.now().setZone(s.timezone); d = d.startOf('week'); const a = d.toUTC().toISO(), z = d.plus({ days: 7 }).toUTC().toISO();
    return { from: d.toISODate(), today: today(), slotMinutes: s.slotMinutes, carsPerSlot: s.carsPerSlot, hours: s.hours, days: range(d.toISODate(), 7, { ignoreNotice: true }), bookings: data.bookings.filter(x => x.status === 'confirmed' && x.start >= a && x.start < z).sort((x, y) => x.start.localeCompare(y.start)).map(adminBooking) }; }],
  ['GET /admin/availability', (p, b, q) => range(q.get('from') || '', Math.min(+q.get('days') || 14, 42), { ignoreNotice: true, exceptId: +q.get('except') || 0 })],
  ['POST /admin/bookings', (p, b) => adminBooking(book(b, 'phone', { ignoreNotice: true }))],
  ['POST /admin/bookings/:id/move', (p, b) => adminBooking(move(byId('bookings', p.id), b.start, { ignoreNotice: true, force: b.force === true }))],
  ['POST /admin/bookings/:id/cancel', p => adminBooking(cancel(byId('bookings', p.id)))],
  ['GET /admin/threads', () => [...data.enquiries, ...data.bookings.filter(b => said(b.ref).length)].map(t => { const m = said(t.ref).at(-1); return { ...t, last: m.body, at: m.created, ...(t.start && { booking: when(t.start), status: m.direction === 'in' ? 'open' : 'replied' }) }; }).sort((a, b) => b.at.localeCompare(a.at))],
  ['GET /admin/threads/:r', p => { const t = talk(p.r); return { thread: { ...t, booking: t.start ? when(t.start) : null }, messages: said(t.ref) }; }],
  ['POST /admin/threads/:r', (p, b) => { const t = talk(p.r); if (!t.email) throw new Bad('There is no email address for this customer. Call them instead.'); const body = str(b.body, 8000, 'Reply', true); say(t.ref, 'out', 'You', body, 'admin'); M.customerReplied(t, body); return { ok: true, sent: false }; }],
  ['POST /admin/threads/:r/close', p => { talk(p.r).status = 'closed'; save(); return ok; }],
  ['GET /admin/reviews', () => newest('reviews')],
  ['PUT /admin/reviews/:id', (p, b) => { Object.assign(byId('reviews', p.id), { status: ['published', 'hidden'].includes(b.status) ? b.status : 'pending', reply: str(b.reply, 2000, 'Reply') }); save(); return ok; }],
  ['GET /admin/banners', () => { const on = new Set(live().map(b => b.id)); return newest('banners').map(b => ({ ...b, live: on.has(b.id) })); }],
  ['POST /admin/banners', (p, b) => { add('banners', bannerIn(b)); return ok; }],
  ['PUT /admin/banners/:id', (p, b) => { Object.assign(byId('banners', p.id), bannerIn(b)); save(); return ok; }],
  ['DELETE /admin/banners/:id', p => { data.banners = data.banners.filter(b => b.id !== +p.id); save(); return ok; }],
  ['GET /admin/content', () => content()],
  ['PUT /admin/content', (p, b) => {
    const c = content(), text = { shopName: 80, headline: 120, subhead: 300, about: 1000, phone: 40, address: 200 };
    for (const [k, n] of Object.entries(text)) c[k] = str(b[k], n, k, ['shopName', 'headline', 'phone'].includes(k));
    c.email = email(b.email, false); c.mapsUrl = link(b.mapsUrl); c.facebookUrl = link(b.facebookUrl);
    if (!/^#[0-9a-f]{6}$/i.test(b.accent)) throw new Bad('Pick an accent color'); c.accent = b.accent;
    c.show = Object.fromEntries(Object.keys(c.show).map(k => [k, !!b.show?.[k]]));
    const rows = (v, keys, label) => v.map(r => Object.fromEntries(keys.map((k, i) => [k, str(r[k], 300, `${label}: ${k}`, i < 2)])));
    c.services = rows(b.services, ['name', 'group', 'price', 'note', 'part'], 'Service'); c.tires = rows(b.tires, ['size', 'name', 'price', 'warranty', 'fits'], 'Tire'); c.faq = b.faq.map(f => ({ q: str(f.q, 200, 'Question', true), a: str(f.a, 1000, 'Answer', true) }));
    c.seoTitle = str(b.seoTitle, 120, 'Search title'); c.seoDescription = str(b.seoDescription, 320, 'Search description', true); c.shareImage = link(b.shareImage) || '/og.jpg';
    data.content = c; save(); return c; }],
  ['GET /admin/settings', () => ({ settings: structuredClone(settings()), holidays: all('SELECT * FROM holidays') })],
  ['PUT /admin/settings', (p, b) => {
    const s = structuredClone(settings()), num = (v, lo, hi, l) => { v = Math.round(+v); if (!(v >= lo && v <= hi)) throw new Bad(`${l} must be between ${lo} and ${hi}`); return v; };
    s.slotMinutes = num(b.slotMinutes, 10, 480, 'Slot length'); s.carsPerSlot = num(b.carsPerSlot, 1, 20, 'Cars per slot'); s.minNoticeHours = num(b.minNoticeHours, 0, 168, 'Notice'); s.daysAhead = num(b.daysAhead, 1, 365, 'Days ahead'); s.notifyEmail = email(b.notifyEmail, false);
    for (let d = 1; d <= 7; d++) { const h = b.hours?.[d]; if (h && !(/^\d\d:\d\d$/.test(h.open) && /^\d\d:\d\d$/.test(h.close) && h.open < h.close)) throw new Bad('Closing time must be after opening time'); s.hours[d] = h ? { open: h.open, close: h.close } : null; }
    data.settings = s; save(); return s; }],
  ['POST /admin/holidays', (p, b) => {
    const from = date(b.date), to = date(b.to) || from; if (!from) throw new Bad('Pick a date');
    const n = DateTime.fromISO(to).diff(DateTime.fromISO(from), 'days').days; if (n < 0 || n > 60) throw new Bad('The last day must be after the first, and within 60 days');
    const name = str(b.name, 80, 'Name') || 'Closed', days = Array.from({ length: n + 1 }, (_, i) => DateTime.fromISO(from).plus({ days: i }).toISODate());
    data.holidays = data.holidays.filter(h => !days.includes(h.date)).concat(days.map(d => ({ date: d, name }))); return closed(days); }],
  ['POST /admin/holidays/major', () => { const t = today(), y = +t.slice(0, 4), more = [...majorHolidays(y), ...majorHolidays(y + 1)].filter(h => h.date >= t && !data.holidays.some(x => x.date === h.date)); data.holidays.push(...more); return closed(more.map(h => h.date)); }],
  ['DELETE /admin/holidays/:d', p => { data.holidays = data.holidays.filter(h => h.date !== p.d); save(); return ok; }],
  ['GET /admin/outbox', () => newest('outbox').slice(0, 200)],
  ['POST /admin/sync', status],
  ...['connect/smtp', 'google-reviews', 'feed/reset', 'disconnect'].map(x => [`POST /admin/${x}`, () => { throw new Bad(NO); }]),
].map(([k, fn]) => { const [method, path] = k.split(' '), keys = []; return { method, re: new RegExp(`^/api${path.replace(/:(\w+)/g, (_, n) => { keys.push(n); return '([^/]+)'; })}$`), keys, fn }; });

const real = window.fetch.bind(window);
window.fetch = async (input, o = {}) => {
  const u = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (u.origin !== location.origin || !u.pathname.startsWith('/api/')) return real(input, o);
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  for (const r of routes) {
    const m = r.method === (o.method || 'GET') && u.pathname.match(r.re); if (!m) continue;
    try { return reply(await r.fn(Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), o.body ? JSON.parse(o.body) : {}, u.searchParams)); }
    catch (e) { if (!e.status) console.error(e); return reply({ error: e.status ? e.message : 'Something went wrong in the showcase', ...e.extra }, e.status || 500); }
  }
  return reply({ error: 'Not part of the showcase' }, 404);
};
// Calendar files are made here, since there is no server to download them from.
document.addEventListener('click', e => {
  const m = e.target.closest?.('a')?.getAttribute('href')?.match(/\/api\/bookings\/([^/]+)\/invite\.ics$/); if (!m) return;
  e.preventDefault(); const url = URL.createObjectURL(new Blob([calendar([event(mine(m[1]))])], { type: 'text/calendar' }));
  Object.assign(document.createElement('a'), { href: url, download: 'appointment.ics' }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
});

/* Redraw the page with today's openings and anything changed in the demo admin. */
const name = document.documentElement.dataset.page;
if (name) {
  const page = new DOMParser().parseFromString(render(name, siteData()), 'text/html');
  const label = document.querySelector('.showcase'); page.querySelector('#banners').prepend(label.cloneNode(true));
  document.title = page.title; document.body.replaceChildren(...page.body.childNodes);
}
document.querySelector('#demoReset')?.addEventListener('click', () => { reset(); location.reload(); });
