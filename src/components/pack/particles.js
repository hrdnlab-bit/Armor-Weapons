/**
 * pack/particles.js — Particelle della scena del forziere (atlante Kenney, CC0: lo stesso della partita).
 *
 * createParticles(max, additive) → { points, spawn, update }
 * Ogni particella: posizione, velocità, attrito, gravità, rimbalzo sul pavimento, colore da/a,
 * misura da/a, rotazione e forma (cella dell'atlante, vedi CELL).
 */
import * as THREE from 'three';

export const CELL = { smoke: [3, 6, 7, 4], puff: [0, 1, 5], ring: 32, glow: 34, spark: 54, star: 52, dirt: [58, 59], flare: 60, magic: 29, burst: 38 };
const pick = (c) => (Array.isArray(c) ? c[(Math.random() * c.length) | 0] : c);
export const rnd = (a, b) => a + Math.random() * (b - a);

const VERT = `
  attribute float size; attribute vec4 rgba; attribute vec2 look;
  varying vec4 vC; varying vec2 vL; uniform float scale;
  void main() {
    vC = rgba; vL = look;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = min(900.0, size * scale / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  uniform sampler2D map; uniform float add; varying vec4 vC; varying vec2 vL;
  void main() {
    vec2 p = gl_PointCoord - 0.5; float c = cos(vL.x), s = sin(vL.x);
    p = mat2(c, -s, s, c) * p;
    if (max(abs(p.x), abs(p.y)) > 0.49) discard;
    vec2 cell = vec2(mod(vL.y, 8.0), floor(vL.y / 8.0));
    vec4 t = texture2D(map, (cell + p + 0.5) / 8.0);
    float m = max(t.r, max(t.g, t.b)) * t.a;                // l'atlante è su fondo nero: la luminosità fa da trasparenza
    float a = vC.a * mix(min(1.0, m * 2.4), m, add);
    if (a < 0.004) discard;
    gl_FragColor = vec4(vC.rgb * mix(0.55 + 0.6 * m, 1.0, add), a);
  }`;

let atlas = null;
export function particleAtlas() {
  if (!atlas) { atlas = new THREE.TextureLoader().load('/fate/textures/fx/kenney-particles.webp'); atlas.flipY = false; atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter; }
  return atlas;
}

export function createParticles(max, additive) {
  const geo = new THREE.BufferGeometry();
  const attr = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
  const A = { position: attr('position', 3), size: attr('size', 1), rgba: attr('rgba', 4), look: attr('look', 2) };
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: particleAtlas() }, scale: { value: 400 }, add: { value: additive ? 1 : 0 } },
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;
  const list = []; const c0 = new THREE.Color(); const c1 = new THREE.Color();
  const spawn = (p) => {
    if (list.length >= max) list.shift();
    c0.set(p.color ?? '#ffffff'); c1.set(p.color1 ?? p.color ?? '#ffffff');
    list.push({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, s0: 0.1, s1: 0.1, a: 1, drag: 0, grav: 0, bounce: 0, swirl: 0,
      spin: rnd(0, 6.28), vs: rnd(-1, 1), fadeIn: 0.06, flicker: 0, delay: 0, ...p,
      age: -(p.delay ?? 0), cell: pick(p.cell ?? CELL.glow), c: [c0.r, c0.g, c0.b, c1.r, c1.g, c1.b],
    });
  };
  const update = (dt, viewH, dpr) => {
    mat.uniforms.scale.value = viewH * dpr * 1.64;       // 1 unità = la sua misura vera con fov 34°
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]; p.age += dt;
      if (p.age >= p.life) { list[i] = list[list.length - 1]; list.pop(); continue; }
      if (p.age < 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
      if (p.swirl) { p.vx += Math.sin(p.age * 3 + p.spin) * p.swirl * dt; p.vz += Math.cos(p.age * 2.3 + p.spin) * p.swirl * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.bounce && p.y < 0.02) { p.y = 0.02; p.vy = Math.abs(p.vy) * p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.vs *= 0.5; }
      p.spin += p.vs * dt;
    }
    for (let i = 0; i < max; i++) {
      const p = list[i];
      if (!p || p.age < 0) { A.size.array[i] = 0; A.rgba.array[i * 4 + 3] = 0; continue; }
      const u = p.age / p.life; const e = 1 - (1 - u) ** 2;
      A.position.array[i * 3] = p.x; A.position.array[i * 3 + 1] = p.y; A.position.array[i * 3 + 2] = p.z;
      A.size.array[i] = p.s0 + (p.s1 - p.s0) * e;
      const fl = p.flicker ? 0.6 + 0.4 * Math.sin(p.age * p.flicker + i) : 1;
      for (let k = 0; k < 3; k++) A.rgba.array[i * 4 + k] = p.c[k] + (p.c[k + 3] - p.c[k]) * u;
      A.rgba.array[i * 4 + 3] = p.a * Math.min(1, p.age / Math.max(0.001, p.fadeIn)) * (1 - u) ** 1.2 * fl;
      A.look.array[i * 2] = p.spin; A.look.array[i * 2 + 1] = p.cell;
    }
    for (const a of Object.values(A)) a.needsUpdate = true;
  };
  return { points, spawn, update, dispose: () => { geo.dispose(); mat.dispose(); } };
}
