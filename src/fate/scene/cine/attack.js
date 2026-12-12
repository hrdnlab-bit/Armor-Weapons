/**
 * fate/scene/cine/attack.js — L'attacco fra Cavalieri e il fumo colorato per rarità.
 *
 * attack       carica (la carta arretra, si alza, la lama si accende) → scatto con scia →
 *              impatto (fendente, scintille, schegge di metallo, crepe, scossa, fermo immagine) →
 *              contraccolpo del bersaglio e ritorno. Muove le carte vere attraverso `knightMotion`,
 *              quindi non dipende dalla fluidità: anche a pochi fotogrammi al secondo si vede tutto.
 * raritySmoke  fumo cinematico attorno a ogni carta che entra in gioco: argento (comune),
 *              blu (rara), viola (epica), oro (leggendaria), più fitto e lento salendo di rarità.
 */
import * as THREE from 'three';
import { CARD_CATALOG } from '../../../game/data/cardCatalog';
import { t as tr } from '../../../i18n';
import { ease, shockwave, groundCracks, shards } from './fxMeshes';
import { slashArc, mirrorSkin } from './kitMeshes';
import { ATTACK_DUR } from './timing';
import { knightMotion, resetMotion } from './motion';
import { cardFace } from '../cardFaces';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp01((t - a) / (b - a));

const RARITY_OF = new Map(CARD_CATALOG.map((c) => [c.catalogId, c.rarity?.id ?? 'comune']));
export const rarityOf = (card) => RARITY_OF.get(card?.catalogId) ?? 'comune';

/** Colori del fumo: [chiaro, scuro, riflesso luminoso] e quantità */
export const SMOKE = {
  comune: { tint: ['#c9ced6', '#7d848f'], glow: '#dfe6f0', n: 1, life: 1 },
  rara: { tint: ['#5a9bf0', '#1d4590'], glow: '#6ab4ff', n: 1.25, life: 1.1 },
  epica: { tint: ['#b06af2', '#4a1f86'], glow: '#c88aff', n: 1.5, life: 1.2 },
  leggendaria: { tint: ['#f2c552', '#8a5a14'], glow: '#ffdc7a', n: 1.9, life: 1.35 },
};

/**
 * Fumo attorno alla sagoma di una carta.
 * center, w, h: centro e misure della carta · tilt: inclinazione · flat: carta distesa sul tavolo
 * (il fumo si allarga rasoterra e sale) oppure sospesa davanti alla camera (il fumo la avvolge).
 */
export function raritySmoke(api, { rarity, center, w = 0.93, h = 1.41, tilt = 0, flat = true, power = 1 }) {
  const S = SMOKE[rarity] ?? SMOKE.comune;
  const k = S.n * power * (api.phone ? 0.65 : 1);       // sul telefono meno strati: ogni sbuffo costa
  const unit = Math.max(w, h) / 1.41;
  const cos = Math.cos(tilt); const sin = Math.sin(tilt);
  /* punti sul perimetro della carta: il fumo nasce dai bordi, non dal centro */
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.random() * 0.2;
    const m = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const lx = Math.cos(a) * m * w * 0.48; const lz = Math.sin(a) * m * h * 0.48;
    const p = center.clone().add(V(lx, flat ? 0.04 : lz * -sin, flat ? lz : lz * cos));
    const out = V(Math.cos(a), flat ? 0.32 : 0.25, Math.sin(a) * (flat ? 1 : cos));
    /* corpo del fumo */
    api.emit({
      n: Math.max(1, Math.round((flat ? 2 : 1.3) * k)), at: p, spawn: 'sphere', radius: 0.07 * unit, layer: 'norm', shape: `k:smoke_0${1 + (i % 9)}`,
      color: S.tint, colorEnd: S.tint[1], alpha: 0.4, alphaEnd: 0.0, dir: out, spread: 0.28, speed: [0.28 * unit, 0.72 * unit], drag: 1.7, turb: 0.07 * unit,
      life: [0.95 * S.life, 1.7 * S.life], size: [0.2 * unit, 0.38 * unit], sizeEnd: 2.3, delay: [0, 0.14],
    });
    /* velo luminoso dentro il fumo, più leggero */
    if (i % 2 === 0) api.emit({
      n: 1, at: p, layer: 'add', shape: `k:smoke_0${1 + ((i + 4) % 9)}`, color: [S.glow, S.tint[0]], alpha: 0.13, dir: out, spread: 0.2,
      speed: [0.2 * unit, 0.5 * unit], drag: 1.5, turb: 0.08, life: [0.8 * S.life, 1.4 * S.life], size: [0.3 * unit, 0.5 * unit], sizeEnd: 2, delay: [0.03, 0.2],
    });
  }
  /* dalla rarità epica in su: granelli di luce trascinati dal fumo */
  if (S.n >= 1.5) api.emit({ n: Math.round(26 * k), at: center, spawn: 'disc', radius: 0.6 * unit, squash: 1.3, shape: 'spark', color: [S.glow, '#ffffff'], alpha: 0.8, dir: V(0, 1, 0), spread: 0.45, speed: [0.15, 0.5], turb: 0.1, drag: 0.6, life: [0.9, 1.7], size: [0.012, 0.028], delay: [0, 0.4] });
  api.light({ pos: center.clone().add(V(0, flat ? 0.5 : 0.2, flat ? 0 : 0.5)), color: S.glow, peak: 1.6 + S.n, attack: 0.08, hold: 0.15, release: 0.7 });
}

