/**
 * fate/scene/Effects.jsx — Effetti delle carte, fatti apposta in stile dark fantasy.
 *
 * Un solo sistema di particelle (due livelli: luminoso additivo e "materia" scura
 * normale), con un tetto fisso di particelle: niente cali di FPS. Ogni effetto è una
 * ricetta (colore, quantità, moto, durata) legata al tipo di carta o al suo effetto:
 *  cura → braci dorate che salgono; veleno → fumo verde marcio; sabbia → polvere ocra
 *  che vortica; sangue/sacrificio → gocce scure che cadono; catene/afferra → anello
 *  che si stringe; sottrai → scia viola verso chi ruba; arma → braci rosse; scudo →
 *  anello d'argento che si allarga; terreni → pioggia, brina, polvere del terremoto…
 *  colpo → scintille; Cavaliere abbattuto → cenere che sale.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import useMatchStore from '../match/matchStore';
import { OFFENSIVE_ITEMS } from '../../engine';
import { cardType } from './cardFaces';
import { cineFor } from './cine/timing';

const MAX = 700;

/* ═══════ Ricette ═══════ */
const rnd = (a, b) => a + Math.random() * (b - a);
const C = (hex) => new THREE.Color(hex);

const RECIPES = {
  heal: { layer: 'glow', n: 70, life: [1.0, 1.8], color: ['#ffd27a', '#c8e07a'], size: [0.05, 0.11], spawn: 'disc', radius: 0.55, vel: () => [rnd(-0.08, 0.08), rnd(0.35, 0.8), rnd(-0.08, 0.08)], drag: 0.4, rate: 0.6 },
  poison: { layer: 'glow', n: 46, life: [1.2, 2.0], color: ['#6a9a2a', '#3a5a1a'], size: [0.16, 0.3], spawn: 'disc', radius: 0.45, vel: () => [rnd(-0.12, 0.12), rnd(0.15, 0.35), rnd(-0.12, 0.12)], drag: 0.6, rate: 0.5, fade: 0.55 },
  poisonDark: { layer: 'dark', n: 26, life: [1.2, 2.0], color: ['#1a240e', '#24300f'], size: [0.2, 0.36], spawn: 'disc', radius: 0.4, vel: () => [rnd(-0.1, 0.1), rnd(0.12, 0.28), rnd(-0.1, 0.1)], drag: 0.6, rate: 0.5, fade: 0.5 },
  dust: { layer: 'dark', n: 60, life: [0.9, 1.5], color: ['#8a6a3a', '#5a4428'], size: [0.08, 0.16], spawn: 'disc', radius: 0.2, swirl: 3.2, vel: () => [0, rnd(0.2, 0.45), 0], drag: 0.8, rate: 0.35, fade: 0.7 },
  blood: { layer: 'dark', n: 44, life: [0.7, 1.1], color: ['#5a0808', '#3a0404'], size: [0.04, 0.08], spawn: 'point', vel: () => [rnd(-0.9, 0.9), rnd(1.0, 1.9), rnd(-0.9, 0.9)], gravity: 5.5, drag: 0.1, rate: 0.2 },
  bloodGlow: { layer: 'glow', n: 16, life: [0.4, 0.7], color: ['#a01010', '#701008'], size: [0.08, 0.14], spawn: 'point', vel: () => [rnd(-0.5, 0.5), rnd(0.4, 0.9), rnd(-0.5, 0.5)], drag: 1.5, rate: 0.15 },
  chains: { layer: 'glow', n: 60, life: [0.7, 0.9], color: ['#8a7a9a', '#5a4a6a'], size: [0.05, 0.08], spawn: 'ring', radius: 0.95, inward: 1.2, vel: () => [0, rnd(0, 0.1), 0], drag: 0, rate: 0.05 },
  steal: { layer: 'glow', n: 50, life: [0.7, 1.0], color: ['#9a5ad0', '#5a2a8a'], size: [0.05, 0.1], spawn: 'disc', radius: 0.3, toward: true, vel: () => [0, rnd(0.2, 0.5), 0], drag: 0, rate: 0.4 },
  embers: { layer: 'glow', n: 55, life: [0.8, 1.4], color: ['#ff6a2a', '#c0301a'], size: [0.03, 0.07], spawn: 'disc', radius: 0.5, vel: () => [rnd(-0.15, 0.15), rnd(0.5, 1.1), rnd(-0.15, 0.15)], drag: 0.3, rate: 0.35, flicker: true },
  ward: { layer: 'glow', n: 70, life: [0.6, 0.8], color: ['#cfe0f0', '#8aa0c0'], size: [0.04, 0.07], spawn: 'ring', radius: 0.25, outward: 1.6, vel: () => [0, rnd(0.02, 0.12), 0], drag: 0.8, rate: 0.05 },
  sparks: { layer: 'glow', n: 40, life: [0.25, 0.5], color: ['#fff0c0', '#ff9a3a'], size: [0.025, 0.05], spawn: 'point', vel: () => [rnd(-2, 2), rnd(0.6, 2.4), rnd(-2, 2)], gravity: 4, drag: 1, rate: 0.05 },
  ash: { layer: 'dark', n: 50, life: [1.4, 2.2], color: ['#2a2420', '#3a3430'], size: [0.04, 0.09], spawn: 'disc', radius: 0.6, vel: () => [rnd(-0.1, 0.1), rnd(0.25, 0.55), rnd(-0.1, 0.1)], drag: 0.2, rate: 1.0, fade: 0.8 },
  ashGlow: { layer: 'glow', n: 24, life: [0.8, 1.4], color: ['#c04a1a', '#802a10'], size: [0.03, 0.05], spawn: 'disc', radius: 0.6, vel: () => [rnd(-0.1, 0.1), rnd(0.3, 0.6), rnd(-0.1, 0.1)], drag: 0.2, rate: 1.0, flicker: true },
  rain: { layer: 'glow', n: 120, life: [0.5, 0.7], color: ['#7aa0d0', '#4a70a0'], size: [0.02, 0.035], spawn: 'sky', area: [5.5, 3.6], vel: () => [0.3, rnd(-6, -4.5), 0], drag: 0, rate: 1.6 },
  frost: { layer: 'glow', n: 80, life: [1.2, 2.0], color: ['#d8f0ff', '#9ad0f0'], size: [0.03, 0.06], spawn: 'sky', area: [5.5, 3.6], height: 1.6, vel: () => [rnd(-0.1, 0.1), rnd(-0.5, -0.25), rnd(-0.1, 0.1)], drag: 0, rate: 1.2 },
  quake: { layer: 'dark', n: 90, life: [0.9, 1.5], color: ['#6a5238', '#4a3a28'], size: [0.08, 0.18], spawn: 'table', area: [6, 4], vel: () => [rnd(-0.3, 0.3), rnd(0.5, 1.3), rnd(-0.3, 0.3)], gravity: 1.2, drag: 0.4, rate: 0.4, fade: 0.7 },
  mirror: { layer: 'glow', n: 60, life: [0.9, 1.3], color: ['#c09aff', '#7a5ad0'], size: [0.04, 0.08], spawn: 'disc', radius: 0.7, swirl: -2, vel: () => [0, rnd(0.1, 0.4), 0], drag: 0.5, rate: 0.3 },
  bound: { layer: 'glow', n: 60, life: [0.8, 1.2], color: ['#a02020', '#601010'], size: [0.05, 0.08], spawn: 'ring', radius: 1.2, inward: 0.9, vel: () => [0, 0.05, 0], drag: 0, rate: 0.2 },
};

