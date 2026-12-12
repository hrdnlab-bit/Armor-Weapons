/**
 * pack/BoosterScene.jsx — La bustina singola in 3D.
 *
 * Forma: "Trading Card Pack" di Mhew2 Creations (CC BY 4.0, vedi docs/ASSET-FATE.md), solo la geometria;
 * la grafica è quella di Armors & Weapons (public/fate/models/busta/fronte.webp e retro.webp).
 *
 * Fasi (prop `phase`): wait → enter (arriva girando) → idle (segue il puntatore) → cut (la lama taglia il
 * lembo, che si arriccia e vola via) → extract (la bustina si apre, la carta coperta sale, la bustina cade)
 * → flip (la carta trema, gira su se stessa e mostra la faccia) → done.
 */
import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createParticles, CELL, rnd } from './particles';
import { cardBack, cardFace, loadOneCard, CARD_ASPECT } from '../../fate/scene/cardFaces';
import { cardFromCatalog } from '../../engine/data/cards';
import { t } from '../../i18n';

const PW = 1.36; const PH = PW * (1357 / 756); const PT = 0.085;       // larghezza, altezza, metà spessore
const CW = 1.13; const CH = CW * CARD_ASPECT;
const CUT = 0.86;                       // quota del taglio (-1…1), dentro la fascia dorata
const CUT_Y = (CUT * PH) / 2;
const TONE = { epica: { a: '#a855f7', b: '#e2c4ff' }, leggendaria: { a: '#ffb52e', b: '#fff0c2' } };
const ORDER = ['wait', 'enter', 'idle', 'cut', 'extract', 'flip', 'done'];
const now = () => performance.now() / 1000;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const out3 = (x) => 1 - (1 - x) ** 3;
const io = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const damp = THREE.MathUtils.damp;

/* ═══════ Geometria: vertici a 16 bit (busta.bin) → due gruppi, davanti e dietro ═══════ */
async function fetchPack() {
  const r = await fetch('/fate/models/busta/busta.bin');
  if (!r.ok) throw new Error(`bustina ${r.status}`);
  const ab = await r.arrayBuffer();
  const [nv, ni] = new Uint32Array(ab, 0, 2);
  const q = new Int16Array(ab, 8, nv * 3);
  let o = 8 + nv * 6;
  o += o % 4;
  const idx = new Uint16Array(ab, o, ni);
  const pos = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) {
    const x = q[i * 3] / 32767; const y = q[i * 3 + 1] / 32767;
    pos.set([(x * PW) / 2, (y * PH) / 2, (q[i * 3 + 2] / 32767) * PT], i * 3);
    uv.set([(x + 1) / 2, (y + 1) / 2], i * 2);
  }
  const f = []; const b = [];
  for (let i = 0; i < ni; i += 3) {
    const z = pos[idx[i] * 3 + 2] + pos[idx[i + 1] * 3 + 2] + pos[idx[i + 2] * 3 + 2];
    (z >= 0 ? f : b).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([...f, ...b]);
  g.addGroup(0, f.length, 0);
  g.addGroup(f.length, b.length, 1);
  g.computeVertexNormals();
  return g;
}
let packGeo = null;
const loadPackGeometry = () => {
  packGeo ??= fetchPack();
  packGeo.catch(() => { packGeo = null; });
  return packGeo;
};
const loadTex = async (url) => {
  const x = await new THREE.TextureLoader().loadAsync(url);
  x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 12;
  return x;
};