/* ═══════ Attacco ═══════ */
const HIT = 0.5;              // momento dell'impatto
const impactDone = (api) => api.impact?.();

export function attack(api) {
  const { by, target, card, damage = 0, missed = false, back = 0, mirror = false, foe = null, died = false } = api.args;
  const A = api.knight(by); const B = api.knight(target);
  const me = knightMotion[by]; const en = knightMotion[target];
  resetMotion(by); resetMotion(target);
  const dir = Math.sign(B.z - A.z) || -1;               // verso in cui si attacca
  const gap = Math.abs(B.z - A.z);
  const reach = gap * 0.34;                             // si ferma sul bordo del bersaglio: il colpo deve vedersi
  const heavy = damage >= 5;
  const huge = damage >= 9;
  const S = SMOKE[rarityOf(card)];
  const hot = S === SMOKE.comune ? '#ffb46a' : S.glow;
  const ks = (api.knightScale ?? 1.5) / 1.5;
  const strikeAt = B.clone().add(V(0, 0.22, -dir * 0.18));
  const swing = Math.random() < 0.5 ? 1 : -1;

  api.focus(A.clone().lerp(B, 0.62).setY(0.25));
  api.env('push', heavy ? 0.12 : 0.08, { at: 0, attack: 0.35, hold: 0.35, release: 0.5 });
  api.env('vignette', 0.28, { at: 0, attack: 0.3, hold: 0.4, release: 0.5 });

  /* ── carica: la lama si accende, l'energia si raccoglie ── */
  api.synth('riser', { dur: 0.36, vol: 0.12 });
  api.sound('leather', { volume: 0.35 });
  api.light({ pos: A.clone().setY(0.55), color: hot, peak: 3.2, attack: 0.26, hold: 0.06, release: 0.2 });
  api.emit({ n: 26, at: A.clone().setY(0.3), spawn: 'ring', radius: 0.85 * ks, squash: 1.25, shape: 'spark', color: [hot, '#ffffff'], vel: (i, x, z) => [-x * 2.6, 0.25, -z * 2.6], life: [0.22, 0.34], size: [0.02, 0.04] });
  api.emit({ n: 12, at: A.clone().setY(0.04), spawn: 'disc', radius: 0.5 * ks, layer: 'norm', shape: 'k:smoke_05', color: ['#4a3c30', '#2e251e'], alpha: 0.35, dir: V(0, 0.4, -dir), spread: 0.5, speed: [0.15, 0.5], drag: 1.5, life: [0.6, 1.0], size: [0.16, 0.3], sizeEnd: 2 });

  /* ── scatto ── */
  api.at(0.34, () => api.synth('whoosh', { from: 500, to: 3200, dur: 0.18, vol: 0.34 }));

  const arc = api.add(slashArc({ color: hot, radius: 0.95 * ks }));
  arc.obj.position.copy(B).add(V(0, 0.62, -dir * 0.1));
  arc.obj.rotation.set(-dir * -0.18, 0, swing * 0.16);
  arc.obj.scale.set(swing, 1, -dir);

  api.anim((t) => {
    /* pose dell'attaccante: 0 → 0.3 carica · 0.3 → 0.36 attimo fermo · 0.36 → 0.5 scatto · poi ritorno */
    if (t < 0.36) {
      const k = ease.inOut(seg(t, 0, 0.3));
      me.y = 0.52 * k; me.z = -dir * 0.3 * k; me.rx = -dir * 0.34 * k; me.rz = swing * 0.1 * k;
    } else if (t < HIT) {
      const k = ease.in(seg(t, 0.36, HIT));
      me.y = lerp(0.52, 0.34, k); me.z = lerp(-dir * 0.3, dir * reach, k);
      me.rx = lerp(-dir * 0.34, dir * 0.42, k); me.rz = lerp(swing * 0.1, -swing * 0.12, k);
      const p = A.clone().add(V(0, me.y, me.z));
      api.emit({ n: 6, at: p, spawn: 'box', box: [0.8 * ks, 0.05, 0.3], shape: 'k:trace_01', color: [hot, '#ffffff'], alpha: 0.5, dir: V(0, 0.05, -dir), spread: 0.08, speed: [0.4, 1.1], drag: 2, life: [0.18, 0.34], size: [0.12, 0.24], sizeEnd: 0.4 });
      api.emit({ n: 5, at: p, spawn: 'box', box: [0.85 * ks, 0.05, 0.5], shape: 'spark', color: [hot, '#fff4d8'], dir: V(0, 0.3, -dir), spread: 0.35, speed: [0.6, 1.8], gravity: 2, life: [0.25, 0.45], size: [0.015, 0.035] });
    } else {
      /* contraccolpo: la carta rimbalza, si rialza e torna al suo posto */
      const k = ease.inOut(seg(t, HIT + 0.1, 1.16));
      const bump = Math.sin(seg(t, HIT, HIT + 0.2) * Math.PI) * 0.1;
      me.y = lerp(0.34, 0, ease.in(seg(t, 0.8, 1.16))) + bump + Math.sin(k * Math.PI) * 0.16;
      me.z = lerp(dir * reach, 0, k) - dir * bump * 0.6;
      me.rx = lerp(dir * 0.42, 0, ease.out(seg(t, HIT, 1.0))); me.rz = lerp(-swing * 0.12, 0, k);
    }
    /* il bersaglio: spinto indietro e scosso, oppure si scansa */
    if (t >= HIT - (missed ? 0.08 : 0)) {
      const u = t - HIT;
      if (missed) {
        const k = Math.sin(seg(t, HIT - 0.08, HIT + 0.62) * Math.PI);
        en.x = swing * 0.5 * k; en.y = 0.16 * k; en.rz = -swing * 0.16 * k;
      } else {
        const f = (huge ? 1.5 : heavy ? 1.15 : 0.75) * Math.exp(-u * 5.2);
        en.z = dir * 0.2 * f * Math.min(1, u / 0.03);
        en.x = Math.sin(u * 62) * 0.035 * f;
        en.y = 0.1 * f * Math.abs(Math.sin(u * 14));
        en.rx = dir * 0.2 * f; en.rz = swing * Math.sin(u * 38) * 0.07 * f;
      }
    }
    /* il fendente disegna la scia della lama */
    arc.u.uK.value = seg(t, HIT - 0.07, HIT + 0.1);
    arc.u.uA.value = t < HIT - 0.08 ? 0 : 1 - seg(t, HIT + 0.08, HIT + 0.3);
    return t < ATTACK_DUR - 0.03;
  });

  /* ── impatto ── */
  api.at(HIT, () => {
    impactDone(api);
    if (missed) {
      api.synth('whoosh', { from: 2600, to: 400, dur: 0.35, vol: 0.3 });
      api.emit({ n: 26, at: B.clone().setY(0.25), spawn: 'disc', radius: 0.5 * ks, layer: 'norm', shape: 'k:smoke_02', color: ['#9aa2b0', '#5a6272'], alpha: 0.4, dir: V(swing, 0.3, 0), spread: 0.5, speed: [0.3, 0.9], drag: 1.4, turb: 0.12, life: [0.6, 1.1], size: [0.22, 0.42], sizeEnd: 2 });
      api.label({ pos: B, title: tr('cine.missed'), sub: '', color: '#cfd6e4', small: true });
      return;
    }
    const pw = huge ? 1.5 : heavy ? 1.15 : damage > 0 ? 0.8 : 0.45;
    /* fermo immagine: un battito di rallentatore sul contatto */
    api.env('slow', heavy ? 0.82 : 0.6, { attack: 0.01, hold: heavy ? 0.05 : 0.03, release: 0.1 });
    api.env('shake', 0.42 * pw, { attack: 0.01, release: 0.36, punch: true });
    api.env('aberr', 0.3 * pw, { attack: 0.01, release: 0.35, punch: true });
    api.env('bloom', (api.phone ? 0.07 : 0.14) * pw, { attack: 0.01, release: 0.45, punch: true });
    if (heavy) { api.env('radial', 0.16 * pw, { attack: 0.01, release: 0.22, punch: true }); api.flash('#ffe2b8', 0.04, 0.14); }
    api.synth('stab', { vol: 0.35 * pw });
    if (heavy) api.synth('boom', { vol: 0.32 * pw, depth: 0.7, tail: 0.5 });
    api.synth('ring', { f: 2600 + Math.random() * 900, vol: 0.035, dur: 0.9, at: 0.02 });
    api.light({ pos: strikeAt.clone().setY(0.55), color: '#ffd9a0', peak: (api.phone ? 2.6 : 4.6) * pw, attack: 0.01, release: 0.4, punch: true });
    /* lampo, scintille in ventaglio, schegge di metallo, polvere che si alza dal tavolo */
    api.emit({ n: 2, at: strikeAt.clone().setY(0.4), shape: 'k:flare_01', color: ['#fff3d8', hot], alpha: 0.6, speed: [0, 0.01], life: [0.1, 0.16], size: [0.7 * pw, 0.95 * pw], sizeEnd: 1.4 });
    api.emit({ n: Math.round(85 * pw), at: strikeAt, spawn: 'box', box: [0.5 * ks, 0.05, 0.1], shape: 'spark', color: ['#fff4d0', '#ff9a3a'], colorEnd: '#ff3a0a', dir: V(0, 0.75, dir), spread: 0.55, speed: [1.6, 4.2], gravity: 6.5, drag: 1.4, life: [0.3, 0.75], size: [0.018, 0.048] });
    api.emit({ n: Math.round(26 * pw), at: strikeAt, spawn: 'box', box: [0.4 * ks, 0.05, 0.1], shape: 'k:trace_02', color: ['#ffffff', hot], alpha: 0.9, dir: V(0, 0.5, dir), spread: 0.6, speed: [1.2, 3], drag: 2.4, life: [0.16, 0.3], size: [0.14, 0.3], sizeEnd: 0.3 });
    api.emit({ n: Math.round(30 * pw), at: strikeAt, layer: 'norm', shape: 'flake', color: ['#d8dbe2', '#6e727c'], dir: V(0, 1, dir * 0.8), spread: 0.6, speed: [1, 2.8], gravity: 6, drag: 0.5, life: [0.6, 1.15], size: [0.02, 0.055] });
    api.emit({ n: Math.round(22 * pw), at: B.clone().setY(0.04), spawn: 'ring', radius: 0.6 * ks, squash: 1.3, layer: 'norm', shape: 'k:smoke_06', color: ['#5a4c40', '#33291f'], alpha: 0.42, radialSpeed: [0.5, 1.3], dir: V(0, 1, 0), spread: 0.2, speed: [0.05, 0.25], drag: 2, life: [0.6, 1.1], size: [0.14, 0.28], sizeEnd: 2.2 });
    const w = api.add(shockwave({ color: hot, radius: (heavy ? 1.7 : 1.2) * ks, dur: 0.5, width: 0.06 }));
    w.obj.position.copy(B).setY(0.016);
    if (heavy) {
      const cr = api.add(groundCracks({ size: (huge ? 3 : 2.2) * ks }));
      cr.obj.position.copy(B).setY(0.011);
      api.anim((t) => { cr.u.uReveal.value = ease.out(clamp01(t / 0.16)); cr.u.uHeat.value = 0.9 * (1 - seg(t, 0.1, 0.6)); cr.u.uAlpha.value = 1 - seg(t, 0.45, 0.85); return t < 0.86; });
    }
    if (huge && foe) {
      const sh = api.add(shards({ texture: cardFace(foe), scale: 0.5 * ks, n: 26, power: 1.6, dir: V(0, 0.7, dir) }));
      sh.obj.position.copy(strikeAt).setY(0.16);
    }
    if (died) api.emit({ n: 40, at: B.clone().setY(0.1), spawn: 'disc', radius: 0.45 * ks, layer: 'norm', shape: 'flake', color: ['#3a2a20', '#1a120c'], dir: V(0, 1, 0), spread: 0.5, speed: [0.3, 1], turb: 0.1, gravity: 0.6, life: [0.9, 1.5], size: [0.02, 0.05], delay: [0.1, 0.4] });
    /* danno che torna indietro: lampo argentato dello Specchio o delle Spine */
    if (back > 0) api.at(HIT + 0.14, () => {
      if (mirror) {
        const m = api.add(mirrorSkin({ color: '#dfe4ff', scale: api.knightScale }));
        m.obj.position.copy(B).setY(0.034);
        api.anim((t) => { m.u.uReveal.value = 1.2; m.u.uA.value = Math.sin(clamp01(t / 0.5) * Math.PI) * 0.9; return t < 0.5; });
        api.sound('glassLight', { volume: 0.55 });
      }
      const c = mirror ? '#dfe4ff' : '#ff7a5a';
      api.light({ pos: A.clone().setY(0.6), color: c, peak: 6, attack: 0.02, release: 0.4, punch: true });
      api.emit({ n: 40, at: B.clone().setY(0.3), spawn: 'box', box: [0.6 * ks, 0.05, 0.2], shape: 'k:trace_01', color: ['#ffffff', c], alpha: 0.9, dir: V(0, 0.15, -dir), spread: 0.12, speed: [3.2, 5], life: [0.25, 0.36], size: [0.12, 0.26], sizeEnd: 0.4 });
      api.emit({ n: 36, at: A.clone().setY(0.35), shape: 'spark', color: ['#ffffff', c], dir: V(0, 1, -dir * 0.4), spread: 0.7, speed: [0.8, 2.2], gravity: 5, life: [0.3, 0.6], size: [0.02, 0.04], delay: [0.18, 0.26] });
    });
  });
  /* la carta si riposa sul tavolo */
  api.at(1.16, () => {
    api.sound('place', { volume: 0.45 });
    api.emit({ n: 12, at: A.clone().setY(0.03), spawn: 'ring', radius: 0.55 * ks, squash: 1.3, layer: 'norm', shape: 'k:smoke_04', color: ['#4a3e34', '#2c241d'], alpha: 0.3, radialSpeed: [0.2, 0.5], dir: V(0, 1, 0), spread: 0.2, speed: [0.02, 0.1], drag: 2, life: [0.5, 0.8], size: [0.12, 0.22], sizeEnd: 1.8 });
  });
}
