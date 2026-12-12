/**
 * fate/scene/cine/cards.js — Le 76 carte animate per famiglie, ognuna con i suoi dettagli.
 *
 * Le scritte usano il nome e la descrizione della carta nella lingua attuale (cardText):
 * i numeri mostrati sono sempre quelli veri della carta. I tempi stanno in timing.js.
 */
import * as THREE from 'three';
import { heal, energy, hex, rage, steal, weapon, shield, terrain, entrance, burst, riseAround, sigilDive, orbitIn, orbitOut, bolt, tag, punch, V, seg, clamp01, lerp, say } from './families';
import { ease, groundCracks, shards } from './fxMeshes';
import { pillar, dome, runeCircle, orb, chainLoop, die3d, lightning, mirrorSkin, spectralWeapon } from './kitMeshes';
import { cardText } from '../../../i18n';
import { cardBack } from '../cardFaces';
import { CARD_EFFECTS } from '../../../game/data/cardEffects';

/** descrizione della carta nella lingua attuale; per i Cavalieri separa "Tratto: effetto" */
const desc = (id) => cardText(id, 'desc', CARD_EFFECTS[id]?.desc ?? '');
const nameOf = (api) => cardText(api.args.card.catalogId, 'name', api.args.card.name);
const D = (api) => desc(api.args.card.catalogId);

/* ═══════ Dettagli riusabili ═══════ */
/** Fulmine dal cielo su un punto */
function strike(api, at, pos, color = '#bfe0ff', n = 2) {
  for (let i = 0; i < n; i++) {
    api.at(at + i * 0.09, () => {
      const L = api.add(lightning({ color, width: 0.045 }));
      const top = pos.clone().add(V((Math.random() - 0.5) * 0.8, 3.2, -0.6));
      let left = 0.22;
      api.anim((t, dt) => {
        left -= dt;
        if (Math.random() < 0.6) L.strike(top, pos.clone().setY(0.05), 0.22);
        L.u.uA.value = Math.max(0, left / 0.22) * (Math.random() < 0.8 ? 1 : 0.3);
        return left > 0;
      });
      api.light({ pos: pos.clone().setY(1.2), color, peak: 9, attack: 0.01, release: 0.25, punch: true });
      api.flash(color, 0.06, 0.15);
      api.emit({ n: 30, at: pos.clone().setY(0.06), shape: 'spark', color: [color, '#ffffff'], dir: V(0, 1, 0), spread: 0.8, speed: [1, 2.6], gravity: 5, life: [0.25, 0.5], size: [0.02, 0.04] });
    });
  }
  api.at(at, () => { api.sound('thud', { volume: 0.4 }); api.synth('shatter', { vol: 0.12 }); api.env('shake', 0.25, { attack: 0.01, release: 0.25, punch: true }); });
}
/** Catene rosse che si stringono attorno a un Cavaliere */
function bind(api, at, pos, { glow = '#ff3a1a', life = 1.2, radius = 0.75 } = {}) {
  api.at(at, () => {
    const loops = [0, 1].map((i) => { const l = api.add(chainLoop({ radius, links: 26, glow })); l.obj.position.copy(pos); l.state.lift = 0.1 + i * 0.16; return l; });
    api.sound('latch', { volume: 0.55, delay: 0.25 });
    api.synth('scrape', { vol: 0.1, pitch: 0.6, dur: 0.5 });
    api.anim((t) => {
      loops.forEach((l, i) => {
        l.state.r = lerp(radius * 1.6, radius * 0.75, ease.out(seg(t, 0, 0.35)));
        l.state.spin = (i ? -1 : 1) * t * (2.2 - 1.8 * seg(t, 0, 0.4));
        l.mat.emissiveIntensity = 0.7 * ease.out(seg(t, 0.15, 0.4)) * (1 - seg(t, life - 0.3, life));
        l.obj.visible = t < life;
      });
      return t < life;
    });
  });
}
/** Stelline dello stordimento che girano sopra un Cavaliere */
function dizzy(api, at, pos, color = '#ffe07a') {
  api.at(at, () => {
    api.synth('ring', { f: 2093, vol: 0.02, dur: 0.6 });
    api.synth('ring', { f: 2637, vol: 0.02, dur: 0.6, at: 0.1 });
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * Math.PI * 2;
      api.emit({ n: 1, at: pos.clone().add(V(Math.cos(a0) * 0.35, 0.85, Math.sin(a0) * 0.35)), shape: 'k:star_08', color: [color, '#ffffff'], vel: () => [-Math.sin(a0) * 0.7, 0, Math.cos(a0) * 0.7], life: [1.0, 1.0], size: [0.14, 0.14] });
    }
    api.emit({ n: 20, at: pos.clone().setY(0.85), spawn: 'ring', radius: 0.35, shape: 'spark', color: [color, '#ffffff'], vel: (i, x, z) => [-z * 2, 0, x * 2], life: [0.6, 1.0], size: [0.02, 0.035] });
  });
}
/** Cupola che compare sul nemico e va in pezzi */
function shatterDome(api, at, pos, color = '#7ad0ff') {
  api.at(at, () => {
    const d = api.add(dome({ color, radius: 0.85 }));
    d.obj.position.copy(pos).setY(0.01);
    d.u.uReveal.value = 1.05;
    api.anim((t) => { d.u.uA.value = (t < 0.25 ? ease.out(t / 0.25) : 1 - seg(t, 0.25, 0.32)) * 0.9; return t < 0.35; });
    api.at(at + 0.26, () => {
      api.sound('glass', { volume: 0.6 });
      api.synth('shatter', { vol: 0.3 });
      punch(api, { shake: 0.35, aberr: 0.4, bloom: 0.3 });
      api.emit({ n: 90, at: pos.clone().setY(0.45), spawn: 'sphere', radius: 0.7, shape: 'flake', color: [color, '#ffffff'], radialSpeed: [0.5, 1.4], dir: V(0, 1, 0), spread: 0.6, speed: [0.5, 1.6], gravity: 5, drag: 0.5, life: [0.6, 1.1], size: [0.03, 0.06] });
    });
  });
}
/** Anime che salgono (falce, tomba) */
function souls(api, at, pos, color = '#7affd8', n = 8) {
  api.at(at, () => {
    api.synth('hiss', { dur: 0.9, vol: 0.05 });
    api.emit({ n, at: pos.clone().setY(0.1), spawn: 'disc', radius: 0.45, squash: 1.3, shape: 'k:twirl_03', color: [color, '#ffffff'], alpha: 0.7, dir: V(0, 1, 0), spread: 0.15, speed: [0.5, 0.9], turb: 0.25, life: [1.0, 1.5], size: [0.25, 0.4], sizeEnd: 0.6 });
    api.emit({ n: n * 3, at: pos.clone().setY(0.1), spawn: 'disc', radius: 0.45, squash: 1.3, color: [color, '#ffffff'], dir: V(0, 1, 0), spread: 0.2, speed: [0.4, 0.8], turb: 0.2, life: [0.8, 1.3], size: [0.02, 0.04] });
  });
}
/** Il dado d'osso rotola sul tavolo e si ferma sulla faccia tirata */
function rollDie(api, at, pos, value) {
  api.at(at, () => {
    const d = api.add(die3d({ size: 0.3 }));
    const o = d.obj;
    const from = pos.clone().add(V(-1.2, 1.4, 0.6));
    const land = pos.clone().add(V(0.15, 0.17, 0.25));
    const finalRot = d.upFor(value);
    const spin = new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    api.synth('whoosh', { from: 600, to: 1400, dur: 0.4, vol: 0.15 });
    [0.42, 0.62, 0.78].forEach((b, i) => api.at(at + b, () => api.sound('thud', { volume: 0.45 - i * 0.12 })));
    api.anim((t) => {
      const k = clamp01(t / 0.95);
      /* rimbalzi decrescenti */
      const x = ease.out(k);
      const hop = k < 0.42 ? 1 - Math.pow(k / 0.42, 2) : k < 0.62 ? Math.sin(((k - 0.42) / 0.2) * Math.PI) * 0.3 : k < 0.78 ? Math.sin(((k - 0.62) / 0.16) * Math.PI) * 0.1 : 0;
      o.position.lerpVectors(from, land, x);
      o.position.y = land.y + (k < 0.42 ? (from.y - land.y) * hop : hop);
      const r = 1 - ease.out(seg(k, 0, 1));
      o.rotation.set(finalRot.x + spin.x * r * 3, finalRot.y + spin.y * r * 2, finalRot.z + spin.z * r * 3);
      o.visible = t < 1.85;
      return t < 1.9;
    });
    api.at(at + 0.98, () => {
      const good = value >= 4;
      const col = value === 1 ? '#ff4a3a' : good ? '#ffd24a' : '#8ac0ff';
      punch(api, { shake: 0.1, aberr: 0.1, bloom: 0.3 });
      api.sound(value === 6 ? 'bell' : 'coinClink', { volume: 0.5 });
      api.emit({ n: 40, at: land, spawn: 'sphere', radius: 0.2, shape: 'k:star_06', color: [col, '#ffffff'], dir: V(0, 1, 0), spread: 0.8, speed: [0.5, 1.4], drag: 1.6, life: [0.5, 0.9], size: [0.06, 0.12], sizeEnd: 0.3 });
      api.light({ pos: land.clone().setY(0.7), color: col, peak: 5, attack: 0.02, release: 0.6, punch: true });
      api.label({ pos: land, title: `${value}`, sub: [say(['−2 DEF', '−2 DEF']), say(['Peschi 1', 'Draw 1']), say(['Peschi 1', 'Draw 1']), '+2 ATK', '+2 ATK', '+2 PA'][value - 1], color: col, icon: 'dice' });
    });
  });
}

