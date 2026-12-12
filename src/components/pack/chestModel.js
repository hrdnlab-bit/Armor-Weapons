/**
 * pack/chestModel.js — I due forzieri dei pacchetti, modellati qui (nessun modello esterno).
 *
 * Stile: forme tozze e smussate, colori pieni, spigoli schiariti come se fossero dipinti a mano.
 *   standard — rovere caldo, ferro brunito, lucchetto di bronzo
 *   premium  — lacca cremisi, oro, volute, gemme, scudo con spade incrociate sul coperchio
 *
 * buildChest(kind) → { root, base, lid, lock, shackle, mouth, dispose }
 *   lid     ha l'origine sulla cerniera (rotation.x negativo = si apre)
 *   lock    è il lucchetto appeso davanti; shackle è il suo archetto
 * I pezzi dello stesso materiale sono uniti: una ventina di draw call in tutto.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const W = 1.56; export const D = 1.06;
const Y0 = 0.1; export const Y1 = 0.74;           // fondo e bordo della cassa
const RZ = D / 2; const RY = 0.5;                 // raggio del coperchio (profondità, altezza)

const KINDS = {
  standard: {
    wood: ['#a8632c', '#985623', '#b06d35', '#8b4d1f'], grain: '#5b2f12',
    metal: { color: '#79828e', rough: 0.34 }, trim: { color: '#d3903f', rough: 0.28 }, gem: '#ff9a3c',
  },
  premium: {
    wood: ['#8c1024', '#780c1e', '#98152a', '#6a0a1a'], grain: '#3c030c',
    metal: { color: '#eda22a', rough: 0.24 }, trim: { color: '#ffc65a', rough: 0.17 }, gem: '#7d1fe0',
  },
};

let seed = 1;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };
const lerp = (a, b, t) => a + (b - a) * t;

/* ═══════ Texture del legno: venature larghe, dipinte ═══════ */
function woodTexture(grain) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    const y = rnd(0, 512); const h = rnd(6, 34); const dark = rnd() < 0.6;
    g.globalAlpha = rnd(0.04, 0.13); g.fillStyle = dark ? grain : '#fff6dc';
    g.beginPath(); g.moveTo(0, y);
    const a = rnd(3, 12); const f = rnd(0.008, 0.02); const p = rnd(0, 6);
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x * f + p) * a);
    for (let x = 512; x >= 0; x -= 16) g.lineTo(x, y + h + Math.sin(x * f + p + 0.5) * a);
    g.fill();
  }
  for (let i = 0; i < 46; i++) {
    const y = rnd(0, 512); const a = rnd(2, 9); const f = rnd(0.006, 0.018); const p = rnd(0, 6); const x0 = rnd(-200, 300); const len = rnd(160, 500);
    g.globalAlpha = rnd(0.16, 0.42); g.strokeStyle = grain; g.lineWidth = rnd(1, 3.6); g.lineCap = 'round';
    g.beginPath();
    for (let x = x0; x <= x0 + len; x += 12) g.lineTo(x, y + Math.sin(x * f + p) * a);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = rnd(40, 470); const y = rnd(40, 470); const r = rnd(8, 17);
    for (let k = 0; k < 4; k++) { g.globalAlpha = 0.3; g.strokeStyle = grain; g.lineWidth = 2.2; g.beginPath(); g.ellipse(x, y, r * (1.5 + k * 0.7), r * (0.6 + k * 0.34), rnd(-0.08, 0.08), 0, 7); g.stroke(); }
    g.globalAlpha = 0.55; g.fillStyle = grain; g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/* martellatura del metallo (solo rilievo) */
function hammerTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#909090'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = rnd(0, 256); const y = rnd(0, 256); const r = rnd(7, 18); const l = rnd() < 0.5;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      q.addColorStop(0, l ? 'rgba(220,220,220,0.28)' : 'rgba(50,50,50,0.28)'); q.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* ═══════ Mattoni geometrici ═══════ */
/** rifinitura: coordinate lungo la venatura, spigoli schiariti, ombra in basso, tinta */
function finish(geo, { axis = 0, tint = '#ffffff', edge = 0.5, scale = 1.1, ao = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position; const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2); const col = new Float32Array(p.count * 3);
  const c = new THREE.Color(tint); const off = [rnd(0, 1), rnd(0, 1)];
  const P = [0, 0, 0]; const N = [0, 0, 0]; const M = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    P[0] = p.getX(i); P[1] = p.getY(i); P[2] = p.getZ(i); N[0] = n.getX(i); N[1] = n.getY(i); N[2] = n.getZ(i);
    /* la faccia decide la proiezione: normale del triangolo, non del vertice, così non si stira */
    const t = i - (i % 3);
    for (let k = 0; k < 3; k++) M[k] = Math.abs([n.getX, n.getY, n.getZ][k].call(n, t) + [n.getX, n.getY, n.getZ][k].call(n, t + 1) + [n.getX, n.getY, n.getZ][k].call(n, t + 2));
    const dom = M[0] > M[1] && M[0] > M[2] ? 0 : M[1] > M[2] ? 1 : 2;
    let u; let v;
    if (dom === axis) { u = P[(axis + 1) % 3]; v = P[(axis + 2) % 3]; } else { u = P[axis]; v = P[3 - axis - dom]; }
    uv[i * 2] = u * scale * 0.55 + off[0]; uv[i * 2 + 1] = v * scale + off[1];
    const flat = Math.max(Math.abs(N[0]), Math.abs(N[1]), Math.abs(N[2]));
    const hi = 1 + edge * Math.min(1, (1 - flat) / 0.3) * (N[1] > -0.2 ? 1 : 0.2);
    const dark = ao ? ao(P[0], P[1], P[2], N) : 1;
    col[i * 3] = c.r * hi * dark; col[i * 3 + 1] = c.g * hi * dark; col[i * 3 + 2] = c.b * hi * dark;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const box = (w, h, d, x, y, z, r = 0.025, rot = null) => {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(x, y, z); return g;
};
const ball = (r, x, y, z, s = [1, 1, 1], d = 14) => { const g = new THREE.SphereGeometry(r, d, Math.ceil(d * 0.7)); g.scale(...s); g.translate(x, y, z); return g; };
function extrude(shape, depth, bevel, segs = 24) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: segs });
  g.translate(0, 0, bevel - depth / 2); return g;
}
/** settore d'anello (sezione del coperchio) lungo x, con lo stesso schiacciamento del coperchio */
function arcBar(r0, r1, a0, a1, len, x, bevel = 0.014, segs = 24) {
  const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); s.closePath();
  const g = extrude(s, len, bevel, segs); g.rotateY(-Math.PI / 2); g.scale(1, RY / RZ, 1); g.translate(x, 0, 0); g.computeVertexNormals();
  return smooth(g);
}
/* normali morbide dopo le deformazioni: si media solo fra facce quasi complanari */
function smooth(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position; const fn = []; const map = new Map();
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a)); fn.push(n);
    for (let k = 0; k < 3; k++) { const key = `${p.getX(i + k).toFixed(4)},${p.getY(i + k).toFixed(4)},${p.getZ(i + k).toFixed(4)}`; if (!map.has(key)) map.set(key, []); map.get(key).push(n); }
  }
  const out = new Float32Array(p.count * 3); const s = new THREE.Vector3(); const u = new THREE.Vector3(); const w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    u.copy(fn[Math.floor(i / 3)]).normalize(); s.set(0, 0, 0);
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    for (const n of map.get(key)) if (w.copy(n).normalize().dot(u) > 0.72) s.add(n);
    if (s.lengthSq() < 1e-14) s.copy(u); s.normalize(); out.set([s.x, s.y, s.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
const tube = (pts, r, seg = 40, taper = 0) => {
  const curve = new THREE.CatmullRomCurve3(pts); const g = new THREE.TubeGeometry(curve, seg, r, 8, false);
  if (taper) {
    const p = g.attributes.position; const v = new THREE.Vector3(); const c = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const k = lerp(1, 1 - taper, i / seg); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(k).add(c); p.setXYZ(q, v.x, v.y, v.z); } }
    g.computeVertexNormals();
  }
  return g;
};
/** voluta: riccio a spirale che parte da (x,y) */
function scroll(x, y, size, dir, up, z, r = 0.013) {
  const pts = [];
  for (let i = 0; i <= 26; i++) { const t = i / 26; const a = t * Math.PI * 3.1; const q = size * (1 - t * 0.86); pts.push(new THREE.Vector3(x + dir * (size * 1.25 - Math.cos(a) * q), y + up * (Math.sin(a) * q), z)); }
  return tube(pts, r, 64, 0.35);
}
/** scudo araldico (usato per piastra, lucchetto e stemma) */
function shieldShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(0, h * 0.56); s.quadraticCurveTo(w * 0.28, h * 0.5, w * 0.5, h * 0.42); s.lineTo(w * 0.5, -h * 0.04);
  s.quadraticCurveTo(w * 0.46, -h * 0.34, 0, -h * 0.56); s.quadraticCurveTo(-w * 0.46, -h * 0.34, -w * 0.5, -h * 0.04); s.lineTo(-w * 0.5, h * 0.42); s.quadraticCurveTo(-w * 0.28, h * 0.5, 0, h * 0.56);
  return s;
}
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return g; };
/** gemma sfaccettata, piatta sul retro */
const gem = (r, x, y, z, rx = 0, sx = 1) => {
  const top = new THREE.CylinderGeometry(r * 0.58, r, r * 0.5, 8, 1); top.translate(0, r * 0.25, 0); const low = new THREE.CylinderGeometry(r, r * 0.8, r * 0.2, 8, 1); low.translate(0, -r * 0.1, 0);
  const g = mergeGeometries([top.toNonIndexed(), low.toNonIndexed()]); g.computeVertexNormals(); g.rotateX(Math.PI / 2); g.scale(sx, 1, 1); return at(g, x, y, z, rx);
};