/** rilievo della plastica: saldature zigrinate e pieghe che partono dalle saldature */
function foilBump() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 1024); g.lineCap = 'round';
  const crease = (x, y, a, len, w, k) => {
    for (const [dx, col] of [[-w * 0.5, `rgba(255,255,255,${k})`], [w * 0.5, `rgba(0,0,0,${k})`]]) {
      g.strokeStyle = col; g.filter = `blur(${w * 0.6}px)`; g.lineWidth = w;
      g.beginPath(); g.moveTo(x + dx, y);
      g.quadraticCurveTo(x + dx + Math.cos(a) * len * 0.5 + rnd(-8, 8), y + Math.sin(a) * len * 0.5, x + dx + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
  };
  for (let i = 0; i < 34; i++) { const top = i % 2; crease(rnd(10, 500), top ? 66 : 966, (top ? 1 : -1) * (Math.PI / 2 + rnd(-0.5, 0.5)), rnd(40, 190), rnd(3, 10), rnd(0.1, 0.3)); }
  for (let i = 0; i < 16; i++) { const l = i % 2; crease(l ? 8 : 504, rnd(120, 900), (l ? 0 : Math.PI) + rnd(-0.5, 0.5), rnd(30, 100), rnd(4, 10), rnd(0.08, 0.2)); }
  g.filter = 'none';
  for (const [y0, y1] of [[18, 52], [972, 1006]]) {
    for (let x = 0; x < 512; x += 7) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(x, y0, 3, y1 - y0); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + 3.5, y0, 3, y1 - y0); }
  }
  return new THREE.CanvasTexture(c);
}

/** sul retro, nel riquadro di pergamena: contenuto e probabilità */
function backWithText(tex, odds) {
  const im = tex.image;
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const W = c.width; const H = c.height;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2c1a10';
  const line = (s, y, size, w = 700) => {
    let z = W * size;
    do { g.font = `${w} ${z}px Cinzel, Georgia, serif`; z *= 0.96; } while (g.measureText(s).width > W * 0.56);
    g.fillText(s, W / 2, H * y);
  };
  line(t('booster.backTitle'), 0.463, 0.05);
  line(odds.map((o) => `${o.label} ${Math.round(o.pct)}%`).join('  ·  '), 0.503, 0.034, 600);
  line(t('booster.backNote'), 0.54, 0.026, 500);
  const x = new THREE.CanvasTexture(c);
  x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 12;
  /* il retro si guarda da dietro: la grafica va specchiata */
  x.wrapS = THREE.RepeatWrapping; x.repeat.x = -1; x.offset.x = 1;
  tex.dispose();
  return x;
}

/** plastica lucida con fasce metalliche; `strip` = il lembo che si taglia, altrimenti il resto della bustina */
function foilMaterial(map, bump, U, strip) {
  const m = new THREE.MeshPhysicalMaterial({
    map, bumpMap: bump, bumpScale: 2.2, roughness: 0.3, metalness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.16,
    side: THREE.DoubleSide, envMapIntensity: 1.1,
  });
  const head = '#include <common>\nuniform float uTear, uCurl, uOpen, uTorn; varying vec2 vQ;';
  const move = strip
    ? `float k = clamp((uTear - vQ.x) * 0.9, 0.0, 1.0) * uCurl; float a = k * k * 2.1;
       float hy = transformed.y - ${CUT_Y.toFixed(4)};
       transformed.y += k * k * 0.2 + hy * (cos(a) - 1.0); transformed.z += sin(a) * hy + k * k * 0.22; transformed.x += k * k * 0.1;`
    : `float k = smoothstep(${(CUT - 0.62).toFixed(2)}, ${CUT.toFixed(2)}, vQ.y) * uOpen * (1.0 - vQ.x * vQ.x);
       transformed.z += (position.z >= 0.0 ? 1.0 : -0.75) * k * 0.17; transformed.y -= k * 0.02;`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', head)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvQ = uv * 2.0 - 1.0;\n${move}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', head)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cutY = ${CUT.toFixed(3)} + 0.006 * sin(vQ.x * 31.0) + 0.004 * sin(vQ.x * 83.0 + 1.0);
        float dCut = vQ.y - cutY;
        if (${strip ? 'dCut < 0.0' : 'dCut > 0.0'}) discard;
        if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.34, 0.31, 0.36);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.9, 0.8), uTorn * step(vQ.x, uTear) * smoothstep(0.012, 0.004, abs(dCut)));
        float band = max(smoothstep(0.70, 0.73, vQ.y), smoothstep(-0.895, -0.91, vQ.y));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.24, band);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, band);');
  };
  m.customProgramCacheKey = () => `busta${strip ? 1 : 0}`;
  return m;
}

