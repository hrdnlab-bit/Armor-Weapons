/**
 * fate/scene/cine/families.js — Le sequenze delle altre 76 carte, per famiglie.
 *
 * Ogni famiglia è una regia completa (tempi, camera, luce, suono, oggetti 3D, particelle, scritta),
 * e ogni carta la usa con i propri parametri e dettagli (cards.js). Le famiglie:
 *
 *   heal      cure e DEF: la goccia scende, cerchio di rune, colonna di luce, scintille che salgono
 *   energy    PA e pesca: globi d'energia che orbitano attorno al Cavaliere e ci si tuffano
 *   hex       veleni e maledizioni: una scia (sabbia, nebbia, cenere, sangue…) avvolge il nemico, sigillo che affonda
 *   rage      potenziamenti sul proprio Cavaliere a un prezzo: aura rossa, battito, sangue
 *   steal     furti: catena/uncino o mano spettrale che strappa qualcosa al nemico e lo riporta
 *   weapon    armi: l'arma si compone dalle braci, si alza e si pianta nel proprio Cavaliere
 *   shield    scudi: cerchio di rune, cupola a esagoni che sale, un colpo di prova che la fa vibrare
 *   terrain   terreni: il tavolo intero cambia (pioggia, gelo, crepe, nebbia, catene, specchi…)
 *   entrance  ingressi dei Cavalieri, con intensità secondo la rarità
 *
 * I dettagli propri di una carta sono "extra": funzioni (api, ctx) chiamate dentro la famiglia.
 */
import * as THREE from 'three';
import { ease, shockwave, sigil, shards, cardProxy } from './fxMeshes';
import { spectralWeapon, pillar, dome, runeCircle, orb, chainLoop, lightning } from './kitMeshes';
import { cardFace, cardBack } from '../cardFaces';
import { getLang, cardText } from '../../../i18n';
import { CINE_CARDS } from './timing';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const lerp = THREE.MathUtils.lerp;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
/** testo nella lingua attuale: ['italiano', 'english'] oppure una stringa */
export const say = (s) => (Array.isArray(s) ? (getLang() === 'it' ? s[0] : s[1]) : s);
const bell = (t, c, w) => Math.exp(-Math.pow((t - c) / w, 2));

/** Chi gioca, chi subisce, dove sono */
export function ctx(api) {
  const by = api.args.by ?? api.args.p;
  const foe = by === 1 ? 2 : 1;
  const card = api.args.card;
  return {
    by, foe, card,
    me: api.knight(by), en: api.knight(foe),
    sc: api.showcasePos(),
    name: card ? cardText(card.catalogId, 'name', card.name) : '',
    fx: api.args.fx ?? [],
    dur: CINE_CARDS[card?.catalogId]?.dur ?? 2,
    blocked: (api.args.fx ?? []).find((e) => e.key === 'warded' || e.key === 'immune')?.key ?? null,
  };
}

/* ═══════ Mattoni comuni ═══════ */

/** Bezier quadratica tra due punti con un arco in alto */
function arcPoint(a, b, k, h) {
  const m = a.clone().lerp(b, 0.5); m.y += h;
  const u = 1 - k;
  return a.clone().multiplyScalar(u * u).addScaledVector(m, 2 * u * k).addScaledVector(b, k * k);
}

/**
 * Globo che vola da `from` a `to` lasciando una scia, poi chiama onHit.
 * trail: forma delle particelle di scia (anche 'k:…' dell'atlante).
 */
export function bolt(api, { from, to, at = 0, dur = 0.45, arc = 0.6, color = '#ffd27a', core = '#ffffff', size = 0.08, trail = 'k:magic_02', trailColor, trailLayer = 'add', trailN = 3, alpha = 0.85, onHit, sound = true }) {
  api.at(at, () => {
    const o = api.add(orb({ color, core, alpha }));
    o.obj.scale.setScalar(size);
    o.obj.position.copy(from);
    const L = api.light({ pos: from, color, peak: 4, attack: 0.05, hold: dur, release: 0.3 });
    if (sound) api.synth('whoosh', { from: 500, to: 2200, dur: dur * 0.9, vol: 0.16 });
    let hit = false;
    api.anim((t) => {
      const k = ease.inOut(clamp01(t / dur));
      const p = arcPoint(from, to, k, arc);
      o.obj.position.copy(p);
      o.obj.scale.setScalar(size * (1 + 0.25 * Math.sin(t * 30)));
      L.pos.copy(p);
      if (!hit) {
        api.emit({ n: trailN, at: p, spawn: 'sphere', radius: size * 0.8, layer: trailLayer, shape: trail, color: trailColor ?? [color, core], alpha: 0.7, speed: [0.02, 0.12], drag: 1, life: [0.25, 0.5], size: [size * 1.6, size * 2.6], sizeEnd: 0.3 });
      }
      if (k >= 1 && !hit) { hit = true; o.u.uA.value = 0; onHit?.(p); return false; }
      return true;
    });
  });
}

/** Esplosione morbida di luce e scintille in un punto */
export function burst(api, pos, { color = '#ffd27a', color2, n = 60, power = 1, smoke = null, ring = true, light = 6, shape = 'spark', up = 0.6 } = {}) {
  api.emit({ n: Math.round(n * power), at: pos, spawn: 'sphere', radius: 0.12, shape, color: [color, color2 ?? color], colorEnd: color2 ?? color, dir: V(0, 1, 0), spread: up, speed: [0.8 * power, 2.4 * power], gravity: 3, drag: 1.4, life: [0.4, 0.8], size: [0.02, 0.05] });
  api.emit({ n: 10, at: pos, spawn: 'sphere', radius: 0.1, shape: 'k:light_01', color: [color, color], alpha: 0.22, speed: [0.05, 0.2], drag: 2, life: [0.25, 0.45], size: [0.4 * power, 0.7 * power], sizeEnd: 1.6 });
  if (smoke) api.emit({ n: 18, at: pos.clone().setY(0.05), spawn: 'disc', radius: 0.3, layer: 'norm', shape: 'k:smoke_04', color: smoke, alpha: 0.5, dir: V(0, 1, 0), spread: 0.5, speed: [0.1, 0.35], turb: 0.1, life: [0.9, 1.4], size: [0.3, 0.55], sizeEnd: 2 });
  if (ring) { const w = api.add(shockwave({ color, radius: 1.6 * power, dur: 0.7, width: 0.06 })); w.obj.position.copy(pos).setY(0.015); }
  if (light) api.light({ pos: pos.clone().setY(Math.max(0.4, pos.y)), color, peak: light, attack: 0.01, release: 0.6, punch: true });
}

/** Scintille che salgono attorno a un Cavaliere (benedizione, guarigione) */
export function riseAround(api, pos, { color = '#ffe08a', color2, n = 50, radius = 0.6, shape = 'k:star_04', size = [0.05, 0.11], life = [0.9, 1.5], delay = [0, 0.5], speed = [0.35, 0.8], layer = 'add' } = {}) {
  api.emit({ n, at: pos.clone().setY(0.05), spawn: 'disc', radius, squash: 1.35, layer, shape, color: [color, color2 ?? color], dir: V(0, 1, 0), spread: 0.12, speed, drag: 0.3, turb: 0.05, life, size, sizeEnd: 0.4, delay });
}

