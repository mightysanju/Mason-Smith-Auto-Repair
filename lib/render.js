// Builds the public pages as finished HTML, so search engines and answer engines read real content without running scripts.
import { readFileSync } from 'node:fs';
import { all, content, settings } from './db.js';
import { BASE } from './providers.js';
import { esc } from './mail.js';
import { seedContent } from './seed.js';

const view = n => readFileSync(new URL(`../views/${n}.html`, import.meta.url), 'utf8');
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const clock = t => { const [a, b] = t.split(':').map(Number); return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'AM' : 'PM'}`; };
const day = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const e164 = p => { const d = p.replace(/\D/g, ''); return d.length === 10 ? '+1' + d : '+' + d; };
const stars = n => `<span class="starsout" role="img" aria-label="${n} out of 5 stars">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</span>`;
const place = c => { const m = c.address.match(/^(.+?),\s*(.+?),\s*([A-Z]{2})\s+(\d{5})/); return m ? { street: m[1], city: m[2], state: m[3], zip: m[4] } : null; };

export function hoursText(h) { // "Monday to Friday 7:30 AM to 5:00 PM. Closed Saturday and Sunday."
  const runs = []; DAYS.forEach((d, i) => { const x = h[i + 1], k = x ? `${clock(x.open)} to ${clock(x.close)}` : 'Closed', l = runs.at(-1); if (l?.k === k) l.days.push(d); else runs.push({ k, days: [d] }); });
  const span = d => d.length === 1 ? d[0] : d.length === 2 ? d.join(' and ') : `${d[0]} to ${d.at(-1)}`;
  return runs.map(r => r.k === 'Closed' ? `Closed ${span(r.days)}.` : `${span(r.days)}, ${r.k}.`).join(' ');
}
const cost = s => { const m = s.price.match(/^\$([\d,.]+)(\+?)/); return m && { amount: m[1].replace(/,/g, ''), from: !!m[2] }; };
export function faq() {
  const c = content(), out = [], find = re => c.services.find(s => re.test(s.name) && cost(s));
  const add = (re, q) => { const s = find(re); if (s) { const p = cost(s); out.push([q, `${p.from ? 'From ' : ''}$${p.amount} before tax for ${s.name[0].toLowerCase()}${s.name.slice(1)}.${s.note ? ` ${s.note}.` : ''}`]); } };
  out.push([`Where is ${c.shopName}?`, `${c.shopName} is at ${c.address}. Call ${c.phone}.`], [`What hours is ${c.shopName} open?`, hoursText(settings().hours)]);
  add(/oil change/i, 'How much is an oil change?'); add(/check engine/i, 'How much does it cost to have a check engine light diagnosed?'); add(/patch|plug|flat/i, 'How much does it cost to fix a flat tire?'); add(/brake pads/i, 'How much do new brake pads and rotors cost?');
  return out.concat(c.faq.filter(f => f.q && f.a).map(f => [f.q, f.a]));
}

const bookHref = s => `/?service=${encodeURIComponent(s.name)}#book`;
const groups = c => { const m = new Map(); for (const s of c.services) m.set(s.group, [...(m.get(s.group) || []), s]); return [...m]; };
const prices = c => groups(c).map(([g, l]) => `<div class="group"><h3>${esc(g)}</h3><ul>${l.map(s => `<li><div>${esc(s.name)}${s.note ? `<small>${esc(s.note)}</small>` : ''}</div><span class="price">${esc(s.price)}</span><a class="book" data-book="${esc(s.name)}" href="${esc(bookHref(s))}" aria-label="Book ${esc(s.name)}">Book</a></li>`).join('')}</ul></div>`).join('');
const tires = c => c.tires.map(t => `<li><b class="size">${esc(t.size)}</b><div>${esc(t.name)}<br><span>${esc(t.warranty)}</span></div><span class="fits">${t.fits ? `Fits cars such as ${esc(t.fits)}` : ''}</span><b class="price">${esc(t.price)}</b></li>`).join('');
const options = c => groups(c).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(s => `<option value="${esc(s.name)}">${esc(s.name)}${cost(s) ? `, ${esc(s.price)}` : ''}</option>`).join('')}</optgroup>`).join('') + '<option value="Something else">Something else, or not sure</option>';
const google = (g, c) => `<p class="score">${g.rating.toFixed(1)}</p><p>${g.count} reviews on Google.${g.live ? '' : ` As of ${day(g.asOf, { month: 'long', day: 'numeric', year: 'numeric' })}.`}</p>`
  + (g.live ? g.reviews.map(r => `<article class="review"><header><a href="${esc(r.link || g.url)}" target="_blank" rel="noopener nofollow">${esc(r.name)}</a>${stars(r.rating)}<small>${esc(r.ago)}</small></header><p>${esc(r.body)}</p></article>`).join('')
    : `<p>What those reviews mention most:</p><ul class="topics">${(g.topics || []).map(([t, n]) => `<li><b>${esc(t)}</b> in ${n}</li>`).join('')}</ul>`) + (g.url ? `<a class="btn line" href="${esc(g.url)}" target="_blank" rel="noopener">Read them on Google</a>` : '');

function graph(site, page) {
  const c = site.content, a = place(c), h = site.hours, shop = `${BASE}/#shop`;
  const business = {
    '@type': 'AutoRepair', '@id': shop, name: c.shopName, url: `${BASE}/`, description: c.about, telephone: e164(c.phone), ...(c.email && { email: c.email }), image: [abs(c.shareImage)], logo: `${BASE}/icon-512.png`,
    address: a ? { '@type': 'PostalAddress', streetAddress: a.street, addressLocality: a.city, addressRegion: a.state, postalCode: a.zip, addressCountry: 'US' } : c.address,
    // Coordinates belong to the original address, so they are dropped if the address is changed.
    ...(c.address === seedContent.address && { geo: { '@type': 'GeoCoordinates', latitude: 41.9418757, longitude: -89.0688021 } }),
    ...(c.mapsUrl && { hasMap: c.mapsUrl }), sameAs: [c.facebookUrl, c.mapsUrl].filter(Boolean), ...(a && { areaServed: { '@type': 'City', name: `${a.city}, ${a.state}` } }), currenciesAccepted: 'USD',
    openingHoursSpecification: DAYS.flatMap((d, i) => h[i + 1] ? [{ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${d}`, opens: h[i + 1].open, closes: h[i + 1].close }] : []),
    specialOpeningHoursSpecification: site.holidays.map(x => ({ '@type': 'OpeningHoursSpecification', name: x.name, validFrom: x.date, validThrough: x.date, opens: '00:00', closes: '00:00' })),
    potentialAction: { '@type': 'ReserveAction', name: 'Book an appointment', target: `${BASE}/#book` },
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Services and prices', itemListElement: c.services.map(s => { const p = cost(s); return { '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, serviceType: s.group, ...(s.note && { description: s.note }), provider: { '@id': shop } }, ...(p && (p.from ? { priceSpecification: { '@type': 'PriceSpecification', minPrice: p.amount, priceCurrency: 'USD', valueAddedTaxIncluded: false } } : { price: p.amount, priceCurrency: 'USD' })) }; }) },
  };
  const out = [business, { '@type': 'WebSite', '@id': `${BASE}/#site`, url: `${BASE}/`, name: c.shopName, inLanguage: 'en-US', publisher: { '@id': shop } },
    { '@type': 'WebPage', '@id': BASE + page.path, url: BASE + page.path, name: page.title, description: page.description, isPartOf: { '@id': `${BASE}/#site` }, about: { '@id': shop }, inLanguage: 'en-US', primaryImageOfPage: abs(c.shareImage) }];
  if (page.path === '/') out.push({ '@type': 'FAQPage', '@id': `${BASE}/#faq`, mainEntity: faq().map(([q, t]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: t } })) });
  else out.push({ '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], [page.crumb, page.path]].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + p })) });
  return out;
}
const abs = u => /^https?:/.test(u) ? u : BASE + (u || '/og.jpg');
const json = x => JSON.stringify(x).replace(/</g, '\\u003c');

function head(site, page) {
  const c = site.content, img = abs(c.shareImage), url = BASE + page.path, a = place(c), m = (k, v, t = 'property') => v ? `<meta ${t}="${k}" content="${esc(v)}">` : '';
  return [`<title>${esc(page.title)}</title>`, m('description', page.description, 'name'), `<link rel="canonical" href="${esc(url)}">`, m('robots', page.noindex ? 'noindex' : 'index, follow, max-image-preview:large, max-snippet:-1', 'name'),
    ...(page.noindex ? [] : [m('og:type', 'website'), m('og:site_name', c.shopName), m('og:locale', 'en_US'), m('og:url', url), m('og:title', page.title), m('og:description', page.description), m('og:image', img), ...(c.shareImage === '/og.jpg' ? [m('og:image:type', 'image/jpeg'), m('og:image:width', '1200'), m('og:image:height', '630')] : []), m('og:image:alt', `${c.shopName}, auto repair, tires and brakes`),
      m('twitter:card', 'summary_large_image', 'name'), m('twitter:title', page.title, 'name'), m('twitter:description', page.description, 'name'), m('twitter:image', img, 'name'), m('twitter:image:alt', `${c.shopName}, auto repair, tires and brakes`, 'name'),
      a && m('geo.region', `US-${a.state}`, 'name'), a && m('geo.placename', a.city, 'name'), `<script type="application/ld+json">${json({ '@context': 'https://schema.org', '@graph': graph(site, page) })}</script>`])].filter(Boolean).join('\n');
}

export const pages = () => { const c = content(), a = place(c), where = a ? `${a.city}, ${a.state}` : ''; return {
  home: { path: '/', title: c.seoTitle || `Auto Repair${where && ` in ${where}`} | ${c.shopName}`, description: c.seoDescription },
  services: { path: '/services', crumb: 'Services and prices', title: `Auto Repair Prices${where && ` in ${where}`} | ${c.shopName}`, description: `Prices for oil changes, brakes, tires, A/C and diagnosis at ${c.shopName}${where && ` in ${where}`}. Pick a service and book a time online.` },
  ...(c.show.tires && { tires: { path: '/tires', crumb: 'Tires in stock', title: `Tires in Stock${where && ` in ${where}`} | ${c.shopName}`, description: `Tire sizes, prices and the cars they fit at ${c.shopName}${where && ` in ${where}`}. Mounting and balancing included.` } }),
  privacy: { path: '/privacy', crumb: 'Privacy', title: `Privacy | ${c.shopName}`, description: `What ${c.shopName} collects when you book, ask a question or leave a review, and how it is used.` },
}; };

export function render(name, site, extra = {}) {
  const c = site.content, home = name === 'home', page = pages()[name] || extra, show = k => c.show[k];
  const link = u => u.startsWith('#') && !home ? '/' + u : u, to = h => home ? h : '/' + h;
  const v = {
    head: head(site, page), banners: site.banners.map(b => `<div class="${b.kind === 'offer' ? 'offer' : 'news'}">${esc(b.text)}${b.link_url ? ` <a href="${esc(link(b.link_url))}">${esc(b.link_label || 'See more')}</a>` : ''}</div>`).join(''),
    nav: `<a href="${home ? '#services' : '/services'}">Prices</a>${show('tires') ? `<a href="${home ? '#tires' : '/tires'}">Tires</a>` : ''}${show('reviews') ? `<a href="${to('#reviews')}">Reviews</a>` : ''}<a href="${to('#faq')}">Questions</a><a href="${to('#visit')}">Visit</a>`,
    shop: esc(c.shopName), headline: esc(c.headline), subhead: esc(c.subhead), about: esc(c.about), phone: esc(c.phone), tel: `tel:${e164(c.phone)}`, book: to('#book'), ask: to('#visit'), top: home ? '#top' : '/',
    next: site.next ? `Next opening: ${site.next.date === site.today ? 'today' : day(site.next.date, { weekday: 'short', month: 'short', day: 'numeric' })}, ${esc(site.next.label)}` : 'Book a time',
    prices: prices(c), tires: tires(c), options: options(c), google: google(site.google, c), short: show('wheel') ? '' : 'short',
    reviews: site.reviews.length ? site.reviews.map(r => `<article class="review"><header><b>${esc(r.name)}</b>${stars(r.rating)}</header><p>${esc(r.body)}</p>${r.reply ? `<p class="reply">${esc(c.shopName)}: ${esc(r.reply)}</p>` : ''}</article>`).join('') : '<p>No reviews on this site yet. Yours would be the first.</p>',
    faq: faq().map(([q, t]) => `<div><h3>${esc(q)}</h3><p>${esc(t)}</p></div>`).join(''),
    address: c.mapsUrl ? `<a href="${esc(c.mapsUrl)}" target="_blank" rel="noopener">${esc(c.address)}</a>` : esc(c.address), mail: c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '',
    hours: DAYS.map((d, i) => { const x = site.hours[i + 1]; return `<tr data-day="${i + 1}"><td>${d}</td><td>${x ? `${clock(x.open)} to ${clock(x.close)}` : 'Closed'}</td></tr>`; }).join(''),
    closures: site.holidays.length ? 'Also closed: ' + site.holidays.map(x => `${esc(x.name)}, ${day(x.date, { month: 'short', day: 'numeric' })}`).join(' · ') : '',
    facebook: c.facebookUrl ? `<a href="${esc(c.facebookUrl)}" target="_blank" rel="noopener">Facebook</a>` : '',
    tirelink: show('tires') ? '<a href="/tires">Tires in stock</a>' : '', year: site.today.slice(0, 4),
    data: `<script type="application/json" id="data">${json({ content: { shopName: c.shopName, phone: c.phone, address: c.address, accent: c.accent, show: c.show, services: c.services }, daysAhead: site.daysAhead, today: site.today, next: site.next, place: place(c) ? `${place(c).city} ${place(c).state}` : '' })}</script>`,
  };
  let html = view(name);
  html = html.replace(/<!--if (\w+)-->([\s\S]*?)<!--end \1-->/g, (_, k, x) => show(k) ? x : '').replace(/\{\{>(\w+)\}\}/g, (_, k) => view(k));
  return html.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in v)) throw new Error(`Unknown template value ${k}`); return v[k]; });
}
export function sitemap(today) {
  const img = abs(content().shareImage);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${Object.values(pages()).map(p => `  <url><loc>${esc(BASE + p.path)}</loc><lastmod>${today}</lastmod>${p.path === '/' ? `<image:image><image:loc>${esc(img)}</image:loc></image:image>` : ''}</url>`).join('\n')}\n</urlset>\n`;
}
export function llms(site) {
  const c = site.content; return `# ${c.shopName}\n\n> ${c.seoDescription}\n\n- Address: ${c.address}\n- Phone: ${c.phone}\n- Hours: ${hoursText(site.hours)}\n- Book online: ${BASE}/#book\n${c.mapsUrl ? `- Map: ${c.mapsUrl}\n` : ''}\n## Pages\n\n${Object.values(pages()).map(p => `- [${p.title}](${BASE}${p.path}): ${p.description}`).join('\n')}\n\n## Prices, before tax\n\n${c.services.map(s => `- ${s.name}: ${s.price}${s.note ? ` (${s.note})` : ''}`).join('\n')}\n${c.show.tires ? `\n## Tires in stock, mounted and balanced\n\n${c.tires.map(t => `- ${t.size} ${t.name}: ${t.price}. ${t.warranty}. Fits ${t.fits}`).join('\n')}\n` : ''}\n## Common questions\n\n${faq().map(([q, a]) => `### ${q}\n${a}`).join('\n\n')}\n`;
}
