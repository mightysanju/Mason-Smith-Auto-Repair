import { content, kv, settings } from './db.js';
const esc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const dt = iso => iso.replace(/[-:]|\.\d+/g, '');
const fold = l => { // RFC 5545: at most 75 octets a line, never splitting a character
  const out = []; let cur = '', n = 0;
  for (const ch of l) { const b = Buffer.byteLength(ch); if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; }
  return out.concat(cur).join('\r\n');
};
const mailto = e => String(e).replace(/[\r\n,;:"<>\s]/g, '');

export function event(b, { forShop = false, method } = {}) {
  const c = content();
  const lines = ['BEGIN:VEVENT', `UID:${b.ref}@mason-smith-auto-repair`, `SEQUENCE:${b.seq}`, `DTSTAMP:${dt(new Date().toISOString())}`,
    `DTSTART:${dt(b.start)}`, `DTEND:${dt(b.end)}`,
    `SUMMARY:${esc(forShop ? `${b.service}: ${b.name}` : `${b.service} at ${c.shopName}`)}`,
    `LOCATION:${esc(c.address)}`,
    `DESCRIPTION:${esc(forShop ? [b.vehicle, b.phone, b.email, b.notes, b.ref].filter(Boolean).join('\n') : `Bring your vehicle to ${c.address}. Questions? Call ${c.phone}. Reference ${b.ref}.`)}`,
    `STATUS:${b.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`];
  if (method && b.email) lines.push(`ORGANIZER;CN=${esc(c.shopName)}:mailto:${mailto(kv('connection')?.email || c.email)}`,
    `ATTENDEE;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${mailto(b.email)}`);
  if (b.status !== 'cancelled') lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Car appointment', 'TRIGGER:-PT2H', 'END:VALARM');
  return lines.concat('END:VEVENT');
}
export function calendar(events, method = 'PUBLISH') {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mason Smith Auto Repair//Bookings//EN', `METHOD:${method}`,
    ...(method === 'PUBLISH' ? [`X-WR-CALNAME:${esc(content().shopName)}`] : []), ...events.flat(), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
export function addLinks(b) {
  const c = content(), t = `${b.service} at ${c.shopName}`, d = `Reference ${b.ref}. Call ${c.phone} with questions.`;
  const g = new URLSearchParams({ action: 'TEMPLATE', text: t, dates: `${dt(b.start)}/${dt(b.end)}`, details: d, location: c.address });
  const o = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: t, startdt: b.start, enddt: b.end, body: d, location: c.address });
  return { google: `https://calendar.google.com/calendar/render?${g}`, outlook: `https://outlook.live.com/calendar/0/deeplink/compose?${o}`, ics: `/api/bookings/${b.token}/invite.ics` };
}