/** L'Oggetto nemico non ha effetto: cupola che lo respinge e scritta che spiega perché */
function repelled(api, c, at, pos) {
  api.at(at, () => {
    const d = api.add(dome({ color: '#e8d8a0', radius: 0.95 }));
    d.obj.position.copy(pos).setY(0.01);
    api.sound('metalMid', { volume: 0.5 });
    api.synth('ring', { f: 1480, vol: 0.04, dur: 0.9 });
    burst(api, pos.clone().setY(0.35), { color: '#ffe8a8', n: 40, ring: true, light: 5 });
    api.anim((t) => { d.u.uReveal.value = 1.05; d.u.uHit.value = 0; d.u.uA.value = 0.9 * (1 - clamp01(t / 0.6)); return t < 0.6; });
    api.label({ pos, title: say(c.blocked === 'warded' ? ['Respinto!', 'Repelled!'] : ['Immune!', 'Immune!']), sub: say(c.blocked === 'warded' ? ['Le Scaglie annullano la carta', 'The Scales cancel the card'] : ['Azrael ignora questa carta', 'Azrael ignores this card']), color: '#ffe8a8', icon: 'shield' });
  });
}

/** Scritta sopra il Cavaliere */
export function tag(api, at, pos, title, sub, color, icon, small = false) {
  api.at(at, () => api.label({ pos, title: say(title), sub: say(sub), color, icon, small }));
}

/** Sigillo che compare sopra un punto, resta sospeso e ci si tuffa dentro */
export function sigilDive(api, { at, pos, icon = 'skull', tone = '#b07cff', glow = '#9a50ff', size = 0.75, hold = 0.45, dive = 0.25, height = 1.05 }) {
  api.at(at, () => {
    const sk = api.add(sigil({ icon, tone, glow, size }));
    const s = sk.obj;
    const base = pos.clone().add(V(0, height, 0.15));
    const sl = api.light({ pos: base, color: glow, peak: 5, attack: 0.2, hold: hold, release: 0.3 });
    api.synth('ring', { f: 520, vol: 0.03, dur: 0.9 });
    api.anim((t) => {
      s.lookAt(api.cameraPos());
      if (t < hold) {
        sk.u.uDis.value = 1 - ease.out(clamp01(t / 0.3));
        s.scale.setScalar(lerp(0.7, 1.0, ease.back(clamp01(t / 0.35))));
        s.position.copy(base).add(V(0, Math.sin(t * 6) * 0.03, 0));
        return true;
      }
      const k = ease.in(seg(t, hold, hold + dive));
      s.position.lerpVectors(base, pos.clone().setY(0.12), k);
      s.scale.setScalar(lerp(1.0, 0.55, k));
      sk.u.uDis.value = k * 0.9;
      sl.pos.copy(s.position);
      if (k >= 1) {
        api.emit({ n: 40, at: pos.clone().setY(0.12), spawn: 'sphere', radius: 0.15, color: [tone, glow], dir: V(0, 1, 0), spread: 1, speed: [0.6, 1.4], drag: 2, life: [0.4, 0.7], size: [0.025, 0.05] });
        api.sound('hit', { volume: 0.35 });
      }
      return k < 1;
    });
  });
}

/** Globi-statistica che orbitano e si tuffano (PA, ATK, DEF) */
export function orbitIn(api, { at, pos, count = 2, color = '#ffd24a', core = '#fff6c0', radius = 0.55, height = 0.55, spin = 5, stagger = 0.12, dur = 0.9, size = 0.09, from = null, chime = 'glassLight' }) {
  for (let i = 0; i < count; i++) {
    api.at(at + i * stagger, () => {
      const o = api.add(orb({ color, core, alpha: 0.9 }));
      o.obj.scale.setScalar(size);
      const a0 = (i / count) * Math.PI * 2;
      const start = from ? from.clone() : pos.clone().add(V(Math.cos(a0) * radius, height, Math.sin(a0) * radius));
      o.obj.position.copy(start);
      let done = false;
      api.anim((t) => {
        const k = clamp01(t / dur);
        const a = a0 + t * spin;
        const r = radius * (1 - ease.in(seg(k, 0.55, 1)));
        const ring = pos.clone().add(V(Math.cos(a) * r, lerp(height, 0.1, ease.in(seg(k, 0.55, 1))), Math.sin(a) * r * 1.2));
        const p = from ? start.clone().lerp(ring, ease.out(seg(k, 0, 0.4))) : ring;
        o.obj.position.copy(p);
        if (Math.random() < 0.7) api.emit({ n: 1, at: p, shape: 'k:magic_04', color: [color, core], alpha: 0.6, speed: [0.01, 0.05], life: [0.25, 0.45], size: [0.08, 0.14], sizeEnd: 0.2 });
        if (k >= 1 && !done) {
          done = true;
          o.u.uA.value = 0;
          api.emit({ n: 24, at: pos.clone().setY(0.12), spawn: 'disc', radius: 0.12, color: [color, core], dir: V(0, 1, 0), spread: 0.5, speed: [0.5, 1.3], drag: 1.5, life: [0.3, 0.6], size: [0.02, 0.045] });
          api.sound(chime, { volume: 0.35 });
          api.light({ pos: pos.clone().setY(0.4), color, peak: 3, attack: 0.01, release: 0.35, punch: true });
          return false;
        }
        return true;
      });
    });
  }
}

/** Stessi globi al contrario: escono da un Cavaliere e svaniscono o volano altrove */
export function orbitOut(api, { at, pos, count = 1, color = '#ff4a3a', core = '#ffd0c0', to = null, dur = 0.8, size = 0.09, arc = 0.8 }) {
  for (let i = 0; i < count; i++) {
    api.at(at + i * 0.1, () => {
      const o = api.add(orb({ color, core, alpha: 0.9 }));
      o.obj.scale.setScalar(size);
      const a0 = Math.random() * 6.28;
      const lift = pos.clone().add(V(Math.cos(a0) * 0.3, 0.7, Math.sin(a0) * 0.3));
      api.anim((t) => {
        const k = clamp01(t / dur);
        let p;
        if (to) p = k < 0.35 ? pos.clone().setY(0.1).lerp(lift, ease.out(k / 0.35)) : arcPoint(lift, to.clone().setY(0.15), ease.inOut((k - 0.35) / 0.65), arc);
        else p = pos.clone().setY(0.1).lerp(lift, ease.out(k));
        o.obj.position.copy(p);
        o.u.uA.value = to ? 1 : 1 - seg(k, 0.6, 1);
        if (Math.random() < 0.7) api.emit({ n: 1, at: p, shape: 'k:magic_04', color: [color, core], alpha: 0.6, speed: [0.01, 0.05], life: [0.25, 0.45], size: [0.08, 0.14], sizeEnd: 0.2 });
        if (k >= 1) {
          if (to) { api.emit({ n: 20, at: to.clone().setY(0.12), spawn: 'disc', radius: 0.12, color: [color, core], dir: V(0, 1, 0), spread: 0.5, speed: [0.5, 1.2], drag: 1.5, life: [0.3, 0.6], size: [0.02, 0.045] }); api.sound('glassLight', { volume: 0.3 }); }
          o.u.uA.value = 0;
          return false;
        }
        return true;
      });
    });
  }
}

/** Atmosfera iniziale comune: buio, vignetta, spinta della camera */
function mood(api, { dim = 0.3, vig = 0.3, push = 0.1, hold = 1, at = 0 } = {}) {
  if (dim) api.env('dim', dim, { at, attack: 0.35, hold, release: 0.5 });
  if (vig) api.env('vignette', vig, { at, attack: 0.3, hold, release: 0.5 });
  if (push) api.env('push', push, { at, attack: 0.45, hold: hold * 0.6, release: 0.5 });
}