/* ═══════ Cavalieri (ingresso) ═══════ */
const knight = (rarity, o) => (api) => {
  entrance(api, { rarity, title: nameOf(api), sub: D(api), ...o });
};
const K000 = knight('comune', {
  color: '#ff7a3a', color2: '#ffb060', icon: 'chain',
  extra: (api, { K, LAND }) => { api.at(LAND + 0.1, () => { api.sound('latch', { volume: 0.4 }); api.emit({ n: 26, at: K.clone().setY(0.1), spawn: 'ring', radius: 0.6, squash: 1.3, shape: 'k:trace_02', color: ['#ff9a3a', '#ff5a1a'], vel: (i, x, z) => [-z * 2.4, 0.3, x * 2.4], life: [0.4, 0.6], size: [0.15, 0.25] }); }); },
});
const K001 = knight('comune', { color: '#e0c070', color2: '#fff0c0', icon: 'urn', mote: 'k:light_03' });
const K002 = knight('comune', {
  color: '#6ab0ff', color2: '#cfe6ff', icon: 'banner',
  extra: (api, { K, LAND }) => orbitIn(api, { at: LAND + 0.05, pos: K, count: 1, color: '#6ab0ff', core: '#e8f4ff', dur: 0.6, spin: 7 }),
});
const K003 = knight('comune', {
  color: '#ff4a2a', color2: '#ffb060', icon: 'flame', mote: 'k:flame_02',
  extra: (api, { K, LAND }) => { api.at(LAND, () => api.emit({ n: 40, at: K.clone().setY(0.05), spawn: 'disc', radius: 0.5, squash: 1.3, shape: 'k:flame_04', color: ['#ff6a2a', '#ffb050'], colorEnd: '#3a0600', alpha: 0.7, dir: V(0, 1, 0), spread: 0.2, speed: [0.5, 1.0], life: [0.4, 0.7], size: [0.12, 0.22], sizeEnd: 0.3 })); },
});
const K004 = knight('rara', {
  color: '#8ac0ff', color2: '#d8ecff', icon: 'shield',
  extra: (api, { K, LAND }) => api.at(LAND + 0.1, () => {
    const d = api.add(dome({ color: '#8ac0ff', radius: 0.8 }));
    d.obj.position.copy(K).setY(0.01);
    api.sound('shield', { volume: 0.4 });
    api.anim((t) => { d.u.uReveal.value = 1.05 * ease.out(clamp01(t / 0.35)); d.u.uA.value = 0.8 * (1 - seg(t, 0.6, 1.0)); return t < 1.0; });
  }),
});
const K005 = knight('rara', {
  color: '#d8b080', color2: '#fff0d0', icon: 'skull', smoke: ['#3a2a20', '#2a1e16'],
  extra: (api, { K, LAND }) => api.at(LAND, () => { api.sound('punch', { volume: 0.5 }); api.sound('woodHeavy', { volume: 0.4 }); api.emit({ n: 40, at: K.clone().setY(0.1), spawn: 'disc', radius: 0.35, layer: 'norm', shape: 'flake', color: ['#e8dcc0', '#b8a888'], dir: V(0, 1, 0), spread: 0.6, speed: [1.2, 2.4], gravity: 6, life: [0.6, 1.0], size: [0.025, 0.05] }); }),
});
const K006 = knight('rara', {
  color: '#b8d4ff', color2: '#ffffff', icon: 'eyeOff', mote: 'k:light_01',
  extra: (api, { K, LAND }) => api.at(LAND + 0.1, () => { api.env('desat', 0.35, { attack: 0.1, hold: 0.4, release: 0.5 }); api.synth('ring', { f: 392, vol: 0.03, dur: 1.6 }); }),
});
const K007 = knight('rara', {
  color: '#8adf3a', color2: '#d8ff8a', icon: 'flask', smoke: ['#2a3a14', '#1a240c'], mote: 'bubble',
  extra: (api, { K, LAND, p }) => {
    const E = api.knight(p === 1 ? 2 : 1);
    api.at(LAND + 0.1, () => { api.synth('bubbles', { n: 12, dur: 1, vol: 0.12 }); api.emit({ n: 40, at: K.clone().setY(0.05), spawn: 'disc', radius: 0.5, squash: 1.3, shape: 'bubble', color: ['#c6ff7a', '#8aff3a'], dir: V(0, 1, 0), spread: 0.15, speed: [0.15, 0.4], life: [0.6, 1.1], size: [0.04, 0.09], sizeEnd: 1.4 }); });
    bolt(api, { from: K.clone().setY(0.5), to: E.clone().setY(0.15), at: LAND + 0.4, dur: 0.4, arc: 0.6, color: '#8aff3a', core: '#e8ffc0', size: 0.05, trail: 'k:smoke_02', trailLayer: 'add', onHit: (pt) => burst(api, pt, { color: '#8aff3a', n: 30, light: 3, ring: false }) });
  },
});
const K008 = knight('epica', {
  color: '#ff5a3a', color2: '#ffc0a0', icon: 'swords',
  extra: (api, { K, LAND }) => api.at(LAND + 0.15, () => {
    const w = api.add(spectralWeapon({ kind: 'axe', glow: '#ff5a3a', scale: 1.4 }));
    w.obj.position.copy(K).add(V(0.55, 0.9, 0));
    api.sound('slice', { volume: 0.5, delay: 0.3 });
    api.anim((t) => { w.setDissolve(t < 0.6 ? 1 - ease.out(clamp01(t / 0.3)) : seg(t, 0.6, 1.0)); w.obj.rotation.set(0, 0, lerp(0.6, -1.6, ease.inOut(seg(t, 0.25, 0.45)))); return t < 1.0; });
  }),
});
const K009 = knight('epica', {
  color: '#8a7aff', color2: '#d0c8ff', icon: 'eyeOff', smoke: ['#0e0a18', '#1a1428'],
  extra: (api, { K, LAND }) => api.at(LAND + 0.05, () => {
    api.env('dim', 0.35, { attack: 0.2, hold: 0.6, release: 0.5 });
    api.emit({ n: 60, at: K.clone().setY(0.1), spawn: 'disc', radius: 0.6, squash: 1.3, layer: 'norm', shape: 'k:smoke_09', color: ['#0a0812', '#14101e'], alpha: 0.75, dir: V(0, 1, 0), spread: 0.4, speed: [0.1, 0.3], turb: 0.2, life: [1.2, 1.8], size: [0.35, 0.6], sizeEnd: 2 });
    api.synth('hiss', { dur: 1.2, vol: 0.06 });
  }),
});
const K011 = knight('epica', {
  color: '#d04aff', color2: '#ff7ab0', icon: 'seal',
  extra: (api, { K, LAND }) => {
    orbitOut(api, { at: LAND + 0.3, pos: K, count: 2, color: '#4ab0ff', core: '#e0f4ff' });
    api.at(LAND + 0.6, () => { api.synth('heartbeat', { vol: 0.4 }); api.emit({ n: 40, at: K.clone().setY(0.1), spawn: 'disc', radius: 0.45, shape: 'k:magic_01', color: ['#d04aff', '#ff4a7a'], alpha: 0.6, dir: V(0, 1, 0), spread: 0.2, speed: [0.3, 0.7], life: [0.6, 1.0], size: [0.15, 0.25], sizeEnd: 0.3 }); });
  },
});
const K012 = knight('leggendaria', {
  color: '#ffcf4a', color2: '#fff0b0', icon: 'crown', mote: 'k:star_04',
  extra: (api, { K, LAND, dur }) => {
    api.at(LAND + 0.05, () => {
      const col = api.add(pillar({ color: '#ffcf4a', height: 3.2, radius: 0.5 }));
      col.obj.position.copy(K).setY(0.01);
      api.sound('bell', { volume: 0.45 });
      api.synth('ring', { f: 523, vol: 0.04, dur: 2.0 });
      api.synth('ring', { f: 784, vol: 0.03, dur: 2.0, at: 0.1 });
      const end = dur - LAND - 0.1;
      api.anim((t) => { col.u.uA.value = ease.out(clamp01(t / 0.3)) * (1 - seg(t, end - 0.6, end)); return t < end; });
      riseAround(api, K, { color: '#ffcf4a', color2: '#fff0b0', n: 80, shape: 'k:star_04', delay: [0, 1.2] });
    });
    /* la corona d'oro scende sulla carta */
    sigilDive(api, { at: LAND + 0.9, pos: K, icon: 'crown', tone: '#ffd24a', glow: '#ffb020', size: 0.8, hold: 0.6, dive: 0.3, height: 1.15 });
  },
});
const K014 = knight('leggendaria', {
  color: '#7affd8', color2: '#e0fff6', icon: 'skull', smoke: ['#0a1a18', '#12241f'], mote: 'k:twirl_01',
  extra: (api, { K, LAND }) => {
    souls(api, LAND + 0.1, K, '#7affd8', 12);
    api.at(LAND + 0.2, () => {
      api.env('desat', 0.4, { attack: 0.2, hold: 0.8, release: 0.6 });
      api.synth('drone', { f: 62, dur: 1.6, vol: 0.1 });
      const d = api.add(dome({ color: '#7affd8', radius: 0.9 }));
      d.obj.position.copy(K).setY(0.01);
      api.anim((t) => { d.u.uReveal.value = 1.05 * ease.out(clamp01(t / 0.5)); d.u.uA.value = 0.55 * (1 - seg(t, 1.0, 1.5)); return t < 1.5; });
    });
  },
});

