import { all, content, get, kv, now, run, settings } from './db.js';
import { addLinks, calendar, event } from './ics.js';
import { BASE, connection, send, syncCalendar } from './providers.js';
import { when } from './slots.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const oneLine = s => String(s).replace(/[\r\n]+/g, ' ');
const tag = ref => `[MS-${ref}]`;

function layout({ title, lines, facts = [], buttons = [], foot }) {
  const c = content();
  const html = `<!doctype html><body style="margin:0;background:#eceeed;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#15191a">
<table role="presentation" width="100%" style="max-width:560px;margin:auto;background:#fff;border-radius:6px;border-collapse:separate"><tr><td style="background:#101314;color:#fff;padding:18px 28px;border-radius:6px 6px 0 0;font-weight:bold;font-style:italic">${esc(c.shopName)}</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:22px;margin:0 0 14px">${esc(title)}</h1>
${lines.map(l => `<p style="margin:0 0 14px;line-height:1.5;white-space:pre-wrap">${esc(l)}</p>`).join('')}
${facts.length ? `<table role="presentation" style="margin:4px 0 18px">${facts.filter(f => f[1]).map(([k, v]) => `<tr><td style="padding:4px 18px 4px 0;color:#5c6668;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;white-space:pre-wrap"><b>${esc(v)}</b></td></tr>`).join('')}</table>` : ''}
${buttons.map(([t, u], i) => `<a href="${esc(u)}" style="display:inline-block;margin:0 8px 8px 0;padding:11px 18px;border-radius:4px;text-decoration:none;font-weight:bold;${i ? 'color:#15191a;border:1px solid #b9c0c1' : 'color:#fff;background:#c22b21'}">${esc(t)}</a>`).join('')}
<p style="margin:18px 0 0;color:#5c6668;font-size:13px;line-height:1.5">${esc(foot || `${c.address} · ${c.phone}`)}</p></td></tr></table></body>`;
  const text = [title, '', ...lines, '', ...facts.filter(f => f[1]).map(([k, v]) => `${k}: ${v}`), '', ...buttons.map(([t, u]) => `${t}: ${u}`), '', foot || `${c.address} · ${c.phone}`].join('\n');
  return { html, text };
}

// Every email is written to the outbox first, so nothing is lost if no account is connected or sending fails.
async function post({ kind, to, replyTo = '', subject, ics = '', icsMethod = '', ...body }) {
  if (!to) return;
  const { html, text } = layout(body);
  const id = run(`INSERT INTO outbox(kind,rcpt,reply_to,subject,html,text,ics,ics_method,status,created) VALUES(?,?,?,?,?,?,?,?,'held',?)`,
    kind, to, replyTo, oneLine(subject), html, text, ics, icsMethod, now()).lastInsertRowid;
  if (connection()) await deliver(id);
}
export async function deliver(id) {
  const m = get('SELECT * FROM outbox WHERE id=?', id);
  // Notices written before an account was connected are addressed to it now.
  const to = m.rcpt === 'owner' ? ownerEmail() : m.rcpt;
  try {
    await send({ to, replyTo: m.reply_to, subject: m.subject, html: m.html, text: m.text, ics: m.ics, icsMethod: m.ics_method });
    run(`UPDATE outbox SET status='sent', error=NULL, rcpt=? WHERE id=?`, to, id);
  } catch (e) { run(`UPDATE outbox SET status='failed', error=? WHERE id=?`, e.message, id); }
}
const ownerEmail = () => settings().notifyEmail || connection()?.email || 'owner';
const replyHint = 'Reply to this email to answer the customer directly. Your reply also shows in the admin panel.';

const bookingFacts = b => [['When', when(b.start)], ['Service', b.service], ['Vehicle', b.vehicle], ['Reference', b.ref]];
const T = {
  created: ['Your appointment is confirmed', 'You are booked in. Bring your vehicle at the time below.', 'New appointment'],
  moved: ['Your appointment has moved', 'Your appointment has a new time. The old one no longer applies.', 'Appointment moved'],
  cancelled: ['Your appointment is cancelled', 'This appointment is cancelled. You can book another time whenever you like.', 'Appointment cancelled'],
};
export async function bookingChanged(b, what) {
  const [title, line, notice] = T[what];
  const gone = what === 'cancelled', l = addLinks(b), method = gone ? 'CANCEL' : 'REQUEST';
  const jobs = [
    post({ kind: `booking-${what}`, to: b.email, replyTo: connection()?.email, subject: `${title}: ${when(b.start)} ${tag(b.ref)}`, title, lines: [`Hi ${b.name},`, line],
      facts: bookingFacts(b), ics: calendar([event(b, { method })], method), icsMethod: method,
      buttons: gone ? [['Book another time', `${BASE}/#book`]] : [['Change or cancel', `${BASE}/manage.html?t=${b.token}`], ['Add to Google Calendar', l.google], ['Add to Outlook', l.outlook], ['Apple or other calendar', BASE + l.ics]] }),
    post({ kind: 'notice', to: ownerEmail(), replyTo: b.email, subject: `${tag(b.ref)} ${notice}: ${b.name}, ${when(b.start)}`, title: notice, lines: b.notes ? [b.notes] : [],
      facts: [['Customer', b.name], ['Phone', b.phone], ['Email', b.email], ...bookingFacts(b)], buttons: [['Open calendar', `${BASE}/admin/#calendar`]], foot: b.email ? replyHint : `No email address on file. Call ${b.phone}.` }),
    syncCalendar(b).then(id => run('UPDATE bookings SET cal_id=? WHERE id=?', id ?? null, b.id)).catch(e => kv('syncError', { at: now(), message: `Calendar: ${e.message}` })),
  ];
  await Promise.all(jobs);
}
export async function enquiryReceived(e, body) {
  await Promise.all([
    post({ kind: 'enquiry-ack', to: e.email, replyTo: connection()?.email, subject: `We got your message ${tag(e.ref)}`, title: 'We got your message', lines: [`Hi ${e.name},`, 'Thanks for writing. We will reply by email. If it is urgent, call us.', `You wrote:\n${body}`] }),
    post({ kind: 'notice', to: ownerEmail(), replyTo: e.email, subject: `${tag(e.ref)} Enquiry from ${e.name}`, title: `Enquiry from ${e.name}`, lines: [body], facts: [['Phone', e.phone], ['Email', e.email], ['Vehicle', e.vehicle]],
      buttons: [['Open in admin', `${BASE}/admin/#messages`]], foot: replyHint }),
  ]);
}
export const customerReplied = (t, body) => post({ kind: 'reply', to: t.email, replyTo: connection()?.email, subject: `${tag(t.ref)} Reply from ${content().shopName}`, title: `A reply from ${content().shopName}`, lines: [body], foot: `Reply to this email to answer. ${content().phone}` });
export const reviewReceived = r => post({ kind: 'notice', to: ownerEmail(), subject: `New ${r.rating}-star website review from ${r.name}`, title: `New review from ${r.name}`, lines: [r.body], facts: [['Rating', `${r.rating} out of 5`]], buttons: [['Review it in admin', `${BASE}/admin/#reviews`]] });
export const heldMail = () => all(`SELECT id FROM outbox WHERE status<>'sent'`).map(r => r.id);
