/**
 * pack/PackChest3D.jsx — Il forziere dei pacchetti in 3D (Poly Haven "Treasure Chest", CC0),
 * chiuso da un sigillo di ceralacca fatto qui in geometria.
 *
 * Fasi (prop `phase`, il tempo riparte a ogni cambio):
 *   sealed — il forziere respira piano, il sigillo luccica, granelli di polvere nell'aria
 *   break  — il sigillo si crepa, trema e va in pezzi: schegge di cera che cadono e rimbalzano,
 *            scaglie, uno sbuffo di polvere
 *   open   — il coperchio si spalanca, esce fumo illuminato da dentro, braci che salgono,
 *            polvere sul pavimento quando il coperchio sbatte
 *   emerge — il forziere scende e resta aperto, fumo leggero e braci (le carte escono nel DOM)
 *
 * Tre sistemi di particelle (fumo, scaglie solide, luci additive), aggiornati sulla CPU:
 * qualche centinaio di punti, leggeri anche sui telefoni.
 */
import { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import ChestRig from '../chest/ChestRig';

const MODEL = '/fate/models/treasure_chest/treasure_chest.gltf';
const LID_OPEN = -1.95;
const SEAL = { y: 0.335, z: 0.272, r: 0.075 };     // davanti alla serratura, sulla fessura del coperchio
const SHARDS = 9;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutBack = (x) => { const c = 1.5; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const rnd = (a, b) => a + Math.random() * (b - a);
const now = () => performance.now() / 1000;

/* ═══════ Texture disegnate al volo ═══════ */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* fumo: tanti batuffoli sovrapposti, bordo irregolare */
const smokeTex = () => canvasTex(128, (g, s) => {
  for (let i = 0; i < 22; i++) {
    const x = s / 2 + rnd(-22, 22); const y = s / 2 + rnd(-22, 22); const r = rnd(14, 34);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.22)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  }
});
/* luce morbida (braci, scintille, granelli) */
const glowTex = () => canvasTex(64, (g, s) => {
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.2, 'rgba(255,255,255,0.75)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
});
/* scaglia solida, un po' spigolosa */
const chipTex = () => canvasTex(32, (g, s) => {
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2; const r = s * rnd(0.28, 0.46);
    g[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
  }
  g.fill();
});
/* faccia del sigillo: cera rossa con lo stemma impresso (A&W in una corona di punte) */
const sealFaceTex = () => canvasTex(256, (g, s) => {
  const c = s / 2;
  const grd = g.createRadialGradient(c * 0.8, c * 0.7, 10, c, c, c);
  grd.addColorStop(0, '#c0182a');
  grd.addColorStop(0.6, '#8a0a16');
  grd.addColorStop(1, '#4a0208');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(30,0,4,0.7)';
  g.lineWidth = 6;
  g.beginPath(); g.arc(c, c, c * 0.72, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,140,140,0.25)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(c - 2, c - 2, c * 0.72, Math.PI * 0.9, Math.PI * 1.6); g.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.fillStyle = 'rgba(30,0,4,0.55)';
    g.beginPath();
    g.moveTo(c + Math.cos(a) * c * 0.62, c + Math.sin(a) * c * 0.62);
    g.lineTo(c + Math.cos(a + 0.12) * c * 0.5, c + Math.sin(a + 0.12) * c * 0.5);
    g.lineTo(c + Math.cos(a - 0.12) * c * 0.5, c + Math.sin(a - 0.12) * c * 0.5);
    g.fill();
  }
  g.font = 'bold 74px Cinzel, Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(25,0,3,0.75)';
  g.fillText('A&W', c + 2, c + 4);
  g.fillStyle = 'rgba(255,170,160,0.35)';
  g.fillText('A&W', c - 1, c);
});

