/**
 * fate/scene/cine/gpuParticles.js — Particelle calcolate sulla GPU.
 *
 * Ogni particella nasce con posizione, velocità, colore iniziale e finale, durata e parametri
 * (gravità, attrito, turbolenza, forma). Il moto è una formula chiusa nel vertex shader:
 * la CPU scrive solo al momento dell'emissione, poi a ogni fotogramma cambia un solo uniform
 * (il tempo di scena). Due strati: luminoso additivo (braci, scintille, gocce acide) e
 * "materia" normale (fumo, polvere, ruggine), in un anello di 4096 particelle ciascuno.
 *
 * Forme: 0 morbida · 1 bolla (anello lucido che scoppia) · 2 scintilla (nucleo duro)
 *        3 fumo (si allarga e sfuma, bordo irregolare) · 4 scaglia (quadratino che ruota)
 *        'k:<nome>' una delle 62 forme dipinte dell'atlante Kenney (CC0, docs/ASSET-FATE.md):
 *        fumo, fiamme, magia, scintille, cerchi, fendenti, vortici… ruotano piano su se stesse.
 */
import * as THREE from 'three';

const CAP = 4096;
export const SHAPE = { soft: 0, bubble: 1, spark: 2, smoke: 3, flake: 4 };
/* atlante 8×8 (public/fate/textures/fx/kenney-particles.webp): forma 10 + indice della cella */
export const ATLAS_NAMES = ["smoke_01","smoke_02","smoke_03","smoke_04","smoke_05","smoke_06","smoke_07","smoke_08","smoke_09","smoke_10","spark_01","spark_02","spark_03","spark_04","spark_05","spark_06","spark_07","flame_01","flame_02","flame_03","flame_04","flame_05","flame_06","fire_01","fire_02","magic_01","magic_02","magic_03","magic_04","magic_05","circle_01","circle_02","circle_03","circle_04","circle_05","light_01","light_02","light_03","scorch_01","scorch_02","scorch_03","slash_01","slash_02","slash_03","slash_04","twirl_01","twirl_02","twirl_03","trace_01","trace_02","trace_03","trace_04","star_01","star_04","star_06","star_08","symbol_01","symbol_02","dirt_01","dirt_02","flare_01","scratch_01"];
ATLAS_NAMES.forEach((n, i) => { SHAPE['k:' + n] = 10 + i; });
let atlasTex = null;
function atlas() {
  if (!atlasTex) {
    atlasTex = new THREE.TextureLoader().load('/fate/textures/fx/kenney-particles.webp');
    atlasTex.colorSpace = THREE.NoColorSpace;
    atlasTex.generateMipmaps = true;
    atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  return atlasTex;
}

const vert = /* glsl */`
  uniform float uTime; uniform float uScale;
  attribute vec3 aVel; attribute vec4 aCol0; attribute vec4 aCol1;
  attribute vec4 aLife;   // nascita, durata, misura iniziale, misura finale
  attribute vec4 aPhys;   // gravità, attrito, turbolenza, forma
  attribute float aSeed;
  varying vec4 vCol; varying float vShape; varying float vK; varying float vSeed;
  void main() {
    float age = uTime - aLife.x;
    float k = age / aLife.y;
    if (age < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
    float d = max(aPhys.y, 0.0001);
    float ed = (1.0 - exp(-d * age)) / d;
    vec3 p = position + aVel * ed;
    p.y -= 0.5 * aPhys.x * age * age;
    /* turbolenza morbida, diversa per ogni particella */
    float s = aSeed * 17.0;
    p += aPhys.z * vec3(sin(age * 2.3 + s) + 0.5 * sin(age * 5.1 + s * 1.7), 0.6 * sin(age * 1.7 + s * 2.3), cos(age * 2.1 + s * 0.7) + 0.5 * sin(age * 4.3 + s)) * min(age, 1.0);
    p.y = max(p.y, 0.004);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float size = mix(aLife.z, aLife.w, k);
    gl_PointSize = size * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
    vCol = mix(aCol0, aCol1, k);
    float fin = clamp(age / 0.06, 0.0, 1.0);
    vCol.a *= fin * (1.0 - smoothstep(0.55, 1.0, k));
    vShape = aPhys.w; vK = k; vSeed = aSeed;
  }`;

const frag = /* glsl */`
  uniform sampler2D uAtlas;
  varying vec4 vCol; varying float vShape; varying float vK; varying float vSeed;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r = length(q) * 2.0;
    float a;
    if (vShape > 9.5) {
      /* forma dipinta dall'atlante: ruota piano, il verso dipende dal seme */
      float cell = vShape - 10.0;
      float an = (vSeed - 0.5) * 6.283 + vK * (vSeed - 0.5) * 2.5;
      vec2 w = mat2(cos(an), -sin(an), sin(an), cos(an)) * q + 0.5;
      if (w.x < 0.0 || w.y < 0.0 || w.x > 1.0 || w.y > 1.0) discard;
      vec2 uv = (vec2(mod(cell, 8.0), floor(cell / 8.0)) + vec2(w.x, w.y)) / 8.0;
      a = min(1.0, texture2D(uAtlas, vec2(uv.x, 1.0 - uv.y)).r * 2.2);
    }
    else if (vShape < 0.5) a = pow(max(0.0, 1.0 - smoothstep(0.0, 1.0, r)), 1.6);
    else if (vShape < 1.5) {
      /* bolla: bordo lucido, interno quasi trasparente, riflesso in alto a sinistra */
      float rim = smoothstep(0.62, 0.86, r) * (1.0 - smoothstep(0.86, 1.0, r));
      float hl = 1.0 - smoothstep(0.0, 0.22, length(q - vec2(-0.16, 0.16)));
      a = rim + 0.12 * (1.0 - r) + hl * 0.9;
      if (r > 1.0) a = 0.0;
    }
    else if (vShape < 2.5) a = pow(max(0.0, 1.0 - r), 3.0) + 0.6 * pow(max(0.0, 1.0 - r * 2.5), 2.0);
    else if (vShape < 3.5) {
      float n = hash(floor(gl_PointCoord * 6.0) + vSeed * 31.0);
      a = (1.0 - smoothstep(0.25, 1.0, r)) * (0.75 + 0.25 * n);
    } else {
      /* scaglia: quadratino ruotato, bordi netti */
      float an = vSeed * 6.283 + vK * 9.0;
      vec2 w = mat2(cos(an), -sin(an), sin(an), cos(an)) * q;
      a = step(abs(w.x), 0.28) * step(abs(w.y), 0.18 + 0.1 * vSeed);
    }
    a *= vCol.a;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vCol.rgb, a);
  }`;

function makeLayer(blending) {
  const g = new THREE.BufferGeometry();
  const attr = (n) => new THREE.BufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', attr(3));
  g.setAttribute('aVel', attr(3));
  g.setAttribute('aCol0', attr(4));
  g.setAttribute('aCol1', attr(4));
  g.setAttribute('aLife', attr(4));
  g.setAttribute('aPhys', attr(4));
  g.setAttribute('aSeed', attr(1));
  /* tutte morte all'inizio */
  const life = g.attributes.aLife.array;
  for (let i = 0; i < CAP; i++) { life[i * 4] = -1e6; life[i * 4 + 1] = 1; }
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uAtlas: { value: atlas() } },
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = blending === THREE.AdditiveBlending ? 45 : 44;
  return { pts, head: 0, dirty: false };
}

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);
const pickRange = (v) => (Array.isArray(v) ? rnd(v[0], v[1]) : v);