/** Punch d'impatto */
function punch(api, { shake = 0.35, aberr = 0.25, bloom = 0.3, flash = null } = {}) {
  if (shake) api.env('shake', shake, { attack: 0.01, release: 0.35, punch: true });
  if (aberr) api.env('aberr', aberr, { attack: 0.01, release: 0.4, punch: true });
  if (bloom) api.env('bloom', bloom, { attack: 0.02, release: 0.5, punch: true });
  if (flash) api.flash(flash, 0.08, 0.22);
}

/* ═══════════════════════ HEAL ═══════════════════════ */
/**
 * P: { color, color2, title, sub, icon, power (0.6–1.4), target: 'me'|'both', extra(api, c) }
 */
export function heal(api, P) {
  const c = ctx(api);
  const color = P.color ?? '#ffd27a';
  const color2 = P.color2 ?? '#c8f07a';
  const pw = P.power ?? 1;
  const T = c.me;
  api.focus(T.clone().setY(0.3));
  mood(api, { dim: 0.25, vig: 0.25, push: 0.08, hold: 1.0 });
  api.sound('item', { volume: 0.6 });
  api.synth('riser', { dur: 0.5, vol: 0.12 });
  api.light({ pos: c.sc, color, peak: 3, attack: 0.1, release: 0.5 });
  const drop = T.clone().setY(0.2);
  bolt(api, {
    from: c.sc.clone().add(V(0, -0.2, -0.2)), to: drop, at: 0.05, dur: 0.42, arc: 0.5, color, core: '#fffbe8', size: 0.075 * pw, trail: 'k:star_06',
    onHit: () => {},
  });
  api.at(0.47, () => {
    punch(api, { shake: 0.12, aberr: 0, bloom: 0.35 * pw });
    api.sound('bell', { volume: 0.25 });
    api.sound('glassLight', { volume: 0.4 });
    api.synth('ring', { f: 1318, vol: 0.03, dur: 1.4 });
    api.synth('ring', { f: 1976, vol: 0.02, dur: 1.2, at: 0.08 });
    const rc = api.add(runeCircle({ color, radius: 0.85 * Math.sqrt(pw) }));
    rc.obj.position.copy(T).setY(0.013);
    const col = api.add(pillar({ color, height: 1.7 * pw, radius: 0.42 }));
    col.obj.position.copy(T).setY(0.01);
    const w = api.add(shockwave({ color, radius: 1.4, dur: 0.7, width: 0.05 }));
    w.obj.position.copy(T).setY(0.016);
    const L = api.light({ pos: T.clone().setY(0.7), color, peak: 6 * pw, attack: 0.05, hold: 0.5, release: 0.6 });
    void L;
    const life = (c.dur || 1.6) - 0.47;
    api.anim((t) => {
      rc.u.uDraw.value = ease.out(clamp01(t / 0.35));
      rc.u.uA.value = (1 - seg(t, life - 0.45, life)) * 0.9;
      col.u.uA.value = ease.out(clamp01(t / 0.2)) * (1 - seg(t, life - 0.6, life)) * 0.85;
      col.obj.scale.set(1 + 0.08 * Math.sin(t * 9), 1, 1 + 0.08 * Math.sin(t * 9));
      return t < life;
    });
    riseAround(api, T, { color, color2, n: Math.round(55 * pw), shape: 'k:star_04' });
    riseAround(api, T, { color: color2, n: Math.round(30 * pw), shape: 'k:light_02', size: [0.12, 0.22], speed: [0.25, 0.5], life: [0.7, 1.1], delay: [0, 0.3] });
    api.emit({ n: 30, at: T.clone().setY(0.05), spawn: 'ring', radius: 0.5, squash: 1.35, color: [color, '#ffffff'], dir: V(0, 1, 0), spread: 0.05, speed: [1.2, 2.2], drag: 1.2, life: [0.5, 0.9], size: [0.02, 0.04] });
  });
  if (P.extra) P.extra(api, c);
  tag(api, 0.7, T, P.title, P.sub ?? c.name, P.labelColor ?? color, P.icon ?? 'heart');
}

/* ═══════════════════════ ENERGY (PA, pesca) ═══════════════════════ */
/** P: { count, color, core, title, sub, icon, extra } */
export function energy(api, P) {
  const c = ctx(api);
  const color = P.color ?? '#ffcf4a';
  const T = c.me;
  api.focus(T.clone().setY(0.3));
  mood(api, { dim: 0.2, vig: 0.2, push: 0.08, hold: 0.9 });
  api.sound('item', { volume: 0.6 });
  api.synth('riser', { dur: 0.6, vol: 0.14 });
  const n = P.count ?? 2;
  /* i globi escono dalla carta e girano sopra il Cavaliere prima di entrarci */
  orbitIn(api, { at: 0.08, pos: T, count: n, color, core: P.core ?? '#fff6c0', from: c.sc.clone().add(V(0, -0.3, -0.2)), dur: 1.05, spin: 6, stagger: 0.1, size: 0.075, chime: 'glassLight' });
  api.at(0.1, () => {
    const rc = api.add(runeCircle({ color, radius: 0.75 }));
    rc.obj.position.copy(T).setY(0.013);
    api.anim((t) => { rc.u.uDraw.value = ease.out(clamp01(t / 0.6)); rc.u.uA.value = 0.8 * (1 - seg(t, 1.1, 1.45)); return t < 1.45; });
  });
  api.at(1.15, () => {
    punch(api, { shake: 0.1, aberr: 0.1, bloom: 0.35 });
    api.synth('ring', { f: 880, vol: 0.03, dur: 1.0 });
    api.synth('ring', { f: 1320, vol: 0.025, dur: 1.0, at: 0.06 });
    riseAround(api, T, { color, n: 40, shape: 'k:spark_05', size: [0.06, 0.12], delay: [0, 0.2] });
    const w = api.add(shockwave({ color, radius: 1.3, dur: 0.6, width: 0.05 }));
    w.obj.position.copy(T).setY(0.016);
  });
  if (P.extra) P.extra(api, c);
  tag(api, 1.2, T, P.title, P.sub ?? c.name, color, P.icon ?? 'sparkle');
}

/* ═══════════════════════ HEX (veleni, maledizioni sul nemico) ═══════════════════════ */
/**
 * P: { style: 'sand'|'fog'|'dust'|'ash'|'smoke'|'blood'|'grave', color, color2, dark, icon, title, sub,
 *      target: 'foe'|'me', sigilTone, sigilGlow, extra }
 */