/** Effetto di una carta giocata → ricette e bersaglio */
function recipesFor(card, by) {
  const type = cardType(card);
  const id = card.itemId;
  const offensive = type === 'oggetto' && OFFENSIVE_ITEMS.includes(id);
  const target = offensive ? (by === 1 ? 2 : 1) : by;
  if (type === 'arma') return { target, list: ['embers'] };
  if (type === 'scudo') return { target, list: ['ward'] };
  if (type === 'terreno') {
    const map = { terremoto: ['quake'], pioggia: ['rain'], sonno: ['frost'], riflesso: ['mirror'], catene: ['bound'] };
    return { target: 0, list: map[id] ?? ['dust'] };
  }
  const items = {
    ampolla: ['heal'], sidro: ['heal'], lacrima: ['heal'], fortuna: ['heal'],
    veleno: ['poison', 'poisonDark'], sabbia: ['dust'], sangue: ['blood', 'bloodGlow'],
    sacrificio: ['blood', 'embers'], afferra: ['chains'], sottrai: ['steal'],
  };
  return { target, list: items[id] ?? ['heal'] };
}

/* ═══════ Sprite morbido ═══════ */
function softSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeLayer(blending, sprite) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
  geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(MAX), 1));
  geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(MAX), 1));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: sprite }, scale: { value: 420 } },
    vertexShader: `
      attribute float alpha; attribute float size; attribute vec3 color;
      varying float vA; varying vec3 vC; uniform float scale;
      void main() {
        vA = alpha; vC = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map; varying float vA; varying vec3 vC;
      void main() {
        vec4 t = texture2D(map, gl_PointCoord);
        float a = t.a * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vC, a);
      }`,
    transparent: true, depthWrite: false, blending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 40;
  return { pts, parts: [] };
}

