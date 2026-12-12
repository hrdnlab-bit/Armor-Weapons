/**
 * pack/PackChest3D.jsx — Scena del forziere dei pacchetti (modelli in pack/chestModel.js).
 *
 * Fasi (prop `phase`, il tempo riparte a ogni cambio):
 *   wait   — la scena si prepara (materiali compilati), poi chiama onReady
 *   fall   — il forziere precipita: lastre di pietra che si alzano, crepe ardenti, onda, polvere, sassi
 *   sealed — fermo, respira piano; la luce filtra dalla fessura
 *   break  — il lucchetto sbatte tre volte, l'archetto salta e il corpo vola via
 *   open   — il coperchio si spalanca di colpo e batte sulle cerniere; esce la luce
 *   emerge — a ogni carta che esce il forziere dà un sobbalzo
 *
 * I momenti esatti (impatto, colpi, scatto, coperchio) arrivano da `onEvent`: così suoni e scosse
 * partono nello stesso fotogramma dell'immagine.
 */
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import ChestRig from '../chest/ChestRig';
import { buildChest, D } from './chestModel';
import { createParticles, CELL, rnd } from './particles';

export const FALL_HIT = 0.5;            // secondi dall'inizio della caduta all'impatto
const KNOCKS = [0.12, 0.42, 0.68]; const SNAP = 0.95;
const FLING = 0.2; const SLAM = 0.44; const LID = -1.98;
const CAM = [0, 1.75, 4.45]; const LOOK = [0, 0.62, 0];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const now = () => performance.now() / 1000;
const PAL = {
  standard: { ray: '#ffb347', core: '#fff0c4', ember: '#ffa040', crack: '#ff4a08', light: '#ffb85c' },
  premium: { ray: '#ffc23d', core: '#fff3cf', ember: '#c77dff', crack: '#ff3006', light: '#ffc766' },
};

/* ═══════ Pavimento: pietra che sfuma nel buio, con le crepe dell'impatto ═══════ */
function crackTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.lineCap = 'round'; g.strokeStyle = '#fff';
  const branch = (x, y, a, len, w, depth) => {
    let px = x; let py = y; let an = a; const n = Math.max(3, Math.round(len / 22));
    for (let i = 0; i < n; i++) {
      an += rnd(-0.5, 0.5); const s = len / n; const nx = px + Math.cos(an) * s; const ny = py + Math.sin(an) * s;
      g.lineWidth = w * (1 - i / n) + 0.8; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (depth && Math.random() < 0.3) branch(nx, ny, an + rnd(0.5, 1.1) * (Math.random() < 0.5 ? -1 : 1), len * rnd(0.25, 0.45), w * 0.5, depth - 1);
      px = nx; py = ny; an += (a - an) * 0.4;
    }
  };
  for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2 + rnd(-0.16, 0.16); branch(512 + Math.cos(a) * 120, 512 + Math.sin(a) * 90, a, rnd(190, 370), rnd(7, 13), 2); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
/* lastricato irregolare, ripetibile: celle di Voronoi con fughe scure, macchie e scheggiature */
function stoneTexture() {
  const S = 512; const G = 5; const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S);
  const pt = Array.from({ length: G * G }, () => [rnd(0.16, 0.84), rnd(0.16, 0.84), rnd(0.72, 1.08), rnd(-0.05, 0.05)]);
  const N = 64; const nz = Float32Array.from({ length: N * N }, () => Math.random());
  const noise = (x, y) => { const xi = Math.floor(x); const yi = Math.floor(y); const fx = x - xi; const fy = y - yi; const v = (a, b) => nz[(((b % N) + N) % N) * N + (((a % N) + N) % N)]; const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy); return (v(xi, yi) * (1 - sx) + v(xi + 1, yi) * sx) * (1 - sy) + (v(xi, yi + 1) * (1 - sx) + v(xi + 1, yi + 1) * sx) * sy; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n0 = noise(x / 16, y / 16); const n1 = noise(x / 8 + 9, y / 8); const n2 = noise(x / 2, y / 2 + 5);
    const px = (x / S) * G + (n0 - 0.5) * 0.2; const py = (y / S) * G + (n1 - 0.5) * 0.16; const cx = Math.floor(px); const cy = Math.floor(py); let d1 = 9; let d2 = 9; let q = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = pt[(((cy + j) % G) + G) % G * G + ((((cx + i) % G) + G) % G)]; const dx = cx + i + p[0] - px; const dy = cy + j + p[1] - py; const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; q = p; } else if (d < d2) d2 = d; }
    const seam = clamp01((d2 - d1 - 0.035) / 0.1); const lum = (0.16 + 0.84 * seam ** 0.7) * q[2] * (0.62 + 0.26 * n0 + 0.22 * n1 + 0.22 * n2); const k = (y * S + x) * 4;
    img.data[k] = 132 * lum * (1 + q[3]); img.data[k + 1] = 124 * lum; img.data[k + 2] = 120 * lum * (1 - q[3]); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}