/* ═══════ Armi ═══════ */
const W = (o) => (api) => weapon(api, { title: nameOf(api), sub: D(api), ...o });
const W016 = W({ kind: 'sword', glow: '#ff9a4a', metal: '#2a2a30', power: 0.9 });
const W017 = W({
  kind: 'mace', glow: '#ff7a3a', metal: '#3a3436', power: 1, scale: 1.8,
  extra: (api, c, I) => api.at(I + 0.25, () => {
    /* i chiodi volano sul nemico e ne graffiano lo scudo futuro */
    api.emit({ n: 26, at: c.me.clone().setY(0.6), shape: 'k:scratch_01', color: ['#d0c0b0', '#8a7a6a'], vel: () => { const d = c.en.clone().sub(c.me).setY(0.4).normalize(); return [d.x * 4 + (Math.random() - 0.5), d.y * 3, d.z * 4 + (Math.random() - 0.5)]; }, gravity: 4, life: [0.45, 0.6], size: [0.1, 0.16] });
    api.at(I + 0.7, () => { api.sound('metalMid', { volume: 0.4 }); api.emit({ n: 30, at: c.en.clone().setY(0.15), shape: 'spark', color: ['#ffe0b0', '#ff9a3a'], speed: [0.8, 2], gravity: 4, life: [0.3, 0.5], size: [0.02, 0.04] }); });
  }),
});
const W018 = W({
  kind: 'axe', glow: '#ff4a2a', metal: '#3a3030', power: 1.15,
  extra: (api, c, I) => sigilDive(api, { at: I + 0.25, pos: c.en, icon: 'skull', tone: '#ff6a4a', glow: '#c01a0a', size: 0.6, hold: 0.4, dive: 0.2 }),
});
const W019 = W({
  kind: 'sword', glow: '#ff1a2a', metal: '#3a1418', power: 1.1,
  extra: (api, c, I) => api.at(I, () => { api.synth('heartbeat', { vol: 0.35, at: 0.15 }); api.emit({ n: 50, at: c.me.clone().setY(0.3), layer: 'norm', shape: 'k:scorch_01', color: ['#6a0808', '#3a0404'], dir: V(0, 1, 0), spread: 0.7, speed: [0.8, 1.8], gravity: 5, life: [0.6, 1.0], size: [0.06, 0.12] }); }),
});
const W020 = W({
  kind: 'greatsword', glow: '#ff8a3a', metal: '#2e2a2a', power: 1.25, scale: 1.45,
  extra: (api, c, I) => { orbitOut(api, { at: I + 0.3, pos: c.me, count: 1, color: '#4ab0ff', core: '#e0f4ff' }); api.at(I, () => api.emit({ n: 50, at: c.me.clone().setY(0.03), spawn: 'ring', radius: 0.4, squash: 1.3, layer: 'norm', shape: 'k:dirt_02', color: ['#5a4430', '#3a2c20'], radialSpeed: [1, 2], dir: V(0, 1, 0), spread: 0.3, speed: [0.3, 0.8], gravity: 3, life: [0.6, 1.0], size: [0.12, 0.2] })); },
});
const W021 = W({ kind: 'flail', glow: '#ff6a2a', metal: '#3a3436', power: 1.15, extra: (api, c, I) => bind(api, I + 0.3, c.en, { glow: '#ff6a2a', life: 1.1 }) });
const W022 = W({ kind: 'scythe', glow: '#7affd8', metal: '#1e2228', power: 1.15, extra: (api, c, I) => souls(api, I + 0.2, c.me, '#7affd8', 10) });
const W023 = W({ kind: 'hammer', glow: '#ffae4a', metal: '#4a4640', power: 1.3, extra: (api, c, I) => shatterDome(api, I + 0.3, c.en, '#8ac0ff') });
const W024 = W({
  kind: 'void', glow: '#a04aff', power: 1.45, legendary: true, scale: 1.6,
  extra: (api, c, I) => {
    /* il vuoto inghiotte il terreno attivo */
    const tp = api.terrainPos(c.by).lerp(api.terrainPos(c.foe), 0.5).setY(0.02);
    api.at(I + 0.35, () => {
      const vor = api.add(runeCircle({ color: '#0a0414', radius: 1.6, mode: 'vortex', dark: true }));
      vor.obj.position.copy(V(0, 0.02, -0.2));
      api.synth('riser', { dur: 0.6, vol: 0.2 });
      api.synth('drone', { f: 33, dur: 1.4, vol: 0.18 });
      api.env('radial', 0.6, { attack: 0.3, hold: 0.3, release: 0.4 });
      api.anim((t) => {
        vor.u.uDraw.value = 1; vor.u.uSpin.value = 2;
        vor.obj.scale.setScalar(Math.max(0.01, ease.out(seg(t, 0, 0.4)) * (1 - ease.in(seg(t, 0.9, 1.3)))));
        if (t < 1) api.emit({ n: 6, at: V(0, 0.05, -0.2), spawn: 'ring', radius: 2.6, shape: 'k:magic_02', color: ['#a04aff', '#d0a0ff'], alpha: 0.7, vel: (i, x, z) => [-x * 2.2 - z, 0.1, -z * 2.2 + x], life: [0.45, 0.6], size: [0.12, 0.2], sizeEnd: 0.2 });
        return t < 1.3;
      });
      void tp;
    });
    api.at(I + 1.4, () => { api.synth('boom', { vol: 0.5, depth: 0.6, tail: 0.8 }); punch(api, { shake: 0.4, aberr: 0.5, bloom: 0.4, flash: '#a04aff' }); });
    api.at(I + 0.5, () => api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#c080ff' }));
  },
});
const W025 = W({
  kind: 'royal', glow: '#ffcf4a', power: 1.45, legendary: true, scale: 1.6,
  extra: (api, c, I) => {
    dizzy(api, I + 0.35, c.en);
    orbitOut(api, { at: I + 0.4, pos: c.en, count: 2, color: '#ffcf4a', core: '#fff6c0' });
    api.at(I + 0.5, () => api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#ffcf4a' }));
  },
});
const W026 = W({
  kind: 'greatsword', glow: '#ff1a1a', metal: '#2a0e10', power: 1.5, legendary: true, scale: 1.6,
  extra: (api, c, I) => {
    api.at(I + 0.1, () => {
      const col = api.add(pillar({ color: '#ff2a1a', height: 2.6, radius: 0.45, speed: 2.6 }));
      col.obj.position.copy(c.me).setY(0.01);
      api.synth('heartbeat', { vol: 0.5, at: 0.1 });
      api.synth('roar', { dur: 0.9, vol: 0.25, at: 0.4 });
      api.anim((t) => { col.u.uA.value = ease.out(clamp01(t / 0.3)) * (1 - seg(t, 1.0, 1.6)); return t < 1.6; });
      souls(api, I + 0.3, c.me, '#ff4a3a', 8);
    });
    api.at(I + 0.5, () => api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#ff5a4a' }));
  },
});

/* ═══════ Scudi ═══════ */
const S = (o) => (api) => shield(api, { title: nameOf(api), sub: D(api), ...o });
const S027 = S({ color: '#c89a5a', hex: 6, rise: 'woodHeavy', knock: 'woodHeavy', debris: { shape: 'flake', color: ['#6a4a2a', '#4a3018'], n: 50 } });
const S028 = S({ color: '#9ac8ff', hex: 8, rise: 'latch', knock: 'metalMid' });
const S029 = S({ color: '#c0b8a8', hex: 5, rise: 'thud', knock: 'thud', debris: { shape: 'k:dirt_01', color: ['#6a6258', '#4a443c'], n: 40, size: [0.1, 0.18] } });
const S030 = S({
  color: '#7adf6a', hex: 12, rise: 'latch', knock: 'metalMid', labelColor: '#a8ff8a',
  extra: (api, c) => api.at(0.35, () => api.emit({ n: 60, at: c.me.clone().setY(0.3), spawn: 'sphere', radius: 0.8, shape: 'flake', color: ['#5aaf4a', '#d0b04a'], vel: (i, x, z) => [-x * 0.8, 0.4, -z * 0.8], life: [0.5, 0.8], size: [0.03, 0.05] })),
});
const S031 = S({ color: '#a070ff', hex: 9, rise: 'latch', knock: 'metalMid', extra: (api, c) => api.at(0.3, () => api.emit({ n: 40, at: c.me.clone().setY(0.05), spawn: 'ring', radius: 0.9, squash: 1.25, layer: 'norm', shape: 'k:smoke_02', color: ['#1a0a28', '#2a1440'], alpha: 0.6, dir: V(0, 1, 0), spread: 0.2, speed: [0.1, 0.3], turb: 0.1, life: [1.0, 1.4], size: [0.3, 0.5], sizeEnd: 1.8 })) });
const S032 = S({
  color: '#ff7a4a', hex: 7, rise: 'slice', knock: 'chop',
  extra: (api, c) => api.at(0.95, () => api.emit({ n: 40, at: c.me.clone().setY(0.35), spawn: 'sphere', radius: 0.6, shape: 'k:spark_07', color: ['#ffb060', '#ff4a1a'], radialSpeed: [1.5, 2.4], dir: V(0, 0.3, 0), spread: 0.2, speed: [0.2, 0.5], drag: 2, life: [0.35, 0.5], size: [0.15, 0.25] })),
});
const S033 = S({
  color: '#4a7aff', hex: 10, rise: 'glass', knock: 'bell',
  extra: (api, c) => api.at(0.3, () => {
    const vor = api.add(runeCircle({ color: '#02040e', radius: 0.9, mode: 'vortex', dark: true }));
    vor.obj.position.copy(c.me).setY(0.011);
    api.anim((t) => { vor.u.uDraw.value = 1; vor.u.uSpin.value = 1.2; vor.u.uA.value = ease.out(clamp01(t / 0.4)) * (1 - seg(t, 1.6, 2.0)); return t < 2.0; });
  }),
});
const S034 = S({
  color: '#9a4aff', hex: 9, rise: 'latch', knock: 'metalMid', labelColor: '#c08aff',
  extra: (api, c) => { orbitOut(api, { at: 1.0, pos: c.me, count: 1, color: '#ff4a3a', core: '#ffd0c0' }); api.at(1.0, () => api.synth('drone', { f: 40, dur: 1.0, vol: 0.1 })); },
});
const S035 = S({
  color: '#c8ff8a', hex: 9, rise: 'bell', knock: 'bell', labelColor: '#e0ff9a',
  extra: (api, c) => { api.env('letterbox', 1, { at: 0, attack: 0.4, hold: 2.2, release: 0.5 }); sigilDive(api, { at: 1.3, pos: c.me, icon: 'crown', tone: '#e0ff9a', glow: '#8adf3a', size: 0.7, hold: 0.55, dive: 0.25, height: 1.15 }); souls(api, 1.2, c.me, '#c8ff8a', 8); api.at(1.1, () => api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#d8ff9a' })); },
});
const S036 = S({
  color: '#fff0c0', hex: 11, rise: 'bell', knock: 'bell', labelColor: '#fff0c0',
  extra: (api, c) => {
    api.env('letterbox', 1, { at: 0, attack: 0.4, hold: 2.2, release: 0.5 });
    /* le maledizioni escono dal Cavaliere come fumo nero e bruciano nella luce */
    api.at(1.0, () => {
      api.emit({ n: 50, at: c.me.clone().setY(0.1), spawn: 'disc', radius: 0.4, layer: 'norm', shape: 'k:smoke_07', color: ['#120a14', '#241428'], alpha: 0.7, dir: V(0, 1, 0), spread: 0.2, speed: [0.6, 1.1], turb: 0.15, life: [0.7, 1.0], size: [0.2, 0.35], sizeEnd: 1.5, colorEnd: '#fff0c0' });
      const col = api.add(pillar({ color: '#fff0c0', height: 3, radius: 0.45 }));
      col.obj.position.copy(c.me).setY(0.01);
      api.synth('ring', { f: 659, vol: 0.04, dur: 1.8 });
      api.anim((t) => { col.u.uA.value = ease.out(clamp01(t / 0.3)) * (1 - seg(t, 1.0, 1.6)); return t < 1.6; });
    });
    api.at(1.1, () => api.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#fff0c0' }));
  },
});

/* ═══════ Oggetti ═══════ */
const I037 = (api) => heal(api, { color: '#ff7a8a', color2: '#ffd0a0', title: D(api), sub: nameOf(api), icon: 'heart', power: 0.95 });
const I038 = (api) => energy(api, { count: 2, color: '#ffb84a', title: D(api), sub: nameOf(api), icon: 'flask' });
const I039 = (api) => hex(api, { style: 'sand', color: '#c8a060', color2: '#f0d8a0', dark: '#4a3820', icon: 'eyeOff', title: nameOf(api), sub: D(api) });
const I040 = (api) => steal(api, { mode: 'grab', color: '#b07cff', title: nameOf(api), sub: D(api), icon: 'noSword' });
const I041 = (api) => rage(api, { color: '#ff3a1a', title: D(api), sub: nameOf(api), icon: 'flame', gain: { count: 3, color: '#ff4a2a' }, loss: { count: 2, color: '#4ab0ff' } });
const I042 = (api) => heal(api, {
  color: '#e8f4ff', color2: '#ffe8a0', title: nameOf(api), sub: D(api), icon: 'sparkle', power: 1.3,
  extra: (api2, c) => {
    /* piume che cadono dall'alto */
    api2.emit({ n: 30, at: c.me.clone().setY(2.6), spawn: 'disc', radius: 0.9, shape: 'k:trace_03', color: ['#ffffff', '#fff0d0'], alpha: 0.8, dir: V(0, -1, 0), spread: 0.2, speed: [0.25, 0.45], turb: 0.25, life: [1.8, 2.2], size: [0.14, 0.22], delay: [0, 0.6] });
    api2.at(0.45, () => { api2.sound('bell', { volume: 0.35 }); api2.synth('ring', { f: 1046, vol: 0.035, dur: 2 }); });
  },
});
const I043 = (api) => hex(api, {
  style: 'blood', color: '#a01010', color2: '#ff3a2a', dark: '#2a0404', icon: 'drop', title: nameOf(api), sub: D(api),
  extra: (api2, c, T) => api2.at(0.62, () => api2.emit({ n: 60, at: T.clone().setY(0.2), layer: 'norm', shape: 'k:scorch_01', color: ['#6a0808', '#3a0404'], dir: V(0, 1, 0), spread: 0.8, speed: [1, 2], gravity: 6, life: [0.6, 1.0], size: [0.05, 0.1] })),
});
const I044 = (api) => energy(api, {
  count: 1, color: '#7aff9a', core: '#e8ffe8', title: D(api), sub: nameOf(api), icon: 'cards',
  extra: (api2, c) => api2.at(1.2, () => {
    const from = c.me.clone().setY(0.3);
    const to = api2.handPos(c.by).add(V(0, -0.2, -0.3));
    const o = api2.add(orb({ color: '#7aff9a', core: '#ffffff' }));
    o.obj.scale.setScalar(0.06);
    api2.sound('cardReveal', { volume: 0.5, delay: 0.3 });
    api2.anim((t) => { const k = ease.inOut(clamp01(t / 0.45)); o.obj.position.lerpVectors(from, to, k); o.obj.position.y += Math.sin(k * Math.PI) * 0.5; if (k >= 1) { o.u.uA.value = 0; return false; } api2.emit({ n: 2, at: o.obj.position, shape: 'k:star_06', color: ['#7aff9a', '#ffffff'], alpha: 0.7, speed: [0.02, 0.1], life: [0.3, 0.5], size: [0.08, 0.14] }); return true; });
  }),
});
const I045 = (api) => {
  /* Sacrificio: il sangue del Cavaliere sale, gli altri slot bruciano, poi 11/11 */
  const c = rage(api, {
    color: '#ff1a1a', color2: '#ff7a3a', title: nameOf(api), sub: D(api), icon: 'skull',
    gain: { count: 4, color: '#ff2a1a' },
    extra: (api2, cx) => {
      api2.env('letterbox', 1, { at: 0, attack: 0.4, hold: 1.8, release: 0.5 });
      const hand = api2.handPos(cx.by);
      api2.at(1.0, () => {
        for (let i = 0; i < 2; i++) api2.at(1.0 + i * 0.15, () => {
          const sh = api2.add(shards({ texture: cardBack(), scale: 0.7, n: 50, power: 1.2, dir: V(0, 1, cx.by === 1 ? -0.4 : 0.4) }));
          sh.obj.position.copy(hand).add(V((i - 0.5) * 0.7, -0.1, 0));
          sh.obj.rotation.set(cx.by === 1 ? 1.12 : -0.4, 0, 0);
          api2.sound('glass', { volume: 0.45 });
        });
      });
      souls(api2, 1.3, cx.me, '#ff4a3a', 10);
    },
  });
  void c;
};
const I046 = (api) => steal(api, { mode: 'wipe', color: '#b07cff', title: nameOf(api), sub: D(api), icon: 'skull' });
const I047 = (api) => hex(api, { style: 'fog', color: '#a8b8c0', color2: '#e0eef4', dark: '#3a4448', icon: 'eyeOff', title: nameOf(api), sub: D(api) });
const I048 = (api) => hex(api, { style: 'dust', color: '#5a3a7a', color2: '#b07cff', dark: '#140a1e', icon: 'arrowDown', title: nameOf(api), sub: D(api) });
const I049 = (api) => hex(api, {
  style: 'grave', target: 'me', color: '#4adfb0', color2: '#b0ffe8', dark: '#0a1a16', icon: 'urn', title: nameOf(api), sub: D(api),
  extra: (api2, c) => souls(api2, 0.7, c.me, '#7affd8', 8),
});
const I060 = (api) => heal(api, {
  color: '#ff6a2a', color2: '#ffc060', title: D(api), sub: nameOf(api), icon: 'flame', power: 1,
  extra: (api2, c) => api2.at(0.47, () => api2.emit({ n: 50, at: c.me.clone().setY(0.05), spawn: 'disc', radius: 0.5, squash: 1.3, shape: 'k:flame_01', color: ['#ff6a2a', '#ffb050'], colorEnd: '#3a0600', alpha: 0.7, dir: V(0, 1, 0), spread: 0.15, speed: [0.4, 0.9], life: [0.5, 0.9], size: [0.12, 0.22], sizeEnd: 0.3, delay: [0, 0.6] })),
});
const I061 = (api) => heal(api, {
  color: '#ffd24a', color2: '#fff4c0', title: D(api), sub: nameOf(api), icon: 'flask', power: 1.1,
  extra: (api2, c) => orbitIn(api2, { at: 0.55, pos: c.me, count: 2, color: '#ffcf4a', core: '#fff6c0', dur: 0.8, spin: 6 }),
});
const I062 = (api) => hex(api, { style: 'ash', color: '#6a5a50', color2: '#ff8a4a', dark: '#1a1410', icon: 'eyeOff', title: nameOf(api), sub: D(api) });
const I063 = (api) => steal(api, { mode: 'hook', color: '#ff5a3a', title: nameOf(api), sub: D(api), icon: 'chain', count: 2, orb: '#ff4a2a' });
const I065 = (api) => {
  /* Lacrime del Crepuscolo: ATK e DEF si scambiano girando attorno al Cavaliere */
  const c = { me: api.knight(api.args.by) };
  api.focus(c.me.clone().setY(0.3));
  api.env('dim', 0.35, { attack: 0.3, hold: 1.2, release: 0.5 });
  api.env('vignette', 0.35, { attack: 0.3, hold: 1.2, release: 0.5 });
  api.sound('item', { volume: 0.6 });
  api.synth('drone', { f: 55, dur: 1.8, vol: 0.1 });
  const rc = api.add(runeCircle({ color: '#c08aff', radius: 0.85 }));
  rc.obj.position.copy(c.me).setY(0.013);
  const a = api.add(orb({ color: '#ff4a3a', core: '#ffd0c0' }));
  const b = api.add(orb({ color: '#4ab0ff', core: '#e0f4ff' }));
  [a, b].forEach((o) => o.obj.scale.setScalar(0.08));
  api.anim((t) => {
    rc.u.uDraw.value = ease.out(clamp01(t / 0.4)); rc.u.uA.value = 0.8 * (1 - seg(t, 1.6, 1.95));
    const k = ease.inOut(seg(t, 0.35, 1.25));
    const ang = k * Math.PI + t * 0.8;
    const r = 0.5;
    const h = 0.55 + Math.sin(k * Math.PI) * 0.25;
    a.obj.position.copy(c.me).add(V(Math.cos(ang) * r, h, Math.sin(ang) * r * 1.2));
    b.obj.position.copy(c.me).add(V(Math.cos(ang + Math.PI) * r, h, Math.sin(ang + Math.PI) * r * 1.2));
    const fade = ease.out(clamp01(t / 0.25)) * (1 - seg(t, 1.45, 1.7));
    a.u.uA.value = fade; b.u.uA.value = fade;
    if (t < 1.5) for (const o of [a, b]) api.emit({ n: 1, at: o.obj.position, shape: 'k:magic_04', color: [o === a ? '#ff4a3a' : '#4ab0ff', '#ffffff'], alpha: 0.6, speed: [0.01, 0.05], life: [0.3, 0.5], size: [0.1, 0.16], sizeEnd: 0.2 });
    return t < 1.95;
  });
  api.at(0.4, () => api.synth('whoosh', { from: 400, to: 1600, dur: 0.8, vol: 0.18 }));
  api.at(1.45, () => { punch(api, { shake: 0.15, aberr: 0.3, bloom: 0.3 }); api.sound('glassLight', { volume: 0.5 }); burst(api, c.me.clone().setY(0.2), { color: '#c08aff', n: 50 }); });
  tag(api, 1.5, c.me, nameOf(api), D(api), '#c08aff', 'mirror');
};
const I066 = (api) => rage(api, {
  color: '#ff2a1a', color2: '#ffb050', title: nameOf(api), sub: D(api), icon: 'swords',
  extra: (api2, c) => {
    api2.env('letterbox', 1, { at: 0, attack: 0.4, hold: 2.2, release: 0.5 });
    /* due fendenti rossi in croce sopra il Cavaliere */
    [0.9, 1.15].forEach((at, i) => api2.at(at, () => {
      api2.sound('slice', { volume: 0.55 });
      api2.synth('whoosh', { from: 3000, to: 500, dur: 0.15, vol: 0.3 });
      api2.emit({ n: 1, at: c.me.clone().add(V(0, 0.8, 0.2)), shape: i ? 'k:slash_02' : 'k:slash_01', color: ['#ff4a2a', '#ffd0a0'], vel: () => [0, 0, 0], life: [0.35, 0.35], size: [1.4, 1.4], sizeEnd: 1.3 });
      api2.emit({ n: 30, at: c.me.clone().add(V(0, 0.8, 0.2)), shape: 'spark', color: ['#ffd0a0', '#ff4a2a'], speed: [1, 2.5], gravity: 3, life: [0.3, 0.5], size: [0.02, 0.04] });
    }));
    api2.at(1.6, () => api2.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#ff5a3a' }));
  },
});
const I067 = (api) => {
  const c = { me: api.knight(api.args.by) };
  const roll = api.args.fx?.find((e) => /^dice/.test(e.key))?.roll ?? 6;
  api.focus(c.me.clone().setY(0.2));
  api.env('dim', 0.3, { attack: 0.3, hold: 1.4, release: 0.5 });
  api.env('vignette', 0.35, { attack: 0.3, hold: 1.4, release: 0.5 });
  api.sound('item', { volume: 0.6 });
  api.synth('riser', { dur: 0.6, vol: 0.12 });
  rollDie(api, 0.1, c.me, roll);
  /* poi l'effetto del tiro */
  const at = 1.35;
  if (roll === 1) orbitOut(api, { at, pos: c.me, count: 2, color: '#4ab0ff', core: '#e0f4ff' });
  else if (roll <= 3) orbitOut(api, { at, pos: c.me, count: 1, color: '#7aff9a', core: '#e8ffe8', to: api.handPos(api.args.by).add(V(0, -0.3, -0.3)), dur: 0.7 });
  else if (roll <= 5) orbitIn(api, { at, pos: c.me, count: 2, color: '#ff4a2a', core: '#ffd0b0', dur: 0.6, chime: 'metalMid' });
  else orbitIn(api, { at, pos: c.me, count: 2, color: '#ffcf4a', core: '#fff6c0', dur: 0.6 });
};
const I068 = (api) => rage(api, {
  color: '#d0302a', color2: '#ffcf4a', title: nameOf(api), sub: D(api), icon: 'seal',
  loss: { count: 3, color: '#4ab0ff' }, gain: { count: 3, color: '#ffcf4a' },
  extra: (api2, c) => {
    api2.env('letterbox', 1, { at: 0, attack: 0.4, hold: 2.2, release: 0.5 });
    api2.at(0.3, () => { api2.synth('drone', { f: 36, dur: 2, vol: 0.14 }); api2.sound('bell', { volume: 0.3, delay: 0.6 }); });
    api2.at(1.6, () => api2.banner({ title: c.name, sub: say(['Leggendaria', 'Legendary']), color: '#ffcf4a' }));
  },
});
const I069 = (api) => steal(api, { mode: 'hand', color: '#b07cff', title: nameOf(api), sub: D(api), icon: 'pouch' });
const I070 = (api) => heal(api, {
  color: '#7ac8ff', color2: '#e0f4ff', title: nameOf(api), sub: D(api), icon: 'sparkle', power: 1.05,
  extra: (api2, c) => { strike(api2, 0.85, c.en, '#bfe0ff', 2); orbitOut(api2, { at: 1.0, pos: c.en, count: 1, color: '#ffcf4a', core: '#fff6c0' }); },
});
const I071 = (api) => hex(api, { style: 'smoke', color: '#6a9a2a', color2: '#b8ff6a', dark: '#1a240e', icon: 'flask', title: nameOf(api), sub: D(api) });

/* ═══════ Terreni ═══════ */
const T = (o) => (api) => terrain(api, { title: nameOf(api), sub: D(api), ...o });
/** precipitazione dall'alto su tutto il tavolo */
const sky = (api, C, o) => api.emit({ at: C.clone().setY(o.h ?? 3.2), spawn: 'box', box: [6, 0.2, 4], ...o });
const T050 = T({
  color: '#d08a4a', icon: 'mountain', drone: 38,
  weather: (api, c, C) => {
    const cr = api.add(groundCracks({ size: 4 }));
    cr.obj.position.copy(C).setY(0.011);
    api.sound('quake', { volume: 0.8, delay: 0.3 });
    api.synth('rumble', { dur: 1.6, vol: 0.4, at: 0.3 });
    api.env('shake', 0.8, { at: 0.4, attack: 0.1, hold: 0.6, release: 0.5 });
    api.anim((t) => { cr.u.uReveal.value = ease.out(seg(t, 0.3, 1.0)); cr.u.uHeat.value = 0.6 * (1 - seg(t, 1.0, 1.9)); cr.u.uAlpha.value = 1 - seg(t, 1.5, 1.95); return t < 1.95; });
    [api.knight(1), api.knight(2)].forEach((K) => api.at(0.5, () => api.emit({ n: 50, at: K.clone().setY(0.05), spawn: 'disc', radius: 0.6, layer: 'norm', shape: 'k:dirt_02', color: ['#6a5238', '#4a3a28'], dir: V(0, 1, 0), spread: 0.4, speed: [0.5, 1.3], gravity: 2, life: [0.8, 1.3], size: [0.1, 0.2] })));
  },
});
const T051 = T({
  color: '#ffe08a', icon: 'chapel',
  weather: (api, c, C) => {
    sky(api, C, { n: 160, shape: 'k:trace_01', color: ['#fff0b0', '#ffd27a'], alpha: 0.7, dir: V(0.05, -1, 0), spread: 0.02, speed: [3.5, 4.5], life: [0.7, 0.9], size: [0.08, 0.12], delay: [0.2, 1.2] });
    api.synth('ring', { f: 1046, vol: 0.03, dur: 1.6, at: 0.3 });
    api.sound('bell', { volume: 0.3, delay: 0.3 });
    [1, 2].forEach((p) => orbitIn(api, { at: 0.8, pos: api.knight(p), count: 2, color: '#4ab0ff', core: '#e0f4ff', dur: 0.7 }));
  },
});
const T052 = T({
  color: '#ff3a1a', icon: 'chain', circle: 'runes', drone: 36,
  weather: (api) => { bind(api, 0.45, api.knight(1), { glow: '#ff3a1a', life: 1.6 }); bind(api, 0.55, api.knight(2), { glow: '#ff3a1a', life: 1.5 }); api.at(0.4, () => api.emit({ n: 60, at: V(0, 0.05, -0.2), spawn: 'disc', radius: 2.2, shape: 'k:flame_06', color: ['#ff4a1a', '#ff9a3a'], colorEnd: '#3a0600', alpha: 0.6, dir: V(0, 1, 0), spread: 0.1, speed: [0.3, 0.6], life: [0.6, 1.0], size: [0.1, 0.2], sizeEnd: 0.3, delay: [0, 1.0] })); },
});
const T053 = T({
  color: '#9a7aff', icon: 'eyeOff', drone: 52,
  weather: (api, c, C) => {
    api.env('desat', 0.3, { at: 0.2, attack: 0.5, hold: 0.8, release: 0.5 });
    api.emit({ n: 70, at: C.clone().setY(0.1), spawn: 'disc', radius: 2.6, squash: 0.8, layer: 'norm', shape: 'k:smoke_01', color: ['#3a3058', '#24203a'], alpha: 0.5, dir: V(1, 0.1, 0), spread: 0.3, speed: [0.05, 0.2], turb: 0.1, life: [1.4, 2.0], size: [0.6, 1.0], sizeEnd: 1.6, delay: [0, 0.6] });
    [1, 2].forEach((p) => orbitOut(api, { at: 0.8, pos: api.knight(p), count: 2, color: '#ff4a3a', core: '#ffd0c0' }));
    api.synth('hiss', { dur: 1.6, vol: 0.05 });
  },
});
const T054 = T({
  color: '#b07cff', icon: 'mirror', legendary: true, drone: 40,
  weather: (api) => {
    const E = api.knight(api.args.by === 1 ? 2 : 1);
    const M = api.knight(api.args.by);
    api.at(0.4, () => {
      const m = api.add(mirrorSkin({ color: '#b07cff', scale: api.knightScale }));
      m.obj.position.copy(E).setY(0.034);
      api.sound('glass', { volume: 0.4 });
      api.anim((t) => { m.u.uReveal.value = ease.inOut(clamp01(t / 0.7)); m.u.uA.value = 1 - seg(t, 1.9, 2.3); m.u.uCrack.value = seg(t, 1.6, 1.9); return t < 2.3; });
    });
    bolt(api, { from: M.clone().setY(0.4), to: E.clone().setY(0.8), at: 0.9, dur: 0.5, color: '#b07cff', core: '#ffffff', size: 0.07, trail: 'k:twirl_02', onHit: (pt) => burst(api, pt, { color: '#c08aff', n: 50, ring: false }) });
    api.at(2.0, () => { api.sound('glass', { volume: 0.5 }); punch(api, { shake: 0.3, aberr: 0.6, bloom: 0.35 }); });
  },
});
const T055 = T({
  color: '#9ab0a0', icon: 'skull', drone: 50,
  weather: (api, c, C) => {
    api.emit({ n: 80, at: C.clone().setY(0.08), spawn: 'disc', radius: 2.8, squash: 0.8, layer: 'norm', shape: 'k:smoke_06', color: ['#5a6a60', '#3a4640'], alpha: 0.45, dir: V(1, 0.05, 0.2), spread: 0.4, speed: [0.05, 0.25], turb: 0.12, life: [1.4, 2.0], size: [0.6, 1.1], sizeEnd: 1.5, delay: [0, 0.6] });
    souls(api, 0.6, C, '#b0e0c8', 10);
    api.synth('hiss', { dur: 1.4, vol: 0.06 });
  },
});
const T056 = T({
  color: '#ff6a2a', icon: 'mountain', drone: 38,
  weather: (api, c, C) => {
    const cr = api.add(groundCracks({ size: 4.2 }));
    cr.obj.position.copy(C).setY(0.011);
    api.sound('quake', { volume: 0.6, delay: 0.25 });
    api.env('shake', 0.5, { at: 0.3, attack: 0.05, hold: 0.3, release: 0.4 });
    api.anim((t) => { cr.u.uReveal.value = ease.out(seg(t, 0.2, 0.8)); cr.u.uHeat.value = 1 - seg(t, 1.2, 1.9); cr.u.uAlpha.value = 1 - seg(t, 1.5, 1.95); if (t > 0.4 && t < 1.4) api.emit({ n: 3, at: C.clone().add(V((Math.random() - 0.5) * 3, 0.03, (Math.random() - 0.5) * 2)), shape: 'spark', color: ['#ffb050', '#ff5a1a'], dir: V(0, 1, 0), spread: 0.2, speed: [0.8, 1.6], gravity: 2, life: [0.5, 0.9], size: [0.02, 0.04] }); return t < 1.95; });
  },
});
const T057 = T({
  color: '#bfe8ff', icon: 'mountain', drone: 60,
  weather: (api, c, C) => {
    sky(api, C, { n: 120, shape: 'k:star_01', color: ['#ffffff', '#cfefff'], alpha: 0.8, dir: V(0.1, -1, 0), spread: 0.15, speed: [0.5, 0.9], turb: 0.15, life: [1.6, 2.0], size: [0.05, 0.09], delay: [0, 1.0], h: 2.4 });
    api.env('desat', 0.25, { at: 0.3, attack: 0.4, hold: 1.2, release: 0.5 });
    api.sound('glassLight', { volume: 0.4, delay: 0.5 });
    [1, 2].forEach((p) => api.at(0.7, () => api.emit({ n: 50, at: api.knight(p).clone().setY(0.03), spawn: 'disc', radius: 0.65, squash: 1.3, shape: 'k:star_06', color: ['#e0f6ff', '#9ad0f0'], alpha: 0.8, dir: V(0, 1, 0), spread: 0.1, speed: [0.02, 0.08], life: [1.2, 1.6], size: [0.06, 0.1] })));
  },
});
const T058 = T({
  color: '#7a4aff', icon: 'skull', circle: 'vortex', darkCircle: false, drone: 33,
  weather: (api, c, C) => api.at(0.3, () => {
    const vor = api.add(runeCircle({ color: '#05020a', radius: 1.4, mode: 'vortex', dark: true }));
    vor.obj.position.copy(C).setY(0.014);
    api.synth('riser', { dur: 1.2, vol: 0.12 });
    api.anim((t) => { vor.u.uDraw.value = 1; vor.u.uSpin.value = 1.6; vor.obj.scale.setScalar(Math.max(0.01, ease.out(seg(t, 0, 0.5)) * (1 - seg(t, 1.5, 1.9)))); if (t < 1.4) api.emit({ n: 4, at: C.clone().setY(0.05), spawn: 'ring', radius: 2.4, shape: 'k:magic_02', color: ['#7a4aff', '#c0a0ff'], alpha: 0.6, vel: (i, x, z) => [-x * 1.8 - z * 0.8, 0.05, -z * 1.8 + x * 0.8], life: [0.6, 0.8], size: [0.1, 0.16], sizeEnd: 0.2 }); return t < 1.9; });
  }),
});
const T059 = T({
  color: '#d08aff', icon: 'mirror', legendary: true, drone: 44,
  weather: (api) => {
    [1, 2].forEach((p, i) => api.at(0.4 + i * 0.15, () => {
      /* lo specchio si stende SULLA carta: stessa sagoma, stesso posto */
      const K = api.knight(p);
      const m = api.add(mirrorSkin({ color: '#d08aff', scale: api.knightScale }));
      m.obj.position.copy(K).setY(0.034);
      api.sound('glassLight', { volume: 0.45 });
      api.anim((t) => { m.u.uReveal.value = ease.inOut(clamp01(t / 0.8)); m.u.uA.value = 1 - seg(t, 1.9, 2.3); return t < 2.3; });
      api.at(1.3 + i * 0.12, () => api.emit({ n: 26, at: K.clone().setY(0.06), spawn: 'disc', radius: 0.45, squash: 1.4, shape: 'k:star_04', color: ['#ffffff', '#d8b8ff'], alpha: 0.9, dir: V(0, 1, 0), spread: 0.25, speed: [0.2, 0.7], life: [0.6, 1.1], size: [0.05, 0.1], sizeEnd: 0.3 }));
    }));
    api.at(1.3, () => { punch(api, { shake: 0.25, aberr: 0.5, bloom: 0.3 }); api.synth('ring', { f: 587, vol: 0.04, dur: 1.4 }); });
  },
});
const T072 = T({
  color: '#8a8aa8', icon: 'mountain', drone: 36,
  weather: (api, c, C) => {
    sky(api, C, { n: 60, layer: 'norm', shape: 'flake', color: ['#2a2a34', '#4a4a58'], dir: V(0.3, -1, 0), spread: 0.1, speed: [2, 3], gravity: 4, life: [0.8, 1.0], size: [0.06, 0.14], delay: [0.2, 0.9] });
    sky(api, C, { n: 60, layer: 'norm', shape: 'k:smoke_08', color: ['#5a5a6a', '#3a3a48'], alpha: 0.5, dir: V(0.3, -1, 0), spread: 0.3, speed: [1.2, 2], turb: 0.2, life: [1.0, 1.4], size: [0.5, 0.9], sizeEnd: 1.4, delay: [0.2, 0.9] });
    api.sound('quake', { volume: 0.6, delay: 0.5 });
    api.synth('rumble', { dur: 1.4, vol: 0.4, at: 0.3 });
    api.at(1.0, () => { punch(api, { shake: 0.7, aberr: 0.4, bloom: 0.2 }); api.sound('hitHeavy', { volume: 0.6 }); [1, 2].forEach((p) => { const K = api.knight(p); burst(api, K.clone().setY(0.15), { color: '#c0c0e0', n: 40, light: 3, smoke: ['#3a3a48', '#2a2a34'] }); api.label({ pos: K, title: '−4 DEF', sub: '', color: '#c0c0e0', small: true }); }); });
  },
});
const T073 = T({
  color: '#7ad8ff', icon: 'chapel',
  weather: (api) => {
    const K = api.knight(api.args.by);
    api.at(0.45, () => {
      const col = api.add(pillar({ color: '#7ad8ff', height: 2.4, radius: 0.42 }));
      col.obj.position.copy(K).setY(0.01);
      api.sound('pot', { volume: 0.3 });
      api.synth('bubbles', { n: 14, dur: 1.2, vol: 0.1 });
      api.anim((t) => { col.u.uA.value = ease.out(clamp01(t / 0.3)) * (1 - seg(t, 1.0, 1.5)); return t < 1.5; });
      api.emit({ n: 50, at: K.clone().setY(0.04), spawn: 'disc', radius: 0.55, squash: 1.3, shape: 'bubble', color: ['#d0f4ff', '#7ad8ff'], dir: V(0, 1, 0), spread: 0.1, speed: [0.3, 0.7], life: [0.7, 1.2], size: [0.04, 0.09], sizeEnd: 1.3, delay: [0, 0.6] });
    });
  },
});
const T074 = T({
  color: '#6aa04a', icon: 'chain', drone: 44,
  weather: (api) => [1, 2].forEach((p) => api.at(0.45, () => {
    const K = api.knight(p);
    api.sound('slice', { volume: 0.35 });
    api.emit({ n: 40, at: K.clone().setY(0.02), spawn: 'ring', radius: 0.7, squash: 1.3, shape: 'k:spark_07', color: ['#8ac05a', '#4a6a2a'], dir: V(0, 1, 0), spread: 0.08, speed: [0.6, 1.0], drag: 2, life: [0.8, 1.2], size: [0.2, 0.35] });
    api.emit({ n: 30, at: K.clone().setY(0.02), spawn: 'ring', radius: 0.7, squash: 1.3, layer: 'norm', shape: 'flake', color: ['#2a3a18', '#4a5a28'], dir: V(0, 1, 0), spread: 0.1, speed: [0.4, 0.9], gravity: 1, life: [0.8, 1.2], size: [0.03, 0.06] });
  })),
});
const T075 = T({
  color: '#9ad8ff', icon: 'mountain', legendary: true, drone: 58,
  weather: (api, c, C) => {
    const E = api.knight(api.args.by === 1 ? 2 : 1);
    api.env('desat', 0.35, { at: 0.3, attack: 0.5, hold: 1.4, release: 0.5 });
    api.emit({ n: 60, at: E.clone().setY(0.1), spawn: 'disc', radius: 1.4, squash: 0.9, layer: 'norm', shape: 'k:smoke_01', color: ['#8ab0c8', '#5a7a90'], alpha: 0.45, dir: V(0, 0.2, 0), spread: 0.5, speed: [0.05, 0.2], turb: 0.1, life: [1.6, 2.2], size: [0.6, 1.0], sizeEnd: 1.5, delay: [0.2, 0.8] });
    sky(api, C, { n: 120, shape: 'k:star_01', color: ['#ffffff', '#cfefff'], alpha: 0.8, dir: V(0.1, -1, 0), spread: 0.15, speed: [0.5, 0.9], turb: 0.15, life: [1.6, 2.0], size: [0.05, 0.09], delay: [0, 1.4], h: 2.4 });
    api.at(1.1, () => { const d = api.add(dome({ color: '#cfefff', radius: 0.9 })); d.obj.position.copy(E).setY(0.01); api.sound('glass', { volume: 0.5 }); api.anim((t) => { d.u.uReveal.value = 1.05 * ease.out(clamp01(t / 0.3)); d.u.uA.value = 0.8 * (1 - seg(t, 1.0, 1.5)); return t < 1.5; }); });
  },
});
const T076 = T({
  color: '#8a6aff', icon: 'mirror', drone: 42,
  weather: (api) => {
    const A = api.knight(1); const B = api.knight(2);
    orbitOut(api, { at: 0.6, pos: A, count: 1, color: '#ff4a3a', core: '#ffd0c0', to: B, dur: 0.9, arc: 0.9 });
    orbitOut(api, { at: 0.6, pos: B, count: 1, color: '#ff4a3a', core: '#ffd0c0', to: A, dur: 0.9, arc: 1.3 });
    api.emit({ n: 50, at: V(0, 0.1, -0.2), spawn: 'disc', radius: 1.5, layer: 'norm', shape: 'k:smoke_09', color: ['#140e24', '#0a0814'], alpha: 0.6, dir: V(0, 1, 0), spread: 0.3, speed: [0.05, 0.2], turb: 0.12, life: [1.2, 1.8], size: [0.4, 0.7], sizeEnd: 1.6, delay: [0, 0.5] });
  },
});
const T077 = T({
  color: '#d8b070', icon: 'arrowDown', circle: 'vortex', drone: 40,
  weather: (api) => [1, 2].forEach((p) => api.at(0.4, () => {
    const K = api.knight(p);
    const v = api.add(runeCircle({ color: '#3a2a14', radius: 0.9, mode: 'vortex', dark: true }));
    v.obj.position.copy(K).setY(0.012);
    api.sound('leather', { volume: 0.3 });
    api.synth('hiss', { dur: 1.2, vol: 0.05 });
    api.anim((t) => { v.u.uDraw.value = 1; v.u.uSpin.value = 0.8; v.u.uA.value = ease.out(clamp01(t / 0.4)) * (1 - seg(t, 1.1, 1.5)); if (t < 1.1) api.emit({ n: 2, at: K.clone().setY(0.03), spawn: 'ring', radius: 0.9, squash: 1.2, layer: 'norm', shape: 'k:dirt_01', color: ['#a08050', '#6a5030'], vel: (i, x, z) => [-x * 0.9 - z * 0.6, -0.05, -z * 0.9 + x * 0.6], life: [0.8, 1.0], size: [0.08, 0.14] }); return t < 1.5; });
  })),
});
const T078 = T({
  color: '#a8f08a', icon: 'heart',
  weather: (api, c, C) => {
    api.emit({ n: 60, at: C.clone().setY(0.08), spawn: 'disc', radius: 2.6, squash: 0.8, layer: 'norm', shape: 'k:smoke_04', color: ['#6a9a5a', '#4a7a40'], alpha: 0.35, dir: V(1, 0.05, 0.2), spread: 0.4, speed: [0.05, 0.2], turb: 0.12, life: [1.4, 2.0], size: [0.6, 1.0], sizeEnd: 1.5, delay: [0, 0.5] });
    [1, 2].forEach((p) => { riseAround(api, api.knight(p), { color: '#c8ff9a', n: 30, delay: [0.4, 1.0] }); orbitIn(api, { at: 0.8, pos: api.knight(p), count: 1, color: '#ffcf4a', core: '#fff6c0', dur: 0.7 }); });
  },
});
const T079 = T({
  color: '#e8e8f0', icon: 'chain', circle: 'web', drone: 48,
  weather: (api) => {
    const E = api.knight(api.args.by === 1 ? 2 : 1);
    api.at(0.4, () => {
      const w = api.add(runeCircle({ color: '#f0f0ff', radius: 1.1, mode: 'web' }));
      w.obj.position.copy(E).setY(0.014);
      api.sound('leather', { volume: 0.35 });
      api.synth('scrape', { vol: 0.06, pitch: 1.6, dur: 0.5 });
      api.anim((t) => { w.u.uDraw.value = ease.out(clamp01(t / 0.5)); w.u.uA.value = 0.85 * (1 - seg(t, 1.2, 1.6)); return t < 1.6; });
    });
  },
});

export const CARD_SEQUENCES = {
  K000, K001, K002, K003, K004, K005, K006, K007, K008, K009, K011, K012, K014,
  W016, W017, W018, W019, W020, W021, W022, W023, W024, W025, W026,
  S027, S028, S029, S030, S031, S032, S033, S034, S035, S036,
  I037, I038, I039, I040, I041, I042, I043, I044, I045, I046, I047, I048, I049,
  I060, I061, I062, I063, I065, I066, I067, I068, I069, I070, I071,
  T050, T051, T052, T053, T054, T055, T056, T057, T058, T059,
  T072, T073, T074, T075, T076, T077, T078, T079,
};
