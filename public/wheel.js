// A road wheel, tire and corner assembly that comes apart along its axle.
import * as T from '/vendor/three/three.module.js';
import { around, decal, grey, noise, normals, sidewall, softbox, texture, turned } from './surfaces.js';

export const PARTS = ['spring', 'hub', 'rotor', 'rim', 'tire'];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

export function createWheel(canvas, { accent = '#d9352a', still = false, name = 'Mason Smith', place = 'Rochelle Illinois', center = false } = {}) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const small = innerWidth < 760;
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);

  /* light: a dark studio with soft panels, seen only in reflections, plus three real lamps */
  const env = new T.Scene(); env.background = new T.Color(0x050607);
  const panel = (x, y, z, w, hh, c, i, edge) => { const m = new T.Mesh(new T.PlaneGeometry(w, hh), new T.MeshBasicMaterial({ map: texture(softbox(64, 64, edge)), color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  panel(-1.5, 7, 3, 9, 3, 0xffffff, 9, .35); panel(6.5, 3.5, 5, 3, 7, 0xe8f2ff, 8, .3); panel(-7, 2, 2.5, 1.2, 8, 0xffffff, 10, .4);
  panel(-5, -2, -5, 6, 4, accent, 7, .45); panel(2, -6, 4, 12, 4, 0x6f7f8c, .9, .5); panel(1, 1, 9, 7, 2.2, 0xfff3e6, 1.6, .5); panel(7, 0, -4, 2, 8, 0xbfd8ff, 6, .4);
  const pm = new T.PMREMGenerator(r); scene.environment = pm.fromScene(env, .015, .1, 100, { size: small ? 256 : 512 }).texture; pm.dispose(); scene.environmentIntensity = .95;
  const key = new T.DirectionalLight(0xfff6ec, 3); key.position.set(3.2, 5.5, 5.5); key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 }); key.shadow.bias = -.0005; key.shadow.normalBias = .018; key.shadow.radius = 3;
  const red = new T.DirectionalLight(accent, 5); red.position.set(-6, .5, -3.5); const cool = new T.DirectionalLight(0xbcd6ff, 3.4); cool.position.set(5, 2, -5); const fill = new T.DirectionalLight(0xdfe8f2, 1.1); fill.position.set(-1, 1.5, 8); scene.add(key, red, cool, fill);

  /* surfaces */
  const n = small ? 256 : 512, grain = noise(n, 32, 4, 3), blotch = noise(n, 4, 6, 11), cast = noise(n, 24, 5, 21);
  const deep = new T.Color(accent).multiplyScalar(.62);
  const M = o => new T.MeshPhysicalMaterial({ metalness: 0, ...o });
  const nz = (h, k, rep) => texture(normals(h, n, n, k), { rx: rep });
  const face = { rx: 1 / 1.4, ox: .5, oy: .5 }, cut = turned(small ? 512 : 1024, 7), cn = small ? 512 : 1024; // face-on parts use their own coordinates
  const sipes = grain.map((v, i) => { const x = i % n / n, y = (i / n | 0) / n, z = Math.abs(((x * 3 + .16 * Math.asin(Math.sin(y * TAU * 3)) / 1.57 + 9) % 1) - .5); return (z < .055 ? 0 : .72) + v * .28; });
  const V = (x, y) => new T.Vector2(x, y);
  const mat = {
    rubber: M({ color: 0x252527, roughness: .86, normalMap: nz(grain, 1.6, 12), normalScale: V(.5, .5), specularIntensity: .55 }),
    tread: M({ color: 0x3a3a3c, roughness: .82, roughnessMap: texture(grey(blotch, n, .72, 1), { rx: 3 }), map: texture(grey(blotch, n, .62, 1), { srgb: true, rx: 3 }), normalMap: texture(normals(sipes, n, n, 2.4), { rx: 7 }), normalScale: V(.8, .8), specularIntensity: .6 }),
    machined: M({ color: 0xd9dcde, metalness: 1, roughness: .34, roughnessMap: texture(grey(cut, cn, .7, 1), face), normalMap: texture(normals(cut, cn, cn, .5), face), normalScale: V(.35, .35), anisotropy: .55, anisotropyMap: texture(around(256), face), clearcoat: .6, clearcoatRoughness: .08 }),
    gunmetal: M({ color: 0x24282b, metalness: .85, roughness: .36, normalMap: nz(grain, .7, 6), normalScale: V(.2, .2), clearcoat: .8, clearcoatRoughness: .12 }),
    lip: M({ color: 0xe3e6e8, metalness: 1, roughness: .16, roughnessMap: texture(grey(blotch, n, .6, 1), { rx: 8, ry: 1 }) }),
    disc: M({ color: 0xb4b7ba, metalness: 1, roughness: .42, roughnessMap: texture(grey(cut, cn, .55, 1), face), map: texture(grey(cut, cn, .72, 1), { srgb: true, ...face }), normalMap: texture(normals(cut, cn, cn, 1.1), face), normalScale: V(.5, .5), anisotropy: .85, anisotropyMap: texture(around(256), face) }),
    cast: M({ color: 0x5a5c5d, metalness: .7, roughness: .82, normalMap: nz(cast, 5, 3), normalScale: V(.75, .75), map: texture((() => { const c = grey(blotch, n, .5, 1), x = c.getContext('2d'); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#e6d5c6'; x.fillRect(0, 0, n, n); return c; })(), { srgb: true, rx: 2 }) }),
    paint: M({ color: deep, metalness: .15, roughness: .46, normalMap: nz(grain, .9, 5), normalScale: V(.28, .28), clearcoat: 1, clearcoatRoughness: .1 }),
    powder: M({ color: deep, metalness: 0, roughness: .5, normalMap: nz(grain, 2.2, 10), normalScale: V(.35, .35), clearcoat: .45, clearcoatRoughness: .3 }),
    chrome: M({ color: 0xf0f2f4, metalness: 1, roughness: .1 }), steel: M({ color: 0x9ea3a6, metalness: 1, roughness: .38, normalMap: nz(grain, 1, 8), normalScale: V(.3, .3) }),
    black: M({ color: 0x0d0e0f, roughness: .55, clearcoat: .3, clearcoatRoughness: .4 }), pad: M({ color: 0x2a2826, roughness: 1, normalMap: nz(cast, 5, 6) }),
  };

  /* shapes: everything is built round the Y axis, +Y faces out of the car */
  const mesh = (g, m) => { const x = new T.Mesh(g, m); x.castShadow = x.receiveShadow = true; return x; };
  const lathe = (pts, m, seg = 160) => mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg), m);
  const curve = (pts, count) => new T.SplineCurve(pts.map(p => new T.Vector2(...p))).getSpacedPoints(count).map(p => [p.x, p.y]);
  const cyl = (a, b, hh, m, y = 0, seg = 48) => { const c = Math.min(a, b, hh) * .16; const x = lathe([[0, -hh / 2], [b - c, -hh / 2], [b, -hh / 2 + c], [a, hh / 2 - c], [a - c, hh / 2], [0, hh / 2]], m, seg); x.position.y = y; return x; };
  const hex = (rad, hh, m) => { const s = new T.Shape(); for (let i = 0; i < 6; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos(i * TAU / 6) * rad, Math.sin(i * TAU / 6) * rad); return flat(s, hh, .004, m, 1); };
  const ring = (count, make) => { const g = new T.Group(); for (let i = 0; i < count; i++) { const p = new T.Group(); p.add(make(i)); p.rotation.y = i / count * TAU; g.add(p); } return g; };
  function flat(shape, depth, bevel, m, seg = 24) { const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: seg }); g.rotateX(-Math.PI / 2); return mesh(g, m); }
  const art = (rad, y, map) => { const g = new T.CircleGeometry(rad, 64); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ map, transparent: true, roughness: .4, clearcoat: 1, clearcoatRoughness: .1, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.y = y; return m; };
  const parts = Object.fromEntries(PARTS.map(k => [k, new T.Group()]));

  // Tire
  const side = curve([[.966, .262], [.957, .3], [.93, .325], [.88, .339], [.81, .342], [.745, .33], [.7, .309], [.668, .278]], 40);
  const wall = M({ roughness: .8, specularIntensity: .6, normalScale: V(1, 1), ...sidewall(small ? 2048 : 4096, name, place, accent) });
  parts.tire.add(lathe(side, wall, 200), lathe(side.map(([x, y]) => [x, -y]).reverse(), mat.rubber, 160),
    lathe([[.966, -.262], [.956, -.2], [.952, 0], [.956, .2], [.966, .262]], mat.rubber, 200), lathe([[.668, .278], [.7, .25], [.86, .2], [.9, 0], [.86, -.2], [.7, -.25], [.668, -.278]], mat.rubber, 120));
  const N = 44, step = TAU / N;
  const block = (y0, y1, x0, w, slant, high = .042) => {
    const lean = y => x0 + slant * Math.abs(y), K = 6, pts = [];
    for (let i = 0; i <= K; i++) { const y = y0 + (y1 - y0) * i / K; pts.push(V(lean(y) + w, y)); }
    for (let i = K; i >= 0; i--) { const y = y0 + (y1 - y0) * i / K; pts.push(V(lean(y), y)); }
    const g = new T.ExtrudeGeometry(new T.Shape(pts), { depth: high, bevelEnabled: true, bevelSize: .0035, bevelThickness: .005, bevelSegments: 2 }), p = g.attributes.position, q = g.attributes.normal, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { // bend round the tire, falling away at the shoulder
      const a = p.getX(i), y = p.getY(i), s = Math.max(0, Math.abs(y) - .16), rad = .948 + p.getZ(i) - s * s * 1.9, fall = -2 * s * 1.9 * Math.sign(y), nx = q.getX(i), nr = q.getZ(i);
      v.set(nx * Math.cos(a) + nr * Math.sin(a), q.getY(i) - fall * nr, -nx * Math.sin(a) + nr * Math.cos(a)).normalize();
      p.setXYZ(i, Math.sin(a) * rad, y, Math.cos(a) * rad); q.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  };
  const w = step * .8, half = step / 2, mtx = new T.Matrix4();
  for (const s of [1, -1]) for (const [a, b, x0, ww, sl, off] of [[.006, .078, 0, w, .95, 0], [.1, .182, 0, w * .98, .95, half], [.204, .303, .1, w * .93, .32, 0]]) {
    const im = new T.InstancedMesh(block(s > 0 ? a : -b, s > 0 ? b : -a, x0, ww, sl), mat.tread, N); im.castShadow = im.receiveShadow = true;
    for (let i = 0; i < N; i++) im.setMatrixAt(i, mtx.makeRotationY(i * step + off + (s < 0 ? step * .28 : 0)));
    im.computeBoundingSphere(); parts.tire.add(im);
  }
  { // solid ribs at the foot of the blocks keep the grooves from looking hollow, as tie bars do
    const tie = lathe([[.957, .1], [.962, .11], [.962, .172], [.957, .182]], mat.rubber, 160), t2 = tie.clone(); t2.scale.y = -1; parts.tire.add(tie, t2); }

  // Rim: dark barrel, polished lip, five split spokes with a machined face
  parts.rim.add(lathe([[.655, -.28], [.668, -.262], [.664, -.235], [.63, -.21], [.6, -.17], [.575, -.05], [.59, .13], [.632, .2], [.662, .235], [.668, .262]], mat.gunmetal, 200),
    lathe([[.655, .286], [.638, .262], [.615, .225], [.585, .14], [.562, -.05], [.59, -.18], [.625, -.225], [.655, -.28]], mat.gunmetal, 200), lathe(curve([[.668, .258], [.674, .274], [.667, .29], [.652, .291], [.64, .272], [.62, .236]], 24), mat.lip, 200));
  const bowl = (g, k) => { // dish the spokes toward the hub, tilting the surface normals to match
    const p = g.attributes.position, m = g.attributes.normal, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), q = Math.min(1, Math.max(0, (d - .1) / .46)), rise = q > 0 && q < 1 ? k * 1.6 * (1 - q) ** .6 / .46 : 0, ny = m.getY(i);
      p.setY(i, p.getY(i) - k * (1 - q) ** 1.6); v.set(m.getX(i) - rise * ny * x / d, ny, m.getZ(i) - rise * ny * z / d).normalize(); m.setXYZ(i, v.x, v.y, v.z);
    }
  };
  const spoke = d => {
    const s = new T.Shape(); s.moveTo(d * .014, .12); s.lineTo(d * .088, .14); s.bezierCurveTo(d * .085, .28, d * .12, .44, d * .205, .572); s.lineTo(d * .128, .592); s.bezierCurveTo(d * .06, .46, d * .034, .32, d * .014, .12);
    const m = flat(s, .062, .009, [mat.machined, mat.gunmetal], 28); m.position.y = .165; bowl(m.geometry, .085); return m;
  };
  parts.rim.add(ring(5, () => { const g = new T.Group(); g.add(spoke(1), spoke(-1)); return g; }));
  { const s = new T.Shape(); s.absarc(0, 0, .19, 0, TAU); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + TAU / 4, p = new T.Path(); p.absarc(Math.cos(a) * .128, Math.sin(a) * .128, .029, 0, TAU, true); s.holes.push(p); }
    const d = flat(s, .07, .008, [mat.machined, mat.gunmetal], 48); d.position.y = .08; parts.rim.add(d);
    parts.rim.add(ring(5, () => { const g = new T.Group(), x = hex(.021, .05, mat.chrome); x.position.set(0, .085, .128); const cap = mesh(new T.SphereGeometry(.0185, 20, 10, 0, TAU, 0, Math.PI / 2), mat.chrome); cap.position.set(0, .139, .128); g.add(x, cap); return g; }));
    parts.rim.add(cyl(.066, .07, .05, mat.black, .172), art(.056, .1985, decal(256, (x, k) => { x.fillStyle = accent; x.beginPath(); x.arc(0, 0, k * .5, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `italic 900 ${k * .5}px Saira, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name.split(/\s+/).map(z => z[0]).join('').slice(0, 2).toUpperCase(), -k * .02, k * .03); })));
    const valve = cyl(.009, .012, .07, mat.black, .24, 16); valve.position.x = .6; valve.rotation.z = .35; parts.rim.add(valve);
    for (const i of [0, 1, 2, 3]) { const b = mesh(new T.BoxGeometry(.03, .03, .012), mat.steel), a = 2 + i * .055; b.position.set(Math.sin(a) * .57, -.09, Math.cos(a) * .57); b.rotation.y = a; parts.rim.add(b); } }

  // Brakes: drilled, vented disc, painted caliper with pads and a hose
  { const s = new T.Shape(); s.absarc(0, 0, .53, 0, TAU); const hole = new T.Path(); hole.absarc(0, 0, .285, 0, TAU, true); s.holes.push(hole);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { const a = i / 12 * TAU + j * .12, q = .335 + j * .05, p = new T.Path(); p.absarc(Math.cos(a) * q, Math.sin(a) * q, .0105, 0, TAU, true); s.holes.push(p); }
    for (const y of [-.04, .02]) { const d = flat(s, .018, .002, [mat.disc, mat.steel], 72); d.position.y = y; parts.rotor.add(d); }
    const vane = new T.InstancedMesh(new T.BoxGeometry(.012, .044, .23), mat.cast, 40); for (let i = 0; i < 40; i++) vane.setMatrixAt(i, mtx.makeRotationY(i / 40 * TAU).multiply(new T.Matrix4().makeTranslation(0, 0, .41))); vane.computeBoundingSphere(); parts.rotor.add(vane);
    parts.rotor.add(lathe([[.3, .012], [.29, .036], [.276, .05], [.268, .1], [.255, .114], [.075, .116], [.07, .11], [.07, .095], [.25, .095], [.26, .01]], mat.cast, 96));
    parts.rotor.add(ring(5, () => { const h = cyl(.022, .022, .004, mat.black, .1165, 24); h.position.z = .128; return h; })); }
  { const c = new T.Group(), a1 = .44, arc = (ro, ri, k) => { const s = new T.Shape(); s.absarc(0, 0, ro, -a1 * k, a1 * k); s.absarc(0, 0, ri, a1 * k * .92, -a1 * k * .92, true); return s; };
    for (const y of [.062, -.128]) { const b = flat(arc(.582, .345, 1), .058, .016, mat.paint, 40); b.position.y = y; c.add(b); }
    const bridge = flat(arc(.6, .548, .82), .2, .012, mat.paint, 40); bridge.position.y = -.1; c.add(bridge);
    for (const y of [.034, -.058]) { const p = flat(arc(.52, .345, .66), .02, .002, mat.pad); p.position.y = y; c.add(p); }
    for (const a of [-.24, 0, .24]) { const o = cyl(.05, .054, .016, mat.paint, .144); o.position.x = Math.cos(a) * .4; o.position.z = Math.sin(a) * .4; c.add(o); }
    for (const a of [-.37, .37]) { const b = hex(.02, .022, mat.steel); b.position.set(Math.cos(a) * .55, .134, Math.sin(a) * .55); c.add(b); }
    c.add(art(.6, .1372, decal(1024, (x, k) => { x.fillStyle = '#fff'; x.font = `italic 850 ${k * .052}px Saira, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const t = name.toUpperCase(); for (let i = 0; i < t.length; i++) { const a = (i - (t.length - 1) / 2) * .062; x.save(); x.rotate(a); x.translate(k * .5 * .515 / .6, 0); x.rotate(Math.PI / 2); x.fillText(t[i], 0, 0); x.restore(); } })));
    c.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[.46, -.13, .1], [.47, -.24, .13], [.36, -.33, .2], [.2, -.36, .16]].map(p => new T.Vector3(...p))), 40, .016, 12), mat.black));
    parts.rotor.add(c); }

  // Hub: bearing housing, machined flange, threaded studs, sensor ring
  parts.hub.add(lathe([[0, -.2], [.12, -.2], [.13, -.06], [.135, -.045]], mat.cast, 72), lathe([[.13, -.045], [.2, -.04], [.212, -.028], [.212, -.004], [.2, .008], [.08, .01], [.074, .02], [.072, .1], [.062, .112], [.03, .112], [.026, .08], [0, .08]], mat.steel, 96), cyl(.17, .155, .15, mat.cast, -.16));
  parts.hub.add(ring(5, () => { const g = new T.Group(), a = cyl(.0165, .0165, .17, mat.steel, .085, 20); a.position.z = .128; g.add(a); for (let i = 0; i < 12; i++) { const t = mesh(new T.TorusGeometry(.0165, .0026, 6, 20), mat.steel); t.rotation.x = Math.PI / 2; t.position.set(0, .06 + i * .0088, .128); t.castShadow = false; g.add(t); } return g; }));
  parts.hub.add(ring(4, () => { const s = new T.Shape(); s.moveTo(-.06, .12); s.lineTo(-.045, .23); s.absarc(0, .235, .045, Math.PI, 0, true); s.lineTo(.06, .12); const p = new T.Path(); p.absarc(0, .235, .019, 0, TAU, true); s.holes.push(p); const x = flat(s, .05, .008, mat.cast); x.position.y = -.2; return x; }));
  { const t = new T.InstancedMesh(new T.BoxGeometry(.008, .03, .012), mat.steel, 48); for (let i = 0; i < 48; i++) t.setMatrixAt(i, mtx.makeRotationY(i / 48 * TAU).multiply(new T.Matrix4().makeTranslation(0, -.075, .138))); t.computeBoundingSphere(); parts.hub.add(t); }

  // Suspension: coil spring over a gas damper
  { const g = new T.Group(), pts = []; for (let i = 0; i <= 260; i++) { const t = i / 260, flatEnd = Math.min(1, Math.min(t, 1 - t) * 9), a = t * TAU * 6.8; pts.push(new T.Vector3(Math.cos(a) * .22, -.5 + 1.05 * (t + (t < .5 ? 1 : -1) * (1 - flatEnd) ** 2 * .018), Math.sin(a) * .22)); }
    const coil = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 640, .031, 16); { const u = coil.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 30); } g.add(mesh(coil, mat.powder));
    g.add(cyl(.092, .092, .82, mat.black, -.46), cyl(.034, .034, .7, mat.chrome, .25, 40), lathe([[.1, -.6], [.27, -.575], [.285, -.555], [.285, -.52], [.275, -.51], [.265, -.535], [.1, -.55]], mat.cast, 96), lathe([[.1, .55], [.262, .56], [.272, .585], [.29, .59], [.29, .625], [.1, .66]], mat.cast, 96), cyl(.13, .15, .08, mat.rubber, .69), hex(.045, .05, mat.steel));
    g.children.at(-1).position.y = .75; const boot = []; for (let i = 0; i <= 48; i++) boot.push([.068 + .016 * Math.sin(i / 48 * TAU * 7), .3 + i / 48 * .26]); g.add(lathe(boot, mat.rubber, 64));
    const eye = mesh(new T.TorusGeometry(.075, .03, 20, 48), mat.cast); eye.position.y = -.95; const bush = cyl(.06, .06, .1, mat.rubber); bush.rotation.x = Math.PI / 2; bush.position.y = -.95; const sl = cyl(.026, .026, .13, mat.steel); sl.rotation.x = Math.PI / 2; sl.position.y = -.95; g.add(eye, bush, sl);
    g.rotation.z = Math.PI / 2; parts.spring.add(g); }

  const spin = new T.Group(), rig = new T.Group(); rig.add(spin, parts.rotor, parts.spring); spin.add(parts.tire, parts.rim, parts.hub); scene.add(rig);

  // Studio floor: worn concrete that fades into the black of the page
  const floorFade = texture(softbox(256, 256, .5)); floorFade.repeat.set(1, 1);
  const floor = new T.Mesh(new T.PlaneGeometry(9, 7), new T.MeshStandardMaterial({ color: 0x33363a, roughness: .55, map: texture(grey(blotch, n, .35, 1), { srgb: true, rx: 3 }), roughnessMap: texture(grey(blotch, n, .45, 1), { rx: 3 }), normalMap: nz(blotch, 2, 3), normalScale: V(.4, .4), alphaMap: floorFade, transparent: true, depthWrite: false, envMapIntensity: .35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const off = { spring: -2.05, hub: -1.05, rotor: -.28, rim: .72, tire: 1.95 }, home = { spring: -.6, hub: -.12, rotor: -.12, rim: 0, tire: 0 };
  const Y = new T.Vector3(0, 1, 0), dir = new T.Vector3(), tmp = new T.Vector3();
  let W = 1, H = 1, p = 0, cur = 0, px = 0, py = 0, cx = 0, cy = 0, hot = null, turn = .3, last = 0, onFrame = null, visible = true, raf = 0, room = .55; const scale = {};
  // Phones start a little softer. Any device that can't keep up drops resolution, not smoothness.
  let sharp = small ? 1.75 : 2, slow = 0, seen = 0;
  function pace(ms) {
    if (ms <= 0 || ms > 400) return; slow += ms;
    if (++seen < 45) return; const avg = slow / seen; slow = seen = 0;
    if (avg > 40 && sharp > 1) { sharp = Math.max(1, Math.min(sharp, devicePixelRatio) - .35); resize(); }
  }
  function resize() {
    const b = canvas.parentElement.getBoundingClientRect(); W = b.width; H = b.height; if (!W || !H) return;
    r.setPixelRatio(Math.min(devicePixelRatio, sharp)); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); measure(); draw(performance.now());
  }
  // Stacked layout: measure the turned tire as the camera sees it, then centre it and back off until all of it fits.
  const box = new T.Box3().setFromObject(parts.tire), TR = Math.max(box.max.x, box.max.z), TD = Math.max(box.max.y, -box.min.y), at = new T.Vector3(), q = new T.Quaternion();
  let near = 8, midX = 0;
  function measure() {
    q.setFromUnitVectors(Y, at.set(.6, .03, .8).normalize()); near = 2.15 / (.536 * room); midX = 0;
    for (let n = 0; n < 6; n++) {
      let lo = 9, hi = -9; const half = .268 * cam.aspect;
      for (const y of [-TD, TD]) for (let i = 0; i < 48; i++) { at.set(Math.cos(i / 48 * TAU) * TR, y, Math.sin(i / 48 * TAU) * TR).applyQuaternion(q); const v = (at.x + midX) / ((near - at.z) * half); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      midX -= (lo + hi) / 2 * near * half; near *= Math.max(1, (hi - lo) / 2 / .9);
    }
  }
  function draw(t) {
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    cur = still ? p : cur + (p - cur) * Math.min(1, dt * 7); cx += (px - cx) * Math.min(1, dt * 4); cy += (py - cy) * Math.min(1, dt * 4);
    const e = ease(cur), tall = W <= 1000 && H > W;
    if (!still) turn += dt * (.22 * (1 - e) + .08) + (p - cur) * dt * 6;
    dir.set(...(tall ? [.6, .03, .8] : [.68, .02, .73])).lerp(tmp.set(...(tall ? [.1, .9, .42] : [.93, 0, .36])), e).normalize();
    dir.x += cx * .1; dir.y -= cy * .06 * e; dir.normalize();
    rig.quaternion.setFromUnitVectors(Y, dir);
    spin.rotation.y = turn; parts.rotor.rotation.y = -.5; parts.spring.rotation.y = tall ? 0 : Math.PI / 2;
    for (const k of PARTS) {
      parts[k].position.y = home[k] + (off[k] - home[k]) * e * (tall ? .93 : 1);
      const s = (k === 'spring' ? Math.max(.001, ease(e * 1.4 - .1)) : 1) * (hot === k ? 1.06 : 1); scale[k] = (scale[k] ?? s) + (s - (scale[k] ?? s)) * (still ? 1 : .18); parts[k].scale.setScalar(scale[k]);
    }
    const dist = tall ? near + (Math.max(13.3, 7.6 / cam.aspect) - near) * e : 5.6 * Math.max(1, 1.36 / cam.aspect) * (1 - e) + e * 5.6 + e * 2.7 * Math.max(1, 1.5 / cam.aspect);
    cam.position.set(0, .28 * (1 - e), dist); cam.lookAt(0, 0, 0);
    const halfW = Math.tan(Math.PI / 12) * dist * cam.aspect;
    rig.position.set(tall ? midX * (1 - e) - .42 * e * halfW : -halfW * (center ? .5 : .46) * (1 - e) + .08 * e, tall ? (.5 - room / 2) * .536 * near * (1 - e) - .1 * e : .04 * (1 - e) - .08 * e, 0);
    floor.position.set(rig.position.x + .3, rig.position.y - .995, .2); floor.material.opacity = Math.max(0, 1 - e * 2.5); floor.visible = e < .4;
    r.render(scene, cam);
    onFrame?.(e, project);
  }
  function project(k) {
    const v = parts[k].getWorldPosition(new T.Vector3()), R = { tire: 1.05, rim: .68, rotor: .6, hub: .25, spring: .7 }[k];
    const c = v.clone().project(cam), top = v.clone().add(new T.Vector3(0, R, 0)).project(cam);
    return { x: (c.x + 1) / 2 * W, y: (1 - c.y) / 2 * H, r: Math.abs(top.y - c.y) / 2 * H };
  }
  const ray = new T.Raycaster(), m2 = new T.Vector2();
  function pick(x, y) {
    m2.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(m2, cam);
    let o = ray.intersectObjects([rig], true)[0]?.object; while (o) { const k = PARTS.find(z => parts[z] === o); if (k) return k; o = o.parent; } return null;
  }
  const loop = t => { raf = 0; if (!visible) return; if (!still) pace(t - last); draw(t); if (!still) raf = requestAnimationFrame(loop); };
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(loop); };
  new ResizeObserver(resize).observe(canvas.parentElement);
  new IntersectionObserver(([x]) => { visible = x.isIntersecting; last = performance.now(); kick(); }).observe(canvas.parentElement);
  return {
    room(f) { room = Math.min(.9, Math.max(.25, f)); measure(); if (still) kick(); },
    progress(v) { p = v; if (still) kick(); }, pointer(x, y) { if (!still) { px = x; py = y; } }, hot(k) { hot = k; if (still) kick(); }, pick, frame(f) { onFrame = f; kick(); },
    exploded: () => ease(cur) > .85,
  };
}
