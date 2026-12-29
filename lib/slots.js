import { DateTime } from 'luxon';
import { all, get, settings } from './db.js';

const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const local = iso => DateTime.fromISO(iso, { zone: 'utc' }).setZone(settings().timezone);
export const when = iso => local(iso).toFormat("cccc, LLLL d 'at' h:mm a");

const overlapping = (start, end, exceptId = 0) => get(
  `SELECT COUNT(*) n FROM bookings WHERE status='confirmed' AND id<>? AND start < ? AND end > ?`, exceptId, end, start).n;

export function dayAvailability(date, { exceptId = 0, ignoreNotice = false } = {}) {
  const s = settings();
  const day = DateTime.fromISO(date, { zone: s.timezone }).startOf('day');
  const hol = get('SELECT name FROM holidays WHERE date=?', date);
  const h = s.hours[day.weekday];
  if (hol) return { date, closed: true, reason: hol.name || 'Holiday', slots: [] };
  if (!h) return { date, closed: true, reason: 'Closed', slots: [] };
  const today = DateTime.now().setZone(s.timezone).startOf('day');
  if (day < today || (!ignoreNotice && day > today.plus({ days: s.daysAhead }))) return { date, closed: true, reason: 'Not open for booking', slots: [] };
  const earliest = DateTime.now().plus({ hours: ignoreNotice ? 0 : s.minNoticeHours });
  const slots = [];
  for (let m = toMin(h.open); m + s.slotMinutes <= toMin(h.close); m += s.slotMinutes) {
    const a = day.set({ hour: Math.floor(m / 60), minute: m % 60 });
    const start = a.toUTC().toISO(), end = a.plus({ minutes: s.slotMinutes }).toUTC().toISO();
    slots.push({ start, end, label: a.toFormat('h:mm a'), free: a >= earliest && overlapping(start, end, exceptId) < s.carsPerSlot });
  }
  return { date, closed: false, slots };
}

export function range(from, days, opt) {
  const z = settings().timezone;
  let d = DateTime.fromISO(from || '', { zone: z });
  if (!d.isValid) d = DateTime.now().setZone(z);
  return Array.from({ length: days }, (_, i) => dayAvailability(d.plus({ days: i }).toISODate(), opt));
}

export function findSlot(startISO, opt) {
  const d = DateTime.fromISO(String(startISO), { setZone: true });
  if (!d.isValid) return null;
  const start = d.toUTC().toISO();
  return dayAvailability(local(start).toISODate(), opt).slots.find(x => x.start === start) || null;
}

export function nextFree() {
  for (const d of range(null, Math.min(settings().daysAhead, 60) + 1)) {
    const s = d.slots.find(x => x.free);
    if (s) return { ...s, date: d.date };
  }
  return null;
}
export const bookingsOn = date => all(`SELECT * FROM bookings WHERE status='confirmed'`).filter(b => local(b.start).toISODate() === date);
