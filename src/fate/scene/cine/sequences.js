/**
 * fate/scene/cine/sequences.js — Le sequenze cinematiche delle carte (regia, tempi, effetti).
 *
 * Ogni sequenza è una funzione (api) che programma "battute" nel tempo della sequenza
 * (secondi, rallentatore escluso; con le animazioni rapide il tempo scorre più in fretta).
 * L'api è descritta in CineDirector.jsx: at, env, focus, emit, add, anim, light, sound,
 * synth, label, banner, suppress, knight, args.
 *
 * Prototipi (docs/ANIMAZIONI-CARTE.md):
 *   W015 Pugnale Arrugginito  — comune, 1.6 s  — la lama arrugginita si pianta nel nemico
 *   I064 Tossina del Drago    — rara, 2.6 s    — l'occhio del drago si apre, mira e scaglia il veleno
 *   K010 Ragnar Lugubre       — epica, 3.0 s   — schianto, ruggito, teschio viola sul nemico
 *   K013 Velkan il Distruttore — leggendaria, 3.8 s — cade come una meteora, il tavolo si spacca
 * Più le piccole sequenze degli effetti nel tempo (tick del Tetano e della Tossina, Devastazione).
 */
import * as THREE from 'three';
import { rustDagger, cardStain, dragonEye, venomDrop, shockwave, groundCracks, sigil, shards, cardProxy, ease } from './fxMeshes';
import { cardFace, cardBack } from '../cardFaces';
import { CINE } from './runtime';
import { t as tr } from '../../../i18n';
import { CARD_SEQUENCES } from './cards';
import { attack } from './attack';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp01((t - a) / (b - a));

/* ═══════ W015 — Pugnale Arrugginito (Tetano) ═══════ */
function W015(api) {
  const { by } = api.args;
  const e = by === 1 ? 2 : 1;
  const T = api.knight(e);
  const top = T.clone().setY(0.03);
  api.suppress(e, 'tetano');
  api.focus(T);
  api.env('push', 0.13, { at: 0, attack: 0.4, hold: 0.55, release: 0.55 });
  api.env('vignette', 0.3, { at: 0, attack: 0.3, hold: 0.9, release: 0.5 });
  api.sound('weapon', { volume: 0.9 });
  api.synth('scrape', { pitch: 0.8, vol: 0.16, dur: 0.35 });
  api.light({ pos: api.showcasePos(), color: '#ff8a3a', peak: 3, attack: 0.08, release: 0.5 });
  api.emit({ n: 26, at: api.showcasePos().add(V(0, -0.2, -0.3)), spawn: 'disc', radius: 0.35, layer: 'norm', shape: 'flake', color: ['#6a2e0e', '#3a1a08'], speed: [0.1, 0.35], dir: V(0, -1, -0.6), spread: 0.6, gravity: 1.5, life: [0.8, 1.3], size: [0.02, 0.04] });

  /* il pugnale prende forma sopra il nemico, punta in giù */
  const dagger = api.add(rustDagger());
  const d = dagger.obj;
  d.rotation.set(Math.PI, 0, 0.18);
  const hover = T.clone().setY(1.75);
  d.position.copy(hover);
  const tipDepth = 0.62 * 1.9 * 0.6;           // quanto della lama resta sopra la carta all'impatto
  let shakeAmp = 0;
  api.anim((t, dt) => {
    /* 0 → 0.15: niente · 0.15 → 0.45 appare (scaglie che si ricompongono) · 0.45 → 0.58 si alza (carica) */
    if (t < 0.15) { dagger.setDissolve(1); return true; }
    if (t < 0.58) {
      dagger.setDissolve(1 - ease.out(seg(t, 0.15, 0.45)));
      const k = ease.inOut(seg(t, 0.4, 0.58));
      d.position.y = lerp(hover.y, hover.y + 0.18, k);
      d.rotation.y += dt * 1.8 * (1 - k);
      d.rotation.z = lerp(0.18, 0.04, k);
    } else if (t < 0.7) {
      /* affondo */
      const k = ease.in(seg(t, 0.58, 0.7));
      d.position.y = lerp(hover.y + 0.18, tipDepth, k);
      d.rotation.z = lerp(0.04, 0, k);
    } else if (t < 0.98) {
      /* piantato: vibra e si ferma */
      shakeAmp = Math.max(0, 0.06 * (1 - seg(t, 0.7, 0.95)));
      d.position.y = tipDepth;
      d.rotation.z = Math.sin(t * 70) * shakeAmp;
      d.rotation.x = Math.PI + Math.cos(t * 63) * shakeAmp * 0.6;
    } else {
      /* si sbriciola in ruggine */
      d.rotation.z = 0;
      const k = seg(t, 0.98, 1.4);
      dagger.setDissolve(k);
      if (k > 0 && k < 1 && Math.random() < 0.6) {
        api.emit({ n: 3, at: d.position.clone().add(V(0, 0.25 + Math.random() * 0.4, 0)), spawn: 'disc', radius: 0.06, layer: 'norm', shape: 'flake', color: ['#7a3410', '#3a1a08'], speed: [0.05, 0.2], gravity: 1.8, life: [0.6, 1.0], size: [0.02, 0.035] });
      }
      return k < 1;
    }
    return true;
  });

  api.at(0.5, () => { api.env('slow', 0.65, { attack: 0.06, hold: 0.24, release: 0.32 }); api.synth('whoosh', { from: 2600, to: 420, dur: 0.22, vol: 0.3 }); });
  api.at(0.7, () => {
    api.env('shake', 0.5, { attack: 0.01, release: 0.4, punch: true });
    api.env('aberr', 0.35, { attack: 0.01, release: 0.45, punch: true });
    api.env('bloom', 0.5, { attack: 0.02, release: 0.6, punch: true });
    api.flash('#ff9a4a', 0.12, 0.22);
    api.light({ pos: top.clone().setY(0.6), color: '#ff7a2a', peak: 6, attack: 0.01, release: 0.7, punch: true });
    api.sound('hitHeavy', { volume: 0.7 });
    api.synth('stab', { vol: 0.55 });
    api.synth('ring', { f: 3150, vol: 0.045, dur: 1.5, at: 0.12 });
    api.emit({ n: 48, at: top.clone().setY(0.1), shape: 'spark', color: ['#fff0c0', '#ff9a3a'], colorEnd: '#ff4a0a', dir: V(0, 1, 0), spread: 0.85, speed: [1.5, 3.4], gravity: 6, drag: 1.5, life: [0.3, 0.6], size: [0.03, 0.055] });
    api.emit({ n: 80, at: top, spawn: 'disc', radius: 0.12, layer: 'norm', shape: 'flake', color: ['#6a2e0e', '#3a1a08'], radialSpeed: [0.4, 1.2], dir: V(0, 1, 0), spread: 0.5, speed: [0.6, 1.4], gravity: 3, drag: 0.6, turb: 0.08, life: [0.9, 1.6], size: [0.025, 0.06] });
    api.emit({ n: 22, at: top, spawn: 'disc', radius: 0.15, layer: 'norm', shape: 'smoke', color: ['#5a2a10', '#3a1c0a'], alpha: 0.5, dir: V(0, 1, 0), spread: 0.8, speed: [0.2, 0.5], drag: 1.2, turb: 0.15, life: [1.0, 1.6], size: [0.18, 0.4], sizeEnd: 2.2 });
    const stain = api.add(cardStain({ mode: 'rust', origin: [0.5, 0.5], scale: api.knightScale }), { persistFade: 0.4 });
    stain.obj.position.copy(top);
    api.anim((t) => { stain.u.uGrow.value = ease.out(clamp01(t / 0.9)); return true; });
  });
  api.at(1.0, () => api.label({ pos: T, title: tr('cine.tetanus'), sub: tr('cine.tetanusSub'), color: '#e8925a', icon: 'skull' }));
}