const HEX_STYLE = {
  sand: { shape: 'k:dirt_01', layer: 'norm', smoke: 'k:smoke_05', sound: ['leather', 'hiss'] },
  fog: { shape: 'k:smoke_02', layer: 'norm', smoke: 'k:smoke_07', sound: ['hiss', 'drone'] },
  dust: { shape: 'k:smoke_08', layer: 'norm', smoke: 'k:smoke_03', sound: ['hiss', 'whoosh'] },
  ash: { shape: 'k:scorch_02', layer: 'norm', smoke: 'k:smoke_06', sound: ['pot', 'hiss'] },
  smoke: { shape: 'k:smoke_09', layer: 'norm', smoke: 'k:smoke_10', sound: ['hiss', 'bubbles'] },
  blood: { shape: 'k:scorch_01', layer: 'norm', smoke: 'k:smoke_04', sound: ['slice', 'heartbeat'] },
  grave: { shape: 'k:twirl_02', layer: 'add', smoke: 'k:smoke_01', sound: ['hiss', 'drone'] },
};
export function hex(api, P) {
  const c = ctx(api);
  const st = HEX_STYLE[P.style ?? 'smoke'];
  const T = P.target === 'me' ? c.me : c.en;
  const color = P.color ?? '#6a9a2a';
  const color2 = P.color2 ?? color;
  const dark = P.dark ?? '#1a1a14';
  api.focus(T.clone().setY(0.25));
  mood(api, { dim: 0.35, vig: 0.4, push: 0.12, hold: 1.1 });
  api.env('desat', 0.18, { at: 0.3, attack: 0.3, hold: 0.7, release: 0.5 });
  api.sound('item', { volume: 0.55 });
  for (const s of st.sound) {
    if (s === 'hiss') api.synth('hiss', { dur: 1.0, vol: 0.08 });
    else if (s === 'drone') api.synth('drone', { f: 49, dur: 1.6, vol: 0.12 });
    else if (s === 'heartbeat') api.synth('heartbeat', { vol: 0.4, at: 0.6 });
    else if (s === 'bubbles') api.synth('bubbles', { n: 10, dur: 0.9, vol: 0.1, at: 0.4 });
    else if (s === 'whoosh') api.synth('whoosh', { from: 1800, to: 300, dur: 0.6, vol: 0.2 });
    else api.sound(s, { volume: 0.45, delay: 0.1 });
  }
  /* la scia: un emettitore che vola dalla carta al bersaglio */
  const from = c.sc.clone().add(V(0, -0.35, -0.3));
  api.anim((t) => {
    if (t < 0.1) return true;
    const k = ease.inOut(seg(t, 0.1, 0.62));
    const p = arcPoint(from, T.clone().setY(0.35), k, 0.55);
    if (k < 1) {
      api.emit({ n: 3, at: p, spawn: 'sphere', radius: 0.1, layer: st.layer, shape: st.shape, color: [color, color2], alpha: 0.7, speed: [0.05, 0.25], drag: 1.2, turb: 0.1, life: [0.5, 0.9], size: [0.14, 0.28], sizeEnd: 1.8 });
      api.emit({ n: 2, at: p, spawn: 'sphere', radius: 0.12, shape: 'spark', color: [color2, '#ffffff'], alpha: 0.8, speed: [0.1, 0.4], drag: 1, life: [0.3, 0.6], size: [0.015, 0.03] });
    }
    return k < 1;
  });
  /* la nube avvolge il bersaglio e gira */
  api.at(0.6, () => {
    punch(api, { shake: 0.15, aberr: 0.2, bloom: 0.15 });
    api.sound('hit', { volume: 0.3 });
    api.emit({ n: 45, at: T.clone().setY(0.12), spawn: 'ring', radius: 0.55, squash: 1.35, layer: 'norm', shape: st.smoke, color: [color, dark], alpha: 0.6, vel: (i, x, z) => [-z * 1.2 - x * 0.4, Math.random() * 0.25, x * 1.2 - z * 0.4], drag: 0.7, turb: 0.06, life: [1.0, 1.6], size: [0.3, 0.55], sizeEnd: 1.8 });
    api.emit({ n: 35, at: T.clone().setY(0.2), spawn: 'disc', radius: 0.5, squash: 1.3, layer: st.layer, shape: st.shape, color: [color2, color], alpha: 0.8, dir: V(0, 1, 0), spread: 0.4, speed: [0.1, 0.4], turb: 0.12, life: [0.8, 1.3], size: [0.12, 0.24], sizeEnd: 1.5 });
    api.light({ pos: T.clone().setY(0.6), color: color2, peak: 3.5, attack: 0.1, hold: 0.4, release: 0.5 });
  });
  if (c.blocked && T === c.en) { repelled(api, c, 0.72, T); return; }
  sigilDive(api, { at: 0.72, pos: T, icon: P.icon ?? 'skull', tone: P.sigilTone ?? color2, glow: P.sigilGlow ?? color, size: 0.7, hold: 0.42, dive: 0.24 });
  if (P.extra) P.extra(api, c, T);
  tag(api, 1.4, T, P.title, P.sub ?? c.name, P.labelColor ?? color2, P.icon ?? 'skull');
}

/* ═══════════════════════ RAGE (potenziamento a un prezzo, sul proprio Cavaliere) ═══════════════════════ */
/** P: { color, color2, title, sub, icon, gain: {count,color}, loss: {count,color}, extra } */
export function rage(api, P) {
  const c = ctx(api);
  const T = c.me;
  const color = P.color ?? '#ff3a1a';
  api.focus(T.clone().setY(0.3));
  mood(api, { dim: 0.45, vig: 0.5, push: 0.14, hold: 1.4 });
  api.env('desat', 0.2, { at: 0.1, attack: 0.3, hold: 1.0, release: 0.5 });
  api.sound('item', { volume: 0.55 });
  api.synth('heartbeat', { vol: 0.45, at: 0.1 });
  api.synth('heartbeat', { vol: 0.55, at: 0.7 });
  api.synth('drone', { f: 44, dur: 1.8, vol: 0.12 });
  /* il prezzo: escono i globi persi */
  if (P.loss) orbitOut(api, { at: 0.15, pos: T, count: P.loss.count ?? 1, color: P.loss.color ?? '#4ab0ff', core: '#e0f4ff' });
  /* aura rossa che pulsa al ritmo del cuore */
  api.at(0.2, () => {
    const rc = api.add(runeCircle({ color, radius: 0.85 }));
    rc.obj.position.copy(T).setY(0.013);
    const col = api.add(pillar({ color, height: 1.6, radius: 0.5, speed: 2.4 }));
    col.obj.position.copy(T).setY(0.01);
    const life = (c.dur || 2) - 0.2;
    api.anim((t) => {
      const beat = Math.max(bell(t, 0.0, 0.08), bell(t, 0.55, 0.08), bell(t, 1.1, 0.08));
      rc.u.uDraw.value = ease.out(clamp01(t / 0.4));
      rc.u.uA.value = (0.6 + 0.4 * beat) * (1 - seg(t, life - 0.4, life));
      col.u.uA.value = (0.35 + 0.5 * beat) * ease.out(clamp01(t / 0.3)) * (1 - seg(t, life - 0.5, life));
      return t < life;
    });
    api.emit({ n: 60, at: T.clone().setY(0.05), spawn: 'disc', radius: 0.55, squash: 1.35, shape: 'k:flame_03', color: [color, P.color2 ?? '#ff9a3a'], colorEnd: '#3a0000', alpha: 0.7, dir: V(0, 1, 0), spread: 0.15, speed: [0.4, 0.9], turb: 0.08, life: [0.6, 1.0], size: [0.12, 0.22], sizeEnd: 0.3, delay: [0, 1.0] });
    api.light({ pos: T.clone().setY(0.6), color, peak: 5, attack: 0.2, hold: 0.9, release: 0.5 });
  });
  if (P.gain) orbitIn(api, { at: 0.75, pos: T, count: P.gain.count ?? 2, color: P.gain.color ?? '#ff4a2a', core: '#ffd0b0', dur: 0.8, spin: 7, chime: 'metalMid' });
  api.at(1.45, () => {
    punch(api, { shake: 0.35, aberr: 0.4, bloom: 0.15 });
    api.env('radial', 0.5, { attack: 0.02, release: 0.4, punch: true });
    api.synth('roar', { dur: 0.7, vol: 0.3 });
    burst(api, T.clone().setY(0.2), { color, color2: '#ffb060', n: 70, smoke: ['#2a0a06', '#1a0604'], light: 4 });
  });
  if (P.extra) P.extra(api, c);
  tag(api, 1.5, T, P.title, P.sub ?? c.name, color, P.icon ?? 'flame');
}