export class GpuParticles {
  constructor() {
    this.add = makeLayer(THREE.AdditiveBlending);
    this.norm = makeLayer(THREE.NormalBlending);
    this.time = 0;
    this.group = new THREE.Group();
    this.group.add(this.norm.pts, this.add.pts);
  }

  /**
   * Emette un gruppo di particelle.
   * o: { n, at: Vector3, spawn: 'point'|'disc'|'sphere'|'ring'|'box', radius, box: [x,y,z],
   *      dir: Vector3 (direzione media), spread (0..1), speed: [a,b], vel: fn(i) → [x,y,z] (sovrascrive),
   *      life: [a,b], size: [a,b], sizeEnd (moltiplicatore), color: [hex, hex], colorEnd: hex|null,
   *      alpha, alphaEnd, gravity, drag, turb, shape, layer: 'add'|'norm', delay: [a,b] }
   */
  emit(o) {
    const L = o.layer === 'norm' ? this.norm : this.add;
    const g = L.pts.geometry;
    const P = g.attributes.position.array; const V = g.attributes.aVel.array;
    const C0 = g.attributes.aCol0.array; const C1 = g.attributes.aCol1.array;
    const LF = g.attributes.aLife.array; const PH = g.attributes.aPhys.array; const SD = g.attributes.aSeed.array;
    const at = o.at ?? new THREE.Vector3();
    const dir = o.dir ? o.dir.clone().normalize() : new THREE.Vector3(0, 1, 0);
    const spread = o.spread ?? 1;
    const shape = SHAPE[o.shape ?? 'soft'] ?? 0;
    for (let i = 0; i < (o.n ?? 20); i++) {
      const j = L.head; L.head = (L.head + 1) % CAP;
      /* posizione di partenza */
      let x = at.x; let y = at.y; let z = at.z;
      const R = o.radius ?? 0.2;
      if (o.spawn === 'disc') { const a = Math.random() * 6.283; const d = Math.sqrt(Math.random()) * R; x += Math.cos(a) * d; z += Math.sin(a) * d * (o.squash ?? 1); }
      else if (o.spawn === 'ring') { const a = Math.random() * 6.283; x += Math.cos(a) * R; z += Math.sin(a) * R * (o.squash ?? 1); }
      else if (o.spawn === 'sphere') { const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.cbrt(Math.random()) * R); x += v.x; y += Math.abs(v.y) * 0.6; z += v.z; }
      else if (o.spawn === 'box') { const b = o.box ?? [1, 0, 1]; x += rnd(-b[0], b[0]) / 2; y += rnd(-b[1], b[1]) / 2; z += rnd(-b[2], b[2]) / 2; }
      else { x += rnd(-0.02, 0.02); z += rnd(-0.02, 0.02); }
      /* velocità: direzione media con apertura, oppure funzione */
      let vx; let vy; let vz;
      if (o.vel) [vx, vy, vz] = o.vel(i, x - at.x, z - at.z);
      else {
        const rd = new THREE.Vector3().randomDirection();
        const d = dir.clone().lerp(rd, spread).normalize();
        const sp = pickRange(o.speed ?? [0.5, 1]);
        vx = d.x * sp; vy = d.y * sp; vz = d.z * sp;
        if (o.radialSpeed) { const rx = x - at.x; const rz = z - at.z; const l = Math.hypot(rx, rz) || 1; const rs = pickRange(o.radialSpeed); vx += (rx / l) * rs; vz += (rz / l) * rs; }
      }
      P[j * 3] = x; P[j * 3 + 1] = y; P[j * 3 + 2] = z;
      V[j * 3] = vx; V[j * 3 + 1] = vy; V[j * 3 + 2] = vz;
      const cols = o.color ?? ['#ffffff', '#ffffff'];
      tmpA.set(cols[0]).lerp(tmpB.set(cols[1] ?? cols[0]), Math.random());
      const a0 = o.alpha ?? 1;
      C0[j * 4] = tmpA.r; C0[j * 4 + 1] = tmpA.g; C0[j * 4 + 2] = tmpA.b; C0[j * 4 + 3] = a0;
      if (o.colorEnd) tmpA.set(o.colorEnd);
      C1[j * 4] = tmpA.r; C1[j * 4 + 1] = tmpA.g; C1[j * 4 + 2] = tmpA.b; C1[j * 4 + 3] = o.alphaEnd ?? a0;
      const s0 = pickRange(o.size ?? [0.05, 0.1]);
      LF[j * 4] = this.time + pickRange(o.delay ?? 0); LF[j * 4 + 1] = pickRange(o.life ?? [0.6, 1.2]);
      LF[j * 4 + 2] = s0; LF[j * 4 + 3] = s0 * (o.sizeEnd ?? 1);
      PH[j * 4] = o.gravity ?? 0; PH[j * 4 + 1] = o.drag ?? 0; PH[j * 4 + 2] = o.turb ?? 0; PH[j * 4 + 3] = shape;
      SD[j] = Math.random();
    }
    L.dirty = true;
  }

  /** Un fotogramma: dt di scena, scala dei punti (pixel per unità a distanza 1) */
  update(dt, scale) {
    this.time += dt;
    for (const L of [this.add, this.norm]) {
      const u = L.pts.material.uniforms;
      u.uTime.value = this.time;
      u.uScale.value = scale;
      if (L.dirty) {
        for (const a of Object.values(L.pts.geometry.attributes)) a.needsUpdate = true;
        L.dirty = false;
      }
    }
  }

  dispose() {
    for (const L of [this.add, this.norm]) { L.pts.geometry.dispose(); L.pts.material.dispose(); }
  }
}
