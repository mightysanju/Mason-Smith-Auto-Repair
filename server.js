import express from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import { DateTime } from 'luxon';
import { all, content, db, get, kv, now, run, secret, settings, token } from './lib/db.js';
import { majorHolidays } from './lib/seed.js';
import { bookingsOn, findSlot, local, nextFree, range, when } from './lib/slots.js';
import { addLinks, calendar, event } from './lib/ics.js';
import * as P from './lib/providers.js';
import * as M from './lib/mail.js';
import * as S from './lib/sync.js';
import { llms, render, sitemap } from './lib/render.js';

export const app = express();
const PORT = process.env.PORT || 4310;
app.disable('x-powered-by');
const LIVE = process.env.NODE_ENV === 'production', HTTPS = P.BASE.startsWith('https');
// A host's temporary address should not compete with the shop's real domain in search results.
const TEMPORARY = new URL(P.BASE).hostname.endsWith('.onrender.com');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
// Render sits behind Cloudflare, which overwrites this header, so visitors can't fake it.
const visitor = req => (process.env.RENDER && req.get('cf-connecting-ip')) || req.ip;
app.get('/healthz', (req, res) => { get('SELECT 1 AS ok'); res.type('text/plain').send('ok'); });
app.use((req, res, next) => {
  res.set({ 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...(HTTPS && { 'Strict-Transport-Security': 'max-age=15552000' }), ...(TEMPORARY && { 'X-Robots-Tag': 'noindex' }) });
  // Browsers always send Origin on cross-site writes. Refuse any that is not this site.
  const o = req.get('origin');
  if (req.method !== 'GET' && o && o !== P.BASE && new URL(o === 'null' ? 'http://null' : o).host !== req.get('host')) return res.status(403).json({ error: 'Cross-site request refused' });
  next();
});
app.use(compression());
app.use(express.json({ limit: '200kb' }));
app.use('/vendor/three', express.static('node_modules/three/build', { maxAge: '7d' }));
app.use('/vendor/saira', express.static('node_modules/@fontsource-variable/saira', { maxAge: '30d' }));
const clean = (from, to) => app.get(from, (req, res) => res.redirect(301, to));
clean('/index.html', '/'); clean('/favicon.ico', '/icon-192.png');
const page = name => (req, res) => { if (req.path.length > 1 && req.path.endsWith('/')) return res.redirect(301, req.path.replace(/\/+$/, '')); res.set('Cache-Control', 'no-cache').type('html').send(render(name, siteData())); };
app.get('/', page('home')); app.get('/services', page('services')); app.get('/privacy', page('privacy'));
app.get('/tires', (req, res) => content().show.tires ? page('tires')(req, res) : res.redirect('/services'));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(sitemap(contentDate())));
app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /calendar/\n\nSitemap: ${P.BASE}/sitemap.xml\n`));
app.get('/llms.txt', (req, res) => res.type('text/plain').send(llms(siteData())));
app.get('/site.webmanifest', (req, res) => res.type('application/manifest+json').send(JSON.stringify({ name: content().shopName, short_name: content().shopName.split(' ').slice(0, 2).join(' '), start_url: '/', display: 'browser', background_color: '#000000', theme_color: '#000000', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] })));
app.use(express.static('public'));

class Bad extends Error { constructor(m, status = 400, extra) { super(m); this.status = status; this.extra = extra; } }
const str = (v, max, label, need) => {
  v = typeof v === 'string' ? v.trim() : '';
  if (need && !v) throw new Bad(`${label} is missing`);
  if (v.length > max) throw new Bad(`${label} is too long`);
  return v;
};
const email = (v, need = true) => {
  v = str(v, 200, 'Email', need);
  if (v && !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(v)) throw new Bad('That email address does not look right');
  return v;
};
const hits = new Map();
const limit = (n, mins) => (req, res, next) => {
  const k = req.path + visitor(req), t = Date.now(), h = (hits.get(k) || []).filter(x => t - x < mins * 60e3);
  if (h.length >= n) return res.status(429).json({ error: 'Too many tries. Wait a few minutes, or call us.' });
  hits.set(k, [...h, t]); next();
};
setInterval(() => hits.clear(), 3600e3).unref();
const ref = p => p + Array.from(crypto.randomBytes(6), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const bg = p => Promise.resolve(p).catch(e => console.error('Background job failed:', e.message));

/* ---------- public ---------- */
const activeBanners = () => {
  const d = DateTime.now().setZone(settings().timezone).toISODate();
  return all('SELECT id,kind,text,link_label,link_url FROM banners WHERE active=1 AND (starts IS NULL OR starts=\'\' OR starts<=?) AND (ends IS NULL OR ends=\'\' OR ends>=?) ORDER BY id DESC', d, d);
};
const contentDate = () => kv('contentAt') || now();
if (!kv('contentAt')) kv('contentAt', now());
function siteData() {
  const s = settings(), today = DateTime.now().setZone(s.timezone).toISODate();
  const g = S.googleReviews();
  const { googleSnapshot, ...c } = content();
  return { content: c, hours: s.hours, daysAhead: s.daysAhead, timezone: s.timezone, today, banners: activeBanners(),
    holidays: all('SELECT * FROM holidays WHERE date>=? ORDER BY date LIMIT 6', today), next: nextFree(),
    google: g?.live ? g : { live: false, ...googleSnapshot, url: c.mapsUrl },
    reviews: all(`SELECT name,rating,body,reply,created FROM reviews WHERE status='published' ORDER BY id DESC LIMIT 30`) };
}
app.get('/api/site', (req, res) => res.json(siteData()));
app.get('/api/availability', (req, res) => res.json(range(String(req.query.from || ''), Math.min(Math.max(+req.query.days || 14, 1), 42))));

function createBooking(b, source, opt) {
  const s = settings();
  const f = { name: str(b.name, 100, 'Name', true), email: email(b.email, source === 'web'), phone: str(b.phone, 40, 'Phone', true), vehicle: str(b.vehicle, 120, 'Vehicle'), service: str(b.service, 120, 'Service', true), notes: str(b.notes, 2000, 'Notes') };
  if (source === 'web' && !content().services.some(x => x.name === f.service) && f.service !== 'Something else') throw new Bad('Pick a service from the list');
  const slot = findSlot(b.start, opt);
  if (!slot?.free) throw new Bad('That time has just been taken. Pick another one.', 409);
  const r = ref('B');
  run('INSERT INTO bookings(ref,token,name,email,phone,vehicle,service,notes,start,end,source,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', r, token(), f.name, f.email, f.phone, f.vehicle, f.service, f.notes, slot.start, slot.end, source, now());
  if (f.notes) run('INSERT INTO messages(ref,direction,author,body,via,created) VALUES(?,?,?,?,?,?)', r, 'in', f.name, f.notes, source, now());
  const row = get('SELECT * FROM bookings WHERE ref=?', r);
  bg(M.bookingChanged(row, 'created'));
  return row;
}
function moveBooking(b, start, { force = false, ...opt } = {}) {
  if (b.status !== 'confirmed') throw new Bad('This appointment is cancelled', 409);
  let slot = findSlot(start, { ...opt, exceptId: b.id });
  if (!slot?.free) {
    if (!force) throw new Bad(opt.ignoreNotice ? 'That time is full, in the past or outside opening hours.' : 'That time has just been taken. Pick another one.', 409, { canForce: !!opt.ignoreNotice });
    const a = DateTime.fromISO(String(start)); if (!a.isValid) throw new Bad('Not a valid time');
    slot = { start: a.toUTC().toISO(), end: a.plus({ minutes: settings().slotMinutes }).toUTC().toISO() };
  }
  if (slot.start === b.start) return b;
  run('UPDATE bookings SET start=?, end=?, seq=seq+1 WHERE id=?', slot.start, slot.end, b.id);
  const row = get('SELECT * FROM bookings WHERE id=?', b.id);
  bg(M.bookingChanged(row, 'moved'));
  return row;
}
function cancelBooking(b) {
  if (b.status === 'cancelled') return b;
  run(`UPDATE bookings SET status='cancelled', seq=seq+1 WHERE id=?`, b.id);
  const row = get('SELECT * FROM bookings WHERE id=?', b.id);
  bg(M.bookingChanged(row, 'cancelled'));
  return row;
}
const publicBooking = b => ({ ref: b.ref, token: b.token, name: b.name, service: b.service, vehicle: b.vehicle, start: b.start, end: b.end, when: when(b.start), status: b.status, past: b.start < now(), links: addLinks(b), emailed: !!P.connection() });
const byToken = req => { const b = get('SELECT * FROM bookings WHERE token=?', req.params.token); if (!b) throw new Bad('We cannot find that appointment', 404); return b; };

app.post('/api/bookings', limit(12, 10), (req, res) => { if (req.body?.website) return res.json({}); res.json(publicBooking(createBooking(req.body || {}, 'web'))); });
app.get('/api/bookings/:token', (req, res) => res.json(publicBooking(byToken(req))));
app.get('/api/bookings/:token/invite.ics', (req, res) => res.type('text/calendar').attachment('appointment.ics').send(calendar([event(byToken(req))])));
app.post('/api/bookings/:token/move', limit(20, 10), (req, res) => { const b = byToken(req); if (b.start < now()) throw new Bad('This appointment has already started. Call us instead.', 409); res.json(publicBooking(moveBooking(b, req.body?.start))); });
app.post('/api/bookings/:token/cancel', (req, res) => { const b = byToken(req); if (b.start < now()) throw new Bad('This appointment has already started. Call us instead.', 409); res.json(publicBooking(cancelBooking(b))); });

app.post('/api/enquiries', limit(6, 10), (req, res) => {
  const b = req.body || {}; if (b.website) return res.json({ ok: true });
  const f = { ref: ref('E'), name: str(b.name, 100, 'Name', true), email: email(b.email), phone: str(b.phone, 40, 'Phone'), vehicle: str(b.vehicle, 120, 'Vehicle') };
  const body = str(b.message, 4000, 'Message', true);
  run('INSERT INTO enquiries(ref,name,email,phone,vehicle,created) VALUES(?,?,?,?,?,?)', f.ref, f.name, f.email, f.phone, f.vehicle, now());
  S.addMessage(f.ref, 'in', f.name, body, 'web');
  bg(M.enquiryReceived(f, body));
  res.json({ ok: true, ref: f.ref });
});
app.post('/api/reviews', limit(4, 30), (req, res) => {
  const b = req.body || {}; if (b.website) return res.json({ ok: true });
  const r = { name: str(b.name, 80, 'Name', true), rating: Math.round(+b.rating), body: str(b.body, 2000, 'Review', true) };
  if (!(r.rating >= 1 && r.rating <= 5)) throw new Bad('Pick a star rating');
  run('INSERT INTO reviews(name,rating,body,created) VALUES(?,?,?,?)', r.name, r.rating, r.body, now());
  bg(M.reviewReceived(r));
  res.json({ ok: true, googleUrl: S.googleReviews()?.writeUrl || content().mapsUrl });
});
app.get('/calendar/:token.ics', (req, res) => {
  if (req.params.token !== kv('feedToken')) throw new Bad('Not found', 404);
  res.type('text/calendar').send(calendar(all(`SELECT * FROM bookings WHERE status='confirmed' AND start>?`, new Date(Date.now() - 90 * 864e5).toISOString()).map(b => event(b, { forShop: true }))));
});

/* ---------- admin ---------- */
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const scrypt = (p, salt) => crypto.scryptSync(p, salt, 64).toString('hex');
const cookie = req => /(?:^|; )ms_admin=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
const signedIn = req => { const c = cookie(req); return !!c && !!get('SELECT 1 FROM sessions WHERE hash=? AND expires>?', sha(c), Date.now()); };
const signIn = (req, res) => {
  const t = token(32), age = 14 * 864e5;
  run('DELETE FROM sessions WHERE expires<?', Date.now());
  run('INSERT INTO sessions VALUES(?,?)', sha(t), Date.now() + age);
  res.cookie('ms_admin', t, { httpOnly: true, sameSite: 'lax', secure: HTTPS, maxAge: age, path: '/' });
};
const isLocal = req => !LIVE && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.get('x-forwarded-for');
app.get('/api/admin/session', (req, res) => res.json({ signedIn: signedIn(req), needsSetup: !kv('admin'), needsCode: !isLocal(req), shopName: content().shopName }));
app.post('/api/admin/setup', limit(10, 10), (req, res) => {
  if (kv('admin')) throw new Bad('The owner account already exists', 409);
  if (!isLocal(req) && (!process.env.SETUP_CODE || req.body?.code !== process.env.SETUP_CODE)) throw new Bad('The setup code is wrong', 403);
  const p = req.body?.password;
  if (typeof p !== 'string' || p.length < 10) throw new Bad('Use at least 10 characters');
  const salt = token(16); kv('admin', { salt, hash: scrypt(p, salt) });
  signIn(req, res); res.json({ ok: true });
});
app.post('/api/admin/login', limit(8, 10), (req, res) => {
  const a = kv('admin'), p = String(req.body?.password || '');
  if (!a || !crypto.timingSafeEqual(Buffer.from(scrypt(p, a.salt)), Buffer.from(a.hash))) throw new Bad('Wrong password', 401);
  signIn(req, res); res.json({ ok: true });
});
const A = express.Router();
app.use('/api/admin', (req, res, next) => signedIn(req) ? next() : res.status(401).json({ error: 'Sign in first' }), A);
A.post('/logout', (req, res) => { run('DELETE FROM sessions WHERE hash=?', sha(cookie(req))); res.clearCookie('ms_admin'); res.json({ ok: true }); });

const status = () => ({
  connection: P.connection(), mailSync: kv('mailSync'), syncError: kv('syncError'),
  oauth: Object.fromEntries(Object.entries(P.oauth).map(([k, o]) => [k, { ready: !!(o.id && o.secret), redirect: P.redirectUri(k) }])),
  google: secret('places') ? { connected: true, ...(S.googleReviews() || {}), reviews: undefined } : { connected: false },
  feed: `${P.BASE}/calendar/${kv('feedToken')}.ics`, counts: {
    messages: get(`SELECT COUNT(*) n FROM enquiries WHERE status='new'`).n, reviews: get(`SELECT COUNT(*) n FROM reviews WHERE status='pending'`).n,
    held: get(`SELECT COUNT(*) n FROM outbox WHERE status<>'sent'`).n } });
const adminBooking = b => ({ ...b, date: local(b.start).toISODate(), time: local(b.start).toFormat('h:mm a'), minutes: local(b.start).hour * 60 + local(b.start).minute, length: (Date.parse(b.end) - Date.parse(b.start)) / 60e3 });
A.get('/status', (req, res) => res.json(status()));
A.get('/week', (req, res) => {
  const s = settings(); let d = DateTime.fromISO(String(req.query.from || ''), { zone: s.timezone }); if (!d.isValid) d = DateTime.now().setZone(s.timezone);
  d = d.startOf('week');
  const a = d.toUTC().toISO(), z = d.plus({ days: 7 }).toUTC().toISO();
  res.json({ from: d.toISODate(), today: DateTime.now().setZone(s.timezone).toISODate(), slotMinutes: s.slotMinutes, carsPerSlot: s.carsPerSlot, hours: s.hours,
    days: range(d.toISODate(), 7, { ignoreNotice: true }), bookings: all(`SELECT * FROM bookings WHERE status='confirmed' AND start>=? AND start<? ORDER BY start`, a, z).map(adminBooking) });
});
A.get('/availability', (req, res) => res.json(range(String(req.query.from || ''), Math.min(+req.query.days || 14, 42), { ignoreNotice: true, exceptId: +req.query.except || 0 })));
A.post('/bookings', (req, res) => res.json(adminBooking(createBooking(req.body || {}, 'phone', { ignoreNotice: true }))));
const bookingById = req => get('SELECT * FROM bookings WHERE id=?', +req.params.id) || (() => { throw new Bad('Not found', 404); })();
A.post('/bookings/:id/move', (req, res) => res.json(adminBooking(moveBooking(bookingById(req), req.body?.start, { ignoreNotice: true, force: req.body?.force === true }))));
A.post('/bookings/:id/cancel', (req, res) => res.json(adminBooking(cancelBooking(bookingById(req)))));

A.get('/threads', (req, res) => {
  const last = `(SELECT body FROM messages m WHERE m.ref=x.ref ORDER BY id DESC LIMIT 1) last, (SELECT created FROM messages m WHERE m.ref=x.ref ORDER BY id DESC LIMIT 1) at, (SELECT direction FROM messages m WHERE m.ref=x.ref ORDER BY id DESC LIMIT 1) dir`;
  res.json([...all(`SELECT ref,name,email,phone,vehicle,status,${last} FROM enquiries x`),
    ...all(`SELECT ref,name,email,phone,vehicle,service,start,${last} FROM bookings x WHERE EXISTS(SELECT 1 FROM messages m WHERE m.ref=x.ref)`).map(b => ({ ...b, booking: when(b.start), status: b.dir === 'in' ? 'open' : 'replied' }))]
    .sort((a, b) => b.at.localeCompare(a.at)));
});
A.get('/threads/:ref', (req, res) => { const t = S.thread(req.params.ref); if (!t) throw new Bad('Not found', 404); res.json({ thread: { ...t, booking: t.start ? when(t.start) : null }, messages: all('SELECT * FROM messages WHERE ref=? ORDER BY id', t.ref) }); });
A.post('/threads/:ref', async (req, res) => {
  const t = S.thread(req.params.ref); if (!t) throw new Bad('Not found', 404);
  if (!t.email) throw new Bad('There is no email address for this customer. Call them instead.');
  const body = str(req.body?.body, 8000, 'Reply', true);
  S.addMessage(t.ref, 'out', 'You', body, 'admin'); await M.customerReplied(t, body); res.json({ ok: true, sent: !!P.connection() });
});
A.post('/threads/:ref/close', (req, res) => { run(`UPDATE enquiries SET status='closed' WHERE ref=?`, req.params.ref); res.json({ ok: true }); });

A.get('/reviews', (req, res) => res.json(all('SELECT * FROM reviews ORDER BY id DESC')));
A.put('/reviews/:id', (req, res) => {
  const st = req.body?.status; if (!['published', 'hidden', 'pending'].includes(st)) throw new Bad('Unknown status');
  run('UPDATE reviews SET status=?, reply=? WHERE id=?', st, str(req.body.reply, 2000, 'Reply'), +req.params.id); res.json({ ok: true });
});

const link = v => { v = str(v, 500, 'Link'); if (v && !/^(https?:\/\/|\/(?!\/)|#|tel:|mailto:)/i.test(v)) throw new Bad('Links must start with https://, / or #'); return v; };
const date = v => { v = str(v, 10, 'Date'); if (v && !(/^\d{4}-\d\d-\d\d$/.test(v) && DateTime.fromISO(v).isValid)) throw new Bad('That date is not valid'); return v; };
const bannerIn = b => [b.kind === 'offer' ? 'offer' : 'news', str(b.text, 160, 'Banner text', true), str(b.link_label, 40, 'Button text'), link(b.link_url), date(b.starts), date(b.ends), b.active ? 1 : 0];
A.get('/banners', (req, res) => { const live = new Set(activeBanners().map(b => b.id)); res.json(all('SELECT * FROM banners ORDER BY id DESC').map(b => ({ ...b, live: live.has(b.id) }))); });
A.post('/banners', (req, res) => { run('INSERT INTO banners(kind,text,link_label,link_url,starts,ends,active) VALUES(?,?,?,?,?,?,?)', ...bannerIn(req.body || {})); res.json({ ok: true }); });
A.put('/banners/:id', (req, res) => { run('UPDATE banners SET kind=?,text=?,link_label=?,link_url=?,starts=?,ends=?,active=? WHERE id=?', ...bannerIn(req.body || {}), +req.params.id); res.json({ ok: true }); });
A.delete('/banners/:id', (req, res) => { run('DELETE FROM banners WHERE id=?', +req.params.id); res.json({ ok: true }); });

A.get('/content', (req, res) => res.json(content()));
A.put('/content', (req, res) => {
  const b = req.body || {}, c = content();
  const text = { shopName: 80, headline: 120, subhead: 300, about: 1000, phone: 40, address: 200 };
  for (const [k, n] of Object.entries(text)) c[k] = str(b[k], n, k, ['shopName', 'headline', 'phone'].includes(k));
  c.email = email(b.email, false); c.mapsUrl = link(b.mapsUrl); c.facebookUrl = link(b.facebookUrl);
  if (!/^#[0-9a-f]{6}$/i.test(b.accent)) throw new Bad('Pick an accent color'); c.accent = b.accent;
  for (const k of Object.keys(c.show)) c.show[k] = !!b.show?.[k];
  const rows = (v, keys, label) => { if (!Array.isArray(v) || v.length > 100) throw new Bad(`${label} is not a list`); return v.map(r => Object.fromEntries(keys.map((k, i) => [k, str(r[k], 300, `${label}: ${k}`, i < 2)]))); };
  c.services = rows(b.services, ['name', 'group', 'price', 'note', 'part'], 'Service'); c.tires = rows(b.tires, ['size', 'name', 'price', 'warranty', 'fits'], 'Tire');
  if (b.faq) { if (!Array.isArray(b.faq) || b.faq.length > 40) throw new Bad('Questions is not a list'); c.faq = b.faq.map(f => ({ q: str(f.q, 200, 'Question', true), a: str(f.a, 1000, 'Answer', true) })); }
  c.seoTitle = str(b.seoTitle, 120, 'Search title'); c.seoDescription = str(b.seoDescription, 320, 'Search description', true); c.shareImage = link(b.shareImage) || '/og.jpg';
  if (!/^(\/|https:)/.test(c.shareImage)) throw new Bad('The share image must start with / or https://');
  kv('contentAt', now()); kv('content', c); res.json(c);
});

A.get('/settings', (req, res) => res.json({ settings: settings(), holidays: all('SELECT * FROM holidays ORDER BY date') }));
A.put('/settings', (req, res) => {
  const b = req.body || {}, s = settings();
  const num = (v, lo, hi, l) => { v = Math.round(+v); if (!(v >= lo && v <= hi)) throw new Bad(`${l} must be between ${lo} and ${hi}`); return v; };
  s.slotMinutes = num(b.slotMinutes, 10, 480, 'Slot length'); s.carsPerSlot = num(b.carsPerSlot, 1, 20, 'Cars per slot');
  s.minNoticeHours = num(b.minNoticeHours, 0, 168, 'Notice'); s.daysAhead = num(b.daysAhead, 1, 365, 'Days ahead');
  s.notifyEmail = email(b.notifyEmail, false);
  for (let d = 1; d <= 7; d++) {
    const h = b.hours?.[d];
    if (h && !(/^\d\d:\d\d$/.test(h.open) && /^\d\d:\d\d$/.test(h.close) && h.open < h.close)) throw new Bad('Closing time must be after opening time');
    s.hours[d] = h ? { open: h.open, close: h.close } : null;
  }
  kv('settings', s); res.json(s);
});
A.post('/holidays', (req, res) => {
  const from = date(req.body?.date), to = date(req.body?.to) || from; if (!from) throw new Bad('Pick a date');
  const n = DateTime.fromISO(to).diff(DateTime.fromISO(from), 'days').days; if (n < 0 || n > 60) throw new Bad('The last day must be after the first, and within 60 days');
  const name = str(req.body?.name, 80, 'Name') || 'Closed', clash = [];
  for (let i = 0; i <= n; i++) { const d = DateTime.fromISO(from).plus({ days: i }).toISODate(); run('INSERT INTO holidays VALUES(?,?) ON CONFLICT(date) DO UPDATE SET name=excluded.name', d, name); clash.push(...bookingsOn(d).map(adminBooking)); }
  res.json({ clash });
});
A.post('/holidays/major', (req, res) => {
  const t = DateTime.now().setZone(settings().timezone), clash = [];
  for (const h of [...majorHolidays(t.year), ...majorHolidays(t.year + 1)]) if (h.date >= t.toISODate()) { run('INSERT OR IGNORE INTO holidays VALUES(?,?)', h.date, h.name); clash.push(...bookingsOn(h.date).map(adminBooking)); }
  res.json({ clash });
});
A.delete('/holidays/:date', (req, res) => { run('DELETE FROM holidays WHERE date=?', req.params.date); res.json({ ok: true }); });

const states = new Map();
A.get('/oauth/:p/start', (req, res) => {
  const o = P.oauth[req.params.p]; if (!o?.id || !o.secret) throw new Bad('This sign-in has not been set up yet');
  const st = token(); states.set(st, { p: req.params.p, s: cookie(req), t: Date.now() }); res.redirect(P.authUrl(req.params.p, st));
});
A.get('/oauth/:p/callback', async (req, res) => {
  const st = states.get(req.query.state); states.delete(req.query.state);
  let msg = '';
  try {
    if (!st || st.p !== req.params.p || st.s !== cookie(req) || Date.now() - st.t > 600e3) throw new Error('That sign-in link expired. Try again.');
    if (req.query.error) throw new Error('Access was not granted.');
    await P.finishOAuth(st.p, String(req.query.code)); bg(S.pollMail());
    for (const b of all(`SELECT * FROM bookings WHERE status='confirmed' AND start>?`, now())) bg(P.syncCalendar(b).then(id => run('UPDATE bookings SET cal_id=? WHERE id=?', id, b.id)));
  } catch (e) { msg = `?error=${encodeURIComponent(e.message)}`; }
  res.redirect(`/admin/${msg}#connections`);
});
A.post('/connect/smtp', async (req, res) => {
  const b = req.body || {}, pre = P.presets[b.preset] || {};
  const s = { user: email(b.user), pass: str(b.pass, 200, 'App password', true), smtp: pre.smtp || str(b.smtp, 200, 'Outgoing server', true), smtpPort: pre.smtpPort || Math.round(+b.smtpPort) || 465, imap: pre.imap || str(b.imap, 200, 'Incoming server', true) };
  try { await P.connectSmtp(s); } catch (e) { throw new Bad(`Could not sign in: ${e.responseText || e.message}`); }
  res.json(status());
});
A.post('/disconnect', (req, res) => { P.disconnect(); run('UPDATE bookings SET cal_id=NULL'); res.json(status()); });
A.post('/feed/reset', (req, res) => { kv('feedToken', token()); res.json(status()); });
A.post('/google-reviews', async (req, res) => { try { const g = await S.connectPlaces(str(req.body?.key, 200, 'API key', true), `${content().shopName}, ${content().address}`); if (!g.live) throw new Error(g.error); } catch (e) { throw new Bad(e.message); } res.json(status()); });
A.delete('/google-reviews', (req, res) => { secret('places', null); S.refreshGoogle(); res.json(status()); });
A.post('/sync', async (req, res) => { await Promise.all([S.pollMail(), S.refreshGoogle()]); res.json(status()); });

