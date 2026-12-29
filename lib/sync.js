import { simpleParser } from 'mailparser';
import { get, kv, now, run, secret, settings } from './db.js';
import { connection, tagged } from './providers.js';

export function stripQuoted(t) {
  const cut = String(t || '').replace(/\r/g, '').split(/\n(?=On [\s\S]{5,200}?wrote:\s*(?:\n|$)|-{2,}\s*Original Message|_{10,}\n|From: .+\n(?:Sent|Date|To): |>)/)[0];
  return cut.trim().slice(0, 8000);
}
export function thread(ref) {
  return ref[0] === 'E' ? get('SELECT * FROM enquiries WHERE ref=?', ref) : get('SELECT * FROM bookings WHERE ref=?', ref);
}
export function addMessage(ref, direction, author, body, via) {
  run('INSERT INTO messages(ref,direction,author,body,via,created) VALUES(?,?,?,?,?,?)', ref, direction, author, body, via, now());
  if (ref[0] === 'E') run('UPDATE enquiries SET status=? WHERE ref=?', direction === 'in' ? 'new' : 'replied', ref);
}
// Files one mailbox message into its conversation. Only the customer or the shop's own addresses are accepted.
export async function ingest(raw) {
  const m = await simpleParser(raw);
  const subject = m.subject || '', ref = subject.match(/\[MS-([EB][A-Z0-9]{6})\]/)?.[1];
  const t = ref && thread(ref);
  const from = m.from?.value?.[0]?.address?.toLowerCase();
  if (!t || !from || !m.messageId) return false;
  if (get('SELECT 1 FROM seen WHERE ext_id=?', m.messageId)) return false;
  run('INSERT INTO seen VALUES(?)', m.messageId);
  const owner = [connection()?.email, settings().notifyEmail].filter(Boolean).map(x => x.toLowerCase());
  const isReply = /^\s*(re|aw|sv|antw)\s*:/i.test(subject);
  const body = stripQuoted(m.text);
  if (!body) return false;
  // Mail the site itself sends never starts with "Re:", so this keeps notices out of the thread.
  if (owner.includes(from)) { if (!isReply) return false; addMessage(ref, 'out', 'You', body, 'email'); return true; }
  if (from === t.email?.toLowerCase()) { addMessage(ref, 'in', t.name, body, 'email'); return true; }
  return false;
}
let busy = false;
export async function pollMail() {
  if (busy || !connection()) return;
  busy = true;
  try {
    for await (const { id, raw } of tagged(id => !!get('SELECT 1 FROM seen WHERE ext_id=?', id))) { await ingest(raw); run('INSERT OR IGNORE INTO seen VALUES(?)', id); }
    kv('mailSync', { at: now() }); kv('syncError', null);
  } catch (e) { kv('syncError', { at: now(), message: `Mail: ${e.message}` }); }
  busy = false;
}

// Google reviews. Places returns up to five and does not allow storing them, so they are held in memory only.
let google = null;
export async function refreshGoogle() {
  const p = secret('places');
  if (!p) return (google = null);
  try {
    const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.placeId)}`, { headers: { 'X-Goog-Api-Key': p.key, 'X-Goog-FieldMask': 'rating,userRatingCount,reviews,googleMapsUri' } });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || r.status);
    google = { live: true, at: now(), rating: j.rating, count: j.userRatingCount, url: j.googleMapsUri, writeUrl: `https://search.google.com/local/writereview?placeid=${p.placeId}`,
      reviews: (j.reviews || []).map(v => ({ name: v.authorAttribution?.displayName, photo: v.authorAttribution?.photoUri, link: v.authorAttribution?.uri, rating: v.rating, body: v.text?.text || '', ago: v.relativePublishTimeDescription })) };
  } catch (e) { google = { live: false, error: e.message }; }
  return google;
}
export async function connectPlaces(key, query) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress' }, body: JSON.stringify({ textQuery: query }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Google rejected the key');
  if (!j.places?.length) throw new Error('Google found no listing for this shop name and address');
  secret('places', { key, placeId: j.places[0].id });
  return refreshGoogle();
}
export const googleReviews = () => google;
export function startSync() {
  refreshGoogle(); setInterval(refreshGoogle, 6 * 3600e3);
  pollMail(); setInterval(pollMail, 60e3);
}
