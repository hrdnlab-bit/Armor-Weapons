/**
 * fate/scene/cine/kitMeshes.js — Oggetti 3D riusabili per le sequenze di tutte le carte.
 *
 * Stesso contratto di fxMeshes.js: ogni fabbrica ritorna { obj, update(t, dt) → false per finire, dispose() }.
 *
 *  spectralWeapon  arma di metallo scuro che si compone dalle braci (spada, spadone, ascia, mazza,
 *                  martello, falce, flagello, lama del vuoto), bordo luminoso e dissolvenza a scaglie
 *  pillar          colonna di luce con striature che salgono (cure, benedizioni, rituali)
 *  dome            cupola di protezione a esagoni che sale dal tavolo e vibra quando la si colpisce
 *  runeCircle      cerchio di rune sul tavolo che si disegna girando (anche ragnatela e vortice)
 *  orb             globo luminoso con riflesso (gocce, sfere di energia, proiettili)
 *  chainLoop       anello di catene vere (maglie in metallo) che si stringe attorno a una carta
 *  die3d           dado d'osso che rotola e si ferma sulla faccia giusta
 *  lightning       fulmine frastagliato che si ridisegna a ogni scatto
 *  mirrorSkin      specchio steso sulla carta, con la sua stessa sagoma
 */
import * as THREE from 'three';
import { PC_W, PC_H, CORNER } from '../PlayCard';

