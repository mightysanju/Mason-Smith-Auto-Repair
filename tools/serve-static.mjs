// Serves dist/ the way Netlify does, to try the showcase locally: npm run static && node tools/serve-static.mjs
import express from 'express';
import { readFileSync } from 'node:fs';
const csp = readFileSync('netlify.toml', 'utf8').match(/Content-Security-Policy = "([^"]+)"/)[1], app = express();
app.use((req, res, next) => { res.set('Content-Security-Policy', csp); next(); });
app.use(express.static('dist', { extensions: ['html'] }));
app.use((req, res) => res.status(404).sendFile('404.html', { root: 'dist' }));
app.listen(4320, '127.0.0.1', () => console.log('http://localhost:4320'));