/* ═══════════════════════ STEAL (furti) ═══════════════════════ */
/** P: { mode: 'hook'|'grab'|'hand'|'wipe', color, title, sub, icon, extra } */
export function steal(api, P) {
  const c = ctx(api);
  const color = P.color ?? '#9a5ad0';
  const mode = P.mode ?? 'hook';
  api.focus(c.en.clone().lerp(c.me, 0.35).setY(0.25));
  mood(api, { dim: 0.35, vig: 0.4, push: 0.1, hold: 1.3 });
  api.sound('item', { volume: 0.55 });
  if (c.blocked) { repelled(api, c, 0.5, c.en); return; }
  if (mode === 'hook') {
    /* catena tesa dal mio Cavaliere al nemico: l'uncino si pianta e tira indietro l'ATK */
    const tether = api.add(lightning({ color: '#d0c0b0', width: 0.04, segs: 18 }));
    api.synth('whoosh', { from: 900, to: 2600, dur: 0.35, vol: 0.25, at: 0.15 });
    api.sound('latch', { volume: 0.6, delay: 0.45 });
    api.anim((t) => {
      const out = ease.out(seg(t, 0.15, 0.45));
      const back = ease.in(seg(t, 0.75, 1.15));
      const a = c.me.clone().setY(0.35);
      const tip = a.clone().lerp(c.en.clone().setY(0.2), out * (1 - back));
      tether.strike(a, tip, 0.04);
      tether.u.uA.value = t < 0.15 ? 0 : 0.9 * (1 - seg(t, 1.15, 1.25));
      if (t > 0.45 && t < 0.5) { punch(api, { shake: 0.25, aberr: 0.2, bloom: 0.1 }); api.sound('chop', { volume: 0.4 }); api.emit({ n: 30, at: c.en.clone().setY(0.2), shape: 'spark', color: ['#ffe0b0', '#ff9a3a'], speed: [1, 2.2], gravity: 4, life: [0.3, 0.5], size: [0.02, 0.04] }); }
      return t < 1.3;
    });
    orbitOut(api, { at: 0.75, pos: c.en, count: P.count ?? 2, color: P.orb ?? '#ff4a3a', core: '#ffd0c0', to: c.me, dur: 0.75, arc: 0.4 });
  } else if (mode === 'grab') {
    /* l'arma nemica appare sopra di lui, catene viola la strappano e si sbriciola */
    api.at(0.1, () => {
      const w = api.add(spectralWeapon({ kind: 'sword', glow: color, scale: 1.3 }));
      const o = w.obj;
      const base = c.en.clone().add(V(0, 1.0, 0.1));
      o.position.copy(base);
      o.rotation.set(0, 0, Math.PI / 2);
      const loop = api.add(chainLoop({ radius: 0.45, links: 18, glow: color }));
      api.synth('scrape', { vol: 0.12, pitch: 1.2, dur: 0.4, at: 0.3 });
      api.sound('latch', { volume: 0.5, delay: 0.5 });
      api.anim((t) => {
        w.setDissolve(t < 0.9 ? 1 - ease.out(clamp01(t / 0.35)) : seg(t, 0.9, 1.3));
        o.rotation.y = t * 1.2;
        loop.obj.position.copy(base).add(V(0, -0.05, 0));
        loop.state.r = lerp(0.6, 0.12, ease.inOut(seg(t, 0.3, 0.65)));
        loop.state.lift = 0;
        loop.state.spin = t * 2;
        loop.mat.emissiveIntensity = 0.6 * ease.out(seg(t, 0.3, 0.6));
        loop.obj.visible = t > 0.25 && t < 1.25;
        if (t > 0.9 && Math.random() < 0.7) api.emit({ n: 4, at: o.position.clone().add(V((Math.random() - 0.5) * 0.6, 0, 0)), spawn: 'sphere', radius: 0.1, shape: 'flake', color: ['#8a8a9a', '#4a4a52'], speed: [0.2, 0.5], gravity: 2, life: [0.5, 0.8], size: [0.02, 0.04] });
        return t < 1.35;
      });
      api.at(0.75, () => { punch(api, { shake: 0.25, aberr: 0.3, bloom: 0.2, flash: color }); api.sound('glass', { volume: 0.5 }); burst(api, base, { color, n: 50, ring: false }); });
    });
  } else if (mode === 'hand') {
    /* una mano di fumo viola sfila una carta dagli slot nemici e la porta da me */
    const from = api.handPos(c.foe).add(V(0, -0.2, 0));
    const to = api.handPos(c.by).add(V(0, -0.3, -0.4));
    api.synth('whoosh', { from: 300, to: 1500, dur: 0.6, vol: 0.22, at: 0.1 });
    api.synth('hiss', { dur: 1.2, vol: 0.06 });
    api.anim((t) => {
      const k = ease.inOut(seg(t, 0.1, 0.55));
      const p = arcPoint(c.me.clone().setY(0.4), from, k, 0.7);
      if (k < 1) api.emit({ n: 4, at: p, spawn: 'sphere', radius: 0.08, layer: 'norm', shape: 'k:smoke_02', color: ['#3a1a5a', '#1a0a2a'], alpha: 0.7, speed: [0.02, 0.1], turb: 0.05, life: [0.5, 0.8], size: [0.18, 0.3], sizeEnd: 1.6 });
      if (k < 1) api.emit({ n: 2, at: p, shape: 'k:twirl_01', color: [color, '#d0a0ff'], alpha: 0.7, speed: [0.05, 0.2], life: [0.3, 0.5], size: [0.15, 0.25] });
      return k < 1;
    });
    api.at(0.55, () => {
      api.sound('leather', { volume: 0.5 });
      const pr = api.add(cardProxy({ front: cardBack(), back: cardBack(), scale: 0.9, emissive: color }));
      const o = pr.obj;
      o.position.copy(from);
      api.anim((t) => {
        const k = ease.inOut(clamp01(t / 0.7));
        o.position.copy(arcPoint(from, to, k, 1.0));
        o.rotation.set(lerp(-0.4, 1.1, k), Math.sin(k * Math.PI) * 0.6, 0);
        pr.front.emissiveIntensity = 0.35 * Math.sin(k * Math.PI);
        api.emit({ n: 2, at: o.position, spawn: 'sphere', radius: 0.15, shape: 'k:magic_03', color: [color, '#e0b0ff'], alpha: 0.6, speed: [0.02, 0.1], life: [0.3, 0.5], size: [0.1, 0.2], sizeEnd: 0.3 });
        if (k >= 1) { o.visible = false; api.sound('cardReveal', { volume: 0.5 }); return false; }
        return true;
      });
    });
  } else if (mode === 'wipe') {
    /* leggendaria: il vuoto si apre sopra gli slot nemici e li inghiotte */
    api.env('letterbox', 1, { at: 0, attack: 0.4, hold: 2.1, release: 0.5 });
    api.env('dim', 0.6, { at: 0, attack: 0.4, hold: 2.0, release: 0.5 });
    const at = api.handPos(c.foe);
    const V0 = c.en.clone().lerp(at, 0.5).setY(1.2);
    api.synth('drone', { f: 36, dur: 2.6, vol: 0.18 });
    api.synth('riser', { dur: 1.0, vol: 0.2, at: 0.2 });
    api.at(0.15, () => {
      const vor = api.add(runeCircle({ color: '#0a0414', radius: 1.4, mode: 'vortex', dark: true }));
      vor.obj.position.copy(V0);
      vor.obj.rotation.x = c.foe === 2 ? 1.1 : -1.1;
      const ring = api.add(runeCircle({ color, radius: 1.5 }));
      ring.obj.position.copy(V0).add(V(0, 0, 0.01));
      ring.obj.rotation.copy(vor.obj.rotation);
      api.anim((t) => {
        const open = ease.out(seg(t, 0, 0.6)) * (1 - ease.in(seg(t, 1.6, 2.0)));
        vor.obj.scale.setScalar(Math.max(0.01, open));
        vor.u.uDraw.value = 1; vor.u.uSpin.value = 1.4;
        ring.u.uDraw.value = ease.out(seg(t, 0, 0.5)); ring.u.uA.value = open;
        ring.obj.scale.setScalar(Math.max(0.01, open));
        if (t < 1.6) api.emit({ n: 5, at: V0, spawn: 'ring', radius: 1.6, layer: 'norm', shape: 'k:smoke_03', color: ['#1a0a28', '#0a0410'], alpha: 0.6, vel: (i, x, z) => [-x * 1.4, -0.2, -z * 1.4], drag: 0, life: [0.6, 0.9], size: [0.2, 0.35], sizeEnd: 0.3 });
        return t < 2.0;
      });
    });
    api.at(0.9, () => {
      const n = Math.max(1, c.fx.find((e) => e.key === 'wipe')?.n ?? 3);
      for (let i = 0; i < Math.min(4, n); i++) {
        api.at(0.9 + i * 0.12, () => {
          const sh = api.add(shards({ texture: cardBack(), scale: 0.75, n: 60, power: 1.4, dir: V(0, 1.2, c.foe === 2 ? 0.6 : -0.6) }));
          sh.obj.position.copy(at).add(V((i - (n - 1) / 2) * 0.55, -0.1, 0));
          sh.obj.rotation.set(c.foe === 1 ? 1.12 : -0.4, 0, 0);
          api.sound('glass', { volume: 0.5 });
          punch(api, { shake: 0.3, aberr: 0.35, bloom: 0.25 });
        });
      }
    });
    api.at(1.85, () => {
      api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color });
      api.synth('boom', { vol: 0.6, depth: 0.7, tail: 1.2 });
      api.env('radial', 0.6, { attack: 0.02, release: 0.5, punch: true });
      sigilDive(api, { at: 1.95, pos: c.me, icon: 'noSword', tone: '#c0a0ff', glow: color, size: 0.55, hold: 0.35, dive: 0.2, height: 0.9 });
    });
  }
  if (P.extra) P.extra(api, c);
  const fxSteal = c.fx.find((e) => e.key === 'steal');
  tag(api, mode === 'wipe' ? 2.3 : 1.2, mode === 'hand' ? c.me : c.en, P.title, fxSteal?.target_card ?? P.sub ?? c.name, color, P.icon ?? 'pouch');
}