export default function Effects({ knightPos }) {
  const show = useMatchStore((s) => s.showcase);
  const lastHit = useMatchStore((s) => s.lastHit);
  const fallen = useMatchStore((s) => s.fallShown);
  const sprite = useMemo(() => softSprite(), []);
  const layers = useMemo(() => ({
    glow: makeLayer(THREE.AdditiveBlending, sprite),
    dark: makeLayer(THREE.NormalBlending, sprite),
  }), [sprite]);
  const queue = useRef([]);           // emettitori attivi: { recipe, origin, to, left, acc }
  const flash = useRef();

  const at = (p) => (p === 0 ? new THREE.Vector3(0, 0.15, -0.4) : new THREE.Vector3(...knightPos[p]).setY(0.2));

  function emit(name, p, to = null, delay = 0) {
    const r = RECIPES[name];
    if (!r) return;
    queue.current.push({ r, origin: at(p), to: to ? at(to) : null, left: r.n, acc: 0, wait: delay, dur: Math.max(0.05, r.rate) });
  }

  /* carta giocata: l'effetto parte quando la carta arriva al centro */
  useEffect(() => {
    /* le carte con una sequenza cinematica propria (cine/sequences.js) non usano le ricette generiche */
    if (!show?.card || show.dest === 'entrance' || show.dest === 'attack' || cineFor(show.card.catalogId)) return;
    const { target, list } = recipesFor(show.card, show.by);
    for (const name of list) {
      const r = RECIPES[name];
      if (r?.toward) emit(name, show.by === 1 ? 2 : 1, show.by, 0.55);
      else emit(name, target, null, 0.55);
    }
    if (flash.current) flash.current.userData = { t: 0.55, color: C(RECIPES[list[0]]?.color[0] ?? '#ffd27a'), p: target };
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lastHit) return;
    /* scintille e schegge le fa la sequenza dell'attacco (cine/attack.js): qui solo il sangue */
    if (lastHit.damage >= 5 && !lastHit.missed) emit('blood', lastHit.target, null, 0.05);
  }, [lastHit]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!fallen) return;
    emit('ash', fallen);
    emit('ashGlow', fallen);
  }, [fallen]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ size, gl, camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const px = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    layers.glow.pts.material.uniforms.scale.value = px;
    layers.dark.pts.material.uniforms.scale.value = px;
    /* nuove particelle */
    for (const e of queue.current) {
      if (e.wait > 0) { e.wait -= dt; continue; }
      const L = layers[e.r.layer];
      const due = (e.r.n / e.dur) * dt + e.acc;
      const want = Math.min(e.left, Math.floor(due));
      e.acc = due - want;
      for (let i = 0; i < want && L.parts.length < MAX; i++) L.parts.push(spawn(e));
      e.left -= want;
    }
    queue.current = queue.current.filter((e) => e.left > 0);
    /* moto */
    for (const L of Object.values(layers)) {
      const pos = L.pts.geometry.attributes.position;
      const col = L.pts.geometry.attributes.color;
      const alp = L.pts.geometry.attributes.alpha;
      const siz = L.pts.geometry.attributes.size;
      let n = 0;
      for (const p of L.parts) {
        p.age += dt;
        if (p.age >= p.life) continue;
        const r = p.r;
        if (r.gravity) p.v.y -= r.gravity * dt;
        if (r.drag) p.v.multiplyScalar(Math.max(0, 1 - r.drag * dt));
        if (r.swirl) {
          const dx = p.x.x - p.o.x;
          const dz = p.x.z - p.o.z;
          const a = r.swirl * dt;
          p.x.x = p.o.x + dx * Math.cos(a) - dz * Math.sin(a);
          p.x.z = p.o.z + dx * Math.sin(a) + dz * Math.cos(a);
        }
        if (r.inward || r.outward) {
          const d = new THREE.Vector3(p.x.x - p.o.x, 0, p.x.z - p.o.z);
          const len = d.length() || 1;
          d.multiplyScalar(((r.outward ?? 0) - (r.inward ?? 0)) * dt / len);
          p.x.add(d);
        }
        if (p.to) p.x.lerp(p.to, Math.min(1, dt * 2.2));
        p.x.addScaledVector(p.v, dt);
        if (p.x.y < 0.01 && r.gravity) { p.x.y = 0.01; p.v.set(0, 0, 0); }
        const k = p.age / p.life;
        const fadeIn = Math.min(1, p.age / 0.08);
        let a = fadeIn * (1 - k) * (r.fade ?? 1);
        if (r.flicker) a *= 0.7 + Math.random() * 0.3;
        pos.setXYZ(n, p.x.x, p.x.y, p.x.z);
        col.setXYZ(n, p.c.r, p.c.g, p.c.b);
        alp.setX(n, a);
        siz.setX(n, p.s * (r.layer === 'dark' ? 1 + k * 0.6 : 1));
        L.parts[n] = p;
        n++;
      }
      L.parts.length = n;
      L.pts.geometry.setDrawRange(0, n);
      pos.needsUpdate = col.needsUpdate = alp.needsUpdate = siz.needsUpdate = true;
    }
    /* lampo di luce sul bersaglio */
    const f = flash.current;
    if (f?.userData?.t !== undefined) {
      const u = f.userData;
      u.t -= dt;
      const on = u.t < 0 && u.t > -0.6;
      f.intensity = on ? 6 * (1 + u.t / 0.6) : 0;
      if (on) { f.color.copy(u.color); f.position.copy(at(u.p)).setY(0.9); }
    }
  });

  return (
    <>
      <primitive object={layers.glow.pts} />
      <primitive object={layers.dark.pts} />
      <pointLight ref={flash} intensity={0} distance={4} decay={1.6} />
    </>
  );
}

