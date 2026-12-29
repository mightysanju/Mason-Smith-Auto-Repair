// Writes the showcase to dist/ as plain files for a static host such as Netlify. Usage: npm run static
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

process.env.NODE_ENV = 'test'; process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'showcase-'));
process.env.BASE_URL = process.env.URL || 'http://localhost:4320';
await import('./build.mjs');
const { app } = await import('../server.js'), srv = app.listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
const page = async p => (await fetch(`http://127.0.0.1:${srv.address().port}${p}`)).text();
const phone = (await page('/')).match(/href="(tel:[^"]+)">Call ([^<]+)</);

const skip = new Set(['wheel.js', 'surfaces.js']);
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist/vendor/saira/files', { recursive: true });
cpSync('public', 'dist', { recursive: true, filter: f => !skip.has(f.split('/').pop()) });
for (const f of ['saira-latin-wdth-normal.woff2', 'saira-latin-wdth-italic.woff2']) cpSync(`node_modules/@fontsource-variable/saira/files/${f}`, `dist/vendor/saira/files/${f}`);

const once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`Expected one "${a}"`); return s.replace(a, () => b); };
const demo = '<script type="module" src="/demo.js"></script>\n';
const label = `<div class="showcase">Showcase only. Bookings and forms here don’t reach the shop. To book, call <a href="${phone[1]}">${phone[2]}</a></div>`;
for (const [p, name, file] of [['/', 'home', 'index'], ['/services', 'services', 'services'], ['/tires', 'tires', 'tires'], ['/privacy', 'privacy', 'privacy'], ['/not-here', '', '404']]) {
  let s = await page(p); s = once(s, '<script type="module" src="/site.js">', demo + '<script type="module" src="/site.js">');
  s = s.replace(/(<div id="banners"[^>]*>)/, (_, a) => a + label); if (name) s = once(s, '<html lang="en-US">', `<html lang="en-US" data-page="${name}">`);
  writeFileSync(`dist/${file}.html`, s);
}
let m = readFileSync('public/manage.html', 'utf8'); m = once(m, '<script type="module" src="/manage.js">', demo + '<script type="module" src="/manage.js">');
writeFileSync('dist/manage.html', once(m, '<body class="site simple">', `<body class="site simple"><div id="banners">${label}</div>`));
let a = readFileSync('public/admin/index.html', 'utf8'); a = once(a, '<script type="module" src="/admin/admin.js">', demo + '<script type="module" src="/admin/admin.js">');
writeFileSync('dist/admin/index.html', once(a, '<body>', '<body><div style="display:flex;flex-wrap:wrap;gap:.2rem 1rem;align-items:center;justify-content:center;padding:.3rem 1rem;background:#fff3d9;border-bottom:1px solid #dfbd6c">Showcase admin with made-up customers. Changes stay in this browser. <button id="demoReset" class="btn small line" type="button">Start over</button></div>'));
writeFileSync('dist/site.webmanifest', await page('/site.webmanifest'));
writeFileSync('dist/robots.txt', 'User-agent: *\nAllow: /\n');
srv.close();

const views = Object.fromEntries(readdirSync('views').map(f => [f, readFileSync(`views/${f}`, 'utf8')]));
await build({ entryPoints: ['demo/demo.js'], outfile: 'dist/demo.js', bundle: true, minify: true, format: 'esm', target: 'es2022', logLevel: 'warning',
  banner: { js: 'const Buffer={byteLength:s=>new TextEncoder().encode(s).length};' },
  plugins: [{ name: 'browser', setup(b) {
    b.onResolve({ filter: /\/db\.js$/ }, () => ({ path: resolve('demo/store.js') })); b.onResolve({ filter: /\/providers\.js$/ }, () => ({ path: resolve('demo/providers.js') }));
    b.onResolve({ filter: /^node:fs$/ }, () => ({ path: 'fs', namespace: 'views' }));
    b.onLoad({ filter: /.*/, namespace: 'views' }, () => ({ contents: `const v=${JSON.stringify(views)};export const readFileSync=u=>v[u.pathname.split('/').pop()];` }));
  } }] });
console.log(`Showcase written to dist/ for ${process.env.BASE_URL}`); process.exit(0);
