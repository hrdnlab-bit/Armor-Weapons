/**
 * fate/scene/cine/sottrai.js — Sottrai (I046, leggendaria): un buco nero si apre al centro del tavolo e
 * inghiotte, una per una, le carte che l'avversario tiene in mano.
 *
 *  0,00  il tavolo si fa buio, il buco si apre davanti al ventaglio nemico (sempre sull'asse del tavolo)
 *  0,35  le carte vere tremano e si accendono di viola ai bordi, fili di fumo corrono verso il buco
 *  0,80  ogni carta è strappata dal ventaglio, vola con un arco, si gira verso la camera e viene risucchiata:
 *        si allunga, si avvita, brucia; a ogni carta un colpo e un lampo dell'anello
 *  fine  il buco implode; il sigillo "non attacchi" scende su chi l'ha giocata
 *
 * Le carte che si vedono partire sono quelle vere: la mano dell'avversario (OpponentModel) e la tua (Hand)
 * dichiarano i loro oggetti in motion.js, qui se ne copia la posa e si nasconde l'originale.
 */
import * as THREE from 'three';
import { ease, shockwave } from './fxMeshes';
import { blackHole, voidCard } from './voidMeshes';
import { cardFace, cardBack } from '../cardFaces';
import { handCards, handHidden, showHand } from './motion';
import { ctx, V, seg, clamp01, lerp, say, sigilDive, mood, punch, repelled } from './families';

const VIOLET = '#b07cff';

/** Posa (posizione, rotazione, scala) delle carte nella mano del giocatore p */
function poses(api, p, n) {
  const real = Object.entries(handCards[p]).filter(([, o]) => o?.parent).map(([slot, o]) => {
    o.updateWorldMatrix(true, false);
    const at = new THREE.Vector3(); const q = new THREE.Quaternion(); const s = new THREE.Vector3();
    o.matrixWorld.decompose(at, q, s);
    return { slot: Number(slot), at, q, s: s.x };
  });
  if (real.length) return real.slice(0, Math.max(n, 0));
  /* telefono: la mano nemica è fuori dall'inquadratura, le sue carte si affacciano dal bordo alto, coperte */
  const k = api.knight(p);
  return Array.from({ length: n }, (_, i) => {
    const o = i - (n - 1) / 2;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -o * 0.12));
    return { slot: i, at: V(k.x + o * 0.52, 0.9 + i * 0.01, k.z - 0.72 + Math.abs(o) * 0.05), q, s: 0.85, drop: true };
  });
}