A.get('/outbox', (req, res) => res.json(all('SELECT id,kind,rcpt,subject,html,status,error,created,ics<>\'\' AS ics FROM outbox ORDER BY id DESC LIMIT 200')));
A.post('/outbox/:id/send', async (req, res) => { if (!P.connection()) throw new Bad('Connect an email account first'); await M.deliver(+req.params.id); const m = get('SELECT status,error FROM outbox WHERE id=?', +req.params.id); if (m.status !== 'sent') throw new Bad(m.error); res.json(m); });

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((req, res) => res.status(404).type('html').send(render('missing', siteData(), { path: '/404', title: `Page not found | ${content().shopName}`, description: 'This page does not exist.', noindex: true })));
app.use((e, req, res, next) => { if (!e.status || e.status >= 500) console.error(e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong on our side', ...e.extra }); });

if (process.env.NODE_ENV !== 'test') {
  S.startSync();
  const web = app.listen(PORT, () => console.log(`Site: ${P.BASE}\nAdmin: ${P.BASE}/admin/`));
  // Hosts ask politely before an update: finish open requests, then close the database cleanly.
  const stop = () => { const end = () => { try { db.close(); } finally { process.exit(0); } }; web.close(end); web.closeIdleConnections(); setTimeout(end, 8000).unref(); };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
}
export { db };
