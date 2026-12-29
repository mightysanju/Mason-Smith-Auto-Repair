// Surface textures for the wheel, drawn in code so there are no image files to download.
import * as T from '/vendor/three/three.module.js';

const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;

export function noise(n, base, octaves, seed) { // tileable, 0 to 1
  const out = new Float32Array(n * n), r = rng(seed); let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++, amp *= .55) {
    const f = base << o, g = Float32Array.from({ length: f * f }, r); sum += amp;
    const at = Array.from({ length: n }, (_, i) => { const t = i / n * f, a = Math.floor(t), k = t - a; return [a, (a + 1) % f, k * k * (3 - 2 * k)]; });
    for (let y = 0; y < n; y++) { const [y0, y1, ky] = at[y]; for (let x = 0; x < n; x++) { const [x0, x1, kx] = at[x];
      const a = g[y0 * f + x0], b = g[y0 * f + x1], c = g[y1 * f + x0], d = g[y1 * f + x1];
      out[y * n + x] += amp * (a + (b - a) * kx + (c - a + (a - b - c + d) * kx) * ky); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
export function texture(c, { srgb = false, rx = 1, ry = rx, ox = 0, oy = 0 } = {}) {
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.offset.set(ox, oy); t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace; return t;
}
const paint = (w, h, f) => { const [c, x] = cv(w, h), d = x.createImageData(w, h), a = d.data; for (let i = 0, p = 0; i < w * h; i++, p += 4) { const v = f(i, i % w, i / w | 0); a[p] = v[0]; a[p + 1] = v[1]; a[p + 2] = v[2]; a[p + 3] = 255; } x.putImageData(d, 0, 0); return c; };
export const grey = (h, n, lo, hi, m = n) => paint(n, m, i => { const v = 255 * (lo + (hi - lo) * clamp(h[i])); return [v, v, v]; });
export const normals = (h, w, hh, k) => paint(w, hh, (i, x, y) => {
  const dx = (h[y * w + (x + 1) % w] - h[y * w + (x + w - 1) % w]) * k, dy = (h[((y + 1) % hh) * w + x] - h[((y + hh - 1) % hh) * w + x]) * k, l = 1 / Math.hypot(dx, dy, 1);
  return [(-dx * l * .5 + .5) * 255, (dy * l * .5 + .5) * 255, (l * .5 + .5) * 255];
});
const read = (c, x) => { const d = x.getImageData(0, 0, c.width, c.height).data, o = new Float32Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255; return o; };

// Lathe-turned metal seen face on: rings round the axle, each a slightly different depth.
export function turned(n, seed, { fine = 260, scratch = .5 } = {}) {
  const r = rng(seed), rings = Float32Array.from({ length: fine }, r), nz = noise(n, 8, 4, seed + 1), h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const q = Math.hypot(x - n / 2, y - n / 2) / (n / 2) * (fine - 2) + (nz[y * n + x] - .5) * 1.2, a = Math.max(0, Math.floor(q)), k = q - a;
    h[y * n + x] = clamp((rings[a % fine] * (1 - k) + rings[(a + 1) % fine] * k) * scratch + nz[y * n + x] * (1 - scratch));
  }
  return h;
}
// Tells the renderer which way the machining runs, which gives a brake disc its fan-shaped glint.
export const around = n => paint(n, n, (i, x, y) => { const a = Math.atan2(n / 2 - y, x - n / 2) + Math.PI / 2; return [(Math.cos(a) * .5 + .5) * 255, (Math.sin(a) * .5 + .5) * 255, 255]; });

// Moulded sidewall: ribs, rings and raised lettering. x runs round the tire, y from the bead (top) to the tread (bottom).
export function sidewall(w, name, place, accent) {
  const h = Math.round(w * .094), [c, x] = cv(w, h), [k, q] = cv(w, h);
  x.fillStyle = '#707070'; x.fillRect(0, 0, w, h);
  const N = 220; for (let i = 0; i < N; i++) { const a = i / N * w; x.fillStyle = '#8d8d8d'; x.fillRect(a, h * .85, w / N * .5, h * .15); }
  for (const [y, t, v] of [[.8, .022, '#a8a8a8'], [.745, .01, '#4c4c4c'], [.24, .014, '#9e9e9e'], [.19, .01, '#4c4c4c'], [.1, .03, '#999'], [.04, .02, '#555']]) { x.fillStyle = v; x.fillRect(0, y * h, w, t * h); }
  q.fillStyle = '#1c1c1d'; q.fillRect(0, 0, w, h); q.fillStyle = '#242424'; q.fillRect(0, h * .84, w, h * .16);
  // Letter tops point outward, as on a real tire.
  const word = (s, u, y, size, col, weight = 800, italic = '', sp = 0) => {
    const f = `${italic} ${weight} ${size * h}px Saira, "Arial Narrow", Arial, sans-serif`;
    for (const [g, fill] of [[x, '#f4f4f4'], [q, col]]) for (const uu of u ? [u] : [0, 1]) { g.save(); g.translate(uu * w, y * h); g.rotate(Math.PI); g.scale(.86, 1); g.font = f; g.letterSpacing = `${sp * h}px`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fill; g.fillText(s, 0, 0); g.restore(); }
  };
  const small = '#3a3a3a';
  for (const o of [0, .5]) {
    word(name.toUpperCase(), .25 + o, .5, .4, accent, 900, 'italic', .02);
word('225/65R17  102H', (.5 + o) % 1, .4, .19, small, 700, '', .01); word(`${place.toUpperCase()}  M+S  RADIAL`, (.5 + o) % 1, .62, .095, small, 600, '', .01);
  }
  // Soften the mould edges, then add rubber grain.
  const [s, z] = cv(w, h); z.filter = `blur(${w / 4096 * 1.6}px)`; z.drawImage(c, 0, 0);
  const H = read(s, z), g = noise(256, 32, 3, 5); for (let i = 0; i < H.length; i++) H[i] += (g[((i / w | 0) & 255) * 256 + (i % w & 255)] - .5) * .1;
  const d = noise(256, 4, 4, 9), img = q.getImageData(0, 0, w, h), a = img.data;
  for (let i = 0; i < w * h; i++) { const y = i / w | 0, xx = i % w, m = .78 + d[(y & 255) * 256 + (Math.floor(xx / w * 1024) & 255)] * .44; a[i * 4] *= m; a[i * 4 + 1] *= m; a[i * 4 + 2] *= m; }
  q.putImageData(img, 0, 0);
  return { map: texture(k, { srgb: true }), normalMap: texture(normals(H, w, h, 3.2)) };
}
// Flat artwork for the caliper and centre cap, transparent round the letters.
export function decal(n, draw) { const [c, x] = cv(n); x.translate(n / 2, n / 2); draw(x, n); return texture(c, { srgb: true }); }
export function softbox(w, h, edge = .25) { // bright middle, falling away at the edges like a real light panel
  return paint(w, h, (i, x, y) => { const f = t => { const e = Math.min(t, 1 - t) / edge; return e >= 1 ? 1 : e * e * (3 - 2 * e); }, v = 255 * f((x + .5) / w) * f((y + .5) / h); return [v, v, v]; });
}