const NOISE = /* glsl */`
  float sq(float x) { return x * x; }   /* pow() di un numero negativo dà pixel non validi */
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;
const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/* rumore in una texture (una volta sola): grana del metallo e soglia della dissolvenza */
let noiseTex = null;
function noiseTexture() {
  if (noiseTex) return noiseTex;
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y) => {
    const ix = Math.floor(x); const iy = Math.floor(y); const fx = x - ix; const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
    const w = (a, b) => h(((a % 32) + 32) % 32, ((b % 32) + 32) % 32);
    return (w(ix, iy) * (1 - sx) + w(ix + 1, iy) * sx) * (1 - sy) + (w(ix, iy + 1) * (1 - sx) + w(ix + 1, iy + 1) * sx) * sy;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0; let a = 0.5; let f = 32 / S;
    for (let o = 0; o < 4; o++) { v += a * vn(x * f, y * f); f *= 2; a *= 0.5; }
    const i = (y * S + x) * 4; const b = Math.round(v * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  noiseTex = new THREE.CanvasTexture(c);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  return noiseTex;
}

/* ═══════ Armi spettrali ═══════ */
function extrude(shape, depth = 0.014, bevel = 0.01) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel * 0.7, bevelSize: bevel, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function bladeShape(len, w, tip = 0.16) {
  const s = new THREE.Shape();
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w * 0.85, len * (1 - tip)); s.quadraticCurveTo(w * 0.3, len * (1 - tip * 0.3), 0, len);
  s.quadraticCurveTo(-w * 0.3, len * (1 - tip * 0.3), -w * 0.85, len * (1 - tip)); s.closePath();
  return s;
}
/** parti di ogni arma: [geometria, materiale ('m' metallo | 'g' impugnatura), posizione, rotazione] */
function weaponParts(kind) {
  const P = [];
  const cyl = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, 10);
  const grip = (h, y = -h / 2) => P.push([cyl(0.022, 0.026, h), 'g', [0, y, 0]]);
  const guard = (w) => P.push([new THREE.BoxGeometry(w, 0.035, 0.05), 'm', [0, -0.01, 0]]);
  const pommel = (y) => P.push([new THREE.SphereGeometry(0.035, 12, 10), 'm', [0, y, 0]]);
  if (kind === 'sword' || kind === 'void') {
    P.push([extrude(bladeShape(0.78, 0.045)), 'm', [0, 0, 0]]);
    guard(0.26); grip(0.19); pommel(-0.21);
  } else if (kind === 'greatsword') {
    P.push([extrude(bladeShape(1.05, 0.065, 0.12), 0.018), 'm', [0, 0, 0]]);
    guard(0.36); grip(0.3); pommel(-0.32);
  } else if (kind === 'axe') {
    P.push([cyl(0.022, 0.026, 0.95), 'g', [0, 0.05, 0]]);
    const s = new THREE.Shape();
    s.moveTo(0, 0.0); s.quadraticCurveTo(0.12, -0.02, 0.26, -0.12); s.quadraticCurveTo(0.33, 0.06, 0.26, 0.24);
    s.quadraticCurveTo(0.12, 0.14, 0, 0.16); s.closePath();
    P.push([extrude(s, 0.02), 'm', [0.01, 0.36, 0]]);
    P.push([extrude(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.09, 0.05), new THREE.Vector2(0, 0.1)]), 0.02), 'm', [-0.01, 0.39, 0]]);
  } else if (kind === 'mace' || kind === 'royal') {
    P.push([cyl(0.024, 0.028, 0.7), 'g', [0, -0.05, 0]]);
    P.push([new THREE.IcosahedronGeometry(0.13, 1), 'm', [0, 0.38, 0]]);
    const ico = new THREE.IcosahedronGeometry(0.13, 0).attributes.position;
    for (let i = 0; i < ico.count; i += 3) {
      const n = new THREE.Vector3(ico.getX(i), ico.getY(i), ico.getZ(i)).normalize();
      const cone = new THREE.ConeGeometry(0.025, 0.11, 6); cone.translate(0, 0.17, 0);
      cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
      P.push([cone, 'm', [0, 0.38, 0]]);
    }
    if (kind === 'royal') P.push([new THREE.TorusGeometry(0.06, 0.018, 8, 18), 'm', [0, 0.25, 0], [Math.PI / 2, 0, 0]]);
  } else if (kind === 'hammer') {
    P.push([cyl(0.026, 0.03, 0.8), 'g', [0, 0, 0]]);
    P.push([new THREE.BoxGeometry(0.34, 0.17, 0.17), 'm', [0, 0.42, 0]]);
    P.push([new THREE.BoxGeometry(0.06, 0.2, 0.2), 'm', [-0.19, 0.42, 0]]);
    P.push([new THREE.BoxGeometry(0.06, 0.2, 0.2), 'm', [0.19, 0.42, 0]]);
  } else if (kind === 'scythe') {
    P.push([cyl(0.02, 0.024, 1.1), 'g', [0, 0.05, 0]]);
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.quadraticCurveTo(-0.3, 0.12, -0.55, -0.12); s.quadraticCurveTo(-0.28, 0.02, 0, -0.06); s.closePath();
    P.push([extrude(s, 0.012), 'm', [0, 0.58, 0]]);
  } else if (kind === 'flail') {
    P.push([cyl(0.024, 0.028, 0.42), 'g', [0, 0, 0]]);
    for (let i = 0; i < 5; i++) P.push([new THREE.TorusGeometry(0.03, 0.009, 6, 12), 'm', [0, 0.25 + i * 0.05, 0], [0, (i % 2) * Math.PI / 2, 0]]);
    P.push([new THREE.IcosahedronGeometry(0.09, 1), 'm', [0, 0.56, 0]]);
    const ico = new THREE.IcosahedronGeometry(0.09, 0).attributes.position;
    for (let i = 0; i < ico.count; i += 3) {
      const n = new THREE.Vector3(ico.getX(i), ico.getY(i), ico.getZ(i)).normalize();
      const cone = new THREE.ConeGeometry(0.018, 0.08, 6); cone.translate(0, 0.12, 0);
      cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
      P.push([cone, 'm', [0, 0.56, 0]]);
    }
  } else {
    P.push([extrude(bladeShape(0.5, 0.05)), 'm', [0, 0, 0]]);
    guard(0.22); grip(0.16); pommel(-0.18);
  }
  return P;
}

/**
 * Arma di metallo brunito con bordo luminoso. setDissolve(1) = invisibile (scaglie accese), 0 = intera.
 * kind: sword · greatsword · axe · mace · royal · hammer · scythe · flail · void
 */
export function spectralWeapon({ kind = 'sword', glow = '#ff8a3a', metal = '#4a4a52', rim = 0.6, scale = 1.6 } = {}) {
  const tex = noiseTexture();
  const uni = { uDis: { value: 1 }, uNoise: { value: tex }, uGlow: { value: new THREE.Color(glow) }, uRim: { value: rim } };
  const patch = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDis, uRim; uniform sampler2D uNoise; uniform vec3 uGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float dn = texture2D(uNoise, vMapUv * 2.3).r;
        if (dn < uDis) discard;
        float edge = 1.0 - smoothstep(uDis, uDis + 0.07, dn);
        float fr = pow(max(0.0, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))), 2.2);
        totalEmissiveRadiance += uGlow * (edge * 3.0 + fr * uRim);`);
  };
  const metalMat = new THREE.MeshStandardMaterial({ map: tex, color: metal, metalness: 0.85, roughness: 0.38, side: THREE.DoubleSide, transparent: true });
  metalMat.onBeforeCompile = patch; metalMat.customProgramCacheKey = () => 'kitWeaponM';
  const gripMat = new THREE.MeshStandardMaterial({ map: tex, color: '#3a2618', metalness: 0.1, roughness: 0.9, transparent: true });
  gripMat.onBeforeCompile = patch; gripMat.customProgramCacheKey = () => 'kitWeaponG';
  if (kind === 'void') { metalMat.color.set('#0a0612'); metalMat.roughness = 0.15; }
  if (kind === 'royal') { metalMat.color.set('#8a6a2a'); metalMat.roughness = 0.3; }
  const g = new THREE.Group();
  const geos = [];
  for (const [geo, m, pos, rot] of weaponParts(kind)) {
    /* UV per la soglia: le geometrie senza UV utili le prendono dalla posizione */
    const uv = geo.attributes.uv; const ps = geo.attributes.position;
    if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) * 2 + ps.getZ(i), ps.getY(i) * 2);
    const mesh = new THREE.Mesh(geo, m === 'm' ? metalMat : gripMat);
    mesh.position.set(...pos);
    if (rot) mesh.rotation.set(...rot);
    g.add(mesh); geos.push(geo);
  }
  g.scale.setScalar(scale);
  return {
    obj: g, uni,
    setDissolve(v) { uni.uDis.value = v; },
    update() { return true; },
    dispose() { geos.forEach((x) => x.dispose()); metalMat.dispose(); gripMat.dispose(); },
  };
}

