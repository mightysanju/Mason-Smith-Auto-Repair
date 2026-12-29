// Stands in for lib/db.js in the static showcase. Everything lives in this browser's storage; nothing is sent anywhere.
import { DateTime } from 'luxon';
import { majorHolidays, seedContent, seedSettings } from '../lib/seed.js';

const KEY = 'ms-showcase-1', WEEK = 7 * 864e5;
const TABLES = ['bookings', 'enquiries', 'messages', 'reviews', 'banners', 'outbox', 'holidays'];
export const now = () => new Date().toISOString();
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
export const ref = p => p + code(6);
export const token = () => code(24);

let db = null;
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode: keep it in memory */ }
export const fresh = !db || TABLES.some(t => !Array.isArray(db[t])) || Date.now() - db.made > WEEK;
if (fresh) {
  const t = DateTime.now().setZone(seedSettings.timezone);
  db = { made: Date.now(), id: 0, settings: structuredClone(seedSettings), content: structuredClone(seedContent), ...Object.fromEntries(TABLES.map(k => [k, []])) };
  db.holidays = [...majorHolidays(t.year), ...majorHolidays(t.year + 1)].filter(h => h.date >= t.toISODate());
}
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* memory only */ } };
export const reset = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } };
export const data = db;
export const add = (table, row) => { const r = { id: ++db.id, ...row }; db[table].push(r); save(); return r; };
export const settings = () => ({ ...seedSettings, ...db.settings });
export const content = () => ({ ...seedContent, ...db.content });
export const kv = () => null;

// The shared booking and email code asks the database only these questions.
const active = () => db.bookings.filter(b => b.status === 'confirmed');
export function get(sql, ...a) {
  if (sql.includes('COUNT(*) n FROM bookings')) return { n: active().filter(b => b.id !== a[0] && b.start < a[1] && b.end > a[2]).length };
  if (sql.includes('FROM holidays WHERE date=')) return db.holidays.find(h => h.date === a[0]);
  throw new Error(`The showcase has no answer for: ${sql}`);
}
export function all(sql) {
  if (sql.includes(`FROM bookings WHERE status='confirmed'`)) return active();
  if (sql.includes('FROM holidays')) return [...db.holidays].sort((x, y) => x.date.localeCompare(y.date));
  throw new Error(`The showcase has no answer for: ${sql}`);
}
export function run(sql, ...a) {
  if (sql.startsWith('INSERT INTO outbox')) { const [kind, rcpt, , subject, html, , ics, , created] = a; return { lastInsertRowid: add('outbox', { kind, rcpt, subject, html, ics: ics ? 1 : 0, status: 'held', error: null, created }).id }; }
  if (sql.startsWith('UPDATE bookings SET cal_id')) return {};
  throw new Error(`The showcase cannot run: ${sql}`);
}