export function sottrai(api, P) {
  const c = ctx(api);
  api.focus(c.en.clone().setY(0.4));
  api.sound('item', { volume: 0.5 });
  if (c.blocked) { mood(api, { dim: 0.35, vig: 0.4, push: 0.1, hold: 1 }); repelled(api, c, 0.5, c.en); return; }

  const END = c.dur;
  const n = c.fx.find((e) => e.key === 'wipe')?.n ?? 0;
  const list = poses(api, c.foe, n);
  const step = Math.min(0.42, 1.3 / Math.max(1, list.length - 1));
  const TEAR = 0.8; const FLY = 0.5; const SWALLOW = 0.42;
  const CLOSE = Math.min(END - 0.95, TEAR + Math.max(0, list.length - 1) * step + FLY + SWALLOW + 0.08);

  /* il buco sta sempre sull'asse del tavolo, tra la mano colpita e il suo Cavaliere, rivolto alla camera */
  const H = V(0, 0, 0);
  if (api.phone) H.set(c.en.x, 1.1, c.en.z + (c.foe === 2 ? 0.1 : -0.05));
  else if (c.foe === 2) H.set(0, 1.25, -1.25);
  else H.set(0, 2.1, 1.35);
  const cam = api.cameraPos();
  const axis = cam.clone().sub(H).normalize();
  const face = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(cam, H, V(0, 1, 0)));
  /* carta rivolta alla camera: il dorso se è dell'avversario (coperta), la faccia se è tua */
  const toCam = face.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
  if (c.foe === 2) toCam.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI));
  const size = api.phone ? 0.8 : 1.3;
  const right = V(1, 0, 0).applyQuaternion(face); const up = V(0, 1, 0).applyQuaternion(face);

  api.env('letterbox', 1, { at: 0, attack: 0.35, hold: END - 1, release: 0.5 });
  api.env('dim', 0.5, { at: 0, attack: 0.4, hold: CLOSE - 0.3, release: 0.6 });
  api.env('vignette', 0.5, { at: 0, attack: 0.4, hold: CLOSE - 0.3, release: 0.6 });
  api.env('push', 0.12, { at: 0, attack: 0.8, hold: CLOSE - 0.8, release: 0.6 });
  api.synth('drone', { f: 34, dur: CLOSE + 0.3, vol: 0.2 });
  api.synth('rumble', { dur: CLOSE, vol: 0.2 });

  /* ── il buco si apre, si nutre, implode ── */
  const bh = api.add(blackHole({ color: VIOLET, radius: size }));
  bh.obj.position.copy(H); bh.obj.quaternion.copy(face);
  let feed = 0;
  api.anim((t, dt) => {
    feed = Math.max(0, feed - dt * 3.2);
    const open = ease.out(seg(t, 0.05, 0.6));
    const shut = ease.in(seg(t, CLOSE, CLOSE + 0.28));
    bh.obj.scale.setScalar(Math.max(0.001, open * (1 - shut) * (1 + feed * 0.14 + Math.sin(t * 5) * 0.012)));
    bh.u.uFeed.value = feed; bh.u.uA.value = t < CLOSE + 0.28 ? 1 : 0;
    /* polvere di luce che spiraleggia verso il centro, uguale da ogni lato */
    if (t > 0.15 && t < CLOSE - 0.1) {
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2; const r = size * (0.95 + Math.random() * 0.35);
        const p = H.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
        const inw = H.clone().sub(p).multiplyScalar(1.5).addScaledVector(right, -Math.sin(a) * 0.9).addScaledVector(up, Math.cos(a) * 0.9);
        api.emit({ n: 1, at: p, shape: 'spark', color: [VIOLET, '#f0e0ff'], vel: () => [inw.x, inw.y, inw.z], drag: 0.2, life: [0.4, 0.6], size: [0.015, 0.035], sizeEnd: 0.2 });
      }
    }
    return t < CLOSE + 0.35;
  });
  const glow = api.light({ pos: H.clone().addScaledVector(axis, 0.4), color: VIOLET, peak: 7, attack: 0.5, hold: CLOSE - 0.5, release: 0.3 });
  void glow;

  /* ── le carte ── */
  const cards = list.map((q, i) => {
    const mine = c.foe === 1 ? api.doomed?.[q.slot] : null;
    const pr = api.add(voidCard({ front: mine ? cardFace(mine) : cardBack(), back: cardBack(), color: VIOLET }));
    pr.obj.position.copy(q.at); pr.obj.quaternion.copy(q.q); pr.obj.scale.setScalar(q.s);
    pr.obj.visible = false;
    pr.u.uHole.value.copy(H); pr.u.uAxis.value.copy(axis);
    return { ...q, pr, i, t0: TEAR + i * step };
  });
  const base = V(0, 0, 0);
  api.at(0.35, () => {
    for (const k of cards) { handHidden[c.foe].add(k.slot); k.pr.obj.visible = true; }
    api.synth('riser', { dur: 0.9, vol: 0.16 });
  });
  api.anim((t) => {
    for (const k of cards) {
      const o = k.pr.obj; const u = k.pr.u;
      if (t < 0.35 || k.gone) continue;
      const x = t - k.t0;
      if (x < 0) {
        /* tremano nella mano, tirate verso il buco; sul telefono intanto si affacciano dall'alto */
        const f = seg(t, 0.35, k.t0);
        u.uGlow.value = ease.out(f);
        base.copy(H).sub(k.at).normalize().multiplyScalar(0.05 * f);
        const j = 0.012 * f;
        o.position.copy(k.at).add(base).add(V(Math.sin(t * 71 + k.i) * j, Math.sin(t * 83 + k.i * 2) * j, Math.sin(t * 67 + k.i * 3) * j));
        if (k.drop) o.position.z -= (1 - ease.out(seg(t, 0.35, 0.7))) * 1.1;
        if (Math.random() < 0.25) api.emit({ n: 1, at: o.position, spawn: 'sphere', radius: 0.12, layer: 'norm', shape: 'k:smoke_03', color: ['#2a1040', '#12061e'], alpha: 0.5, vel: () => [(H.x - o.position.x) * 1.3, (H.y - o.position.y) * 1.3, (H.z - o.position.z) * 1.3], life: [0.5, 0.7], size: [0.1, 0.18], sizeEnd: 0.4 });
        continue;
      }
      if (!k.torn) {
        k.torn = true; k.from = o.position.clone();
        /* si aprono a raggiera attorno al centro, alternando i lati: l'insieme resta simmetrico */
        const side = (k.i % 2 ? 1 : -1) * (cards.length === 1 ? 0 : 1); const row = Math.floor(k.i / 2);
        k.to = H.clone().addScaledVector(right, side * size * (0.95 + row * 0.12)).addScaledVector(up, size * (cards.length === 1 ? 0.95 : 0.42 - row * 0.5)).addScaledVector(axis, 0.12);
        api.sound('discard', { volume: 0.9 }); api.sound('cardReveal', { volume: 0.6 });
        api.synth('whoosh', { from: 500, to: 1700, dur: 0.4, vol: 0.2 });
        api.emit({ n: 14, at: k.from, spawn: 'sphere', radius: 0.16, color: [VIOLET, '#ffffff'], speed: [0.4, 1.2], drag: 1.5, life: [0.3, 0.6], size: [0.015, 0.035] });
      }
      const f = ease.inOut(clamp01(x / FLY));
      o.position.copy(k.from).lerp(k.to, f).addScaledVector(axis, Math.sin(f * Math.PI) * 0.35);
      o.quaternion.copy(k.q).slerp(toCam, ease.out(clamp01(x / (FLY * 0.9))));
      o.scale.setScalar(lerp(k.s, api.phone ? 0.95 : 1.15, f));
      u.uGlow.value = 1;
      const s = clamp01((x - FLY * 0.86) / SWALLOW);
      u.uPull.value = s; u.uBurn.value = ease.in(s) * 0.85;
      if (s > 0 && s < 1) api.emit({ n: 3, at: o.position.clone().lerp(H, s), spawn: 'sphere', radius: 0.14 * (1 - s), color: [VIOLET, '#8a50e0'], vel: () => { const d = H.clone().sub(o.position).multiplyScalar(1.4); return [d.x, d.y, d.z]; }, life: [0.1, 0.22], size: [0.015, 0.04], sizeEnd: 0.2 });
      if (s >= 1) {
        k.gone = true; o.visible = false; feed = 1;
        punch(api, { shake: 0.28, aberr: 0.3, bloom: 0.1 });
        api.sound('thud', { volume: 0.8 }); api.synth('boom', { vol: 0.34, depth: 0.8, tail: 0.5 });
        /* cenere della carta: schizza dall'anello e ricade */
        api.emit({ n: 26, at: H, spawn: 'sphere', radius: 0.3 * size, shape: 'flake', layer: 'norm', color: ['#6a4a90', '#1c0f2a'], speed: [0.6, 1.8], gravity: 2.4, drag: 1, life: [0.6, 1.0], size: [0.02, 0.05] });
      }
    }
    return cards.some((k) => !k.gone);
  });

  /* ── implosione ── */
  api.at(CLOSE + 0.26, () => {
    punch(api, { shake: 0.5, aberr: 0.5, bloom: 0.5, flash: VIOLET });
    api.synth('boom', { vol: 0.65, depth: 0.7, tail: 1.2 });
    api.env('radial', 0.5, { attack: 0.02, release: 0.45, punch: true });
    api.emit({ n: 110, at: H, spawn: 'sphere', radius: 0.05, shape: 'spark', color: ['#ffffff', VIOLET], colorEnd: '#4a1a8a', speed: [1.4, 4.2], drag: 2.2, life: [0.4, 0.9], size: [0.02, 0.05] });
    const w = api.add(shockwave({ color: VIOLET, radius: api.phone ? 1.3 : 2.2, dur: 0.7, width: 0.05 }));
    w.obj.position.copy(c.en).setY(0.02);
    api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: VIOLET });
    api.label({ pos: c.en, title: P.title, sub: P.sub, color: VIOLET, icon: 'skull' });
  });
  sigilDive(api, { at: Math.min(END - 0.75, CLOSE + 0.35), pos: c.me, icon: 'noSword', tone: '#c0a0ff', glow: VIOLET, size: 0.55, hold: 0.3, dive: 0.2, height: 0.9 });
  api.onFinish(() => showHand(c.foe));
}