/* ═══════ Particelle ═══════ */
const VERT = `
  attribute float size; attribute vec4 rgba; attribute float spin;
  varying vec4 vC; varying float vSpin;
  uniform float scale;
  void main() {
    vC = rgba; vSpin = spin;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  uniform sampler2D map; varying vec4 vC; varying float vSpin;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vSpin), s = sin(vSpin);
    p = mat2(c, -s, s, c) * p + 0.5;
    vec4 t = texture2D(map, p);
    gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a);
    if (gl_FragColor.a < 0.003) discard;
  }`;

/** Un sistema di particelle: `api.current.spawn({...})` ne aggiunge una */
function useParticleSystem(max, texture, blending) {
  return useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(max), 1));
    geo.setAttribute('rgba', new THREE.BufferAttribute(new Float32Array(max * 4), 4));
    geo.setAttribute('spin', new THREE.BufferAttribute(new Float32Array(max), 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, scale: { value: 400 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending,
    });
    const list = [];
    const spawn = (p) => {
      if (list.length >= max) list.shift();
      list.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, s0: 0.05, s1: 0.05,
        r: 1, g: 1, b: 1, a: 1, r1: null, g1: null, b1: null, drag: 0, grav: 0, bounce: false, spin: rnd(0, 6.28), vs: rnd(-1, 1),
        fadeIn: 0.1, flicker: 0, ...p,
      });
    };
    const update = (dt, viewH) => {
      mat.uniforms.scale.value = viewH * 0.9;
      const pos = geo.attributes.position.array; const sz = geo.attributes.size.array;
      const col = geo.attributes.rgba.array; const sp = geo.attributes.spin.array;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.age += dt;
        if (p.age >= p.life) { list.splice(i, 1); continue; }
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.bounce && p.y < 0.005) { p.y = 0.005; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.6; p.vz *= 0.6; p.vs *= 0.5; }
        p.spin += p.vs * dt;
      }
      for (let i = 0; i < max; i++) {
        const p = list[i];
        if (!p) { sz[i] = 0; col[i * 4 + 3] = 0; continue; }
        const u = p.age / p.life;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        sz[i] = p.s0 + (p.s1 - p.s0) * u;
        const fin = clamp01(p.age / Math.max(0.001, p.fadeIn));
        const fl = p.flicker ? 0.65 + 0.35 * Math.sin(p.age * p.flicker + p.spin * 9) : 1;
        col[i * 4] = p.r1 == null ? p.r : p.r + (p.r1 - p.r) * u;
        col[i * 4 + 1] = p.g1 == null ? p.g : p.g + (p.g1 - p.g) * u;
        col[i * 4 + 2] = p.b1 == null ? p.b : p.b + (p.b1 - p.b) * u;
        col[i * 4 + 3] = p.a * fin * (1 - u) * fl;
        sp[i] = p.spin;
      }
      for (const a of ['position', 'size', 'rgba', 'spin']) geo.attributes[a].needsUpdate = true;
    };
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, spawn, update };
  }, [max, texture, blending]);
}

/* ═══════ Il sigillo: un disco intero, poi spicchi che volano via ═══════ */
function useSeal() {
  return useMemo(() => {
    const face = sealFaceTex();
    const wax = new THREE.MeshStandardMaterial({ color: '#5a0610', roughness: 0.42, metalness: 0.05 });
    const faceMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.36, metalness: 0.05, bumpMap: face, bumpScale: 0.6 });
    /* disco: bordo irregolare (cera colata) */
    const pieces = [];
    for (let i = 0; i < SHARDS; i++) {
      const a0 = (i / SHARDS) * Math.PI * 2 + rnd(-0.08, 0.08);
      const len = (Math.PI * 2) / SHARDS + 0.01;
      const r = SEAL.r * rnd(0.94, 1.06);
      const geo = new THREE.CylinderGeometry(r, r * 1.04, 0.016, 6, 1, false, a0, len);
      geo.rotateX(Math.PI / 2);          // il disco guarda verso la camera (+z)
      /* la faccia davanti prende la texture dello stemma con coordinate piane */
      const uv = geo.attributes.uv; const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) uv.setXY(v, 0.5 + pos.getX(v) / (SEAL.r * 2.1), 0.5 + pos.getY(v) / (SEAL.r * 2.1));
      const mid = a0 + len / 2;
      pieces.push({
        geo, dir: new THREE.Vector3(Math.sin(mid), Math.cos(mid), 0),
        v: new THREE.Vector3(), w: new THREE.Vector3(), pos: new THREE.Vector3(), rot: new THREE.Euler(),
      });
    }
    /* nastro di cuoio che passa sotto il sigillo, dal coperchio al corpo */
    return { face, wax, faceMat, pieces };
  }, []);
}