/* ═══════════════════════ WEAPON ═══════════════════════ */
/** P: { kind, glow, metal, title, sub, icon, power (0.8–1.5), legendary, extra(api, c) } */
export function weapon(api, P) {
  const c = ctx(api);
  const T = c.me;
  const glow = P.glow ?? '#ff8a3a';
  const pw = P.power ?? 1;
  api.focus(T.clone().setY(0.6));
  mood(api, { dim: 0.3 + 0.1 * pw, vig: 0.35, push: 0.12, hold: 1.0 });
  if (P.legendary) api.env('letterbox', 1, { at: 0, attack: 0.4, hold: (c.dur || 3) - 0.8, release: 0.5 });
  api.sound('weapon', { volume: 0.85 });
  api.synth('scrape', { pitch: 0.7 + 0.2 * pw, vol: 0.12, dur: 0.4, at: 0.1 });
  /* le braci si radunano dove nascerà l'arma */
  const hover = T.clone().add(V(0, 1.45, 0.05));
  const sc = (P.scale ?? 1.5);
  api.at(0.25, () => api.emit({ n: Math.round(60 * pw), at: hover, spawn: 'sphere', radius: 0.7, shape: 'k:flame_05', color: [glow, '#ffd08a'], alpha: 0.7, vel: (i, x, z) => [-x * 1.6, (Math.random() - 0.3) * 0.6, -z * 1.6], drag: 0.4, life: [0.4, 0.6], size: [0.06, 0.12], sizeEnd: 0.2 }));
  api.at(0.25, () => api.emit({ n: 30, at: hover, spawn: 'sphere', radius: 0.6, shape: 'spark', color: [glow, '#ffffff'], vel: (i, x, z) => [-x * 1.8, 0.2, -z * 1.8], life: [0.35, 0.5], size: [0.02, 0.035] }));
  const L = api.light({ pos: hover, color: glow, peak: 4 + pw * 2, attack: 0.3, hold: 0.5, release: 0.5 });
  const w = api.add(spectralWeapon({ kind: P.kind, glow, metal: P.metal, scale: sc, rim: 1.3 }));
  const o = w.obj;
  o.position.copy(hover);
  const blunt = P.kind === 'mace' || P.kind === 'hammer' || P.kind === 'royal' || P.kind === 'flail';
  const down = Math.PI;
  /* all'impatto: la punta (o la testa) tocca la carta */
  const reach = { sword: 0.78, void: 0.78, greatsword: 1.05, axe: 0.5, scythe: 0.62, mace: 0.5, royal: 0.5, hammer: 0.5, flail: 0.62 }[P.kind] ?? 0.6;
  const plant = T.clone().setY(reach * sc * (blunt ? 1 : 0.55) + 0.03);
  const IMPACT = 1.05;
  api.anim((t, dt) => {
    if (t < 0.3) { w.setDissolve(1); return true; }
    if (t < 0.85) {
      w.setDissolve(1 - ease.out(seg(t, 0.3, 0.65)));
      o.rotation.set(lerp(0, down, ease.inOut(seg(t, 0.55, 0.85))), o.rotation.y + dt * (3.5 - 3 * seg(t, 0.3, 0.8)), Math.sin(t * 2) * 0.08);
      o.position.y = hover.y + 0.25 * ease.inOut(seg(t, 0.6, 0.85)) + Math.sin(t * 5) * 0.03;
      return true;
    }
    if (t < IMPACT) {
      const k = ease.in(seg(t, 0.85, IMPACT));
      o.position.lerpVectors(hover.clone().setY(hover.y + 0.25), plant, k);
      o.rotation.set(down, o.rotation.y * (1 - k), 0);
      L.pos.copy(o.position);
      return true;
    }
    /* piantata: vibra, poi si scioglie in luce dentro la carta */
    const amp = Math.max(0, 0.05 * (1 - seg(t, IMPACT, IMPACT + 0.3)));
    o.position.copy(plant);
    o.rotation.set(down + Math.cos(t * 63) * amp * 0.6, 0, Math.sin(t * 70) * amp);
    const k = seg(t, IMPACT + 0.35, IMPACT + 0.8);
    w.setDissolve(k);
    if (k > 0 && k < 1 && Math.random() < 0.8) api.emit({ n: 3, at: o.position.clone().add(V(0, (Math.random() - 0.3) * 0.6, 0)), spawn: 'sphere', radius: 0.08, shape: 'k:magic_05', color: [glow, '#ffe0b0'], alpha: 0.7, dir: V(0, -1, 0), spread: 0.3, speed: [0.3, 0.7], life: [0.3, 0.5], size: [0.08, 0.14], sizeEnd: 0.3 });
    return k < 1;
  });
  api.at(0.87, () => { api.env('slow', 0.55, { attack: 0.05, hold: 0.12, release: 0.3 }); api.synth('whoosh', { from: 2800, to: 380, dur: 0.18, vol: 0.32 }); });
  api.at(IMPACT, () => {
    punch(api, { shake: 0.35 + 0.25 * pw, aberr: 0.3 + 0.15 * pw, bloom: 0.35 + 0.15 * pw });
    api.flash(glow, 0.07 * pw, 0.22);
    api.sound(blunt ? 'woodHeavy' : 'chop', { volume: 0.6 });
    api.sound('metalMid', { volume: 0.45 });
    api.synth('stab', { vol: 0.4 + 0.15 * pw });
    api.synth('ring', { f: 2600 - pw * 600, vol: 0.04, dur: 1.4, at: 0.05 });
    if (pw > 1.15) api.synth('boom', { vol: 0.5 * pw, depth: 0.7, tail: 1.0 });
    burst(api, T.clone().setY(0.1), { color: glow, color2: '#fff0c0', n: 70, power: pw, smoke: ['#2a2420', '#1a1612'] });
    const w2 = api.add(shockwave({ color: '#140c08', dark: true, radius: 1.6 * pw, dur: 0.9, width: 0.16 }));
    w2.obj.position.copy(T).setY(0.013);
    api.light({ pos: T.clone().setY(0.5), color: glow, peak: 6 + pw * 2, attack: 0.01, release: 0.7, punch: true });
  });
  if (P.extra) P.extra(api, c, IMPACT);
  tag(api, IMPACT + 0.2, T, P.title, P.sub ?? c.name, glow, P.icon ?? 'swords');
}