/** carta con angoli tondi: faccia davanti, dorso dietro, taglio chiaro */
function makeCard(front, back) {
  const w = CW / 2; const h = CH / 2; const r = 0.06; const q = Math.PI / 2;
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -q, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, q);
  s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, q, q * 2); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, q * 2, q * 3);
  const f = new THREE.ShapeGeometry(s, 8);
  const p = f.attributes.position; const uv = f.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CW + 0.5, p.getY(i) / CH + 0.5);
  const b = f.clone(); b.rotateY(Math.PI);
  f.translate(0, 0, 0.0075); b.translate(0, 0, -0.0075);
  const e = new THREE.ExtrudeGeometry(s, { depth: 0.0148, bevelEnabled: false, curveSegments: 8 });
  e.translate(0, 0, -0.0074);
  const face = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.62, clearcoat: 0.22, clearcoatRoughness: 0.3, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22, envMapIntensity: 0.32 });
  const mats = [face(front), face(back), new THREE.MeshStandardMaterial({ color: '#b9a67a', roughness: 0.6 })];
  const g = new THREE.Group();
  g.add(new THREE.Mesh(f, mats[0]), new THREE.Mesh(b, mats[1]), new THREE.Mesh(e, mats[2]));
  return { g, dispose() { [f, b, e, ...mats].forEach((x) => x.dispose()); } };
}

const FLAT_VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** alone con raggi lenti dietro a bustina e carta */
function makeHalo() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,      // l'alfa segue la luce: lo sfondo della pagina resta visibile
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color('#7a3cff') }, uB: { value: new THREE.Color('#ffffff') }, uRays: { value: 0.2 } },
    vertexShader: FLAT_VERT,
    fragmentShader: `varying vec2 v; uniform float uT, uA, uRays; uniform vec3 uC, uB;
      float h(float n){ return fract(sin(n)*43758.5453); }
      float n1(float x, float p){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(h(mod(i,p)), h(mod(i+1.0,p)), f); }
      void main(){
        vec2 q = v * 2.0 - 1.0; float r = length(q); float a = atan(q.y, q.x) / 6.28318 + 0.5;
        float s = n1(a*22.0 + uT*0.35, 22.0) * n1(a*13.0 - uT*0.22 + 13.0, 13.0); s = pow(s, 1.4) * 2.4;
        float f = pow(max(0.0, 1.0 - r), 2.2);
        vec3 c = (uC * f * (0.4 + s * uRays * 1.5) + uB * exp(-r * 5.5) * 0.35 * f) * uA;
        c = c / (1.0 + 0.45 * max(c.r, max(c.g, c.b)));
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * 0.6);
      }`,
  });
  const g = new THREE.PlaneGeometry(6.4, 6.4);
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -1; mesh.position.z = -1.2;
  return { mesh, m, dispose() { g.dispose(); m.dispose(); } };
}
/** la lama di luce che percorre il taglio */
function makeBlade() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: FLAT_VERT,
    fragmentShader: `varying vec2 v; uniform float uA;
      void main(){ float y = abs(v.y - 0.5) * 2.0; float tp = pow(v.x, 1.6) * smoothstep(1.0, 0.93, v.x);
        float core = smoothstep(0.16 * tp + 0.01, 0.0, y); float glow = exp(-y * 5.0) * tp * smoothstep(1.0, 0.6, y);
        vec3 c = (vec3(1.0, 0.97, 0.88) * core + vec3(1.0, 0.62, 0.2) * glow * 0.8) * uA; gl_FragColor = vec4(c, min(1.0, c.r)); }`,
  });
  const g = new THREE.PlaneGeometry(1.7, 0.34); g.translate(-0.85, 0, 0);
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 8; mesh.position.set(0, CUT_Y, 0.16);
  return { mesh, m, dispose() { g.dispose(); m.dispose(); } };
}

