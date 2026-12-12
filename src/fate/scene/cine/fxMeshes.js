/**
 * fate/scene/cine/fxMeshes.js — Oggetti 3D e shader delle sequenze cinematiche.
 *
 * Ogni fabbrica ritorna { obj: Object3D, update(t, dt) → false quando ha finito, dispose() }.
 * t è il tempo di scena dall'inizio dell'oggetto (rallenta col rallentatore).
 *
 *  rustDagger     pugnale spettrale arrugginito (ruggine procedurale, dissolvenza a scaglie)
 *  cardStain      macchie sulla carta: ruggine che si allarga / vene di veleno che pulsano
 *  dragonEye      l'occhio del drago: palpebre squamose, iride fusa, pupilla che si stringe e mira
 *  venomDrop      la goccia di veleno che l'occhio scaglia
 *  shockwave      anello d'urto sul tavolo (luminoso o d'ombra)
 *  groundCracks   crepe incandescenti nel legno del tavolo che si raffreddano
 *  sigil          sigillo luminoso sospeso (il teschio del Terrore), con dissolvenza fumosa
 *  shards         una carta che esplode in schegge con i bordi accesi
 *  cardProxy      una carta da muovere a mano (ingressi dei Cavalieri)
 */
import * as THREE from 'three';
import { drawGameIcon } from '../../../components/GameIcon';
import { cardGeometry, PC_W, PC_H } from '../PlayCard';

/* ═══════ GLSL comune: rumore di valore e fbm ═══════ */
const NOISE = /* glsl */`
  float sq(float x) { return x * x; }   /* pow() di un numero negativo dà pixel non validi */
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
export const ease = {
  in: (x) => x * x * x,
  out: (x) => 1 - Math.pow(1 - x, 3),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  smooth,
};

/* ═══════ Texture procedurali (una volta sola) ═══════ */
let rustTex = null;
function rustTextures() {
  if (rustTex) return rustTex;
  const N = 256;
  const make = (fn) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'); const img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [r, g, b] = fn(i / N, j / N); const k = (j * N + i) * 4; img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = 255; }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  /* rumore a strati periodico (si ripete senza giunture) */
  const val = (i, j, f, seed) => {
    const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
    const x = i * f; const y = j * f; const x0 = Math.floor(x); const y0 = Math.floor(y);
    const fx = x - x0; const fy = y - y0; const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
    const w = (a) => ((a % f) + f) % f;
    const a = hash(w(x0), w(y0)); const b = hash(w(x0 + 1), w(y0)); const c = hash(w(x0), w(y0 + 1)); const d = hash(w(x0 + 1), w(y0 + 1));
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
  const fbm = (u, v, seed) => { let s = 0; let a = 0.5; for (let o = 0, f = 4; o < 5; o++, f *= 2) { s += a * val(u, v, f, seed + o); a *= 0.5; } return s; };
  const map = make((u, v) => {
    const n = fbm(u, v, 1);
    const pit = fbm(u, v, 9);
    const rust = smooth((n - 0.42) / 0.2);
    const steel = [92 + pit * 40, 96 + pit * 40, 104 + pit * 42];
    const rc = [120 + pit * 70, 58 + pit * 30, 22 + pit * 12];
    return steel.map((s, k) => s + (rc[k] - s) * rust);
  });
  const rough = make((u, v) => { const n = fbm(u, v, 1); const r = 120 + smooth((n - 0.42) / 0.2) * 120; return [r, r, r]; });
  const noise = make((u, v) => { const n = fbm(u, v, 21) * 255; return [n, n, n]; });
  rustTex = { map, rough, noise };
  return rustTex;
}

/* ═══════ Pugnale arrugginito ═══════ */
export function rustDagger() {
  const tex = rustTextures();
  const blade = new THREE.Shape();
  blade.moveTo(-0.055, 0); blade.lineTo(0.055, 0); blade.lineTo(0.045, 0.42); blade.quadraticCurveTo(0.02, 0.56, 0, 0.62); blade.quadraticCurveTo(-0.02, 0.56, -0.045, 0.42); blade.closePath();
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 1, curveSegments: 6 });
  bg.translate(0, 0, -0.006);
  /* intacchi della lama: vertici del filo spostati a caso */
  const p = bg.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.05 && Math.abs(p.getX(i)) > 0.035) p.setX(i, p.getX(i) * (0.88 + Math.random() * 0.12)); }
  bg.computeVertexNormals();
  const uni = { uDis: { value: 1 }, uNoise: { value: tex.noise }, uGlow: { value: new THREE.Color('#ff7a2a') } };
  const mat = new THREE.MeshStandardMaterial({ map: tex.map, roughnessMap: tex.rough, metalness: 0.7, roughness: 1, side: THREE.DoubleSide, transparent: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDis; uniform sampler2D uNoise; uniform vec3 uGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float dn = texture2D(uNoise, vMapUv * 1.7).r;
        if (dn < uDis) discard;
        float edge = 1.0 - smoothstep(uDis, uDis + 0.07, dn);
        totalEmissiveRadiance += uGlow * edge * 3.0;`);
  };
  mat.customProgramCacheKey = () => 'rustDagger';
  const scale = 1.9;
  const bmesh = new THREE.Mesh(bg, mat);
  bg.computeBoundingBox();
  /* UV del rumore dalla forma: allargate per avere grana fine */
  const uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
  const guardMat = new THREE.MeshStandardMaterial({ map: tex.map, color: '#8a6a50', metalness: 0.5, roughness: 0.8, transparent: true });
  guardMat.onBeforeCompile = mat.onBeforeCompile; guardMat.customProgramCacheKey = () => 'rustDaggerG';
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.05), guardMat);
  guard.position.y = -0.01;
  const gripMat = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.95, transparent: true });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.17, 10), gripMat);
  grip.position.y = -0.11;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), guardMat);
  pommel.position.y = -0.2;
  const g = new THREE.Group();
  g.add(bmesh, guard, grip, pommel);
  g.scale.setScalar(scale);
  return {
    obj: g, uni,
    setDissolve(v) { uni.uDis.value = v; gripMat.opacity = 1 - smooth(v * 1.6); },
    update() { return true; },
    dispose() { bg.dispose(); mat.dispose(); guardMat.dispose(); gripMat.dispose(); guard.geometry.dispose(); grip.geometry.dispose(); pommel.geometry.dispose(); },
  };
}