function makeFloor(color) {
  const stone = stoneTexture();
  stone.colorSpace = THREE.SRGBColorSpace; stone.wrapS = stone.wrapT = THREE.RepeatWrapping; stone.repeat.set(3.4, 3.4); stone.anisotropy = 8;
  const crack = crackTexture(); const u = { uCrack: { value: crack }, uGrow: { value: 0 }, uHeat: { value: 0 }, uHot: { value: new THREE.Color(color) }, uGlow: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 5, roughness: 0.8, color: '#c4b5a6', transparent: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRaw;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRaw = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRaw; uniform sampler2D uCrack; uniform float uGrow, uHeat, uGlow; uniform vec3 uHot;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float rr = length(vRaw - 0.5) * 2.0;
        vec2 cq = (vRaw - 0.5) * 2.15 + 0.5;
        float ck = texture2D(uCrack, cq).r * step(abs(cq.x - 0.5), 0.5) * step(abs(cq.y - 0.5), 0.5);
        ck *= smoothstep(uGrow, uGrow - 0.12, rr);
        diffuseColor.rgb *= 1.0 - 0.94 * ck;
        diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(0.34, 0.0, rr) * step(0.01, uGrow);
        diffuseColor.a = smoothstep(1.0, 0.3, rr);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uHot * ck * uHeat * 3.2 * smoothstep(0.62, 0.1, rr) + uHot * uGlow * 0.12 * pow(max(0.0, 1.0 - rr), 3.0);`);
  };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(4.6, 64), mat); mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = true;
  return { mesh, u, stone, dispose() { mesh.geometry.dispose(); mat.dispose(); stone.dispose(); crack.dispose(); } };
}
/* lastre che l'urto solleva tutto intorno, e sassi che schizzano via */
function makeRubble(stone) {
  const group = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: '#4d4743', roughness: 0.92, flatShading: true }); const slabMat = new THREE.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 4, color: '#9a8f86', roughness: 0.9 }); const slabs = []; const rocks = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + rnd(-0.12, 0.12); const s = new THREE.Shape(); const n = 6; const q = rnd(0.13, 0.24);
    for (let k = 0; k < n; k++) { const b = (k / n) * Math.PI * 2 + rnd(-0.25, 0.25); s[k ? 'lineTo' : 'moveTo'](Math.cos(b) * q * 1.35, Math.sin(b) * q); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }); geo.rotateX(-Math.PI / 2); { const uv = geo.attributes.uv; const o = rnd(0, 1); for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.35 + o, uv.getY(k) * 0.35 + o); }
    const m = new THREE.Mesh(geo, slabMat); m.castShadow = m.receiveShadow = true;
    const r = rnd(0.98, 1.22); m.userData = { x: Math.cos(a) * r * 1.08, z: Math.sin(a) * r * 0.86, tilt: rnd(0.28, 0.62), y: rnd(0.0, 0.05), a, d: rnd(0, 0.06) };
    m.position.set(m.userData.x, -0.4, m.userData.z); group.add(m); slabs.push(m);
  }
  const rg = [0, 1, 2].map(() => { const g = new THREE.DodecahedronGeometry(1, 0); const p = g.attributes.position; const jit = new Map(); for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)}${p.getY(i).toFixed(2)}${p.getZ(i).toFixed(2)}`; if (!jit.has(k)) jit.set(k, rnd(0.7, 1.2)); const j = jit.get(k); p.setXYZ(i, p.getX(i) * j, p.getY(i) * j, p.getZ(i) * j); } g.computeVertexNormals(); return g; });
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(rg[i % 3], mat); const s = rnd(0.018, 0.062); m.scale.setScalar(s); m.castShadow = true; m.visible = false; const a = rnd(0, 6.28); const v = rnd(1.1, 3.4);
    m.userData = { p: new THREE.Vector3(Math.cos(a) * 0.85, 0.05, Math.sin(a) * 0.65), v: new THREE.Vector3(Math.cos(a) * v, rnd(2.2, 5.4), Math.sin(a) * v), w: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), s };
    group.add(m); rocks.push(m);
  }
  return { group, slabs, rocks, dispose() { slabs.forEach((s) => s.geometry.dispose()); rg.forEach((g) => g.dispose()); mat.dispose(); slabMat.dispose(); } };
}
/* ventaglio di raggi che esce dalla bocca del forziere: rumore lungo l'angolo, sempre verso la camera */
function makeRays(pal) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uRay: { value: new THREE.Color(pal.ray) }, uCore: { value: new THREE.Color(pal.core) }, uLen: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uT, uA, uLen; uniform vec3 uRay, uCore;
      float h(float n){ return fract(sin(n)*43758.5453); }
      float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(h(i),h(i+1.0),f); }
      void main(){
        vec2 q = vP + vec2(0.0, 0.62); float r = length(q) - 0.42; float a = atan(q.x, q.y);
        float spread = smoothstep(1.02, 0.25, abs(a));
        float s = n1(a*7.0 + uT*0.25 + 10.0)*0.6 + n1(a*17.0 - uT*0.4 + 40.0)*0.4; s = pow(s, 2.2) * 1.9;
        float fall = exp(-max(r,0.0) * 1.25 / uLen) * smoothstep(0.0, 0.2, r) * smoothstep(2.9, 1.6, r);
        float core = exp(-max(r,0.0)*4.2/uLen) * smoothstep(-0.02,0.12,r);
        vec3 c = uRay * s * fall * 0.85 + uCore * core * 0.75;
        c *= spread * uA;
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * 0.6);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.4), mat); mesh.position.set(0, 0.74, 0.02); mesh.geometry.translate(0, 2.1, 0); mesh.renderOrder = 5; mesh.frustumCulled = false;
  return { mesh, mat, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}

