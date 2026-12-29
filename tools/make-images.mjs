// Redraws the share image and app icons from the live 3D wheel, using Google Chrome. Usage: npm run images
import express from 'express';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const app = express();
app.use('/vendor/three', express.static('node_modules/three/build')); app.use('/vendor/saira', express.static('node_modules/@fontsource-variable/saira')); app.use('/tools', express.static('tools')); app.use(express.static('public'));
const srv = app.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${srv.address().port}`;
  const shot = (url, w, h, out) => new Promise((ok, no) => import('node:child_process').then(({ execFile }) => execFile(chrome, ['--headless=new', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'og-'))}`, '--default-background-color=00000000', `--window-size=${w},${h}`, '--timeout=9000', `--screenshot=${out}`, base + url], { timeout: 60000 }, e => e ? no(e) : ok(out))));
  try {
    for (const a of process.argv.slice(2).length ? process.argv.slice(2) : ['og', 'icons']) {
      if (a === 'og') { await shot('/tools/og.html', 1200, 630, '/tmp/og-src.png').catch(e => { throw e; }); execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '86', '/tmp/og-src.png', '--out', 'public/og.jpg']); }
      else if (a === 'icons') { await shot('/icon.svg', 512, 512, 'public/icon-512.png'); for (const s of [192, 180]) execFileSync('sips', ['-z', s, s, 'public/icon-512.png', '--out', `public/${s === 180 ? 'apple-touch-icon' : 'icon-192'}.png`]); }
      else await shot(`/tools/og.html?p=${a}`, 1200, 630, `/tmp/wheel-${a}.png`);
    }
  } finally { srv.close(); srv.closeAllConnections(); }
});
