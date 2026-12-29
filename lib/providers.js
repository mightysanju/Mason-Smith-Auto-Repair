// Mail and calendar connections. Google and Microsoft use one-click OAuth; anything else uses an app password.
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { ImapFlow } from 'imapflow';
import { kv, secret, content, now } from './db.js';

export const BASE = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 4310}`).replace(/\/$/, '');
export const oauth = {
  google: {
    label: 'Google', id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET,
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.events',
    extra: { access_type: 'offline', prompt: 'consent' },
  },
  microsoft: {
    label: 'Microsoft', id: process.env.MICROSOFT_CLIENT_ID, secret: process.env.MICROSOFT_CLIENT_SECRET,
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'openid email offline_access User.Read Mail.Read Mail.Send Calendars.ReadWrite', extra: { prompt: 'select_account' },
  },
};
export const presets = {
  yahoo: { smtp: 'smtp.mail.yahoo.com', smtpPort: 465, imap: 'imap.mail.yahoo.com' },
  icloud: { smtp: 'smtp.mail.me.com', smtpPort: 587, imap: 'imap.mail.me.com' },
  zoho: { smtp: 'smtp.zoho.com', smtpPort: 465, imap: 'imap.zoho.com' },
  godaddy: { smtp: 'smtpout.secureserver.net', smtpPort: 465, imap: 'imap.secureserver.net' },
};
export const connection = () => kv('connection');
export const redirectUri = p => `${BASE}/api/admin/oauth/${p}/callback`;

export function authUrl(p, state) {
  const o = oauth[p];
  return `${o.auth}?${new URLSearchParams({ client_id: o.id, redirect_uri: redirectUri(p), response_type: 'code', scope: o.scope, state, ...o.extra })}`;
}
async function tokenCall(p, body) {
  const o = oauth[p];
  const r = await fetch(o.token, { method: 'POST', body: new URLSearchParams({ client_id: o.id, client_secret: o.secret, ...body }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${o.label} sign-in failed: ${j.error_description || j.error}`);
  return j;
}
export async function finishOAuth(p, code) {
  const t = await tokenCall(p, { grant_type: 'authorization_code', code, redirect_uri: redirectUri(p) });
  if (!t.refresh_token) throw new Error('No long-term access was granted. Try connecting again.');
  const h = { Authorization: `Bearer ${t.access_token}` };
  const me = await (await fetch(p === 'google' ? 'https://openidconnect.googleapis.com/v1/userinfo' : 'https://graph.microsoft.com/v1.0/me', { headers: h })).json();
  secret('connection', { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000 });
  kv('connection', { provider: p, email: (me.email || me.mail || me.userPrincipalName || '').toLowerCase(), calendar: true, since: now() });
}
async function api(url, { method = 'GET', body, type = 'application/json', raw, ok404 } = {}) {
  const p = connection().provider;
  let s = secret('connection');
  if (Date.now() > s.expires - 60000) {
    const t = await tokenCall(p, { grant_type: 'refresh_token', refresh_token: s.refresh });
    s = { access: t.access_token, refresh: t.refresh_token || s.refresh, expires: Date.now() + t.expires_in * 1000 };
    secret('connection', s);
  }
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${s.access}`, ...(body ? { 'Content-Type': type } : {}) }, body });
  if (ok404 && (r.status === 404 || r.status === 410)) return null;
  if (!r.ok) throw new Error(`${oauth[p].label} said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  if (raw) return Buffer.from(await r.arrayBuffer());
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const smtp = s => nodemailer.createTransport({ host: s.smtp, port: s.smtpPort, secure: s.smtpPort === 465, requireTLS: s.smtpPort !== 465 && !s.insecure, auth: s.pass ? { user: s.user, pass: s.pass } : undefined });
const imap = s => new ImapFlow({ host: s.imap, port: 993, secure: true, auth: { user: s.user, pass: s.pass }, logger: false });

export async function connectSmtp(s, { skipImap = false } = {}) {
  await smtp(s).verify();
  if (!skipImap) { const c = imap(s); await c.connect(); await c.logout(); }
  secret('connection', { ...s, skipImap });
  kv('connection', { provider: 'smtp', email: s.user.toLowerCase(), calendar: false, since: now() });
}
export function disconnect() { secret('connection', null); kv('connection', null); }

export async function send(m) {
  const c = connection();
  if (!c) throw new Error('No email account connected');
  const mail = { from: { name: content().shopName, address: c.email }, to: m.to, replyTo: m.replyTo || undefined, subject: m.subject, text: m.text, html: m.html,
    ...(m.ics ? { icalEvent: { method: m.icsMethod, filename: 'appointment.ics', content: m.ics } } : {}) };
  if (c.provider === 'smtp') return void await smtp(secret('connection')).sendMail(mail);
  const raw = await new MailComposer(mail).compile().build();
  if (c.provider === 'google') await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', body: JSON.stringify({ raw: raw.toString('base64url') }) });
  else await api('https://graph.microsoft.com/v1.0/me/sendMail', { method: 'POST', type: 'text/plain', body: raw.toString('base64') });
}

// Yields { id, raw } for recent messages whose subject carries one of our reference tags.
export async function* tagged(isSeen) {
  const c = connection();
  if (!c) return;
  if (c.provider === 'google') {
    let page = '';
    do {
      const l = await api(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q: 'subject:MS newer_than:14d', maxResults: '100', ...(page && { pageToken: page }) })}`);
      for (const { id } of l.messages || []) if (!isSeen(id)) {
        const m = await api(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=raw`);
        yield { id, raw: Buffer.from(m.raw, 'base64url') };
      }
      page = l.nextPageToken;
    } while (page);
  } else if (c.provider === 'microsoft') {
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    let url = `https://graph.microsoft.com/v1.0/me/messages?${new URLSearchParams({ $filter: `receivedDateTime ge ${since} and contains(subject,'[MS-')`, $select: 'id', $top: '100' })}`;
    while (url) {
      const l = await api(url);
      for (const { id } of l.value) if (!isSeen(id)) yield { id, raw: await api(`https://graph.microsoft.com/v1.0/me/messages/${id}/$value`, { raw: true }) };
      url = l['@odata.nextLink'];
    }
  } else {
    const s = secret('connection');
    if (s.skipImap) return;
    const cl = imap(s);
    await cl.connect();
    try {
      const boxes = (await cl.list()).filter(b => b.path === 'INBOX' || b.specialUse === '\\Sent').map(b => b.path);
      for (const box of boxes) {
        const lock = await cl.getMailboxLock(box);
        try {
          const uids = await cl.search({ subject: '[MS-', since: new Date(Date.now() - 14 * 864e5) }, { uid: true }) || [];
          for (const uid of uids) {
            const id = `${box}:${cl.mailbox.uidValidity}:${uid}`;
            if (isSeen(id)) continue;
            const m = await cl.fetchOne(String(uid), { source: true }, { uid: true });
            if (m) yield { id, raw: m.source };
          }
        } finally { lock.release(); }
      }
    } finally { await cl.logout().catch(() => {}); }
  }
}

