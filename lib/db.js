import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import crypto from 'node:crypto';
import { DateTime } from 'luxon';
import { seedContent, seedSettings, majorHolidays } from './seed.js';

const DIR = process.env.DATA_DIR || './data';
mkdirSync(DIR, { recursive: true });
export const db = new DatabaseSync(join(DIR, 'shop.db'));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY, ref TEXT UNIQUE, token TEXT UNIQUE, name TEXT, email TEXT, phone TEXT,
  vehicle TEXT, service TEXT, notes TEXT, start TEXT, end TEXT, status TEXT DEFAULT 'confirmed',
  source TEXT DEFAULT 'web', seq INTEGER DEFAULT 0, cal_id TEXT, created TEXT);
CREATE INDEX IF NOT EXISTS b_start ON bookings(start);
CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY, ref TEXT UNIQUE, name TEXT, email TEXT, phone TEXT, vehicle TEXT,
  status TEXT DEFAULT 'new', created TEXT);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, ref TEXT, direction TEXT, author TEXT, body TEXT, via TEXT, created TEXT);
CREATE INDEX IF NOT EXISTS m_ref ON messages(ref);
CREATE TABLE IF NOT EXISTS seen (ext_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY, name TEXT, rating INTEGER, body TEXT, status TEXT DEFAULT 'pending', reply TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS banners (
  id INTEGER PRIMARY KEY, kind TEXT, text TEXT, link_label TEXT, link_url TEXT, starts TEXT, ends TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS holidays (date TEXT PRIMARY KEY, name TEXT);
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY, kind TEXT, rcpt TEXT, reply_to TEXT, subject TEXT, html TEXT, text TEXT, ics TEXT, ics_method TEXT,
  status TEXT, error TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER);
`);

export const now = () => new Date().toISOString();
export const token = (n = 24) => crypto.randomBytes(n).toString('base64url');
export const get = (sql, ...a) => db.prepare(sql).get(...a);
export const all = (sql, ...a) => db.prepare(sql).all(...a);
export const run = (sql, ...a) => db.prepare(sql).run(...a);

export function kv(key, value) {
  if (value === undefined) {
    const r = get('SELECT value FROM kv WHERE key=?', key);
    return r ? JSON.parse(r.value) : null;
  }
  if (value === null) return void run('DELETE FROM kv WHERE key=?', key);
  run('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value));
}

// Mailbox tokens and API keys are encrypted at rest with a key kept beside the database.
const keyFile = join(DIR, 'secret.key');
if (!existsSync(keyFile)) writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const KEY = Buffer.from(readFileSync(keyFile, 'utf8').trim(), 'hex');
export function secret(key, value) {
  if (value === undefined) {
    const s = kv('secret:' + key);
    if (!s) return null;
    const [iv, tag, data] = s.split('.').map(x => Buffer.from(x, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString());
  }
  if (value === null) return kv('secret:' + key, null);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  kv('secret:' + key, [iv, c.getAuthTag(), data].map(b => b.toString('base64url')).join('.'));
}

if (!kv('settings')) {
  kv('settings', seedSettings);
  kv('content', seedContent);
  kv('feedToken', token());
  const t = DateTime.now().setZone(seedSettings.timezone);
  for (const h of majorHolidays(t.year).concat(majorHolidays(t.year + 1)))
    if (h.date >= t.toISODate()) run('INSERT OR IGNORE INTO holidays VALUES(?,?)', h.date, h.name);
  run('INSERT INTO banners(kind,text,starts,ends,active) VALUES(?,?,?,?,1)', 'news',
    'Happy holidays from our family, to yours!', '', DateTime.fromObject({ year: t.month === 12 ? t.year + 1 : t.year, month: 1, day: 3 }).toISODate());
}
export const settings = () => ({ ...seedSettings, ...kv('settings') });
export const content = () => ({ ...seedContent, ...kv('content') });