/* ═══════ Colonna di luce ═══════ */
export function pillar({ color = '#ffd27a', height = 2.6, radius = 0.42, speed = 1.6 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(color) }, uSpeed: { value: speed } },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying float vFr;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vFr = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uA, uSpeed; uniform vec3 uC; varying vec2 vUv; varying float vFr;
      void main() {
        float streak = fbm(vec2(vUv.x * 14.0, vUv.y * 2.5 - uTime * uSpeed));
        streak = smoothstep(0.35, 0.85, streak);
        float fade = smoothstep(0.0, 0.05, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 2.2);
        float core = pow(max(0.0, vFr), 1.2);
        float base = exp(-vUv.y * 9.0);
        float a = (0.35 * core + streak * (0.5 + 0.8 * core) + base * 0.9) * fade * uA;
        gl_FragColor = vec4(uC * (1.2 + streak * 0.9 + base), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const geo = new THREE.CylinderGeometry(radius * 0.8, radius, height, 36, 1, true);
  geo.translate(0, height / 2, 0);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 43;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Cupola di protezione ═══════ */
export function dome({ color = '#7ad0ff', radius = 0.85, hex = 9, squash = 0.75 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uReveal: { value: 0 }, uHit: { value: -10 }, uC: { value: new THREE.Color(color) }, uHex: { value: hex }, uRad: { value: radius } },
    vertexShader: /* glsl */`
      varying vec3 vP; varying vec2 vUv; varying float vFr;
      void main() {
        vP = position; vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFr = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uA, uReveal, uHit, uHex, uRad; uniform vec3 uC; varying vec3 vP; varying vec2 vUv; varying float vFr;
      float hexEdge(vec2 p) {
        p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5;
        vec2 f = abs(fract(p) - 0.5);
        return abs(max(f.x * 1.5 + f.y, f.y * 2.0) - 1.0);
      }
      void main() {
        float h = vP.y / uRad;
        if (h > uReveal) discard;
        float line = 1.0 - smoothstep(0.0, 0.08, hexEdge(vec2(vUv.x * uHex * 2.0, vUv.y * uHex)));
        float fr = pow(max(0.0, 1.0 - vFr), 2.5);
        float front = exp(-sq((h - uReveal) * 14.0));
        float ripple = exp(-sq((length(vP.xz) - (uTime - uHit) * 2.2) * 6.0)) * step(uHit, uTime) * exp(-(uTime - uHit) * 2.0);
        float shimmer = 0.6 + 0.4 * fbm(vUv * 8.0 + uTime * 0.4);
        float a = (fr * 0.75 + line * 0.28 * shimmer + front * 0.9 + ripple * 0.8 + 0.04) * uA;
        gl_FragColor = vec4(uC * (1.0 + front + ripple), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const geo = new THREE.SphereGeometry(radius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(1, squash, 1.25);
  m.renderOrder = 42;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Cerchio di rune / ragnatela / vortice sul tavolo ═══════ */
export function runeCircle({ color = '#ffcf6a', radius = 0.9, mode = 'runes', dark = false } = {}) {
  const MODE = { runes: 0, web: 1, vortex: 2 }[mode] ?? 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uDraw: { value: 0 }, uSpin: { value: 0.35 }, uC: { value: new THREE.Color(color) } },
    vertexShader: VUV,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uA, uDraw, uSpin; uniform vec3 uC; varying vec2 vUv;
      void main() {
        vec2 d = (vUv - 0.5) * 2.0; float r = length(d); if (r > 1.0) discard;
        float ang = atan(d.y, d.x);
        /* si disegna dall'alto verso i due lati insieme, con il fronte sfumato: prima partiva da sinistra,
           a metà tavolo, e il taglio netto sembrava un difetto */
        float side = abs(atan(d.x, d.y)) / 3.1416;
        float drawn = 1.0 - smoothstep(uDraw * 1.1 - 0.1, uDraw * 1.1, side);
        float a = 0.0;
        ${MODE === 0 ? `
        float ring = exp(-sq((r - 0.92) * 70.0)) + exp(-sq((r - 0.62) * 70.0)) + 0.6 * exp(-sq((r - 0.98) * 120.0));
        float ra = ang + uTime * uSpin;
        float cell = mod(floor(ra / 6.2832 * 28.0), 28.0);   // la runa a cavallo dei 180° non si spezza
        float inBand = step(0.66, r) * step(r, 0.88);
        vec2 g = vec2(fract(ra / 6.2832 * 28.0), (r - 0.66) / 0.22);
        /* runa: un'asta verticale più rami obliqui o orizzontali scelti dal seme della cella */
        float hs = h21(vec2(cell, 3.0)); float hs2 = h21(vec2(cell, 7.0));
        vec2 q = vec2(g.x - 0.5, g.y - 0.5);
        float lw = 0.075;
        float glyph = step(abs(q.x), lw) * step(abs(q.y), 0.42);
        glyph = max(glyph, step(0.35, hs) * step(abs(q.y - q.x * (hs2 > 0.5 ? 1.0 : -1.0) * 0.9 - 0.12), lw) * step(abs(q.x), 0.3));
        glyph = max(glyph, step(hs, 0.6) * step(abs(q.y + 0.2 - hs2 * 0.3), lw * 0.8) * step(abs(q.x), 0.28));
        glyph = max(glyph, step(0.7, hs2) * step(abs(q.y + q.x * 0.9 + 0.15), lw) * step(abs(q.x), 0.3));
        float star = 0.0;
        for (int i = 0; i < 5; i++) {
          float a1 = float(i) * 1.2566 - uTime * uSpin * 0.5; float a2 = a1 + 2.5133;
          vec2 p1 = vec2(cos(a1), sin(a1)) * 0.6; vec2 p2 = vec2(cos(a2), sin(a2)) * 0.6;
          vec2 pa = d - p1; vec2 ba = p2 - p1; float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          star += exp(-sq(length(pa - ba * hh) * 90.0));
        }
        a = (ring + glyph * inBand * 0.8 + star * 0.7) * drawn + (1.0 - smoothstep(0.0, 0.62, r)) * 0.08;
        ` : MODE === 1 ? `
        float spokes = exp(-sq(sin(ang * 6.0 + 0.3) * r * 22.0)) * step(0.05, r);
        float spiral = exp(-sq(sin(r * 34.0 + ang + sin(ang * 6.0) * 0.4) * 2.2)) * step(0.12, r);
        float sag = 0.85 + 0.15 * sin(ang * 6.0 + 1.6);
        a = (spokes * 0.9 + spiral * 0.55 * sag) * drawn * (1.0 - smoothstep(0.85, 1.0, r));
        ` : `
        /* vortice: il rumore si legge su coordinate avvolte attorno al centro, non sull'angolo
           (l'angolo salta da +180° a −180° e tagliava il disegno con una riga orizzontale) */
        float tw = r * 4.2 - uTime * uSpin * 2.0;
        vec2 wd = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * d;
        float sw = fbm(wd / (0.25 + r) * 2.1 + 5.3);
        a = smoothstep(0.35, 0.9, sw) * (1.0 - smoothstep(0.6, 1.0, r)) * drawn + (1.0 - smoothstep(0.0, 0.35, r)) * 0.9;
        `}
        a *= uA;
        ${dark ? 'gl_FragColor = vec4(uC, a * 0.9);' : 'gl_FragColor = vec4(uC * (1.0 + a * 0.5), a);'}
      }`,
    transparent: true, depthWrite: false, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = dark ? 33 : 35;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Globo luminoso ═══════ */
export function orb({ color = '#8aff3a', core = '#ffffff', alpha = 0.85, wobble = 0.25 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Color(color) }, uCore: { value: new THREE.Color(core) }, uW: { value: wobble }, uBody: { value: alpha } },
    vertexShader: /* glsl */`
      uniform float uTime, uW; varying vec3 vN; varying vec3 vV;
      ${NOISE}
      void main() {
        vec3 n = normalize(normal);
        vec3 p = position * (1.0 + (vnoise(n.xy * 3.0 + uTime * 4.0) - 0.5) * uW);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uA, uBody; uniform vec3 uC, uCore; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - max(0.0, dot(vN, vV)), 2.0);
        vec3 col = mix(uCore * 0.9, uC * 2.0, smoothstep(0.0, 0.8, f));
        float spec = pow(max(0.0, dot(reflect(-vV, vN), normalize(vec3(-0.4, 0.8, 0.5)))), 40.0);
        gl_FragColor = vec4(col + spec * 1.5, (uBody + 0.15 * f) * uA);
      }`,
    transparent: true, depthWrite: false,
  });
  const geo = new THREE.SphereGeometry(1, 24, 16);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 47;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Anello di catene ═══════ */
export function chainLoop({ radius = 0.7, links = 26, glow = '#ff3a1a', metal = '#3a3436', squash = 1.35 } = {}) {
  const geo = new THREE.TorusGeometry(0.05, 0.014, 6, 14);
  geo.scale(1, 1.6, 1);
  const mat = new THREE.MeshStandardMaterial({ color: metal, metalness: 0.9, roughness: 0.4, emissive: new THREE.Color(glow), emissiveIntensity: 0.0 });
  const im = new THREE.InstancedMesh(geo, mat, links);
  const dummy = new THREE.Object3D();
  const state = { r: radius, spin: 0, lift: 0.12 };
  const layout = (t) => {
    for (let i = 0; i < links; i++) {
      const a = (i / links) * Math.PI * 2 + state.spin;
      dummy.position.set(Math.cos(a) * state.r, state.lift + Math.sin(a * 3 + t * 2) * 0.015, Math.sin(a) * state.r * squash);
      dummy.rotation.set(0, -a, i % 2 ? Math.PI / 2 : 0);
      dummy.rotateZ(Math.PI / 2);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  layout(0);
  return {
    obj: im, state, mat,
    update(t) { layout(t); return true; },
    dispose() { geo.dispose(); mat.dispose(); im.dispose(); },
  };
}

/* ═══════ Dado d'osso ═══════ */
function pipFace(n) {
  const S = 128; const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.75);
  grd.addColorStop(0, '#efe4c8'); grd.addColorStop(1, '#b8a47a');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(60,40,20,0.5)'; g.lineWidth = 6; g.strokeRect(3, 3, S - 6, S - 6);
  const P = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] }[n];
  for (const [x, y] of P) {
    g.beginPath(); g.arc(x * S / 4, y * S / 4, S * 0.085, 0, Math.PI * 2);
    g.fillStyle = n === 1 ? '#8a1010' : '#2a1608'; g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* facce di BoxGeometry: +x, −x, +y, −y, +z, −z */
const FACE_VAL = [3, 4, 1, 6, 2, 5];
export function die3d({ size = 0.32 } = {}) {
  const mats = FACE_VAL.map((v) => new THREE.MeshStandardMaterial({ map: pipFace(v), roughness: 0.55, metalness: 0.05 }));
  const geo = new THREE.BoxGeometry(size, size, size, 2, 2, 2);
  /* spigoli arrotondati: si spinge ogni vertice un po' verso la sfera */
  const p = geo.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const s = v.clone().normalize().multiplyScalar(size * 0.62); v.lerp(s, 0.18); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mats);
  m.castShadow = true;
  /** rotazione che mette la faccia col valore n verso l'alto */
  const upFor = (n) => {
    const i = FACE_VAL.indexOf(n);
    const dirs = [[0, 0, Math.PI / 2], [0, 0, -Math.PI / 2], [0, 0, 0], [Math.PI, 0, 0], [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0]];
    return new THREE.Euler(...dirs[i]);
  };
  return { obj: m, upFor, update() { return true; }, dispose() { geo.dispose(); mats.forEach((x) => { x.map.dispose(); x.dispose(); }); } };
}

/* ═══════ Fulmine ═══════ */
export function lightning({ color = '#bfe0ff', width = 0.05, segs = 22 } = {}) {
  const geo = new THREE.BufferGeometry();
  const N = segs + 1;
  const pos = new Float32Array(N * 2 * 3); const uv = new Float32Array(N * 2 * 2);
  const idx = [];
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < N; i++) { uv[i * 4] = 0; uv[i * 4 + 1] = i / segs; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = i / segs; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(color) } },
    vertexShader: VUV,
    fragmentShader: 'uniform float uA; uniform vec3 uC; varying vec2 vUv; void main(){ float c = max(0.0, 1.0 - abs(vUv.x - 0.5) * 2.0); gl_FragColor = vec4(mix(uC, vec3(1.0), pow(c, 3.0)) * 1.6, pow(c, 1.5) * uA); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 48;
  const a = new THREE.Vector3(); const b = new THREE.Vector3();
  const side = new THREE.Vector3(1, 0, 0);
  /** ridisegna il fulmine tra due punti (in coordinate del mondo: l'oggetto resta all'origine) */
  const strike = (from, to, jag = 0.18) => {
    a.copy(from); b.copy(to);
    const dir = b.clone().sub(a); const len = dir.length(); dir.normalize();
    side.set(-dir.z, 0, dir.x).normalize(); if (side.lengthSq() < 0.1) side.set(1, 0, 0);
    const up = new THREE.Vector3().crossVectors(dir, side).normalize();
    let off = 0; let off2 = 0;
    for (let i = 0; i < N; i++) {
      const k = i / segs;
      const env = Math.sin(k * Math.PI);
      off = i === 0 || i === segs ? 0 : off * 0.4 + (Math.random() - 0.5) * jag * len * 0.35;
      off2 = i === 0 || i === segs ? 0 : off2 * 0.4 + (Math.random() - 0.5) * jag * len * 0.2;
      const c = a.clone().lerp(b, k).addScaledVector(side, off * env).addScaledVector(up, off2 * env);
      const w = width * (1 - k * 0.5);
      pos.set([c.x - side.x * w, c.y - side.y * w, c.z - side.z * w, c.x + side.x * w, c.y + side.y * w, c.z + side.z * w], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { obj: m, u: mat.uniforms, strike, update() { return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Specchio aderente alla carta ═══════
   Ha la stessa sagoma del Cavaliere (angoli tondi compresi) e sta disteso sopra di lui:
   argento scuro che sale dal basso, riflessi che scorrono, cornice che brilla, crepe. */
export function mirrorSkin({ color = '#b89aff', scale = 1.5 } = {}) {
  const w = PC_W * scale; const h = PC_H * scale;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: 0 }, uReveal: { value: 0 }, uCrack: { value: 0 }, uC: { value: new THREE.Color(color) }, uSize: { value: new THREE.Vector2(w, h) }, uR: { value: CORNER * scale } },
    vertexShader: VUV,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uA, uReveal, uCrack, uR; uniform vec3 uC; uniform vec2 uSize; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * uSize;
        /* distanza dal bordo della carta: negativa dentro, zero sul filo */
        vec2 q = abs(p) - uSize * 0.5 + uR;
        float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uR;
        float aa = fwidth(box) + 1e-4;
        float inside = 1.0 - smoothstep(-aa, 0.0, box);
        if (inside <= 0.0) discard;
        /* l'argento sale dal bordo vicino, con un fronte liquido */
        float front = uReveal * 1.15 - vUv.y - (fbm(vec2(vUv.x * 4.0, uTime * 0.6)) - 0.5) * 0.12;
        float cover = smoothstep(0.0, 0.05, front);
        float lip = exp(-sq(front * 22.0)) * step(uReveal, 1.02);
        float ring = smoothstep(-0.05, -0.012, box);
        /* riflessi: due fasci obliqui che attraversano il vetro e un velo che ondeggia */
        float s1 = exp(-sq((p.x + p.y * 0.55 + 1.1 - mod(uTime * 1.1, 2.6)) * 5.0));
        float s2 = exp(-sq((p.x + p.y * 0.55 + 1.45 - mod(uTime * 1.1, 2.6)) * 16.0));
        float veil = fbm(p * 3.0 + vec2(uTime * 0.12, -uTime * 0.08));
        vec3 silver = mix(vec3(0.05, 0.05, 0.1), mix(uC, vec3(0.85, 0.88, 1.0), 0.45) * 0.55, veil);
        vec3 col = silver + (uC * 0.6 + 0.4) * (s1 * 0.5 + s2 * 0.9) + (uC * 0.5 + 0.5) * ring * 1.1 + vec3(1.0) * lip * 1.4;
        float ang = atan(p.y, p.x); float r = length(p) / uSize.x;
        float cr = exp(-sq(sin(ang * 7.0 + vnoise(p * 7.0 + 3.0) * 2.0) * r * 34.0)) * step(r, uCrack * 1.1) * step(0.01, uCrack);
        col += cr * 1.2;
        float a = max(cover * (0.52 + 0.3 * (s1 + s2) + 0.4 * ring), max(lip, cr * 0.9));
        gl_FragColor = vec4(col, a * inside * uA);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const geo = new THREE.PlaneGeometry(w, h);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 36;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Scia della lama: mezzaluna che si disegna e svanisce ═══════ */
export function slashArc({ color = '#ffd9a0', radius = 0.95 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(color) } },
    vertexShader: VUV,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uK, uA; uniform vec3 uC; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        /* arco di 200° nella metà alta: 0 a sinistra, 1 a destra (la giuntura di atan resta fuori, in basso) */
        float u = (atan(p.x, p.y) / 1.745 + 1.0) * 0.5;
        if (u < 0.0 || u > 1.0) discard;
        float head = uK * 1.25;
        float tail = smoothstep(head - 0.85, head, u) * step(u, head);
        float body = sin(clamp(u, 0.0, 1.0) * 3.1416);
        float thick = 0.26 * body * (0.35 + 0.65 * tail);
        float edge = 0.86;                                     // filo esterno netto, interno sfumato
        float blade = smoothstep(edge - thick, edge, r) * (1.0 - smoothstep(edge, edge + 0.025, r));
        float streak = 0.65 + 0.35 * vnoise(vec2(r * 46.0, u * 3.0));
        float core = smoothstep(edge - 0.06, edge, r) * (1.0 - smoothstep(edge, edge + 0.02, r));
        float a = (blade * streak * 0.75 + core) * tail * uA;
        gl_FragColor = vec4(mix(uC, vec3(1.0), core * 0.8) * (1.1 + core), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 46;
  return { obj: m, u: mat.uniforms, update() { return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

export { smooth };