/* ═══════ Macchie sulla carta (ruggine / veleno) ═══════ */
const STAIN_FRAG = /* glsl */`
  ${NOISE}
  uniform float uGrow, uAlpha, uTime, uMode, uPulse; uniform vec2 uOrigin, uSize; uniform vec3 uA, uB, uC;
  varying vec2 vUv;
  void main() {
    /* sagoma della carta: rettangolo con angoli tondi */
    vec2 q = abs(vUv - 0.5) * uSize; vec2 hs = uSize * 0.5 - 0.035;
    float box = length(max(q - hs + 0.03, 0.0)) - 0.03;
    if (box > 0.0) discard;
    vec2 p = vUv * uSize;
    float d = distance(vUv * uSize, uOrigin * uSize);
    float reach = uGrow * 1.25;
    if (uMode < 0.5) {
      /* ruggine: macchie a chiazze che si allargano dal punto colpito, bordo arancio vivo */
      float n = fbm(p * 5.0) * 0.75 + fbm(p * 13.0) * 0.35;
      float front = reach - d + (n - 0.5) * 0.55;
      float body = smoothstep(0.0, 0.08, front) * smoothstep(0.32, 0.62, n);
      float edge = smoothstep(-0.02, 0.02, front) * (1.0 - smoothstep(0.02, 0.1, front)) * smoothstep(0.3, 0.55, n);
      float spots = step(0.78, vnoise(p * 38.0)) * smoothstep(0.0, 0.2, front);
      vec3 col = mix(uA, uB, smoothstep(0.4, 0.8, n));
      col = mix(col, uC * 1.6, edge);
      float a = max(body * 0.95, max(edge, spots * 0.8));
      gl_FragColor = vec4(col, a * uAlpha);
    } else {
      /* veleno: vene sottili (rumore "a creste") che strisciano e pulsano */
      float n1 = abs(fbm(p * 3.2 + vec2(0.0, uTime * 0.05)) - 0.5);
      float n2 = abs(fbm(p * 6.5 - vec2(uTime * 0.04, 0.0)) - 0.5);
      float vein = (1.0 - smoothstep(0.0, 0.035, n1)) + 0.6 * (1.0 - smoothstep(0.0, 0.022, n2));
      float front = smoothstep(0.0, 0.18, reach - d);
      float glow = 0.55 + 0.45 * uPulse;
      vec3 col = mix(uA, uB, clamp(vein, 0.0, 1.0)) * (1.0 + glow);
      float haze = 0.18 * smoothstep(0.2, 0.9, fbm(p * 2.0 + uTime * 0.1));
      gl_FragColor = vec4(col, clamp(vein * glow + haze, 0.0, 1.0) * front * uAlpha);
    }
  }`;