function Scene({ phase, card, odds, onReady, onEvent }) {
  const { gl, scene, camera } = useThree();
  const S = useRef(null); const root = useRef(null); const pointer = useRef({ x: 0, y: 0 });
  const tone = TONE[card.rarity?.id] ?? TONE.epica;

  useEffect(() => {
    const group = root.current;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.03);
    scene.environment = env.texture; scene.environmentIntensity = 0.62; scene.environmentRotation.set(0.62, 0.5, 0);      // le luci riflesse restano sui bordi, non sulla grafica
    let on = true; let mine = null;
    (async () => {
      try {
        const [geo, front, backRaw] = await Promise.all([
          loadPackGeometry(), loadTex('/fate/models/busta/fronte.webp'), loadTex('/fate/models/busta/retro.webp'),
          loadOneCard(card.catalogId), document.fonts?.load('700 40px Cinzel').catch(() => null),
        ]);
        if (!on) { front.dispose(); backRaw.dispose(); return; }
        const back = backWithText(backRaw, odds); const bump = foilBump();
        const U = { uTear: { value: -1.1 }, uCurl: { value: 0 }, uOpen: { value: 0 }, uTorn: { value: 0 } };
        const mats = [false, true].map((s) => [foilMaterial(front, bump, U, s), foilMaterial(back, bump, U, s)]);
        const pack = new THREE.Group();
        const body = new THREE.Mesh(geo, mats[0]); const strip = new THREE.Mesh(geo, mats[1]);
        body.frustumCulled = false; strip.frustumCulled = false;
        const cd = makeCard(cardFace(cardFromCatalog(card.catalogId)), cardBack());
        cd.g.position.y = -0.12; cd.g.rotation.y = Math.PI;
        const halo = makeHalo(); const blade = makeBlade();
        pack.add(body, strip, blade.mesh); pack.position.y = -6; cd.g.position.y = -6;
        const add = createParticles(420, true); const solid = createParticles(120, false);
        add.points.renderOrder = 9;
        group.add(halo.mesh, pack, cd.g); scene.add(add.points, solid.points);
        mine = {
          pack, strip, card: cd.g, halo, blade, U, add, solid, t0: now(), phase: null, done: {}, shake: 0,
          dispose() {
            group.remove(halo.mesh, pack, cd.g); scene.remove(add.points, solid.points);
            mats.flat().forEach((m) => m.dispose());
            [front, back, bump, cd, halo, blade, add, solid].forEach((x) => x.dispose());
          },
        };
        S.current = mine;
        await gl.compileAsync(scene, camera).catch(() => {});
        setTimeout(() => { if (on) onReady?.(); }, 60);
      } catch (e) {
        console.error('Bustina:', e);
        if (on) onReady?.(e);
      }
    })();
    const mv = (e) => { pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 }; };
    window.addEventListener('pointermove', mv);
    return () => { on = false; window.removeEventListener('pointermove', mv); mine?.dispose(); S.current = null; scene.environment = null; scene.environmentRotation.set(0, 0, 0); env.dispose(); pmrem.dispose(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state, raw) => {
    const s = S.current;
    if (!s) return;
    const dt = Math.min(raw, 0.05); const T = now();
    if (s.phase !== phase) { s.phase = phase; s.t0 = T; s.done = {}; }
    const q = T - s.t0;
    const once = (k, when, fn) => { if (!s.done[k] && q >= when) { s.done[k] = true; fn(); } };
    const asp = state.size.width / state.size.height; const vh = 2 * 6.2 * Math.tan(THREE.MathUtils.degToRad(17));
    root.current.scale.setScalar(Math.min((vh * 0.6) / PH, (vh * asp * 0.7) / PW)); root.current.position.y = vh * 0.035;
    const { pack, card: c, U, add, solid, halo, blade } = s;
    const px = pointer.current.x; const py = pointer.current.y; const step = ORDER.indexOf(phase);
    let haloA = 0.5; let rays = 0.15;
    const tilt = (o, k, sp = 5) => { o.rotation.y = damp(o.rotation.y, px * k, sp, dt); o.rotation.x = damp(o.rotation.x, py * k * 0.5, sp, dt); };

    if (step === 0) { pack.position.y = -6; haloA = 0; }
    if (phase === 'enter') {
      const k = clamp01(q / 1.2); const e = out3(k); const a = Math.sin(k * Math.PI);
      pack.position.set(0, -4.2 * (1 - e) + a * 0.22, 0.6 * a);
      pack.rotation.set((1 - e) * 0.5, (1 - e) * Math.PI * -2, (1 - e) * 0.35);
      haloA = 0.5 * e;
      once('in', 0.02, () => onEvent?.('enter')); once('land', 0.95, () => onEvent?.('land'));
    }
    if (phase === 'idle') { pack.position.y = Math.sin(T * 1.5) * 0.035; pack.position.z = damp(pack.position.z, 0, 5, dt); tilt(pack, 0.55); pack.rotation.z = Math.sin(T * 1.1) * 0.015; }

    /* ── taglio: la lama, il lembo che si arriccia, il lembo che vola via ── */
    if (phase === 'cut') {
      pack.position.y = damp(pack.position.y, 0, 8, dt);
      pack.rotation.y = damp(pack.rotation.y, -0.12, 7, dt); pack.rotation.x = damp(pack.rotation.x, 0.16, 7, dt); pack.rotation.z = damp(pack.rotation.z, 0, 7, dt);
      const k = clamp01((q - 0.25) / 0.5); const x = -1.15 + 2.5 * io(k);
      U.uTear.value = x; U.uTorn.value = 1;
      once('slice', 0.22, () => onEvent?.('slice'));
      blade.mesh.position.x = (x * PW) / 2 + 0.12;
      blade.m.uniforms.uA.value = q > 0.2 && k < 1 ? 1.6 : damp(blade.m.uniforms.uA.value, 0, 12, dt);
      if (k > 0 && k < 1) {
        const w = blade.mesh.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < 5; i++) add.spawn({ x: w.x, y: w.y, z: w.z + 0.05, vx: rnd(-2.2, 0.8), vy: rnd(-0.7, 1.6), vz: rnd(0, 1.3), grav: 4, drag: 1, life: rnd(0.3, 0.9), s0: rnd(0.03, 0.08), s1: 0.01, color: '#fff3cf', color1: '#ff9a30', cell: i ? CELL.glow : CELL.spark });
        if (Math.random() < 0.5) solid.spawn({ x: w.x, y: w.y, z: w.z + 0.06, vx: rnd(-1.4, 0.4), vy: rnd(0, 1.2), vz: rnd(0.2, 1), grav: 4, life: rnd(0.6, 1.1), s0: 0.05, s1: 0.04, color: '#d8b465', cell: CELL.dirt });
      }
      U.uCurl.value = out3(clamp01((q - 0.34) / 0.62)) * 0.95;
      const fl = clamp01((q - 0.86) / 0.62);
      s.strip.position.set(fl * fl * 1.5, 0.35 * Math.sin(fl * 2.2) - fl * fl * 2.4, fl * 1.1); s.strip.rotation.set(fl * 0.9, fl * 0.8, -fl * 1.1);
      once('peel', 0.8, () => onEvent?.('peel'));
      if (fl >= 1) s.strip.visible = false;
      U.uOpen.value = 0.35 * out3(clamp01((q - 0.9) / 0.5)); haloA = 0.5 + 0.2 * k;
    }
    if (step >= 1 && step <= 3) { c.visible = U.uOpen.value > 0; c.position.copy(pack.position); c.position.y -= 0.12; c.rotation.set(pack.rotation.x, pack.rotation.y + Math.PI, pack.rotation.z); }

    /* ── estrazione: la bocca si allarga, la carta sale, la bustina cade ── */
    if (phase === 'extract') {
      s.strip.visible = false; blade.m.uniforms.uA.value = 0; c.visible = true;
      U.uOpen.value = 0.35 + 0.65 * out3(clamp01(q / 0.4));
      once('open', 0.05, () => onEvent?.('open')); once('rise', 0.32, () => onEvent?.('rise')); once('drop', 1.2, () => onEvent?.('drop'));
      const k = clamp01((q - 0.3) / 1.0); const up = io(k); const dn = clamp01((q - 1.15) / 0.75); const de = io(dn);
      /* la carta sale lungo l'asse della bustina, mentre la bustina scende */
      const travel = PH * 0.5 + CH * 0.5 + 0.14;
      pack.position.y = -up * 1.3 - dn * dn * 4.6; pack.rotation.z = dn * 0.5; pack.rotation.x = 0.16 + dn * 0.5;
      const local = new THREE.Vector3(0, -0.12 + up * travel, 0).applyEuler(new THREE.Euler(0.16, pack.rotation.y, 0)); local.y -= up * 1.3;
      c.position.set(local.x * (1 - de), local.y * (1 - de), local.z * (1 - de) + 0.5 * de);
      c.rotation.set(0.16 * (1 - de), Math.PI + pack.rotation.y * (1 - de), Math.sin(k * 24) * 0.006 * (1 - k));
      haloA = 0.7 + clamp01(q / 0.7) * 0.5; rays = 0.2 + 0.5 * clamp01(q / 0.7);
      halo.m.uniforms.uC.value.lerp(new THREE.Color(tone.a), 1 - Math.exp(-3 * dt));
      if (q < 1.4 && Math.random() < 0.8) {
        const w = new THREE.Vector3(rnd(-0.5, 0.5), CUT_Y, 0.02).applyMatrix4(pack.matrixWorld);
        add.spawn({ x: w.x, y: w.y, z: w.z, vx: rnd(-0.5, 0.5), vy: rnd(0.7, 2.2), vz: rnd(-0.1, 0.5), swirl: 1, drag: 0.6, life: rnd(0.7, 1.6), s0: rnd(0.03, 0.09), s1: 0.02, color: tone.b, color1: tone.a, flicker: rnd(4, 20), cell: Math.random() < 0.2 ? CELL.spark : CELL.glow });
      }
    }

    /* ── la carta trema, gira e mostra la faccia ── */
    if (phase === 'flip') {
      pack.visible = false; c.visible = true;
      const k = clamp01(q / 0.85); const sh = k < 1 ? k * k : 0; const f = clamp01((q - 0.85) / 1.05); const e = 1 - (1 - f) ** 3.2;
      c.position.set(Math.sin(T * 71) * 0.018 * sh, Math.sin(T * 63) * 0.014 * sh, 0.5 + 0.1 * k + 0.5 * Math.sin(Math.min(1, f * 1.25) * Math.PI));
      c.rotation.set(0, Math.PI * (1 + 5 * e), Math.sin(T * 57) * 0.02 * sh + Math.sin(f * Math.PI) * 0.1);
      c.scale.setScalar(1 + 0.1 * k);
      once('tense', 0, () => onEvent?.('tense')); once('spin', 0.85, () => onEvent?.('spin'));
      once('reveal', 1.42, () => {
        onEvent?.('reveal'); s.shake = 1;
        const big = card.rarity?.id === 'leggendaria';
        add.spawn({ z: 0.2, life: 0.6, s0: 1.2, s1: 6, a: 0.6, color: tone.b, color1: tone.a, fadeIn: 0.02 });
        add.spawn({ z: 0.3, life: 0.8, s0: 0.6, s1: 5.4, a: 0.8, color: tone.b, color1: tone.a, cell: CELL.ring, fadeIn: 0.02 });
        for (let i = 0; i < (big ? 190 : 120); i++) {
          const a = rnd(0, 6.28); const v = rnd(1.4, big ? 6.5 : 4.8);
          add.spawn({ x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.7, z: rnd(0, 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(-0.5, 1.4), drag: 1.8, grav: 1.2, life: rnd(0.8, 2.2), s0: rnd(0.04, 0.11), s1: 0.015, color: tone.b, color1: tone.a, flicker: rnd(0, 20), cell: i % 4 ? CELL.glow : CELL.spark });
        }
      });
      haloA = 1.1 + 0.4 * k + (q > 1.42 ? 1.1 * Math.exp(-(q - 1.42) * 2.4) : 0); rays = 0.7 + 0.5 * k;
    }
    if (phase === 'done') {
      pack.visible = false; c.visible = true;
      if (!s.done.fix) { s.done.fix = true; c.rotation.y = THREE.MathUtils.euclideanModulo(c.rotation.y + Math.PI, Math.PI * 2) - Math.PI; c.scale.setScalar(1.1); }
      tilt(c, 0.42, 4); c.rotation.z = damp(c.rotation.z, 0, 5, dt);
      c.position.set(damp(c.position.x, 0, 5, dt), Math.sin(T * 1.4) * 0.025, damp(c.position.z, 0.6, 4, dt));
      haloA = 1.05 + 0.1 * Math.sin(T * 2); rays = 1.1;
      if (Math.random() < dt * 16) add.spawn({ x: rnd(-1.5, 1.5), y: rnd(-1.6, 1), z: rnd(-0.6, 0.6), vy: rnd(0.15, 0.6), swirl: 0.4, life: rnd(1.5, 3), s0: rnd(0.02, 0.06), s1: 0.02, a: 0.8, color: tone.b, color1: tone.a, flicker: rnd(3, 12) });
    } else if (step > 0 && step < 4 && Math.random() < dt * 7) {
      add.spawn({ x: rnd(-2.4, 2.4), y: rnd(-1.6, 1.4), z: rnd(-1, 0.6), vy: rnd(0.05, 0.25), life: rnd(2, 4), s0: 0.025, s1: 0.03, a: 0.5, color: '#ffcf8a', fadeIn: 0.8 });
    }

    const hu = halo.m.uniforms; hu.uT.value = T; hu.uA.value = damp(hu.uA.value, haloA, 8, dt); hu.uRays.value = damp(hu.uRays.value, rays, 5, dt);
    if (step >= 4) hu.uB.value.set(tone.b);
    s.shake = Math.max(0, s.shake - dt * 2.6); const k2 = s.shake ** 2 * 0.07;
    camera.position.set(Math.sin(T * 67) * k2, Math.sin(T * 59 + 1) * k2, 6.2);
    add.update(dt, state.size.height, state.viewport.dpr); solid.update(dt, state.size.height, state.viewport.dpr);
  });
  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[2.4, 3, 5]} intensity={1.9} color="#fff0d8" />
      <directionalLight position={[-4, 1, 2]} intensity={1.1} color="#a78bff" />
      <group ref={root} />
    </>
  );
}

export default function BoosterScene({ onClick, ...props }) {
  return (
    <Canvas
      dpr={[1, 2]} camera={{ position: [0, 0, 6.2], fov: 34, near: 0.1, far: 30 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      style={{ position: 'absolute', inset: 0 }} onClick={onClick}
    >
      <Scene {...props} />
    </Canvas>
  );
}
