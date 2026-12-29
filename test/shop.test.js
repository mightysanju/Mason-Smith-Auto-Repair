import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';

process.env.NODE_ENV = 'test';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'shop-'));
const { app } = await import('../server.js');
const { all, get, kv, run, secret, settings } = await import('../lib/db.js');
const S = await import('../lib/sync.js');
const slots = await import('../lib/slots.js');

const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
let cookie = '';
const call = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
  return { status: r.status, body: await r.json().catch(() => null) };
};
const got = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onData(s, _, cb) { const b = []; s.on('data', d => b.push(d)); s.on('end', async () => { got.push(await simpleParser(Buffer.concat(b))); cb(); }); } });
await new Promise(r => smtp.listen(0, '127.0.0.1', r));
const settle = async n => { for (let i = 0; i < 100 && got.length < n; i++) await new Promise(r => setTimeout(r, 20)); };
test.after(() => { srv.close(); smtp.close(); setTimeout(() => process.exit(), 50); });

const person = { name: 'Test Driver', email: 'driver@example.com', phone: '555-0100', vehicle: '2015 Civic', service: 'Tire rotation', notes: 'Rattles, "a lot"; badly' };
const free = async (i = 0) => (await call('GET', '/api/availability?days=14')).body.flatMap(d => d.slots).filter(s => s.free)[i];
let booking;

test('admin API is closed until signed in', async () => {
  assert.equal((await call('GET', '/api/admin/threads')).status, 401);
  assert.equal((await call('POST', '/api/admin/setup', { password: 'short' })).status, 400);
  assert.equal((await call('POST', '/api/admin/setup', { password: 'test-only-password' })).status, 200);
  assert.equal((await call('POST', '/api/admin/setup', { password: 'another-password' })).status, 409);
});
test('a slot can only be booked once', async () => {
  const s = await free();
  const r = await Promise.all([1, 2, 3].map(() => call('POST', '/api/bookings', { ...person, start: s.start })));
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409, 409]);
  booking = r.find(x => x.status === 200).body;
});
test('times that are not real slots are refused', async () => {
  const s = await free();
  const off = new Date(Date.parse(s.start) + 7 * 60e3).toISOString();
  assert.equal((await call('POST', '/api/bookings', { ...person, start: off })).status, 409);
  assert.equal((await call('POST', '/api/bookings', { ...person, start: '2020-01-06T15:00:00Z' })).status, 409);
});
test('with no mailbox, mail is held and not lost', () => assert.ok(all(`SELECT * FROM outbox WHERE status='held'`).length >= 2));
test('with a mailbox, a move emails the customer an updated invite', async () => {
  secret('connection', { smtp: '127.0.0.1', smtpPort: smtp.server.address().port, user: 'shop@example.com', insecure: true, skipImap: true });
  kv('connection', { provider: 'smtp', email: 'shop@example.com' });
  const id = get('SELECT id FROM bookings WHERE token=?', booking.token).id, s = await free(3);
  assert.equal((await call('POST', `/api/admin/bookings/${id}/move`, { start: s.start })).status, 200);
  await settle(2);
  const cust = got.find(m => m.to.text === 'driver@example.com'), owner = got.find(m => m.to.text === 'shop@example.com');
  assert.match(cust.subject, /moved/);
  const ics = cust.attachments.find(a => a.contentType.includes('calendar')).content.toString();
  assert.match(ics, /SEQUENCE:1/); assert.match(ics, /METHOD:REQUEST/);
  assert.equal(owner.replyTo.text, 'driver@example.com');
});
test('replies by email join the right conversation', async () => {
  const e = (await call('POST', '/api/enquiries', { name: 'Pat', email: 'pat@example.com', message: 'Do you fit trailers?' })).body;
  const mail = (from, subject, id, text) => Buffer.from(`From: ${from}\r\nTo: x@example.com\r\nMessage-ID: <${id}@t>\r\nSubject: ${subject}\r\n\r\n${text}\r\n`);
  const s = `[MS-${e.ref}] Enquiry from Pat`;
  assert.equal(await S.ingest(mail('shop@example.com', s, 'a', 'notice')), false, 'our own notice is skipped');
  assert.equal(await S.ingest(mail('shop@example.com', `Re: ${s}`, 'b', 'Yes we do.\r\n\r\nOn Mon, Shop <a@b.c> wrote:\r\n> old')), true);
  assert.equal(await S.ingest(mail('shop@example.com', `Re: ${s}`, 'b', 'dupe')), false, 'never filed twice');
  assert.equal(await S.ingest(mail('pat@example.com', `Re: ${s}`, 'c', 'Great, thanks')), true);
  assert.equal(await S.ingest(mail('stranger@example.com', `Re: ${s}`, 'd', 'hello')), false, 'strangers are ignored');
  const t = (await call('GET', `/api/admin/threads/${e.ref}`)).body.messages;
  assert.deepEqual(t.map(m => [m.direction, m.body]), [['in', 'Do you fit trailers?'], ['out', 'Yes we do.'], ['in', 'Great, thanks']]);
});
test('a holiday closes the day and lists affected bookings', async () => {
  const b = get('SELECT * FROM bookings WHERE token=?', booking.token), d = slots.local(b.start).toISODate();
  const r = await call('POST', '/api/admin/holidays', { date: d, name: 'Fishing' });
  assert.equal(r.body.clash.length, 1);
  assert.equal(slots.dayAvailability(d).reason, 'Fishing');
  await call('DELETE', `/api/admin/holidays/${d}`);
});
test('slot length and cars per slot change availability', async () => {
  const s = settings();
  assert.equal((await call('PUT', '/api/admin/settings', { ...s, slotMinutes: 30, carsPerSlot: 2 })).status, 200);
  const day = (await call('GET', '/api/availability?days=14')).body.filter(d => !d.closed).at(-1);
  assert.equal(day.slots.length, 19); // 7:30 to 5:00 in half hours
  assert.equal((await call('PUT', '/api/admin/settings', { ...s, slotMinutes: 0 })).status, 400);
  await call('PUT', '/api/admin/settings', s);
});
test('banner links cannot run script, reviews wait for approval', async () => {
  assert.equal((await call('POST', '/api/admin/banners', { text: 'x', link_url: 'javascript:alert(1)' })).status, 400);
  await call('POST', '/api/reviews', { name: 'Pat', rating: 2, body: 'Slow' });
  assert.equal((await call('GET', '/api/site')).body.reviews.length, 0);
});
test('customers can cancel, which frees the slot', async () => {
  const b = get('SELECT * FROM bookings WHERE token=?', booking.token);
  assert.equal((await call('POST', `/api/bookings/${booking.token}/cancel`)).body.status, 'cancelled');
  assert.ok(slots.findSlot(b.start).free);
});

test('health check answers and the privacy page is served and listed', async () => {
  assert.equal(await (await fetch(base + '/healthz')).text(), 'ok');
  assert.match(await (await fetch(base + '/privacy')).text(), /What we collect/);
  assert.match(await (await fetch(base + '/sitemap.xml')).text(), /\/privacy</);
});