function Scene({ phase, kind, frame, count, gap, pace, onReady, onEvent }) {
  const { gl, scene, camera } = useThree();
  const rig = useRef({});
  const S = useMemo(() => {
    const pal = PAL[kind]; const chest = buildChest(kind); const floor = makeFloor(pal.crack); const rubble = makeRubble(floor.stone); const rays = makeRays(pal);
    return { pal, chest, floor, rubble, rays, solid: createParticles(340, false), light: createParticles(520, true), st: { squash: 0, vs: 0, rock: 0, vr: 0, shake: 0, lid: 0, heat: 0, done: {}, lock: { p: new THREE.Vector3(), v: new THREE.Vector3(), on: false }, t0: now(), phase: null, amb: 0 } };
  }, [kind]);
  const root = useRef(null); const inner = useRef(null); const front = useRef(null);

  useEffect(() => {
    const p = new THREE.PMREMGenerator(gl); const env = p.fromScene(new RoomEnvironment(), 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.42;
    let on = true;
    const ready = () => { if (on) onReady?.(); };
    gl.compileAsync(scene, camera).then(() => setTimeout(ready, 60), ready);
    return () => { on = false; scene.environment = null; env.dispose(); p.dispose(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { for (const x of [S.chest, S.floor, S.rubble, S.rays, S.solid, S.light]) x.dispose(); }, [S]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05); const { st, chest, pal, solid, light } = S;
    if (st.phase !== phase) { st.phase = phase; st.t0 = now(); st.done = {}; }
    const t = (now() - st.t0) / pace; const time = now();
    const once = (k, when, fn) => { if (!st.done[k] && t >= when) { st.done[k] = true; fn(); } };
    const hot = { light: pal.light };

    /* ── caduta ── */
    let y = 0; let rx = 0; let rz = 0;
    if (phase === 'wait') y = 9;
    if (phase === 'fall') {
      if (t < FALL_HIT) { const k = t / FALL_HIT; y = 6.2 * (1 - k * k); rz = (1 - k) * 0.32; rx = (1 - k) * -0.25; st.squash = -0.1 * k; } else {
        const b = t - FALL_HIT; if (b > 0.07 && b < 0.36) y = 0.14 * Math.sin(((b - 0.07) / 0.29) * Math.PI);
      }
      once('hit', FALL_HIT, () => {
        st.squash = 0.3; st.vs = 0; st.shake = 1; st.heat = 1; onEvent?.('impact');
        for (const r of S.rubble.rocks) { const u = r.userData; r.position.copy(u.p); u.vel = u.v.clone(); r.visible = true; }
        for (let i = 0; i < 64; i++) { const a = rnd(0, 6.28); const v = rnd(1.4, 4.4); solid.spawn({ x: Math.cos(a) * 0.8, y: rnd(0.04, 0.16), z: Math.sin(a) * 0.6, vx: Math.cos(a) * v, vy: rnd(0.1, 0.9), vz: Math.sin(a) * v, drag: 2.6, life: rnd(1.2, 2.6), s0: rnd(0.3, 0.6), s1: rnd(1.1, 1.9), a: rnd(0.35, 0.7), color: '#b3a79c', color1: '#4f4843', cell: CELL.smoke, vs: rnd(-0.6, 0.6) }); }
        for (let i = 0; i < 18; i++) solid.spawn({ x: rnd(-0.8, 0.8), y: 0.1, z: rnd(-0.3, 0.8), vx: rnd(-0.5, 0.5), vy: rnd(0.8, 2.2), drag: 1.6, life: rnd(1.4, 2.8), s0: 0.5, s1: rnd(1.2, 2.1), a: 0.5, color: '#a3978c', color1: '#3f3935', cell: CELL.smoke });
        for (let i = 0; i < 24; i++) { const a = rnd(0, 6.28); solid.spawn({ x: Math.cos(a) * 0.8, y: 0.1, z: Math.sin(a) * 0.6, vx: Math.cos(a) * rnd(1, 3), vy: rnd(1.5, 4), vz: Math.sin(a) * rnd(1, 3), grav: 9, bounce: 0.25, life: rnd(0.8, 1.5), s0: rnd(0.14, 0.34), s1: 0.1, a: 0.9, color: '#7d6c5a', cell: CELL.dirt }); }
        for (let i = 0; i < 60; i++) { const a = rnd(0, 6.28); const v = rnd(1.5, 5); light.spawn({ x: Math.cos(a) * 0.8, y: 0.06, z: Math.sin(a) * 0.6, vx: Math.cos(a) * v, vy: rnd(0.8, 4.6), vz: Math.sin(a) * v, grav: 7, drag: 0.8, bounce: 0.4, life: rnd(0.5, 1.5), s0: rnd(0.05, 0.12), s1: 0.02, color: pal.core, color1: pal.crack, cell: CELL.glow }); }
        light.spawn({ y: 0.35, z: 0.4, life: 0.3, s0: 1.4, s1: 4.4, a: 0.7, color: pal.core, color1: pal.ray, cell: CELL.burst, fadeIn: 0.01 });
      });
      once('hit2', FALL_HIT + 0.36, () => { st.squash = 0.1; st.shake = Math.max(st.shake, 0.3); onEvent?.('bounce'); for (let i = 0; i < 12; i++) { const a = rnd(0, 6.28); solid.spawn({ x: Math.cos(a) * 0.85, y: 0.06, z: Math.sin(a) * 0.6, vx: Math.cos(a) * 1.3, vy: 0.3, vz: Math.sin(a) * 1.3, drag: 2.4, life: 1.3, s0: 0.3, s1: 1, a: 0.28, color: '#b09c84', color1: '#4d4238', cell: CELL.smoke }); } });
    }

    /* ── lucchetto ── */
    const lk = st.lock;
    if (phase === 'break') {
      KNOCKS.forEach((k, i) => once(`k${i}`, k, () => { st.knock = 1; st.vr += 0.5 + i * 0.35; st.squash = 0.04 + i * 0.03; st.shake = Math.max(st.shake, 0.12 + i * 0.07); onEvent?.('knock', i); for (let j = 0; j < 8 + i * 6; j++) light.spawn({ x: rnd(-0.08, 0.08), y: rnd(0.42, 0.62), z: D / 2 + 0.22, vx: rnd(-1.8, 1.8), vy: rnd(-0.4, 2.2), vz: rnd(0.2, 1.6), grav: 6, life: rnd(0.25, 0.6), s0: rnd(0.04, 0.08), s1: 0.01, color: '#fff2c8', color1: '#ff8a28' }); }));
      once('snap', SNAP, () => {
        lk.on = true; lk.p.copy(chest.lock.position); lk.v.set(2.1, 2.7, 1.0); st.squash = -0.08; st.vr += 1.4; st.shake = Math.max(st.shake, 0.5); onEvent?.('snap');
        light.spawn({ y: 0.52, z: D / 2 + 0.3, life: 0.28, s0: 0.6, s1: 2.2, a: 1, color: '#fff6dc', color1: pal.ray, cell: CELL.star, fadeIn: 0.01, vs: 0 });
        light.spawn({ y: 0.5, z: D / 2 + 0.3, life: 0.45, s0: 0.2, s1: 2.6, a: 0.7, color: pal.ray, cell: CELL.ring, fadeIn: 0.01 });
        for (let j = 0; j < 46; j++) { const a = rnd(0, 6.28); const v = rnd(0.8, 4); light.spawn({ x: 0, y: 0.52, z: D / 2 + 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1, vz: rnd(0.3, 2.4), grav: 7, bounce: 0.4, drag: 0.6, life: rnd(0.4, 1.1), s0: rnd(0.04, 0.1), s1: 0.01, color: '#fff4d0', color1: '#ff7a1c' }); }
      });
    }
    st.knock = (st.knock ?? 0) * Math.exp(-9 * dt);
    if (lk.on) {
      lk.v.y -= 9.5 * dt; lk.p.addScaledVector(lk.v, dt);
      if (lk.p.y < 0.1 && lk.v.y < 0) { if (lk.v.y < -1.2) onEvent?.('lockDrop', -lk.v.y); lk.p.y = 0.1; lk.v.y *= -0.34; lk.v.x *= 0.62; lk.v.z *= 0.5; lk.hits = (lk.hits ?? 0) + 1; }
      chest.lock.position.copy(lk.p); const sp = Math.hypot(lk.v.x, lk.v.y, lk.v.z);
      chest.lock.rotation.x = THREE.MathUtils.damp(chest.lock.rotation.x - sp * 2.4 * dt, lk.hits > 1 ? -Math.PI / 2 - Math.PI * 2 * Math.round((-chest.lock.rotation.x - Math.PI / 2) / (Math.PI * 2)) : chest.lock.rotation.x, lk.hits > 1 ? 9 : 0, dt);
      chest.lock.rotation.z += lk.v.x * 1.4 * dt * (lk.hits > 1 ? 0.2 : 1);
      chest.shackle.position.y = THREE.MathUtils.damp(chest.shackle.position.y, 0.055, 26, dt); chest.shackle.rotation.y = THREE.MathUtils.damp(chest.shackle.rotation.y, 0.9, 18, dt);
    } else { chest.lock.rotation.z = Math.sin(time * 46) * st.knock * 0.34; chest.lock.rotation.x = -Math.abs(Math.sin(time * 38)) * st.knock * 0.5; }

    /* ── coperchio ── */
    const opened = phase === 'open' || phase === 'emerge';
    let glow = phase === 'break' ? 0.12 + 0.2 * clamp01(t / SNAP) : phase === 'sealed' ? 0.1 + 0.03 * Math.sin(time * 2.2) : 0;
    if (phase === 'open') {
      once('press', 0, () => { st.squash = 0.13; onEvent?.('press'); });
      if (t < FLING) st.lid = 0; else if (t < SLAM) { const k = (t - FLING) / (SLAM - FLING); st.lid = LID * 1.06 * (0.25 * k + 0.75 * k * k); } else { const b = t - SLAM; st.lid = LID + 0.06 * LID * Math.cos(b * 19) * Math.exp(-b * 5.5) + 0.2 * Math.sin(b * 13) * Math.exp(-b * 6); }
      once('fling', FLING, () => {
        st.squash = -0.16; onEvent?.('fling');
        for (let i = 0; i < 60; i++) light.spawn({ x: rnd(-0.55, 0.55), y: 0.75, z: rnd(-0.3, 0.3), vx: rnd(-1.3, 1.3), vy: rnd(2, 6), vz: rnd(-0.4, 1.4), grav: 5, drag: 0.5, life: rnd(0.8, 1.9), s0: rnd(0.05, 0.13), s1: 0.02, color: pal.core, color1: pal.ray, cell: Math.random() < 0.25 ? CELL.spark : CELL.glow, flicker: rnd(0, 22) });
        light.spawn({ y: 0.95, z: 0.2, life: 0.55, s0: 1.2, s1: 5.2, a: 0.85, color: '#fffaf0', color1: pal.ray, cell: CELL.glow, fadeIn: 0.05 });
      });
      once('slam', SLAM, () => { st.vr -= 3.4; st.shake = Math.max(st.shake, 0.62); onEvent?.('slam'); for (let i = 0; i < 16; i++) solid.spawn({ x: rnd(-0.7, 0.7), y: rnd(0.6, 1), z: -D / 2 - 0.1, vx: rnd(-1.2, 1.2), vy: rnd(0.1, 1.2), vz: rnd(-1.5, 0.2), drag: 2, life: rnd(0.9, 1.7), s0: 0.3, s1: 1.1, a: 0.28, color: '#c9b08c', color1: '#4d4238', cell: CELL.smoke }); });
      glow = t < FLING ? 0.35 : 1 + 1.3 * Math.exp(-(t - FLING) * 3.4);
    }
    if (phase === 'emerge') {
      st.lid = THREE.MathUtils.damp(st.lid, LID, 8, dt); glow = 1;
      for (let i = 0; i < count; i++) once(`c${i}`, i * gap, () => { st.squash = -0.1; st.vr += 0.35 * (i % 2 ? 1 : -1); onEvent?.('card', i); for (let j = 0; j < 20; j++) light.spawn({ x: rnd(-0.35, 0.35), y: 0.8, z: rnd(-0.2, 0.2), vx: rnd(-0.9, 0.9), vy: rnd(1.5, 4.2), vz: rnd(-0.3, 1), grav: 4, drag: 0.6, life: rnd(0.6, 1.3), s0: rnd(0.05, 0.12), s1: 0.02, color: pal.core, color1: pal.ember, cell: j % 4 ? CELL.glow : CELL.spark }); });
    }
    chest.lid.rotation.x = opened ? st.lid : -0.025 * st.knock;

    /* ── molle: schiacciamento e dondolio, come gomma dura ── */
    if (!(phase === 'fall' && t < FALL_HIT)) { st.vs += (-st.squash * 420 - st.vs * 17) * dt; st.squash += st.vs * dt; }
    st.vr += (-st.rock * 190 - st.vr * 9) * dt; st.rock += st.vr * dt;
    const breathe = phase === 'sealed' ? Math.sin(time * 2.1) * 0.006 : 0; const sq = THREE.MathUtils.clamp(st.squash, -0.2, 0.34) + breathe;
    const g = root.current; g.position.y = y; g.rotation.x = rx + (phase === 'open' ? st.rock * 0.5 : st.rock * 0.16); g.rotation.z = rz + (phase === 'emerge' ? st.rock * 0.2 : 0);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, opened ? 0 : phase === 'break' ? 0.16 : 0.36, phase === 'fall' ? 0.5 : 3, dt); g.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);

    /* ── macerie e crepe ── */
    const since = phase === 'wait' ? 0 : phase === 'fall' ? Math.max(0, t - FALL_HIT) : 9;
    const landed = since > 0;
    for (const s of S.rubble.slabs) { const u = s.userData; const k = landed ? clamp01((since - u.d) / 0.16) : 0; const e = 1 - (1 - k) ** 3; const over = landed ? Math.sin(clamp01((since - u.d) / 0.42) * Math.PI) * 0.16 : 0; s.visible = k > 0; s.position.set(u.x * (0.9 + 0.1 * e), -0.16 + (0.1 + u.y) * e + over, u.z * (0.9 + 0.1 * e)); s.rotation.set(0, -u.a, 0); s.rotateZ(u.tilt * e + over); }
    for (const r of S.rubble.rocks) { const u = r.userData; if (!u.vel || !r.visible) continue; u.vel.y -= 11 * dt; r.position.addScaledVector(u.vel, dt); if (r.position.y < u.s * 0.8) { r.position.y = u.s * 0.8; u.vel.y = Math.abs(u.vel.y) > 0.7 ? -u.vel.y * 0.32 : 0; u.vel.x *= 0.55; u.vel.z *= 0.55; u.w.multiplyScalar(0.45); } r.rotation.x += u.w.x * dt; r.rotation.y += u.w.y * dt; r.rotation.z += u.w.z * dt; }
    const F = S.floor.u; F.uGrow.value = landed ? 0.05 + 0.75 * (1 - Math.exp(-since * 11)) : 0; st.heat = landed ? Math.max(0.2 + 0.06 * Math.sin(time * 3), st.heat - dt * 0.42) : 0; F.uHeat.value = st.heat; F.uGlow.value = glow;

    /* ── luce ── */
    S.rays.mat.uniforms.uT.value = time; S.rays.mat.uniforms.uA.value = THREE.MathUtils.damp(S.rays.mat.uniforms.uA.value, opened && t + (phase === 'emerge' ? 9 : 0) > FLING ? (phase === 'emerge' ? 0.62 : 0.95) : 0, 9, dt);
    S.rays.mat.uniforms.uLen.value = 0.75 + 0.55 * glow * 0.6;
    inner.current.intensity = glow * 9; front.current.intensity = glow * 2.2 + st.heat * 2; inner.current.color.set(hot.light);
    /* aria: pulviscolo e braci che salgono */
    st.amb += dt * (opened ? 34 : 7);
    while (st.amb > 1) {
      st.amb -= 1;
      if (opened) light.spawn({ x: rnd(-0.5, 0.5), y: rnd(0.75, 0.95), z: rnd(-0.3, 0.3), vx: rnd(-0.2, 0.2), vy: rnd(0.4, 1.5), vz: rnd(-0.1, 0.25), swirl: 0.8, life: rnd(1.2, 2.8), s0: rnd(0.03, 0.08), s1: 0.02, a: 0.9, color: pal.core, color1: Math.random() < 0.5 ? pal.ember : pal.ray, flicker: rnd(4, 18), cell: Math.random() < 0.18 ? CELL.spark : CELL.glow });
      else light.spawn({ x: rnd(-2.2, 2.2), y: rnd(0.1, 2.2), z: rnd(-1.2, 1), vx: rnd(-0.06, 0.06), vy: rnd(0.02, 0.14), life: rnd(2.5, 5), s0: rnd(0.02, 0.04), s1: 0.03, a: 0.4, color: '#ffd9a0', swirl: 0.06, fadeIn: 1 });
    }
    st.shake = Math.max(0, st.shake - dt * 2.4); const sk = st.shake ** 2 * 0.16;
    camera.position.set(CAM[0] + Math.sin(time * 61) * sk, CAM[1] + Math.sin(time * 73 + 1) * sk, CAM[2] + Math.sin(time * 53 + 2) * sk * 0.5);
    const h = rig.current.h ?? state.size.height; solid.update(dt, h, state.viewport.dpr); light.update(dt, h, state.viewport.dpr);
  }, -2);

  return (
    <>
      <ambientLight intensity={0.2} color="#b79a86" />
      <spotLight position={[2.3, 4.6, 3.6]} angle={0.5} penumbra={0.9} intensity={78} decay={1.8} color="#ffe2ba" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.02} />
      <directionalLight position={[-3, 2.2, -2.4]} intensity={2.1} color="#7f9bff" />
      <primitive object={S.floor.mesh} />
      <primitive object={S.rubble.group} />
      <group ref={root} position-y={9}>
        <primitive object={S.chest.root} />
        <pointLight ref={inner} position={[0, 0.98, 0.05]} distance={4} decay={1.7} intensity={0} />
      </group>
      <pointLight ref={front} position={[0, 0.5, 1.5]} color={S.pal.ray} distance={3.4} decay={1.8} intensity={0} />
      <primitive object={S.rays.mesh} />
      <primitive object={S.solid.points} renderOrder={6} />
      <primitive object={S.light.points} renderOrder={7} />
      <ChestRig frame={frame} look={LOOK} out={rig} />
    </>
  );
}

/** La tela copre tutto lo schermo; `frame` dice dove sta il forziere (chest/ChestRig.jsx) */
export default function PackChest3D({ phase, kind = 'standard', style, onClick, frame, count = 5, gap = 0.5, pace = 1, onReady, onEvent }) {
  return (
    <Canvas
      shadows="percentage" dpr={[1, 2]}
      camera={{ position: CAM, fov: 34, near: 0.05, far: 40 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      style={{ position: 'absolute', inset: 0, ...style }}
      onClick={onClick}
    >
      <Scene phase={phase} kind={kind} frame={frame} count={count} gap={gap} pace={pace} onReady={onReady} onEvent={onEvent} />
    </Canvas>
  );
}