export function cardStain({ mode = 'rust', scale = 1.5, origin = [0.5, 0.45] } = {}) {
  const w = PC_W * scale; const h = PC_H * scale;
  const toxic = mode === 'toxic';
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uGrow: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uMode: { value: toxic ? 1 : 0 }, uPulse: { value: 0 },
      uOrigin: { value: new THREE.Vector2(...origin) }, uSize: { value: new THREE.Vector2(w, h) },
      uA: { value: new THREE.Color(toxic ? '#1d5a12' : '#2a1206') }, uB: { value: new THREE.Color(toxic ? '#8dff3a' : '#6a2e0e') }, uC: { value: new THREE.Color('#ff7a26') },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: STAIN_FRAG,
    transparent: true, depthWrite: false, blending: toxic ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  const geo = new THREE.PlaneGeometry(w, h);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 35;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Sfera di tossina con l'occhio del drago ═══════ */
export function dragonEye() {
  /* un occhio vero, dipinto nello shader su un piano rivolto alla camera:
     palpebre squamose che si aprono, iride a fibre fuse oro-verde, pupilla a fessura che si
     stringe e guarda il bersaglio, riflesso umido, ombra della palpebra, bordi che sfumano nel fumo */
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uOpen: { value: 0 }, uFocus: { value: 0 }, uLook: { value: new THREE.Vector2() },
      uGlow: { value: 0.5 }, uAlpha: { value: 1 }, uSeam: { value: 0 },   // la stanza è esposta per la luce di candela: 0.5 tiene i colori pieni
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uTime, uOpen, uFocus, uGlow, uAlpha, uSeam; uniform vec2 uLook; varying vec2 vUv;
      /* celle di Voronoi: distanza dal centro e dal bordo della squama */
      vec4 vor(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0); vec2 dv = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 o = vec2(h21(i + g), h21(i + g + 7.7)) * 0.8 + 0.1;
          float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; id = i + g; dv = g + o - f; } else if (d < d2) d2 = d;
        }
        return vec4(d1, d2 - d1, h21(id), dv.y);
      }
      void main() {
        vec2 p = (vUv - 0.5) * vec2(2.0, 1.4);
        float W = 0.8;
        float xn = clamp(p.x / W, -1.0, 1.0);
        float lidShape = pow(max(0.0, 1.0 - xn * xn), 0.85);
        /* palpebre: quella sopra scende più in basso verso il naso (sguardo cattivo), quella sotto sale poco */
        float yU = (0.44 * uOpen - 0.02) * lidShape - 0.06 * p.x;
        float yL = -(0.34 * min(1.0, uOpen * 1.25) - 0.01) * lidShape - 0.02 * p.x;
        float inside = step(abs(p.x), W) * smoothstep(-0.006, 0.006, yU - p.y) * smoothstep(-0.006, 0.006, p.y - yL);
        float dLid = min(abs(p.y - yU), abs(p.y - yL));

        /* ── bulbo ── */
        vec2 c = uLook * vec2(0.16, 0.06);
        vec2 q = p - c;
        float r = length(q * vec2(1.0, 1.05));
        vec2 rd = q / max(length(q), 1e-4);          // direzione: senza il salto di atan() a 180°
        float R = 0.4;
        float fl = uTime * 0.35;
        float fib = vnoise(rd * 14.0 + vec2(r * 3.0 - fl, 7.0)) * 0.55 + vnoise(rd * 39.0 + vec2(31.0, r * 9.0)) * 0.45;
        float molten = fbm(rd * 1.6 + vec2(fl * 0.6, r * 6.0 - fl * 1.5));
        float tr = clamp(r / R, 0.0, 1.0);
        vec3 gold = vec3(0.95, 0.55, 0.05), acid = vec3(0.22, 0.62, 0.04), deep = vec3(0.02, 0.08, 0.01);
        vec3 iris = mix(gold, acid, smoothstep(0.28, 0.78, tr + (molten - 0.5) * 0.35));
        iris = mix(iris, deep, smoothstep(0.72, 1.0, tr));
        iris *= 0.4 + 0.9 * fib;
        iris += vec3(0.9, 0.75, 0.08) * pow(molten, 3.0) * 0.6 * (1.0 - tr);
        /* anello scuro al limite dell'iride */
        iris *= 1.0 - 0.75 * smoothstep(0.86, 1.0, tr);
        /* sclera del drago: verde scuro e venato, solo negli angoli */
        float veins = smoothstep(0.55, 0.0, abs(vnoise(p * 14.0 + 3.0) - 0.5) * 6.0);
        vec3 sclera = mix(vec3(0.05, 0.06, 0.015), vec3(0.3, 0.06, 0.02), veins * 0.8);
        sclera *= 0.6 + 0.8 * smoothstep(0.0, 0.25, yU - p.y) * (1.0 - smoothstep(0.4, 0.8, abs(p.x)));
        vec3 ball = mix(iris, sclera, smoothstep(R - 0.01, R + 0.02, r));
        /* pupilla a fessura: larga mentre si apre, poi si stringe (fuoco) */
        float pw = mix(0.15, 0.04, uFocus);
        float ph = 0.37;
        float yy = clamp(q.y / ph, -1.0, 1.0);
        float slit = abs(q.x) / max(0.001, pw * sqrt(max(0.0, 1.0 - yy * yy)));
        float aa = max(0.04, fwidth(slit) * 1.5);
        float pupil = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, slit)) * smoothstep(ph, ph - 0.02, abs(q.y));
        float pupilRim = exp(-pow(max(0.0, slit - 1.0) * 3.0, 2.0)) * step(abs(q.y), ph) * (1.0 - pupil);
        ball += vec3(1.2, 0.8, 0.1) * pupilRim * 0.7;
        vec3 inner = vec3(0.12, 0.0, 0.0) * smoothstep(0.0, 1.0, slit);
        ball = mix(ball, inner, pupil);
        /* ombra della palpebra superiore e occlusione ai bordi */
        float sh = smoothstep(0.0, 0.16, yU - p.y) * smoothstep(0.0, 0.07, p.y - yL);
        ball *= 0.3 + 0.7 * sh;
        ball *= 1.0 - 0.6 * smoothstep(0.55, 0.8, abs(p.x));
        /* riflesso umido: la finestra (rettangolo morbido) e una seconda luce più piccola, più un velo lucido */
        /* riflesso curvo sulla cornea: una mezzaluna morbida in alto, inclinata */
        vec2 h1 = p - vec2(-0.12, 0.1) - c * 0.25;
        h1 = mat2(0.94, -0.34, 0.34, 0.94) * h1;
        float arc = exp(-sq((length(h1 * vec2(1.0, 1.6)) - 0.13) * 40.0)) * smoothstep(-0.02, 0.08, h1.y) * smoothstep(0.16, 0.0, abs(h1.x));
        float win = arc * 0.55 + exp(-dot(h1 - vec2(-0.05, 0.11), h1 - vec2(-0.05, 0.11)) * 1400.0) * 0.6;
        float h2 = exp(-dot(p - vec2(0.2, -0.12), p - vec2(0.2, -0.12)) * 900.0);
        float sheen = exp(-sq((p.y - yL - 0.05) * 18.0)) * 0.12 * (0.6 + 0.4 * vnoise(vec2(p.x * 8.0 + uTime, 0.0)));
        ball += vec3(1.0) * (win * 1.1 + h2 * 0.8) * smoothstep(0.0, 0.05, yU - p.y);
        ball += vec3(0.7, 1.0, 0.6) * sheen;

        /* ── pelle squamosa attorno ── */
        /* squame piccole vicino all'occhio, più grandi verso fuori; ogni squama ha luce dall'alto */
        float rr = length(p * vec2(0.9, 1.3));
        vec2 sp = p * vec2(8.0, 10.0);
        sp.y += sin(p.x * 3.0) * 0.6;
        vec4 v = vor(sp);
        float scale = smoothstep(0.0, 0.12, v.y);              // bordo scuro tra le squame
        float bump = 1.0 - smoothstep(0.0, 0.55, v.x);          // rilievo al centro della squama
        vec3 skin = mix(vec3(0.02, 0.03, 0.015), vec3(0.07, 0.1, 0.04), v.z) * (0.45 + 0.7 * bump) * (0.2 + 0.8 * scale);
        skin *= 0.7 + 0.6 * smoothstep(-0.4, 0.4, -v.w);          // la metà alta della squama prende luce
        skin += vec3(0.16, 0.2, 0.07) * pow(bump, 4.0) * 0.25 * scale;
        skin *= 1.0 - 0.55 * smoothstep(0.35, 0.95, rr);    // lucido sulle punte
        /* bordo carnoso delle palpebre, acceso dalla luce dell'occhio */
        float lidRim = exp(-dLid * 32.0) * (1.0 - inside);
        skin = mix(skin, vec3(0.06, 0.03, 0.02), exp(-dLid * 60.0) * (1.0 - inside));
        float lightAround = uOpen * exp(-length(p * vec2(0.8, 1.2)) * 2.4);
        skin += vec3(0.3, 0.8, 0.1) * (lidRim * 0.45 * uOpen + lightAround * 0.12 * (0.4 + 0.6 * bump) * scale);
        /* occhio chiuso: la fessura tra le palpebre brilla */
        float seam = exp(-abs(p.y + 0.02 * p.x) * 90.0) * lidShape * step(abs(p.x), W) * uSeam * (1.0 - uOpen * 0.8);
        skin += vec3(0.6, 1.6, 0.2) * seam;

        vec3 col = mix(skin, ball, inside);
        /* la pelle sfuma nel fumo: bordo irregolare che respira */
        float edge = length(p * vec2(0.95, 1.35)) + (fbm(p * 3.0 + uTime * 0.3) - 0.5) * 0.35;
        float a = 1.0 - smoothstep(0.62, 0.98, edge);
        a = max(a, inside);
        gl_FragColor = vec4(col * uGlow, a * uAlpha);
      }`,
    transparent: true, depthWrite: false,
  });
  const geo = new THREE.PlaneGeometry(2, 1.4);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 46;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Goccia di veleno ═══════ */
export function venomDrop() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float uTime; varying vec3 vN; varying vec3 vV;
      ${NOISE}
      void main() {
        vec3 n = normalize(normal);
        vec3 p = position * (1.0 + (vnoise(n.xy * 3.0 + uTime * 4.0) - 0.5) * 0.25);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uAlpha; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - max(0.0, dot(vN, vV)), 2.0);
        vec3 col = mix(vec3(0.15, 0.6, 0.05), vec3(0.8, 2.0, 0.3), f);
        float spec = pow(max(0.0, dot(reflect(-vV, vN), normalize(vec3(-0.4, 0.8, 0.5)))), 40.0);
        gl_FragColor = vec4(col + spec * 1.5, (0.75 + 0.25 * f) * uAlpha);
      }`,
    transparent: true,
  });
  const geo = new THREE.SphereGeometry(1, 24, 16);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 47;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Anello d'urto sul tavolo ═══════ */