/* ═══════ I064 — Tossina del Drago ═══════ */
function I064(api) {
  const { by } = api.args;
  const e = by === 1 ? 2 : 1;
  const T = api.knight(e);
  const top = T.clone().setY(0.03);
  /* l'occhio si apre accanto alla carta (che si è fatta da parte), mira e scaglia il veleno */
  const P0 = by === 1 ? V(0.75, 2.6, 0.7) : V(-0.75, 2.6, 0.7);
  api.suppress(e, 'tossina');
  api.focus(P0.clone().lerp(T, 0.2));
  api.sound('item', { volume: 0.8 });
  api.synth('drone', { f: 49, dur: 2.3, vol: 0.1 });
  api.synth('bubbles', { n: 8, dur: 0.55, vol: 0.1 });
  const IMPACT = 1.22;
  const orbLight = api.light({ pos: P0.clone().add(V(0, 0, 0.25)), color: '#7aff3a', peak: 3.5, attack: 0.5, hold: 0.55, release: 0.35 });

  /* il fumo si raccoglie, poi dal fumo si apre l'occhio del drago */
  api.emit({ n: 26, at: P0, spawn: 'sphere', radius: 0.4, layer: 'norm', shape: 'smoke', color: ['#12240a', '#1c3010'], alpha: 0.6, radialSpeed: [-0.25, -0.1], turb: 0.12, life: [0.9, 1.4], size: [0.25, 0.45], sizeEnd: 1.6 });
  api.emit({ n: 18, at: P0, spawn: 'sphere', radius: 0.5, color: ['#b6ff5a', '#5ac81a'], alpha: 0.7, radialSpeed: [-0.4, -0.15], life: [0.5, 0.8], size: [0.015, 0.03] });
  const eye = api.add(dragonEye());
  const o = eye.obj;
  o.position.copy(P0);
  const EYE = 0.9;
  o.scale.setScalar(EYE);
  const right = V(), up = V(), d = V();
  api.anim((t) => {
    o.lookAt(api.cameraPos());
    const fade = seg(t, 0, 0.16) * (1 - seg(t, 1.12, 1.4));
    eye.u.uAlpha.value = fade;
    o.scale.setScalar(EYE * (0.92 + 0.08 * ease.out(seg(t, 0, 0.5))));
    /* la fessura si accende, poi le palpebre si schiudono piano (con un attimo di esitazione) */
    eye.u.uSeam.value = seg(t, 0.05, 0.2) * (1 - seg(t, 0.95, 1.08));
    const open = 0.18 * ease.out(seg(t, 0.18, 0.34)) + 0.82 * ease.inOut(seg(t, 0.4, 0.68));
    const close = ease.in(seg(t, 1.0, 1.2));
    eye.u.uOpen.value = open * (1 - close);
    /* la pupilla, larga al buio, cerca il bersaglio e si stringe a fessura (con un piccolo rimbalzo) */
    right.setFromMatrixColumn(o.matrixWorld, 0).normalize();
    up.setFromMatrixColumn(o.matrixWorld, 1).normalize();
    d.copy(T).sub(o.position);
    const look = ease.inOut(seg(t, 0.62, 0.82));
    const lx = d.dot(right), ly = d.dot(up), ll = Math.hypot(lx, ly) || 1;
    eye.u.uLook.value.set((lx / ll) * look, (ly / ll) * look * 0.7);
    const f = seg(t, 0.74, 0.9);
    eye.u.uFocus.value = Math.min(1.08, ease.back(f)) * (1 - 0.15 * Math.sin(seg(t, 0.9, 1.1) * Math.PI));
    if (t > 0.3 && t < 1.15 && Math.random() < 0.35) {
      api.emit({ n: 1, at: o.position.clone().add(V((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.4, 0)), layer: 'norm', shape: 'smoke', color: ['#16300c', '#22401a'], alpha: 0.4, speed: [0.02, 0.08], turb: 0.1, life: [0.8, 1.2], size: [0.15, 0.25], sizeEnd: 2 });
    }
    return t < 1.45;
  });
  api.at(0.2, () => { api.synth('hiss', { dur: 0.6, vol: 0.05 }); api.synth('scrape', { dur: 0.5, vol: 0.12, pitch: 0.6 }); });
  api.at(0.4, () => {
    api.synth('rumble', { dur: 0.9, vol: 0.12 });
    api.env('vignette', 0.45, { attack: 0.35, hold: 1.4, release: 0.5 });
    api.env('desat', 0.25, { attack: 0.35, hold: 1.4, release: 0.5 });
    api.env('push', 0.12, { attack: 0.4, hold: 0.25, release: 0.3 });
  });
  /* lo sguardo si fissa sul bersaglio: un colpo secco, la camera si gira verso di lui */
  api.at(0.78, () => {
    api.synth('stab', { vol: 0.2 });
    api.env('aberr', 0.3, { attack: 0.02, release: 0.3, punch: true });
    api.light({ pos: P0.clone().add(V(0, 0, 0.3)), color: '#c8ff5a', peak: 4, attack: 0.02, release: 0.35, punch: true });
  });

  /* dalla palpebra inferiore si forma una goccia di veleno, che parte verso il nemico */
  const drop = api.add(venomDrop());
  const g = drop.obj;
  g.visible = false;
  const curve = new THREE.QuadraticBezierCurve3(V(), V(), T.clone().setY(0.28));
  api.at(0.86, () => {
    g.visible = true;
    const start = P0.clone().add(up.clone().multiplyScalar(-0.13 * EYE * 1.4)).add(V(0, 0, 0.05));
    curve.v0.copy(start);
    curve.v1.copy(start.clone().lerp(T, 0.5).setY(Math.max(start.y, 0.8) + 0.45));
  });
  api.at(0.9, () => {
    api.focus(T);
    api.env('push', 0.16, { attack: 0.3, hold: 0.55, release: 0.5 });
    api.synth('whoosh', { from: 500, to: 1900, dur: 0.38, vol: 0.28 });
  });
  api.anim((t) => {
    if (t < 0.86) return true;
    if (t < 0.96) {
      g.position.copy(curve.v0).add(V(0, -0.03 * seg(t, 0.86, 0.96), 0));
      g.scale.set(0.035, 0.05, 0.035).multiplyScalar(ease.out(seg(t, 0.86, 0.96)));
      return true;
    }
    const k = ease.in(seg(t, 0.96, IMPACT));
    const p2 = curve.getPoint(k);
    g.position.copy(p2);
    g.scale.set(0.035, 0.035 * (1 + 0.8 * k), 0.035);
    orbLight.pos.copy(p2);
    api.emit({ n: 2, at: p2, spawn: 'sphere', radius: 0.03, layer: 'norm', shape: 'smoke', color: ['#1c3a10', '#2a4a14'], alpha: 0.5, speed: [0.02, 0.08], turb: 0.06, life: [0.5, 0.8], size: [0.06, 0.12], sizeEnd: 2.2 });
    api.emit({ n: 3, at: p2, spawn: 'sphere', radius: 0.03, color: ['#c8ff6a', '#6ae01a'], speed: [0.03, 0.15], gravity: 2, life: [0.3, 0.55], size: [0.015, 0.03] });
    return k < 1;
  });
  api.at(IMPACT, () => {
    g.visible = false;
    api.env('slow', 0.7, { attack: 0.04, hold: 0.24, release: 0.36 });
    api.env('shake', 0.35, { attack: 0.01, release: 0.32, punch: true });
    api.env('aberr', 0.6, { attack: 0.01, release: 0.55, punch: true });
    api.env('bloom', 0.4, { attack: 0.02, release: 0.8, punch: true });
    api.flash('#7aff3a', 0.06, 0.2);
    api.light({ pos: top.clone().setY(0.6), color: '#6aff2a', peak: 4.5, attack: 0.01, release: 0.8, punch: true });
    api.sound('hit', { volume: 0.5 });
    api.synth('splash', { vol: 0.5 });
    api.synth('hiss', { dur: 1.3, vol: 0.11, at: 0.05 });
    const ring = api.add(shockwave({ color: '#6aff2a', radius: 0.95, dur: 0.6, width: 0.1 }));
    ring.obj.position.copy(top);
    api.emit({ n: 130, at: top.clone().setY(0.1), color: ['#d8ff6a', '#7ae01a'], colorEnd: '#2a6a0a', dir: V(0, 1, 0), spread: 0.8, speed: [1.2, 2.8], gravity: 5, drag: 0.6, life: [0.5, 0.9], size: [0.025, 0.05] });
    api.emit({ n: 60, at: top, spawn: 'disc', radius: 0.42, squash: 1.4, shape: 'bubble', color: ['#c6ff7a', '#8aff3a'], alpha: 0.9, dir: V(0, 1, 0), spread: 0.15, speed: [0.12, 0.42], turb: 0.05, life: [0.7, 1.4], size: [0.05, 0.12], sizeEnd: 1.45, delay: [0, 0.6] });
    api.emit({ n: 40, at: top, spawn: 'disc', radius: 0.35, layer: 'norm', shape: 'smoke', color: ['#234d12', '#1a3a0c'], colorEnd: '#0e1a08', alpha: 0.62, radialSpeed: [0.3, 0.7], dir: V(0, 1, 0), spread: 0.4, speed: [0.05, 0.2], drag: 0.8, turb: 0.2, life: [1.4, 2.1], size: [0.3, 0.6], sizeEnd: 2.6 });
    api.emit({ n: 12, at: top.clone().setY(0.15), spawn: 'disc', radius: 0.3, color: ['#5aff2a', '#3ac81a'], alpha: 0.18, speed: [0.05, 0.2], life: [0.8, 1.2], size: [0.4, 0.7] });
    const stain = api.add(cardStain({ mode: 'toxic', origin: [0.5, 0.5], scale: api.knightScale }), { persistFade: 0.4 });
    stain.obj.position.copy(top);
    let pulse = 0;
    api.anim((t, dt) => {
      stain.u.uGrow.value = ease.out(clamp01(t / 0.7));
      pulse = Math.max(0, pulse - dt * 3);
      for (const at of [0.38, 0.68, 0.98]) if (t >= at && t - dt < at) pulse = 1;
      stain.u.uPulse.value = pulse;
      return true;
    });
  });
  /* tre battiti: i tre turni di veleno */
  [1.58, 1.86, 2.14].forEach((at, i) => api.at(at, () => {
    api.synth('heartbeat', { vol: 0.32 });
    api.light({ pos: top.clone().setY(0.5), color: '#6aff2a', peak: 5, attack: 0.04, release: 0.3 });
    api.emit({ n: 12, at: top, spawn: 'disc', radius: 0.4, squash: 1.4, shape: 'bubble', color: ['#c6ff7a', '#8aff3a'], speed: [0.15, 0.4], dir: V(0, 1, 0), spread: 0.1, life: [0.6, 1.0], size: [0.04, 0.09], sizeEnd: 1.4 });
    if (i === 0) api.label({ pos: T, title: tr('cine.toxin'), sub: tr('cine.toxinSub'), color: '#9aff5a', icon: 'flask' });
  }));
}

/* ═══════ K010 — Ragnar Lugubre: ingresso e Terrore ═══════ */
function K010(api) {
  const { p, card } = api.args;
  const e = p === 1 ? 2 : 1;
  const K = api.knight(p);
  const E = api.knight(e);
  api.focus(K);
  api.env('dim', 0.45, { at: 0, attack: 0.5, hold: 2.0, release: 0.5 });
  api.env('vignette', 0.55, { at: 0, attack: 0.5, hold: 2.0, release: 0.5 });
  api.env('push', 0.15, { at: 0, attack: 0.8, hold: 0.4, release: 0.3 });
  api.synth('drone', { f: 41, dur: 3.0, vol: 0.15 });
  api.synth('rumble', { dur: 2.4, vol: 0.22 });
  api.emit({ n: 40, at: K, spawn: 'disc', radius: 0.7, squash: 1.3, layer: 'norm', shape: 'smoke', color: ['#2a1240', '#1a0a28'], alpha: 0.55, radialSpeed: [0.05, 0.15], dir: V(0, 1, 0), spread: 0.3, speed: [0.02, 0.08], turb: 0.2, life: [2.0, 2.8], size: [0.35, 0.6], sizeEnd: 1.8, delay: [0, 0.6] });
  api.emit({ n: 30, at: K, spawn: 'disc', radius: 0.8, color: ['#b070ff', '#7a3aff'], alpha: 0.6, dir: V(0, 1, 0), spread: 0.3, speed: [0.1, 0.3], turb: 0.06, life: [1.5, 2.2], size: [0.02, 0.04], delay: [0, 0.8] });

  /* la carta arriva dal mazzo, si gira e resta sospesa: poi si schianta */
  const proxy = api.add(cardProxy({ front: cardFace(card), back: cardBack(), emissive: '#8a4aff' }));
  const c = proxy.obj;
  const from = api.deckPos(p).setY(0.06);
  const H = K.clone().add(V(0, 1.25, p === 1 ? 0.25 : 0.35));
  const under = api.light({ pos: K.clone().add(V(0, 0.4, 0.3)), color: '#9a5aff', peak: 6, attack: 0.5, hold: 0.3, release: 0.2 });
  void under;
  api.anim((t) => {
    if (t < 0.8) {
      const k = ease.out(seg(t, 0, 0.8));
      c.position.lerpVectors(from, H, k);
      c.position.y += Math.sin(k * Math.PI) * 0.4;
      c.rotation.set(lerp(0, 0.75, k), 0, lerp(Math.PI, 0, ease.inOut(k)));
      return true;
    }
    if (t < 0.98) {
      const k = ease.in(seg(t, 0.8, 0.98));
      c.position.lerpVectors(H, K.clone().setY(0.02), k);
      c.rotation.set(lerp(0.75, 0, k), 0, 0);
      return true;
    }
    c.position.copy(K).setY(0.02);
    c.rotation.set(0, 0, 0);
    /* il ruggito fa pulsare la carta di viola */
    proxy.front.emissiveIntensity = 0.45 * Math.exp(-Math.pow((t - 1.45) / 0.35, 2));
    return true;
  });
  api.at(0.98, () => {
    api.env('shake', 0.45, { attack: 0.01, release: 0.35, punch: true });
    api.sound('fall', { volume: 0.7 });
    api.synth('boom', { vol: 0.55, depth: 0.8, tail: 0.9 });
    api.emit({ n: 50, at: K.clone().setY(0.03), spawn: 'ring', radius: 0.55, squash: 1.3, layer: 'norm', shape: 'smoke', color: ['#3a2c3a', '#2a1e2a'], alpha: 0.5, radialSpeed: [0.8, 1.6], dir: V(0, 1, 0), spread: 0.2, speed: [0.05, 0.2], drag: 2, life: [0.8, 1.3], size: [0.15, 0.3], sizeEnd: 2 });
    const r1 = api.add(shockwave({ color: '#1a0a28', dark: true, radius: 2.0, dur: 0.8, width: 0.2 }));
    r1.obj.position.copy(K).setY(0.012);
    const r2 = api.add(shockwave({ color: '#9050ef', radius: 2.0, dur: 0.7, width: 0.06 }));
    r2.obj.position.copy(K).setY(0.014);
  });
  /* il ruggito */
  api.at(1.2, () => {
    api.synth('roar', { dur: 1.3, vol: 0.55 });
    api.sound('quake', { volume: 0.45 });
    CINE.shakeHz = 2.4;
    api.env('shake', 0.9, { attack: 0.1, hold: 0.55, release: 0.4 });
    api.env('push', 0.2, { attack: 0.25, hold: 0.35, release: 0.4 });
    api.env('radial', 0.8, { attack: 0.1, hold: 0.45, release: 0.4 });
    api.env('aberr', 0.7, { attack: 0.1, hold: 0.4, release: 0.5 });
    api.env('zoom', 4, { attack: 0.15, hold: 0.4, release: 0.5 });
    api.env('bloom', 0.5, { attack: 0.1, hold: 0.5, release: 0.5 });
    const dir = E.clone().sub(K).normalize().setY(0.15);
    api.emit({ n: 90, at: K.clone().setY(0.3), spawn: 'sphere', radius: 0.25, color: ['#c080ff', '#7a3aff'], dir, spread: 0.35, speed: [2, 3.6], drag: 1.2, life: [0.6, 1.0], size: [0.025, 0.05] });
  });
  [1.2, 1.45].forEach((at) => api.at(at, () => {
    const r = api.add(shockwave({ color: '#7a3aef', radius: 3.0, dur: 1.0, width: 0.045 }));
    r.obj.position.copy(K).setY(0.016);
  }));
  api.at(1.75, () => { CINE.shakeHz = 1; api.focus(E); api.env('push', 0.2, { attack: 0.35, hold: 0.55, release: 0.4 }); });
  /* il teschio viola appare sul nemico e ci si tuffa dentro */
  api.at(1.85, () => {
    const sk = api.add(sigil({ icon: 'skull', tone: '#b07cff', glow: '#9a50ff', size: 0.85 }));
    const s = sk.obj;
    const base = E.clone().add(V(0, 1.1, e === 2 ? 0.25 : 0.1));
    api.synth('whoosh', { from: 1400, to: 180, dur: 0.6, vol: 0.25 });
    api.synth('ring', { f: 466, vol: 0.035, dur: 1.0 });
    api.env('bloom', 0.8, { attack: 0.2, hold: 0.6, release: 0.5 });
    const sl = api.light({ pos: base, color: '#a060ff', peak: 7, attack: 0.25, hold: 0.45, release: 0.3 });
    api.anim((t) => {
      s.lookAt(api.cameraPos());
      if (t < 0.6) {
        sk.u.uDis.value = 1 - ease.out(clamp01(t / 0.35));
        s.scale.setScalar(lerp(0.7, 1.05, ease.back(clamp01(t / 0.4))));
        s.position.copy(base).add(V(0, Math.sin(t * 6) * 0.03, 0));
        return true;
      }
      const k = ease.in(seg(t, 0.6, 0.85));
      s.position.lerpVectors(base, E.clone().setY(0.12), k);
      s.scale.setScalar(lerp(1.05, 0.55, k));
      sk.u.uDis.value = k * 0.9;
      sl.pos.copy(s.position);
      return k < 1;
    });
  });
  api.at(2.7, () => {
    api.sound('hit', { volume: 0.5 });
    api.env('desat', 0.3, { attack: 0.03, release: 0.5, punch: true });
    api.env('shake', 0.25, { attack: 0.01, release: 0.3, punch: true });
    api.emit({ n: 60, at: E.clone().setY(0.15), spawn: 'sphere', radius: 0.15, color: ['#d090ff', '#8a4aff'], dir: V(0, 1, 0), spread: 1, speed: [0.8, 1.6], drag: 2, life: [0.4, 0.8], size: [0.025, 0.05] });
    api.emit({ n: 25, at: E.clone().setY(0.05), spawn: 'disc', radius: 0.3, layer: 'norm', shape: 'smoke', color: ['#1a0a28', '#2a1240'], alpha: 0.6, dir: V(0, 1, 0), spread: 0.5, speed: [0.1, 0.3], turb: 0.12, life: [0.9, 1.4], size: [0.25, 0.45], sizeEnd: 2 });
    api.label({ pos: E, title: tr('cine.terror'), sub: tr('cine.terrorSub'), color: '#c08aff', icon: 'skull' });
  });
}

/* ═══════ K013 — Velkan il Distruttore: ingresso da leggenda ═══════ */
function K013(api) {
  const { p, card } = api.args;
  const K = api.knight(p);
  const ground = K.clone().setY(0.011);
  api.focus(K.clone().setY(0.2));
  api.env('dim', 0.75, { at: 0, attack: 0.6, hold: 2.8, release: 0.5 });
  api.env('vignette', 0.65, { at: 0, attack: 0.6, hold: 2.8, release: 0.5 });
  api.env('letterbox', 1, { at: 0, attack: 0.5, hold: 2.9, release: 0.5 });
  api.env('desat', 0.25, { at: 0, attack: 0.5, hold: 0.7, release: 0.6 });
  api.env('push', 0.2, { at: 0, attack: 1.15, hold: 0.25, release: 0.6 });
  api.synth('heartbeat', { vol: 0.5, at: 0.1 });
  api.synth('heartbeat', { vol: 0.55, at: 0.85 });
  api.synth('rumble', { dur: 1.4, vol: 0.28 });
  api.synth('riser', { dur: 0.8, vol: 0.22, at: 0.45 });

  const cracks = api.add(groundCracks({ size: 3.6 }));
  cracks.obj.position.copy(ground);
  api.emit({ n: 60, at: K.clone().setY(0.03), spawn: 'disc', radius: 0.6, shape: 'spark', color: ['#ff9a3a', '#ff5a1a'], colorEnd: '#a01a00', dir: V(0, 1, 0), spread: 0.25, speed: [0.2, 0.6], turb: 0.1, life: [1.0, 1.8], size: [0.02, 0.04], delay: [0, 0.9] });

  /* la meteora: la carta cade dall'alto avvolta nel fuoco */
  const proxy = api.add(cardProxy({ front: cardFace(card), back: cardBack(), emissive: '#ff5a10' }));
  const c = proxy.obj;
  const M0 = K.clone().add(V(-2.6, 5.5, -2.0));
  const land = K.clone().setY(0.02);
  c.position.copy(M0);
  c.visible = false;
  const fire = api.light({ pos: M0, color: '#ff8a2a', peak: 12, attack: 0.3, hold: 0.5, release: 0.6 });
  api.anim((t) => {
    /* crepe che respirano prima dell'impatto, poi calore che si spegne */
    if (t < 1.25) { cracks.u.uReveal.value = 0.18 * ease.out(seg(t, 0, 0.9)); cracks.u.uHeat.value = 0.25 + 0.05 * Math.sin(t * 7); }
    else {
      cracks.u.uReveal.value = lerp(0.18, 1.0, ease.out(seg(t, 1.25, 1.6)));
      cracks.u.uHeat.value = t < 1.35 ? 1 : lerp(1, 0.35, seg(t, 1.35, 3.0)) * (1 - seg(t, 3.2, 3.8));
      cracks.u.uAlpha.value = 1 - seg(t, 3.3, 3.8);
    }
    if (t < 0.5) return true;
    c.visible = true;
    if (t < 1.25) {
      const k = ease.in(seg(t, 0.5, 1.25));
      c.position.lerpVectors(M0, land, k);
      c.rotation.set(lerp(-0.9, 0, k), lerp(0.6, 0, k), lerp(-0.5, 0, k));
      proxy.front.emissiveIntensity = 0.85;
      fire.pos.copy(c.position).add(V(0, 0.3, 0));
      const p0 = c.position.clone();
      api.emit({ n: 4, at: p0, spawn: 'sphere', radius: 0.28, color: ['#ffb050', '#ff6a1a'], colorEnd: '#3a0600', alpha: 0.45, speed: [0.05, 0.3], life: [0.25, 0.45], size: [0.12, 0.26], sizeEnd: 0.25 });
      api.emit({ n: 2, at: p0, spawn: 'sphere', radius: 0.3, layer: 'norm', shape: 'smoke', color: ['#1a1210', '#2a1e18'], alpha: 0.5, speed: [0.02, 0.1], life: [0.8, 1.2], size: [0.2, 0.35], sizeEnd: 2.2 });
      api.emit({ n: 4, at: p0, spawn: 'sphere', radius: 0.35, shape: 'spark', color: ['#ffd080', '#ff7a20'], colorEnd: '#a01a00', speed: [0.2, 0.8], gravity: 2, life: [0.4, 0.8], size: [0.02, 0.04] });
      return true;
    }
    c.position.copy(land);
    c.rotation.set(0, 0, 0);
    proxy.front.emissiveIntensity = lerp(0.85, 0.12, seg(t, 1.25, 3.0)) * (1 - seg(t, 3.2, 3.8));
    return true;
  });
  api.at(0.55, () => api.synth('whoosh', { from: 200, to: 3200, dur: 0.7, vol: 0.5 }));
  api.at(1.1, () => api.env('slow', 0.75, { attack: 0.1, hold: 0.32, release: 0.45 }));
  /* L'IMPATTO */
  api.at(1.25, () => {
    api.flash('#ffc890', 0.5, 0.28);
    api.env('bloom', 0.85, { attack: 0.01, release: 1.2, punch: true });
    api.env('aberr', 1.0, { attack: 0.01, release: 0.8, punch: true });
    api.env('radial', 0.6, { attack: 0.01, release: 0.6, punch: true });
    api.env('shake', 1.3, { attack: 0.01, release: 1.4, punch: true });
    api.env('zoom', 5, { attack: 0.01, release: 1.0, punch: true });
    api.light({ pos: K.clone().setY(0.6), color: '#ff8a2a', peak: 11, attack: 0.01, release: 1.6, punch: true });
    api.synth('boom', { vol: 1, depth: 0.8, tail: 2 });
    api.sound('fall', { volume: 1 });
    api.sound('quake', { volume: 0.8 });
    api.sound('hitHeavy', { volume: 0.8 });
    api.synth('rumble', { dur: 2.4, vol: 0.5, at: 0.1 });
    api.synth('shatter', { vol: 0.22, at: 0.05 });
    const w1 = api.add(shockwave({ color: '#ffb060', radius: 3.6, dur: 0.9, width: 0.14 }));
    w1.obj.position.copy(ground).setY(0.016);
    const w2 = api.add(shockwave({ color: '#1a0c06', dark: true, radius: 3.2, dur: 1.2, width: 0.25 }));
    w2.obj.position.copy(ground).setY(0.014);
    api.emit({ n: 450, at: K.clone().setY(0.1), spawn: 'disc', radius: 0.3, shape: 'spark', color: ['#fff0b0', '#ffa030'], colorEnd: '#ff3000', dir: V(0, 1, 0), spread: 0.75, speed: [2, 5.5], gravity: 4.5, drag: 0.9, life: [0.6, 1.5], size: [0.02, 0.05] });
    api.emit({ n: 40, at: K.clone().setY(0.2), spawn: 'sphere', radius: 0.3, color: ['#ffb060', '#ff5010'], colorEnd: '#300800', alpha: 0.5, dir: V(0, 1, 0), spread: 1, speed: [0.6, 1.5], drag: 2, life: [0.35, 0.6], size: [0.3, 0.55], sizeEnd: 1.6 });
    api.emit({ n: 120, at: K.clone().setY(0.05), spawn: 'ring', radius: 0.5, squash: 1.2, layer: 'norm', shape: 'smoke', color: ['#3a2a1e', '#2a1e16'], colorEnd: '#1a120c', alpha: 0.7, radialSpeed: [1.5, 3.2], dir: V(0, 1, 0), spread: 0.3, speed: [0.1, 0.4], drag: 1.6, turb: 0.15, life: [1.2, 2.0], size: [0.25, 0.5], sizeEnd: 2.4 });
    api.emit({ n: 90, at: K.clone().setY(0.1), spawn: 'disc', radius: 0.4, layer: 'norm', shape: 'flake', color: ['#2a1a10', '#4a3020'], dir: V(0, 1, 0), spread: 0.6, speed: [1.5, 4], gravity: 7, life: [1.0, 1.6], size: [0.04, 0.09] });
  });
  api.at(1.6, () => { api.focus(K.clone().setY(0.6)); api.env('push', 0.1, { attack: 0.5, hold: 1.3, release: 0.5 }); });
  api.at(1.9, () => {
    api.banner({ title: card.name, sub: tr('cine.legendary'), color: '#ffcf6a' });
    api.emit({ n: 80, at: K.clone().setY(0.03), spawn: 'disc', radius: 1.2, squash: 1.2, shape: 'spark', color: ['#ff9a3a', '#ff5a1a'], colorEnd: '#a01a00', dir: V(0, 1, 0), spread: 0.3, speed: [0.3, 0.8], turb: 0.1, life: [1.2, 2.0], size: [0.02, 0.04], delay: [0, 1.5] });
  });
}

/* ═══════ Piccole sequenze degli effetti nel tempo ═══════ */
function tick_tetano(api) {
  const T = api.knight(api.args.target);
  api.emit({ n: 30, at: T.clone().setY(0.05), spawn: 'disc', radius: 0.35, layer: 'norm', shape: 'flake', color: ['#6a2e0e', '#3a1a08'], dir: V(0, 1, 0), spread: 0.5, speed: [0.4, 1.0], gravity: 3, life: [0.7, 1.2], size: [0.025, 0.05] });
  api.emit({ n: 10, at: T.clone().setY(0.05), spawn: 'disc', radius: 0.3, layer: 'norm', shape: 'smoke', color: ['#5a2a10', '#3a1c0a'], alpha: 0.45, speed: [0.1, 0.3], turb: 0.1, life: [0.8, 1.2], size: [0.18, 0.32], sizeEnd: 2 });
  api.synth('scrape', { vol: 0.1, pitch: 0.7, dur: 0.25 });
  api.sound('hit', { volume: 0.3 });
  api.label({ pos: T, title: `−${api.args.n ?? 1} DEF`, sub: tr('cine.tetanus'), color: '#e8925a', small: true });
}

function tick_tossina(api) {
  const T = api.knight(api.args.target);
  api.emit({ n: 30, at: T.clone().setY(0.04), spawn: 'disc', radius: 0.42, squash: 1.4, shape: 'bubble', color: ['#c6ff7a', '#8aff3a'], dir: V(0, 1, 0), spread: 0.15, speed: [0.15, 0.45], life: [0.6, 1.1], size: [0.04, 0.1], sizeEnd: 1.4 });
  api.emit({ n: 40, at: T.clone().setY(0.1), color: ['#d8ff6a', '#7ae01a'], dir: V(0, 1, 0), spread: 0.7, speed: [0.6, 1.4], gravity: 4, life: [0.4, 0.7], size: [0.02, 0.04] });
  api.light({ pos: T.clone().setY(0.5), color: '#6aff2a', peak: 6, attack: 0.04, release: 0.5 });
  api.synth('bubbles', { n: 10, dur: 0.6, vol: 0.12 });
  api.synth('hiss', { dur: 0.6, vol: 0.07 });
  api.label({ pos: T, title: `−${api.args.n ?? 2} DEF`, sub: tr('cine.toxin'), color: '#9aff5a', small: true });
}

function devastate(api) {
  const { by, target } = api.args;
  const K = api.knight(by);
  const at = api.handPos(target);
  const w = api.add(shockwave({ color: '#ffa040', radius: 4, dur: 0.6, width: 0.1 }));
  w.obj.position.copy(K).setY(0.016);
  api.sound('hitHeavy', { volume: 0.7 });
  api.synth('shatter', { vol: 0.4, at: 0.15 });
  api.env('shake', 0.4, { attack: 0.01, release: 0.4, punch: true, at: 0.15 });
  api.env('aberr', 0.4, { attack: 0.01, release: 0.4, punch: true, at: 0.15 });
  api.at(0.15, () => {
    const sh = api.add(shards({ texture: cardBack(), scale: target === 1 ? 1.15 : 0.9, dir: V(0, 0.5, target === 1 ? -1 : 1) }));
    sh.obj.position.copy(at);
    sh.obj.rotation.set(target === 1 ? 1.12 : -0.4, 0, 0);
    api.emit({ n: 120, at, spawn: 'sphere', radius: 0.3, shape: 'spark', color: ['#fff0b0', '#ffa030'], colorEnd: '#ff3000', speed: [1, 3], gravity: 3, drag: 1, life: [0.5, 1.0], size: [0.02, 0.045] });
    api.light({ pos: at, color: '#ff9a3a', peak: 8, attack: 0.01, release: 0.7, punch: true });
    api.label({ pos: at, title: tr('cine.devastate'), sub: api.args.target_card ?? '', color: '#ffae5a', icon: 'swords' });
  });
}

export const SEQUENCES = { ...CARD_SEQUENCES, W015, I064, K010, K013, tick_tetano, tick_tossina, devastate, attack };