/* ═══════════════════════ SHIELD ═══════════════════════ */
/** P: { color, title, sub, icon, hex, rune, debris: {shape,color,sound}, extra } */
export function shield(api, P) {
  const c = ctx(api);
  const T = c.me;
  const color = P.color ?? '#7ad0ff';
  api.focus(T.clone().setY(0.4));
  mood(api, { dim: 0.25, vig: 0.3, push: 0.1, hold: 1.0 });
  api.sound('shield', { volume: 0.8 });
  api.synth('riser', { dur: 0.5, vol: 0.12 });
  const life = () => (c.dur || 1.6);
  api.at(0.05, () => {
    const rc = api.add(runeCircle({ color, radius: 0.95 }));
    rc.obj.position.copy(T).setY(0.013);
    api.anim((t) => { rc.u.uDraw.value = ease.out(clamp01(t / 0.4)); rc.u.uA.value = 0.85 * (1 - seg(t, life() - 0.5, life() - 0.05)); return t < life(); });
  });
  api.at(0.25, () => {
    const d = api.add(dome({ color, radius: 0.85, hex: P.hex ?? 9 }));
    d.obj.position.copy(T).setY(0.01);
    api.sound(P.rise ?? 'latch', { volume: 0.45 });
    api.synth('ring', { f: 740, vol: 0.025, dur: 1.2, at: 0.3 });
    api.emit({ n: 40, at: T.clone().setY(0.02), spawn: 'ring', radius: 0.8, squash: 1.25, color: [color, '#ffffff'], dir: V(0, 1, 0), spread: 0.05, speed: [0.6, 1.2], drag: 1.2, life: [0.4, 0.7], size: [0.02, 0.04] });
    const end = life() - 0.25;
    api.anim((t) => {
      d.u.uReveal.value = 1.05 * ease.out(clamp01(t / 0.45));
      d.u.uA.value = 1 - seg(t, end - 0.45, end);
      if (t > 0.65 && d.u.uHit.value < 0) d.u.uHit.value = d.u.uTime.value;
      return t < end;
    });
    api.light({ pos: T.clone().setY(0.6), color, peak: 4, attack: 0.2, hold: 0.5, release: 0.6 });
  });
  /* il colpo di prova: la cupola vibra e regge */
  api.at(0.9, () => {
    punch(api, { shake: 0.15, aberr: 0.1, bloom: 0.25 });
    api.sound(P.knock ?? 'metalMid', { volume: 0.45 });
    api.synth('ring', { f: 1240, vol: 0.03, dur: 1.0 });
    api.emit({ n: 30, at: T.clone().add(V(0, 0.65, 0.2)), spawn: 'sphere', radius: 0.1, shape: 'spark', color: [color, '#ffffff'], speed: [0.6, 1.6], gravity: 3, drag: 1, life: [0.3, 0.6], size: [0.02, 0.04] });
    if (P.debris) api.emit({ n: P.debris.n ?? 40, at: T.clone().setY(0.3), spawn: 'sphere', radius: 0.5, layer: P.debris.layer ?? 'norm', shape: P.debris.shape ?? 'flake', color: P.debris.color, alpha: P.debris.alpha ?? 1, dir: V(0, 1, 0), spread: 0.8, speed: [0.5, 1.4], gravity: P.debris.gravity ?? 4, drag: 0.6, life: [0.6, 1.1], size: P.debris.size ?? [0.03, 0.06] });
  });
  if (P.extra) P.extra(api, c);
  tag(api, 0.85, T, P.title, P.sub ?? c.name, P.labelColor ?? color, P.icon ?? 'shield');
}

/* ═══════════════════════ TERRAIN ═══════════════════════ */
/** P: { color, title, sub, icon, circle: 'runes'|'web'|'vortex', legendary, weather(api, c), extra } */
export function terrain(api, P) {
  const c = ctx(api);
  /* centro del tavolo tra i due Cavalieri; sul telefono (verticale, più stretto) il cerchio è più piccolo */
  const C = api.phone ? api.knight(1).add(api.knight(2)).multiplyScalar(0.5).setY(0) : V(0, 0, -0.2);
  const R = api.phone ? 1.25 : 2.3;
  const color = P.color ?? '#c0a070';
  api.focus(C.clone().setY(0.2));
  mood(api, { dim: P.dim ?? 0.4, vig: 0.45, push: 0.06, hold: (c.dur || 2) - 0.6 });
  if (P.legendary) api.env('letterbox', 1, { at: 0, attack: 0.4, hold: (c.dur || 3) - 0.8, release: 0.5 });
  api.sound('terrain', { volume: 0.7 });
  api.synth('drone', { f: P.drone ?? 46, dur: (c.dur || 2), vol: 0.12 });
  api.synth('rumble', { dur: 0.9, vol: 0.14 });
  api.at(0.05, () => {
    const rc = api.add(runeCircle({ color, radius: R, mode: P.circle ?? 'runes', dark: P.darkCircle }));
    rc.obj.position.copy(C).setY(0.012);
    rc.u.uSpin.value = 0.15;
    const end = (c.dur || 2) - 0.1;
    api.anim((t) => { rc.u.uDraw.value = ease.inOut(clamp01(t / 0.7)); rc.u.uA.value = 0.75 * (1 - seg(t, end - 0.5, end)); return t < end; });
    const w = api.add(shockwave({ color, radius: R * 1.48, dur: 1.1, width: 0.05 }));
    w.obj.position.copy(C).setY(0.016);
    api.light({ pos: C.clone().setY(1.2), color, peak: 4, attack: 0.4, hold: 0.8, release: 0.6 });
  });
  if (P.weather) P.weather(api, c, C);
  if (P.legendary) api.at(0.9, () => api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color }));
  tag(api, P.legendary ? 1.6 : 0.95, C.clone().setY(0.1), P.title, P.sub ?? c.name, P.labelColor ?? color, P.icon ?? 'mountain');
}