export function shockwave({ color = '#c08aff', dark = false, radius = 2.2, dur = 0.9, width = 0.12 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uR: { value: 0 }, uW: { value: width }, uA: { value: 1 }, uC: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uR, uW, uA; uniform vec3 uC; varying vec2 vUv;
      void main() {
        vec2 d = vUv - 0.5; float r = length(d) * 2.0;
        vec2 rd = d / max(length(d), 1e-4);           // direzione: nessuna giuntura a 180° (metà tavolo)
        float jag = (vnoise(rd * 6.0 + vec2(uR * 4.0, 9.0)) - 0.5) * uW * 0.8;
        float x = (r - uR - jag) / uW;
        float band = exp(-x * x * 3.0) * (x < 0.0 ? 1.0 : 0.6);
        float trail = smoothstep(-6.0, 0.0, x) * (1.0 - step(0.0, x)) * 0.18;
        float a = (band + trail) * uA * (1.0 - smoothstep(0.85, 1.0, uR));
        gl_FragColor = vec4(uC * (0.55 + 0.6 * band), a * 0.8);
      }`,
    transparent: true, depthWrite: false, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = dark ? 33 : 34;
  return {
    obj: m,
    update(t) {
      const k = t / dur;
      mat.uniforms.uR.value = ease.out(Math.min(1, k));
      mat.uniforms.uA.value = 1 - smooth((k - 0.6) / 0.4);
      return k < 1;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/* ═══════ Crepe incandescenti nel tavolo ═══════ */
export function groundCracks({ size = 3.4 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uReveal: { value: 0 }, uHeat: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uReveal, uHeat, uAlpha, uTime; varying vec2 vUv;
      float crackLine(vec2 p, float n) {
        /* crepe radiali: settori angolari deformati dal rumore, più rami secondari */
        float ang = atan(p.y, p.x) / 6.2832 + 0.5;
        float r = length(p);
        float w = fbm(p / max(r, 1e-4) * 1.3 + vec2(r * 3.0, 5.0)) * 0.6 + fbm(p * 7.0) * 0.15;
        float s = fract(ang * n + w);
        return 1.0 - smoothstep(0.0, 0.018 + 0.02 * (1.0 - r), abs(s - 0.5) * (0.6 + r));
      }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float main = crackLine(p, 7.0);
        float sec = crackLine(p * 1.7 + 3.1, 13.0) * smoothstep(0.15, 0.6, r) * 0.8;
        float cr = max(main, sec);
        float front = smoothstep(0.0, 0.1, uReveal - r - fbm(p * 4.0) * 0.18);
        cr *= front * (1.0 - smoothstep(0.75, 1.0, r));
        /* calore: bianco-giallo al centro dell'impatto → arancio → rosso scuro che si spegne */
        float heat = uHeat * (1.0 - r * 0.7) * (0.85 + 0.15 * sin(uTime * 9.0 + r * 20.0));
        vec3 col = mix(vec3(0.5, 0.05, 0.0), vec3(1.6, 0.55, 0.08), smoothstep(0.1, 0.6, heat));
        col = mix(col, vec3(2.4, 1.9, 1.1), smoothstep(0.7, 1.0, heat));
        /* bruciatura scura intorno al centro */
        float scorch = (1.0 - smoothstep(0.0, 0.42, r)) * front * 0.55;
        vec3 outc = col * cr * (0.3 + heat);
        float a = clamp(cr * (0.35 + heat) + scorch * (1.0 - cr), 0.0, 1.0) * uAlpha;
        gl_FragColor = vec4(mix(vec3(0.02, 0.012, 0.008), outc, cr), a);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 31;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Sigillo sospeso (icona incisa che brucia di luce) ═══════ */
const sigilCache = new Map();
function sigilTexture(icon, tone) {
  const k = `${icon}|${tone}`;
  if (sigilCache.has(k)) return sigilCache.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  drawGameIcon(x, icon, 128, 128, 210, tone);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  sigilCache.set(k, t);
  return t;
}
export function sigil({ icon = 'skull', tone = '#b07cff', glow = '#b070ff', size = 0.9 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: sigilTexture(icon, tone) }, uDis: { value: 1 }, uGlow: { value: new THREE.Color(glow) }, uTime: { value: 0 }, uPow: { value: 1.6 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform sampler2D uMap; uniform float uDis, uTime, uPow; uniform vec3 uGlow; varying vec2 vUv;
      void main() {
        /* il disegno ondeggia come fumo */
        vec2 uv = vUv + vec2(fbm(vUv * 5.0 + uTime * 0.7) - 0.5, fbm(vUv * 5.0 - uTime * 0.5) - 0.5) * 0.025;
        vec4 tex = texture2D(uMap, uv);
        float n = fbm(vUv * 6.0 + uTime * 0.3);
        if (n < uDis) discard;
        float edge = 1.0 - smoothstep(uDis, uDis + 0.08, n);
        /* alone intorno al disegno */
        float halo = 0.0;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.785; halo += texture2D(uMap, uv + vec2(cos(a), sin(a)) * 0.03).a; }
        halo /= 8.0;
        vec3 col = tex.rgb * uPow + uGlow * (edge * 2.5 + halo * 0.9);
        float alpha = max(tex.a, halo * 0.55 + edge * tex.a);
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(size, size);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 47;
  return { obj: m, u: mat.uniforms, update(t) { mat.uniforms.uTime.value = t; return true; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Carta che esplode in schegge ═══════ */
export function shards({ texture, scale = 1, n = 90, power = 2.2, dir = new THREE.Vector3(0, 0.6, -1) } = {}) {
  const w = PC_W * scale; const h = PC_H * scale;
  /* triangoli da una griglia deformata: frammenti irregolari, nessun buco */
  const cols = Math.round(Math.sqrt(n * (w / h) / 2)); const rows = Math.round(n / 2 / cols);
  const pts = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const edge = i === 0 || j === 0 || i === cols || j === rows;
    pts.push([(i / cols + (edge ? 0 : (Math.random() - 0.5) * 0.6 / cols)), (j / rows + (edge ? 0 : (Math.random() - 0.5) * 0.6 / rows))]);
  }
  const pos = []; const uvs = []; const cen = []; const vel = []; const spin = [];
  const dn = dir.clone().normalize();
  const tri = (a, b, c) => {
    const P = [a, b, c].map((k) => pts[k]);
    const cx = (P[0][0] + P[1][0] + P[2][0]) / 3; const cy = (P[0][1] + P[1][1] + P[2][1]) / 3;
    const v = new THREE.Vector3((cx - 0.5) * 2, 0.4 + Math.random() * 0.8, (0.5 - cy) * 2).multiplyScalar(power * (0.6 + Math.random() * 0.8)).addScaledVector(dn, power * 0.5);
    const ax = new THREE.Vector3().randomDirection();
    const sp = 4 + Math.random() * 10;
    for (const p of P) {
      pos.push((p[0] - cx) * w, 0, -(p[1] - cy) * h);
      uvs.push(p[0], p[1]);
      cen.push((cx - 0.5) * w, 0, -(cy - 0.5) * h);
      vel.push(v.x, v.y, v.z);
      spin.push(ax.x, ax.y, ax.z, sp);
    }
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i; const b = a + 1; const c = a + cols + 1; const d = c + 1;
    if (Math.random() < 0.5) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aCen', new THREE.Float32BufferAttribute(cen, 3));
  geo.setAttribute('aVel', new THREE.Float32BufferAttribute(vel, 3));
  geo.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uMap: { value: texture } },
    vertexShader: /* glsl */`
      uniform float uT; attribute vec3 aCen; attribute vec3 aVel; attribute vec4 aSpin; varying vec2 vUv; varying float vT;
      vec3 rot(vec3 v, vec3 a, float ang) { a = normalize(a); return v * cos(ang) + cross(a, v) * sin(ang) + a * dot(a, v) * (1.0 - cos(ang)); }
      void main() {
        vUv = uv; vT = uT;
        float t = uT;
        vec3 local = rot(position, aSpin.xyz, aSpin.w * t);
        vec3 p = aCen + local + aVel * (1.0 - exp(-1.6 * t)) / 1.6;
        p.y -= 2.2 * t * t;
        p.y = max(p.y, 0.005);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec2 vUv; varying float vT;
      void main() {
        vec4 c = texture2D(uMap, vUv);
        if (c.a < 0.4) discard;
        /* le schegge si accendono di brace mentre volano, poi si spengono */
        float burn = smoothstep(0.0, 0.5, vT);
        vec3 col = mix(c.rgb, c.rgb * vec3(1.8, 0.8, 0.3) + vec3(0.6, 0.2, 0.02), burn * 0.7);
        float a = 1.0 - smoothstep(0.7, 1.25, vT);
        gl_FragColor = vec4(col, a);
      }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 46;
  return { obj: m, update(t) { mat.uniforms.uT.value = t; return t < 1.3; }, dispose() { geo.dispose(); mat.dispose(); } };
}

/* ═══════ Carta mossa dalla sequenza (ingresso dei Cavalieri) ═══════ */
export function cardProxy({ front, back, scale = 1.5, emissive = '#000000' }) {
  const edge = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.9 });
  const side = new THREE.MeshStandardMaterial({ color: '#8a6a4c' });
  const fm = new THREE.MeshStandardMaterial({ map: front, alphaTest: 0.5, roughness: 0.75, emissive: new THREE.Color(emissive), emissiveIntensity: 0 });
  const bm = new THREE.MeshStandardMaterial({ map: back, alphaTest: 0.5, roughness: 0.8 });
  const m = new THREE.Mesh(cardGeometry(), [edge, side, fm, bm]);
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  g.scale.setScalar(scale);
  return { obj: g, front: fm, update() { return true; }, dispose() { edge.dispose(); side.dispose(); fm.dispose(); bm.dispose(); } };
}