/** la cassa è più stretta in basso e un po' panciuta */
function taper(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const t = Math.min(1, Math.max(0, y / Y1)); const k = lerp(0.87, 1, t) + Math.sin(t * Math.PI) * 0.015; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  return g;
}

export function buildChest(kind = 'standard') {
  seed = kind === 'premium' ? 771 : 4211;
  const K = KINDS[kind]; const prem = kind === 'premium';
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const wood = keep(woodTexture(K.grain)); const hammer = keep(hammerTexture());
  const mats = {
    wood: new THREE.MeshPhysicalMaterial({ map: wood, bumpMap: wood, bumpScale: 1.4, vertexColors: true, roughness: prem ? 0.36 : 0.62, metalness: 0, clearcoat: prem ? 0.7 : 0.12, clearcoatRoughness: 0.28 }),
    metal: new THREE.MeshStandardMaterial({ color: K.metal.color, vertexColors: true, metalness: prem ? 0.92 : 0.82, roughness: K.metal.rough, bumpMap: hammer, bumpScale: prem ? 0.5 : 1.3, envMapIntensity: prem ? 1.35 : 1.5 }),
    trim: new THREE.MeshStandardMaterial({ color: K.trim.color, vertexColors: true, metalness: 0.95, roughness: K.trim.rough, envMapIntensity: 1.45 }),
    dark: new THREE.MeshStandardMaterial({ color: prem ? '#2a0508' : '#23120a', vertexColors: true, roughness: 0.95 }),
    gem: new THREE.MeshPhysicalMaterial({ color: K.gem, vertexColors: true, roughness: 0.06, metalness: 0, clearcoat: 1, emissive: K.gem, emissiveIntensity: 0.22, flatShading: true }),
    iron: new THREE.MeshStandardMaterial({ color: prem ? '#4a4656' : '#b5762c', vertexColors: true, metalness: 0.9, roughness: 0.3, bumpMap: hammer, bumpScale: 0.8, envMapIntensity: 1.5 }),
    coin: new THREE.MeshStandardMaterial({ color: '#ffc94d', vertexColors: true, metalness: 0.9, roughness: 0.25, emissive: '#ff9a1e', emissiveIntensity: 0.35 }),
  };
  Object.values(mats).forEach(keep);

  const bins = { base: {}, lid: {}, lock: {}, shackle: {} };
  const put = (part, mat, geo, opt = {}) => {
    let g = geo;
    if (part === 'base') g = taper(g);
    (bins[part][mat] ??= []).push(finish(g, { edge: mat === 'wood' ? 0.55 : mat === 'gem' ? 0 : 0.35, ...opt }));
  };
  const tint = (i) => K.wood[i % K.wood.length];
  /* ombra dipinta: scuro vicino al fondo e sotto il bordo */
  const ao = (x, y) => lerp(0.62, 1.06, Math.min(1, Math.max(0, (y - 0.06) / 0.42)));

  /* ── Cassa ── */
  const rows = 3; const ph = (Y1 - Y0) / rows;
  for (let i = 0; i < rows; i++) {
    const y = Y0 + ph * (i + 0.5); const bulge = [0.006, 0.014, 0.004][i];
    put('base', 'wood', box(W - 0.08, ph - 0.008, 0.09, 0, y, RZ - 0.06 + bulge, 0.026), { axis: 0, tint: tint(i), ao });
    put('base', 'wood', box(W - 0.08, ph - 0.008, 0.09, 0, y, -RZ + 0.06, 0.026), { axis: 0, tint: tint(i + 1), ao });
    for (const s of [-1, 1]) put('base', 'wood', box(0.09, ph - 0.008, D - 0.12, s * (W / 2 - 0.06 + bulge), y, 0, 0.026), { axis: 2, tint: tint(i + 2), ao });
  }
  put('base', 'dark', box(W - 0.14, 0.06, D - 0.14, 0, Y0 + 0.03, 0, 0.01));
  for (const s of [-1, 1]) { put('base', 'dark', box(W - 0.2, Y1 - Y0 - 0.03, 0.01, 0, (Y0 + Y1) / 2, s * (RZ - 0.11), 0.004)); put('base', 'dark', box(0.01, Y1 - Y0 - 0.03, D - 0.2, s * (W / 2 - 0.11), (Y0 + Y1) / 2, 0, 0.004)); }
  /* bordo superiore e zoccolo */
  const rim = (y, h, t, o, m, r) => {
    for (const s of [-1, 1]) { put('base', m, box(W + o, h, t, 0, y, s * (RZ - t / 2 + o / 2), r)); put('base', m, box(t, h, D + o, s * (W / 2 - t / 2 + o / 2), y, 0, r), { axis: 2 }); }
  };
  rim(Y1 - 0.035, 0.085, 0.1, 0.035, 'metal', 0.026);
  rim(Y0 + 0.03, 0.1, 0.1, 0.05, 'metal', 0.03);
  if (prem) { rim(Y1 - 0.035, 0.03, 0.1, 0.062, 'trim', 0.014); rim(Y0 + 0.03, 0.034, 0.1, 0.08, 'trim', 0.016); }
  /* spigoli rinforzati, con borchie */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put('base', 'metal', box(0.2, Y1 - Y0 + 0.02, 0.07, sx * (W / 2 - 0.075), (Y0 + Y1) / 2, sz * (RZ + 0.004), 0.028), { axis: 1 });
    put('base', 'metal', box(0.07, Y1 - Y0 + 0.02, 0.2, sx * (W / 2 + 0.004), (Y0 + Y1) / 2, sz * (RZ - 0.075), 0.028), { axis: 1 });
    for (const y of [0.27, 0.42, 0.57]) { put('base', 'trim', ball(0.026, sx * (W / 2 - 0.085), y, sz * (RZ + 0.038), [1, 1, 0.75])); put('base', 'trim', ball(0.026, sx * (W / 2 + 0.038), y, sz * (RZ - 0.085), [0.75, 1, 1])); }
    /* piedi: zoccoli tozzi (standard), zampe con tre dita (premium) */
    if (prem) {
      put('base', 'trim', ball(0.13, sx * (W / 2 - 0.06), 0.1, sz * (RZ - 0.04), [1.05, 0.8, 1.05], 18));
      for (const a of [-0.55, 0, 0.55]) { const d = Math.atan2(sz, sx) + a; put('base', 'trim', ball(0.06, sx * (W / 2 - 0.06) + Math.cos(d) * 0.125, 0.052, sz * (RZ - 0.04) + Math.sin(d) * 0.125, [1.1, 0.85, 1.1], 12)); }
    } else {
      put('base', 'metal', box(0.25, 0.16, 0.25, sx * (W / 2 - 0.07), 0.08, sz * (RZ - 0.07), 0.045));
      put('base', 'trim', ball(0.034, sx * (W / 2 - 0.07), 0.09, sz * (RZ + 0.055), [1, 1, 0.6]));
    }
  }
  /* fasce verticali davanti e dietro */
  for (const x of [-0.4, 0.4]) for (const s of [-1, 1]) {
    put('base', 'metal', box(0.13, Y1 - Y0, 0.05, x, (Y0 + Y1) / 2, s * (RZ + 0.004), 0.02), { axis: 1 });
    for (const y of [0.25, 0.42, 0.59]) put('base', 'trim', ball(0.023, x, y, s * (RZ + 0.03), [1, 1, 0.75]));
  }
  /* maniglie laterali */
  for (const s of [-1, 1]) {
    for (const z of [-0.15, 0.15]) put('base', 'trim', ball(0.05, s * (W / 2 + 0.03), 0.5, z, [0.8, 1, 1]));
    put('base', prem ? 'trim' : 'metal', tube([new THREE.Vector3(s * (W / 2 + 0.05), 0.5, -0.15), new THREE.Vector3(s * (W / 2 + 0.1), 0.38, -0.13), new THREE.Vector3(s * (W / 2 + 0.12), 0.335, 0), new THREE.Vector3(s * (W / 2 + 0.1), 0.38, 0.13), new THREE.Vector3(s * (W / 2 + 0.05), 0.5, 0.15)], 0.028, 24));
  }
  /* piastra della serratura */
  put('base', 'metal', at(extrude(shieldShape(0.42, 0.46), 0.05, 0.014), 0, 0.47, RZ + 0.03));
  put('base', 'trim', at(extrude(shieldShape(0.31, 0.34), 0.04, 0.012), 0, 0.475, RZ + 0.055));
  if (prem) {
    for (const s of [-1, 1]) {
      put('base', 'trim', scroll(s * 0.485, 0.49, 0.072, s, 1, RZ + 0.012)); put('base', 'trim', scroll(s * 0.485, 0.33, 0.072, s, -1, RZ + 0.012));
      put('base', 'gem', gem(0.034, s * 0.4, 0.42, RZ + 0.035)); put('base', 'trim', at(new THREE.TorusGeometry(0.038, 0.012, 8, 20), s * 0.4, 0.42, RZ + 0.035));
      put('base', 'trim', scroll(s * 0.335, 0.27, 0.062, -s, 1, RZ + 0.012, 0.015));
    }
  }
  /* monete e gemme dentro */
  for (let i = 0; i < 90; i++) {
    const x = rnd(-0.62, 0.62); const z = rnd(-0.38, 0.38); const h = 0.6 + 0.17 * (1 - (x / 0.66) ** 2) * (1 - (z / 0.44) ** 2) + rnd(-0.02, 0.02);
    const c = new THREE.CylinderGeometry(0.066, 0.066, 0.016, 14); put('base', 'coin', at(c, x, h, z, rnd(-0.6, 0.6), rnd(0, 6), rnd(-0.6, 0.6)), { tint: rnd() < 0.5 ? '#ffffff' : '#ffd9a0' });
  }
  for (let i = 0; i < (prem ? 12 : 5); i++) put('base', 'gem', gem(rnd(0.04, 0.065), rnd(-0.5, 0.5), 0.76, rnd(-0.25, 0.25), rnd(-1.6, -0.6)));

  /* ── Coperchio: origine sulla cerniera, quindi z va da 0 a D ── */
  const L = (g) => { g.translate(0, 0, RZ); return g; };
  const staves = 7; const gap = 0.012;
  for (let i = 0; i < staves; i++) {
    const a0 = (Math.PI * i) / staves + gap; const a1 = (Math.PI * (i + 1)) / staves - gap;
    put('lid', 'wood', L(arcBar(RZ - 0.09, RZ - 0.005 + (i % 2) * 0.008, a0, a1, W - 0.1, 0, 0.018, 8)), { axis: 0, tint: tint(i), edge: 0.4 });
  }
  put('lid', 'dark', L(arcBar(RZ - 0.11, RZ - 0.085, 0.02, Math.PI - 0.02, W - 0.16, 0, 0.004, 20)));
  for (const s of [-1, 1]) {
    const half = new THREE.Shape(); half.absarc(0, 0, RZ - 0.05, 0, Math.PI, false); half.closePath();
    const cap = extrude(half, 0.07, 0.014, 24); cap.rotateY(-Math.PI / 2); cap.scale(1, RY / RZ, 1); cap.translate(s * (W / 2 - 0.07), 0.01, 0);
    put('lid', 'wood', L(smooth(cap)), { axis: 2, tint: tint(1) });
    put('lid', 'metal', L(arcBar(RZ - 0.08, RZ + 0.045, 0, Math.PI, 0.17, s * (W / 2 - 0.05), 0.024, 30)), { axis: 2 });
    put('lid', 'metal', L(arcBar(RZ - 0.04, RZ + 0.028, 0, Math.PI, 0.13, s * 0.4, 0.018, 30)), { axis: 2 });
    for (let k = 0; k <= 6; k++) {
      const a = 0.22 + (k / 6) * (Math.PI - 0.44); const y = Math.sin(a) * RY; const z = Math.cos(a) * RZ;
      put('lid', 'trim', L(ball(0.027, s * (W / 2 - 0.05), y * 1.09, z * 1.09)));
      if (k % 2 === 0) put('lid', 'trim', L(ball(0.023, s * 0.4, y * 1.055, z * 1.055)));
    }
    /* cerniere */
    put('lid', 'trim', at(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 14), s * 0.4, 0, -0.03, 0, 0, Math.PI / 2));
  }
  /* bordo del coperchio */
  for (const z of [0.045, D - 0.045]) put('lid', 'metal', box(W + 0.02, 0.075, 0.1, 0, 0.034, z, 0.024));
  for (const s of [-1, 1]) put('lid', 'metal', box(0.1, 0.075, D, s * (W / 2 - 0.045), 0.034, RZ, 0.024), { axis: 2 });
  if (prem) {
    /* fascia centrale con gemme e stemma: scudo e spade incrociate */
    put('lid', 'metal', L(arcBar(RZ - 0.03, RZ + 0.04, 0, Math.PI, 0.3, 0, 0.02, 34)), { axis: 2 });
    for (const x of [-0.15, 0.15]) put('lid', 'trim', L(arcBar(RZ - 0.02, RZ + 0.062, 0, Math.PI, 0.036, x, 0.012, 34)));
    for (const a of [0.36, 2.2]) { const y = Math.sin(a) * (RY + 0.04); const z = Math.cos(a) * (RZ + 0.045); put('lid', 'gem', L(gem(0.062, 0, y, z, -a, 1.1))); put('lid', 'trim', L(at(new THREE.TorusGeometry(0.066, 0.017, 10, 26), 0, y, z, -a))); }
    const A = 0.98; const cy = Math.sin(A) * RY; const cz = Math.cos(A) * RZ;
    const crest = (g, off = 0, rz = 0, dx = 0, dy = 0) => L(at(at(g, dx, dy, off, 0, 0, rz), 0, cy, cz, -A + 0.28));
    for (const s of [-1, 1]) {
      const bl = new THREE.Shape(); bl.moveTo(-0.034, -0.16); bl.lineTo(-0.034, 0.3); bl.lineTo(0, 0.4); bl.lineTo(0.034, 0.3); bl.lineTo(0.034, -0.16); bl.closePath();
      put('lid', 'trim', crest(extrude(bl, 0.03, 0.01), 0.07, s * 0.85, 0, 0), { tint: '#e8eef8' });
      const r = (y) => [-Math.sin(s * 0.85) * y, Math.cos(0.85) * y];
      put('lid', 'trim', crest(box(0.17, 0.034, 0.045, 0, 0, 0, 0.014), 0.07, s * 0.85, ...r(-0.18)));
      put('lid', 'metal', crest(box(0.034, 0.1, 0.034, 0, 0, 0, 0.014), 0.07, s * 0.85, ...r(-0.245))); put('lid', 'trim', crest(ball(0.03, 0, 0, 0), 0.07, 0, ...r(-0.31)));
    }
    put('lid', 'trim', crest(extrude(shieldShape(0.3, 0.33), 0.06, 0.018), 0.1)); put('lid', 'wood', crest(extrude(shieldShape(0.225, 0.25), 0.05, 0.012), 0.118), { tint: '#8c1024' });
    put('lid', 'gem', crest(gem(0.058, 0, 0, 0), 0.15)); put('lid', 'trim', crest(new THREE.TorusGeometry(0.062, 0.014, 10, 26), 0.148));
    /* corni d'oro agli angoli e volute sui fianchi */
    for (const s of [-1, 1]) {
      put('lid', 'trim', tube([new THREE.Vector3(s * (W / 2 - 0.02), 0.06, D - 0.02), new THREE.Vector3(s * (W / 2 + 0.07), 0.1, D + 0.05), new THREE.Vector3(s * (W / 2 + 0.12), 0.2, D + 0.06), new THREE.Vector3(s * (W / 2 + 0.1), 0.31, D + 0.02)], 0.05, 26, 0.95));
      for (const z of [RZ - 0.12, RZ + 0.12]) put('lid', 'trim', at(new THREE.TorusGeometry(0.07, 0.013, 8, 24), s * (W / 2 - 0.03), 0.2, z, 0, Math.PI / 2));
      put('lid', 'gem', at(gem(0.05, 0, 0, 0), s * (W / 2 - 0.03), 0.32, RZ, 0, (s * Math.PI) / 2));
    }
  } else {
    put('lid', 'metal', L(arcBar(RZ - 0.03, RZ + 0.032, 0, 0.62, 0.2, 0, 0.018, 14)), { axis: 2 });
  }
  /* linguetta che scende sul lucchetto */
  put('lid', 'metal', box(0.19, 0.2, 0.055, 0, -0.02, D + 0.045, 0.024), { axis: 1 });
  put('lid', 'trim', ball(0.036, 0, 0.035, D + 0.075, [1, 1, 0.7]));

  /* ── Lucchetto: origine al centro del corpo ── */
  const body = new THREE.Shape(); { const w = 0.15; const h = 0.13; const r = 0.07; body.moveTo(-w + r, -h); body.lineTo(w - r, -h); body.quadraticCurveTo(w, -h, w, -h + r); body.lineTo(w * 0.94, h - 0.03); body.quadraticCurveTo(w * 0.94, h, w * 0.94 - 0.03, h); body.lineTo(-w * 0.94 + 0.03, h); body.quadraticCurveTo(-w * 0.94, h, -w * 0.94, h - 0.03); body.lineTo(-w, -h + r); body.quadraticCurveTo(-w, -h, -w + r, -h); }
  put('lock', 'iron', extrude(body, 0.12, 0.028));
  put('lock', prem ? 'trim' : 'metal', at(new THREE.CylinderGeometry(0.066, 0.07, 0.03, 26), 0, 0, 0.062, Math.PI / 2));
  put('lock', 'dark', ball(0.024, 0, 0.014, 0.076, [1, 1, 0.3])); put('lock', 'dark', box(0.02, 0.055, 0.012, 0, -0.018, 0.077, 0.004));
  for (const x of [-0.11, 0.11]) for (const y of [-0.085, 0.09]) put('lock', 'metal', ball(0.015, x, y, 0.06));
  const arch = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12); arch.push(new THREE.Vector3(Math.cos(a) * 0.085, 0.16 + Math.sin(a) * 0.095, 0)); }
  put('shackle', prem ? 'iron' : 'metal', tube([new THREE.Vector3(0.085, 0.09, 0), ...arch, new THREE.Vector3(-0.085, 0.09, 0)], 0.026, 36));

  /* unione per materiale */
  const root = new THREE.Group(); const parts = {};
  for (const name of Object.keys(bins)) {
    const g = new THREE.Group(); parts[name] = g;
    for (const [m, list] of Object.entries(bins[name])) { const geo = keep(mergeGeometries(list)); list.forEach((x) => x.dispose()); const mesh = new THREE.Mesh(geo, mats[m]); mesh.castShadow = m !== 'coin'; mesh.receiveShadow = true; mesh.name = `${name}-${m}`; g.add(mesh); }
  }
  parts.lid.position.set(0, Y1, -RZ); parts.lock.position.set(0, 0.45, RZ + 0.155); parts.lock.add(parts.shackle);
  root.add(parts.base, parts.lid, parts.lock);
  return { root, ...parts, mats, kind, dispose: () => disposables.forEach((d) => d.dispose()) };
}