function spawn(e) {
  const r = e.r;
  const o = e.origin;
  const x = new THREE.Vector3();
  if (r.spawn === 'point') x.copy(o).add(new THREE.Vector3(rnd(-0.1, 0.1), rnd(0, 0.15), rnd(-0.1, 0.1)));
  else if (r.spawn === 'ring') { const a = Math.random() * Math.PI * 2; x.set(o.x + Math.cos(a) * r.radius, o.y, o.z + Math.sin(a) * r.radius); }
  else if (r.spawn === 'sky') x.set(rnd(-r.area[0] / 2, r.area[0] / 2), r.height ?? 2.6, rnd(-r.area[1] / 2, r.area[1] / 2) - 0.3);
  else if (r.spawn === 'table') x.set(rnd(-r.area[0] / 2, r.area[0] / 2), 0.05, rnd(-r.area[1] / 2, r.area[1] / 2) - 0.3);
  else { const a = Math.random() * Math.PI * 2; const d = Math.sqrt(Math.random()) * r.radius; x.set(o.x + Math.cos(a) * d, o.y, o.z + Math.sin(a) * d * 1.4); }
  const v = new THREE.Vector3(...r.vel());
  const c = C(r.color[0]).lerp(C(r.color[1]), Math.random());
  return { r, x, v, o: o.clone(), to: e.to ? e.to.clone() : null, c, s: rnd(r.size[0], r.size[1]), life: rnd(r.life[0], r.life[1]), age: 0 };
}