/* ═══════ Il forziere ═══════ */
function ChestModel({ phase, phaseStart, openStart, fx }) {
  const { scene } = useGLTF(MODEL);
  const model = useMemo(() => {
    const s = scene.clone(true);
    s.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return s;
  }, [scene]);
  const lid = useMemo(() => model.getObjectByName('treasure_chest_lid'), [model]);
  const lock = useMemo(() => model.getObjectByName('treasure_chest_lock'), [model]);
  const lockRest = useMemo(() => lock?.position.clone(), [lock]);
  const seal = useSeal();
  const root = useRef();
  const inner = useRef();
  const sealGlow = useRef();
  const strap = useRef();
  const pieceRefs = useRef([]);
  const broke = useRef(false);
  const slammed = useRef(false);
  const lastSmoke = useRef(0);
  const rayMat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { opacity: { value: 0 }, color: { value: new THREE.Color('#ffcf7a') }, time: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float opacity; uniform vec3 color; uniform float time; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float up = pow(1.0 - vUv.y, 1.6);
        float streak = 0.75 + 0.25 * sin(vUv.x * 60.0 + time * 0.8) * sin(vUv.x * 23.0 - time * 0.5);
        gl_FragColor = vec4(color, opacity * edge * up * streak);
      }`,
  }), []);

  /* la rottura del sigillo: schegge, scaglie, polvere, scintille */
  const shatter = (base) => {
    seal.pieces.forEach((p) => {
      p.pos.set(0, 0, 0);
      p.rot.set(0, 0, 0);
      p.v.copy(p.dir).multiplyScalar(rnd(0.5, 1.1)).add(new THREE.Vector3(rnd(-0.15, 0.15), rnd(0.2, 0.7), rnd(0.5, 1.1)));
      p.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-10, 10));
    });
    for (let i = 0; i < 46; i++) {
      const a = rnd(0, Math.PI * 2); const s = rnd(0.25, 1.2);
      fx.chips.spawn({
        x: Math.cos(a) * SEAL.r * 0.6, y: base.y + Math.sin(a) * SEAL.r * 0.6, z: base.z + 0.01,
        vx: Math.cos(a) * s * 0.8, vy: Math.sin(a) * s * 0.6 + rnd(0.2, 0.9), vz: rnd(0.3, 1.2),
        grav: 3.2, drag: 0.6, bounce: true, life: rnd(1.6, 2.6), s0: rnd(0.012, 0.03), s1: rnd(0.01, 0.025),
        r: rnd(0.45, 0.7), g: 0.03, b: 0.06, a: 1, fadeIn: 0.01, vs: rnd(-12, 12),
      });
    }
    for (let i = 0; i < 14; i++) {
      fx.smoke.spawn({
        x: rnd(-0.06, 0.06), y: base.y + rnd(-0.05, 0.05), z: base.z + 0.03,
        vx: rnd(-0.25, 0.25), vy: rnd(0.05, 0.3), vz: rnd(0.15, 0.45), drag: 1.6,
        life: rnd(1.2, 2.2), s0: 0.06, s1: rnd(0.3, 0.55), r: 0.62, g: 0.55, b: 0.48, a: 0.45, fadeIn: 0.05, vs: rnd(-0.6, 0.6),
      });
    }
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, Math.PI * 2); const s = rnd(0.6, 1.8);
      fx.glow.spawn({
        x: 0, y: base.y, z: base.z + 0.02, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 + 0.3, vz: rnd(0.2, 0.9),
        grav: 1.6, drag: 1.2, life: rnd(0.35, 0.8), s0: 0.03, s1: 0.008, r: 1, g: rnd(0.6, 0.8), b: 0.3, a: 1, fadeIn: 0.01,
      });
    }
  };

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const tn = now();
    const t = tn - phaseStart.current;
    const g = root.current;
    if (!g || !lid) return;
    let lidX = 0; let shake = 0; let light = 0; let rayO = 0; let y = 0; let rotY = Math.sin(tn * 0.6) * 0.1;
    let sealShake = 0; let sealCrack = 0;
    if (phase === 'sealed') {
      y = Math.sin(tn * 1.6) * 0.012;
      light = 0.2 + Math.sin(tn * 2.2) * 0.08;
    } else if (phase === 'break') {
      const k = clamp01(t / 0.55);
      rotY *= 1 - k;
      sealShake = k < 1 ? (0.004 + k * 0.006) * Math.sin(tn * 70) : 0;
      sealCrack = k;
      shake = k < 1 ? 0.006 * k * Math.sin(tn * 50) : 0;
      light = 0.25 + k * 0.6;
      if (t >= 0.55 && !broke.current) { broke.current = true; shatter({ y: SEAL.y, z: SEAL.z }); }
      if (broke.current) shake = Math.max(0, 0.3 - (t - 0.55)) * 0.06 * Math.sin(tn * 60);
    } else if (phase === 'open' || phase === 'emerge') {
      const to = tn - openStart.current;
      const k = clamp01(to / 1.1);
      lidX = LID_OPEN * easeOutBack(k);
      light = 0.8 + clamp01(to / 0.6) * 1.3 + Math.sin(tn * 9) * 0.12 + Math.sin(tn * 23) * 0.06;
      rayO = clamp01((to - 0.2) / 0.6) * (0.8 + Math.sin(tn * 3) * 0.1);
      rotY = 0;
      /* il coperchio sbatte in fondo: un colpo e la polvere si alza dal pavimento */
      if (to > 0.62 && !slammed.current) {
        slammed.current = true;
        for (let i = 0; i < 26; i++) {
          const a = rnd(0, Math.PI * 2);
          fx.smoke.spawn({
            x: Math.cos(a) * rnd(0.4, 0.6), y: 0.03, z: Math.sin(a) * rnd(0.25, 0.4),
            vx: Math.cos(a) * rnd(0.2, 0.5), vy: rnd(0.02, 0.12), vz: Math.sin(a) * rnd(0.2, 0.5), drag: 1.4,
            life: rnd(1.6, 2.8), s0: 0.1, s1: rnd(0.4, 0.7), r: 0.5, g: 0.44, b: 0.38, a: 0.32, fadeIn: 0.1,
          });
        }
      }
      shake = to > 0.6 && to < 0.85 ? Math.sin(tn * 60) * 0.012 * (1 - (to - 0.6) / 0.25) : 0;
      /* fumo dalla bocca del forziere: tanto all'apertura, poi un filo */
      const rate = phase === 'open' ? (to < 1.8 ? 55 : 18) : 9;
      lastSmoke.current += dt * rate;
      while (lastSmoke.current >= 1) {
        lastSmoke.current -= 1;
        const warm = rnd(0, 1);
        fx.smoke.spawn({
          x: rnd(-0.36, 0.36), y: 0.4, z: rnd(-0.18, 0.18),
          vx: rnd(-0.08, 0.08), vy: rnd(0.25, 0.55), vz: rnd(-0.04, 0.1), drag: 0.5,
          life: rnd(2.2, 3.6), s0: rnd(0.12, 0.22), s1: rnd(0.7, 1.3),
          r: 1, g: 0.72 + warm * 0.1, b: 0.4, r1: 0.32, g1: 0.3, b1: 0.3, a: phase === 'open' ? 0.38 : 0.24, fadeIn: 0.35, vs: rnd(-0.4, 0.4),
        });
        if (Math.random() < 0.6) {
          fx.glow.spawn({
            x: rnd(-0.3, 0.3), y: 0.42, z: rnd(-0.15, 0.15),
            vx: rnd(-0.1, 0.1), vy: rnd(0.35, 0.9), vz: rnd(-0.05, 0.1), drag: 0.4, grav: -0.05,
            life: rnd(1.4, 2.8), s0: rnd(0.025, 0.045), s1: 0.01, r: 1, g: rnd(0.5, 0.75), b: 0.2, a: 1, fadeIn: 0.05, flicker: rnd(8, 18),
          });
        }
      }
      if (phase === 'emerge') {
        const kr = easeInOut(clamp01(t / 0.9));
        y = -0.28 * kr;
        rayO *= 1 - kr * 0.4;
      }
    }
    /* granelli di polvere che galleggiano nella luce (sempre) */
    if (Math.random() < dt * 7) {
      fx.glow.spawn({
        x: rnd(-1.4, 1.4), y: rnd(0.05, 1.4), z: rnd(-0.6, 0.8), vx: rnd(-0.03, 0.03), vy: rnd(-0.01, 0.04), vz: rnd(-0.02, 0.02),
        life: rnd(3, 6), s0: rnd(0.008, 0.016), s1: 0.008, r: 1, g: 0.86, b: 0.62, a: 0.45, fadeIn: 1, flicker: 3,
      });
    }

    g.position.set(shake, y, 0);
    g.rotation.set(0, rotY, shake * 2);
    lid.rotation.x = lidX;
    if (lock && lockRest) {
      const open = phase === 'open' || phase === 'emerge';
      lock.rotation.x = open ? 1.3 : 0;
      lock.position.y = lockRest.y - (open ? 0.01 : 0);
    }
    if (inner.current) inner.current.intensity = light;
    rayMat.uniforms.opacity.value = rayO * 0.55;
    rayMat.uniforms.time.value = tn;
    /* sigillo: luccichio rosso prima, crepe che si allargano, poi gli spicchi volano */
    if (sealGlow.current) sealGlow.current.intensity = phase === 'sealed' ? 0.05 + Math.sin(tn * 2.4) * 0.03 : phase === 'break' && !broke.current ? 0.1 + sealCrack * 0.9 : 0;
    seal.pieces.forEach((p, i) => {
      const m = pieceRefs.current[i];
      if (!m) return;
      if (!broke.current) {
        const gap = sealCrack * sealCrack * 0.004;
        m.position.set(p.dir.x * gap + sealShake, SEAL.y + p.dir.y * gap, SEAL.z);
        m.rotation.set(0, 0, 0);
        m.visible = phase === 'sealed' || phase === 'break';
        return;
      }
      p.v.y -= 3.4 * dt;
      p.pos.addScaledVector(p.v, dt);
      const wy = SEAL.y + p.pos.y;
      if (wy < 0.012 && p.v.y < 0) { p.v.y *= -0.3; p.v.x *= 0.5; p.v.z *= 0.5; p.w.multiplyScalar(0.4); }
      p.rot.x += p.w.x * dt; p.rot.y += p.w.y * dt; p.rot.z += p.w.z * dt;
      m.position.set(p.pos.x, Math.max(0.012, wy), SEAL.z + p.pos.z);
      m.rotation.copy(p.rot);
      m.visible = true;
    });
    if (strap.current) strap.current.visible = !broke.current;
  });

  return (
    <group ref={root}>
      <primitive object={model} />
      {/* nastro di cuoio sotto il sigillo: si strappa con lui */}
      <mesh ref={strap} position={[0, SEAL.y + 0.02, SEAL.z - 0.012]} castShadow>
        <boxGeometry args={[0.035, 0.2, 0.006]} />
        <meshStandardMaterial color="#3a2414" roughness={0.85} />
      </mesh>
      {seal.pieces.map((p, i) => (
        <mesh key={i} ref={(m) => { pieceRefs.current[i] = m; }} geometry={p.geo} castShadow material={[seal.wax, seal.faceMat, seal.wax]} />
      ))}
      <pointLight ref={sealGlow} position={[0, SEAL.y, SEAL.z + 0.12]} color="#ff3a2a" distance={0.6} decay={2} intensity={0.3} />
      <pointLight ref={inner} position={[0, 0.42, 0.02]} color="#ffbe5c" distance={3} decay={1.6} intensity={0.2} />
      <mesh position={[0, 1.05, 0]} renderOrder={5} material={rayMat}>
        <cylinderGeometry args={[0.8, 0.36, 1.3, 48, 1, true]} />
      </mesh>
    </group>
  );
}

function Fx({ fx, rig }) {
  useFrame((state, dt) => {
    const h = rig.current.h ?? state.size.height;     // altezza del riquadro, non della tela (ChestRig)
    const d = Math.min(dt, 0.05);
    fx.smoke.update(d, h);
    fx.chips.update(d, h);
    fx.glow.update(d, h);
  });
  return (
    <>
      <primitive object={fx.smoke.points} renderOrder={6} />
      <primitive object={fx.chips.points} renderOrder={4} />
      <primitive object={fx.glow.points} renderOrder={7} />
    </>
  );
}

function Scene({ phase, frame }) {
  const rig = useRef({});
  const phaseStart = useRef(now());
  const openStart = useRef(null);
  const last = useRef(phase);
  if (last.current !== phase) {
    last.current = phase;
    phaseStart.current = now();
    if (phase === 'open') openStart.current = phaseStart.current;
  }
  if ((phase === 'open' || phase === 'emerge') && openStart.current == null) openStart.current = now();
  const textures = useMemo(() => ({ smoke: smokeTex(), glow: glowTex(), chip: chipTex() }), []);
  const smoke = useParticleSystem(260, textures.smoke, THREE.NormalBlending);
  const chips = useParticleSystem(80, textures.chip, THREE.NormalBlending);
  const glow = useParticleSystem(260, textures.glow, THREE.AdditiveBlending);
  const fx = useMemo(() => ({ smoke, chips, glow }), [smoke, chips, glow]);
  return (
    <>
      <ambientLight intensity={0.28} color="#a08c78" />
      <hemisphereLight args={['#ffe2b8', '#2a1a10', 0.3]} />
      <spotLight position={[1.4, 2.6, 2.4]} angle={0.55} penumbra={0.9} intensity={30} decay={1.6} color="#ffd8a8" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <directionalLight position={[-2, 1.5, -2]} intensity={1.0} color="#7a8ac0" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6, 6]} />
        <shadowMaterial opacity={0.5} />
      </mesh>
      <Suspense fallback={null}>
        <ChestModel phase={phase} phaseStart={phaseStart} openStart={openStart} fx={fx} />
      </Suspense>
      <Fx fx={fx} rig={rig} />
      <ChestRig frame={frame} look={[0, 0.42, 0]} out={rig} />
    </>
  );
}

/** La tela copre tutto lo schermo; `frame` dice dove sta il forziere (chest/ChestRig.jsx) */
export default function PackChest3D({ phase, style, onClick, frame }) {
  return (
    <Canvas
      shadows="percentage" dpr={[1, 2]}
      camera={{ position: [0, 1.15, 3.05], fov: 34, near: 0.05, far: 30 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      style={{ position: 'absolute', inset: 0, ...style }}
      onClick={onClick}
    >
      <Scene phase={phase} frame={frame} />
    </Canvas>
  );
}

useGLTF.preload(MODEL);
