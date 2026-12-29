// Follows every link on the site and reports anything broken. Usage: npm run links -- http://localhost:4310 [report.json]
import { writeFileSync } from 'node:fs';
const base = (process.argv[2] || 'http://localhost:4310').replace(/\/$/, ''), pages = new Map(), rows = [], ext = new Map();
const un = s => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const xml = await (await fetch(base + '/sitemap.xml')).text(), origin = new URL(xml.match(/<loc>(.*?)<\/loc>/)[1]).origin;
const queue = [...xml.matchAll(/<(?:image:)?loc>(.*?)<\//g)].map(m => [un(m[1]).replace(origin, base), 'sitemap.xml']).concat([[base + '/llms.txt', 'robots'], [base + '/robots.txt', 'robots'], [base + '/manage.html', 'emails'], [base + '/admin/', 'footer']]);
async function load(url) {
  if (!pages.has(url)) { const r = await fetch(url), html = /html/.test(r.headers.get('content-type') || ''), body = html ? await r.text() : ''; pages.set(url, { status: r.status, to: r.url, body, html }); }
  return pages.get(url);
}
const seen = new Set();
while (queue.length) {
  const [url, from] = queue.shift(), key = from + ' ' + url; if (seen.has(key)) continue; seen.add(key);
  if (/^(tel|mailto):/.test(url)) { rows.push({ from, url, status: 'ok', note: url.startsWith('tel') ? 'Phone link' : 'Email link' }); continue; }
  if (!url.startsWith(base)) {
    if (!ext.has(url)) ext.set(url, await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (link check)' }, signal: AbortSignal.timeout(15000) }).then(r => r.status, e => e.name));
    const s = ext.get(url); rows.push({ from, url, status: typeof s === 'number' && s < 400 ? 'ok' : [400, 401, 403, 429, 999].includes(s) ? 'check by hand' : 'broken', note: `External, ${s}` }); continue;
  }
  const [bare, hash] = url.split('#'), known = pages.has(bare), p = await load(bare), id = hash && !p.body.includes(`id="${hash}"`);
  rows.push({ from, url, status: p.status >= 400 || id ? 'broken' : 'ok', note: id ? `No section called ${hash}` : `${p.status}` });
  if (!known && p.html && p.status < 400 && !bare.includes('?')) for (const m of p.body.matchAll(/(?:href|src)="([^"]+)"|<meta property="og:image" content="([^"]+)"/g)) { const u = new URL(un(m[1] || m[2]), p.to).href; queue.push([u.replace(origin, base), new URL(bare).pathname]); }
}
const bad = rows.filter(r => r.status === 'broken'); for (const r of rows.filter(r => r.status !== 'ok')) console.log(r.status.toUpperCase(), r.url, 'on', r.from, '-', r.note);
console.log(`${rows.length} links checked, ${bad.length} broken, ${rows.filter(r => r.status === 'check by hand').length} to check by hand`);
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ base, origin, rows, pages: [...pages].filter(([, p]) => p.html).map(([u, p]) => ({ url: u, status: p.status, title: un(p.body.match(/<title>(.*?)<\/title>/)?.[1] || ''), description: un(p.body.match(/name="description" content="([^"]*)"/)?.[1] || ''), h1: un(p.body.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1] || ''), index: !/noindex/.test(p.body) })) }, null, 1));
process.exitCode = bad.length ? 1 : 0;