// Mirrors a booking into the connected calendar. Returns the event id to store.
export async function syncCalendar(b) {
  const c = connection();
  if (!c?.calendar) return b.cal_id;
  const g = c.provider === 'google';
  const base = g ? 'https://www.googleapis.com/calendar/v3/calendars/primary/events' : 'https://graph.microsoft.com/v1.0/me/events';
  const url = b.cal_id ? `${base}/${encodeURIComponent(b.cal_id)}` : base;
  if (b.status === 'cancelled') { if (b.cal_id) await api(url, { method: 'DELETE', ok404: true }); return null; }
  const title = `${b.service}: ${b.name}`, desc = [b.vehicle, b.phone, b.email, b.notes, `Ref ${b.ref}`].filter(Boolean).join('\n');
  const body = JSON.stringify(g
    ? { summary: title, description: desc, start: { dateTime: b.start }, end: { dateTime: b.end } }
    : { subject: title, body: { contentType: 'text', content: desc }, start: { dateTime: b.start.replace('Z', ''), timeZone: 'UTC' }, end: { dateTime: b.end.replace('Z', ''), timeZone: 'UTC' } });
  let r = await api(url, { method: b.cal_id ? 'PATCH' : 'POST', body, ok404: !!b.cal_id });
  if (!r) r = await api(base, { method: 'POST', body }); // the event was deleted by hand: put it back
  return r.id;
}