/* ═══════════════════════ ENTRANCE (Cavalieri) ═══════════════════════ */
/**
 * P: { rarity: 'comune'|'rara'|'epica'|'leggendaria', color, color2, icon, title, sub, style, extra }
 * La carta arriva dal mazzo, si gira, resta sospesa e si posa; poi il tratto del Cavaliere si mostra.
 */
const RANK = { comune: 0, rara: 1, epica: 2, leggendaria: 3 };
export function entrance(api, P) {
  const { p, card } = api.args;
  const r = RANK[P.rarity] ?? 0;
  const K = api.knight(p);
  const color = P.color ?? '#ffcf6a';
  const color2 = P.color2 ?? color;
  const dur = CINE_CARDS[card?.catalogId]?.dur ?? [1.6, 2.0, 2.6, 3.2][r];
  api.focus(K.clone().setY(0.3));
  mood(api, { dim: [0.15, 0.3, 0.45, 0.65][r], vig: [0.2, 0.35, 0.5, 0.6][r], push: 0.12, hold: dur - 0.9 });
  if (r >= 3) api.env('letterbox', 1, { at: 0, attack: 0.5, hold: dur - 0.9, release: 0.5 });
  if (r >= 2) api.synth('drone', { f: 41, dur: dur, vol: 0.12 });
  api.synth('riser', { dur: 0.6 + r * 0.15, vol: 0.12 + r * 0.03 });
  /* tempi */
  const ARR = [0.45, 0.55, 0.7, 0.9][r];       // arrivo sopra lo slot
  const LAND = ARR + [0.18, 0.25, 0.4, 0.55][r]; // la carta si posa
  /* presagio: fumo/braci/scintille del colore del Cavaliere */
  api.emit({ n: 18 + r * 14, at: K, spawn: 'disc', radius: 0.7, squash: 1.3, layer: 'norm', shape: 'k:smoke_03', color: P.smoke ?? ['#2a2030', '#1a1420'], alpha: 0.5, radialSpeed: [0.05, 0.15], dir: V(0, 1, 0), spread: 0.3, speed: [0.02, 0.08], turb: 0.15, life: [1.4, 2.2], size: [0.3, 0.55], sizeEnd: 1.8, delay: [0, LAND * 0.8] });
  api.emit({ n: 20 + r * 15, at: K, spawn: 'disc', radius: 0.8, squash: 1.3, shape: P.mote ?? 'k:spark_02', color: [color, color2], alpha: 0.7, dir: V(0, 1, 0), spread: 0.25, speed: [0.1, 0.35], turb: 0.06, life: [1.0, 1.8], size: [0.04, 0.08], delay: [0, LAND] });
  /* la carta */
  const proxy = api.add(cardProxy({ front: cardFace(card), back: cardBack(), emissive: color }));
  const c = proxy.obj;
  const from = api.deckPos(p).setY(0.06);
  const H = K.clone().add(V(0, 0.75 + r * 0.25, p === 1 ? 0.25 : 0.35));
  const under = api.light({ pos: K.clone().add(V(0, 0.4, 0.3)), color, peak: 3 + r * 2, attack: ARR, hold: LAND - ARR, release: 0.4 });
  void under;
  api.anim((t) => {
    if (t < ARR) {
      const k = ease.out(seg(t, 0, ARR));
      c.position.lerpVectors(from, H, k);
      c.position.y += Math.sin(k * Math.PI) * 0.35;
      c.rotation.set(lerp(0, 0.75, k), 0, lerp(Math.PI, 0, ease.inOut(k)));
      proxy.front.emissiveIntensity = 0.25 * k;
      return true;
    }
    if (t < LAND) {
      const hold = seg(t, ARR, LAND);
      const k = ease.in(seg(hold, 0.55, 1));
      const bob = Math.sin(hold * Math.PI) * 0.05;
      c.position.lerpVectors(H.clone().add(V(0, bob, 0)), K.clone().setY(0.02), k);
      c.rotation.set(lerp(0.75, 0, k), 0, 0);
      proxy.front.emissiveIntensity = 0.25 + 0.2 * Math.sin(hold * Math.PI);
      return true;
    }
    c.position.copy(K).setY(0.02);
    c.rotation.set(0, 0, 0);
    proxy.front.emissiveIntensity = 0.45 * Math.exp(-(t - LAND) * 3);
    return true;
  });
  api.at(Math.max(0, LAND - 0.12), () => api.synth('whoosh', { from: 1800, to: 260, dur: 0.16, vol: 0.2 + r * 0.05 }));
  api.at(LAND, () => {
    punch(api, { shake: [0.25, 0.35, 0.5, 0.8][r], aberr: [0.1, 0.2, 0.35, 0.6][r], bloom: [0.2, 0.3, 0.4, 0.6][r] });
    api.sound('fall', { volume: 0.5 + r * 0.12 });
    api.synth('boom', { vol: 0.3 + r * 0.15, depth: 0.7, tail: 0.6 + r * 0.3 });
    api.emit({ n: 30 + r * 20, at: K.clone().setY(0.03), spawn: 'ring', radius: 0.55, squash: 1.3, layer: 'norm', shape: 'k:smoke_05', color: ['#3a3030', '#2a2222'], alpha: 0.5, radialSpeed: [0.8, 1.6 + r * 0.3], dir: V(0, 1, 0), spread: 0.2, speed: [0.05, 0.2], drag: 2, life: [0.8, 1.3], size: [0.15, 0.3], sizeEnd: 2 });
    const w1 = api.add(shockwave({ color, radius: 1.6 + r * 0.5, dur: 0.7 + r * 0.1, width: 0.05 }));
    w1.obj.position.copy(K).setY(0.016);
    if (r >= 1) { const w2 = api.add(shockwave({ color: '#120a10', dark: true, radius: 1.5 + r * 0.4, dur: 0.9, width: 0.18 })); w2.obj.position.copy(K).setY(0.013); }
    api.light({ pos: K.clone().setY(0.5), color, peak: 5 + r * 2, attack: 0.01, release: 0.6, punch: true });
    api.emit({ n: 40 + r * 30, at: K.clone().setY(0.05), spawn: 'disc', radius: 0.4, shape: 'spark', color: [color, '#ffffff'], dir: V(0, 1, 0), spread: 0.7, speed: [1, 2.2 + r * 0.4], gravity: 4, drag: 1, life: [0.4, 0.8], size: [0.02, 0.04] });
  });
  /* il tratto del Cavaliere */
  if (r >= 1) sigilDive(api, { at: LAND + 0.2, pos: K, icon: P.icon ?? 'helm', tone: color, glow: color2, size: 0.55 + r * 0.08, hold: 0.45, dive: 0.22, height: 0.95 });
  if (r >= 2) api.at(LAND + 0.05, () => {
    const rc = api.add(runeCircle({ color, radius: 0.95 }));
    rc.obj.position.copy(K).setY(0.013);
    const end = dur - LAND - 0.05;
    api.anim((t) => { rc.u.uDraw.value = ease.out(clamp01(t / 0.4)); rc.u.uA.value = 0.8 * (1 - seg(t, end - 0.4, end)); return t < end; });
  });
  if (r >= 3) api.at(LAND + 0.5, () => api.banner({ title: card.name, sub: say(['Leggendaria', 'Legendary']), color }));
  if (P.extra) P.extra(api, { p, K, LAND, color, color2, r, dur, card });
  tag(api, LAND + (r >= 1 ? 0.75 : 0.25), K, P.title, P.sub ?? '', color, P.icon ?? 'helm', r === 0);
}

export { bell, arcPoint, mood, punch };
