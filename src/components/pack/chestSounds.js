/**
 * pack/chestSounds.js — Suoni del forziere: campioni CC0 (Kenney, Oiboo, JumboSizedFish, MrFossy, Qvantor: vedi docs/ASSET-FATE.md) e strati sintetizzati, a volume fisso del sito.
 * Le chiavi sono gli eventi di PackChest3D (`onEvent`): partono nello stesso fotogramma dell'immagine.
 */
import { play } from '../../fate/audio/fateAudio';
import { synth } from '../../fate/audio/cineSynth';

const sfx = (name, opts) => { try { play(name, { site: true, ...opts }); } catch { /* audio non disponibile */ } };
const syn = (name, at, opts) => { try { synth(name, at, { ...opts, site: true }); } catch { /* audio non disponibile */ } };

/** il fruscio della caduta, prima dell'impatto */
export const dropWhoosh = () => syn('whoosh', 0, { dur: 0.55, from: 1500, to: 180, vol: 0.5 });

export const CHEST_SOUND = {
  impact() { sfx('chestHitWood'); sfx('chestHitStone'); sfx('chestHitStone', { delay: 0.05, volume: 0.6 }); sfx('chestRattle', { delay: 0.07 }); syn('boom', 0, { vol: 1.3, depth: 1.3, tail: 1.5 }); syn('rumble', 0.05, { dur: 1.5, vol: 0.5 }); },
  bounce() { sfx('chestHitWood', { volume: 0.45 }); sfx('chestRattle', { volume: 0.6 }); },
  knock(i) { sfx('chestKnock', { volume: 0.7 + i * 0.2 }); sfx('chestHitWood', { volume: 0.25 + i * 0.08 }); },
  snap() { sfx('chestSnap'); sfx('chestLatch'); sfx('packShatter', { volume: 0.35 }); syn('boom', 0, { vol: 0.5, depth: 1, tail: 0.5 }); },
  lockDrop(v) { sfx('chestLockDrop', { volume: Math.min(1, v / 4) }); },
  press() { sfx('chestOpen'); sfx('chestCreak', { volume: 0.6 }); },
  fling() { syn('whoosh', 0, { dur: 0.4, from: 260, to: 1700, vol: 0.5 }); syn('glow', 0.02, { f: 196, vol: 0.2, dur: 3.2 }); },
  slam() { sfx('chestHitWood', { volume: 0.9 }); sfx('chestSnap', { volume: 0.45 }); sfx('chestRattle'); syn('boom', 0, { vol: 0.8, depth: 1.1, tail: 0.9 }); },
  card(i) { sfx('deal'); sfx('packCard'); syn('glow', 0, { f: [196, 220, 262, 294, 330][i % 5], vol: 0.07, dur: 1.1 }); },
};

/** Buste: gli eventi di BoosterScene (`big` = carta Leggendaria; `rank` 0–3 = rarità, da Comune a Leggendaria) */
export const BOOSTER_SOUND = {
  enter() { syn('whoosh', 0, { dur: 0.8, from: 300, to: 1500, vol: 0.4 }); },
  land() { sfx('packFoil', { volume: 0.6 }); },
  slice() { sfx('packSlice'); sfx('packRip', { delay: 0.05 }); },
  peel() { sfx('packCrinkle'); },
  open() { sfx('packFoil', { volume: 0.8 }); syn('glow', 0.05, { f: 196, vol: 0.14, dur: 2.2 }); },
  rise() { sfx('deal'); sfx('packCard', { volume: 0.8 }); syn('riser', 0, { dur: 1, vol: 0.12 }); },
  deck(n) { syn('riser', 0, { dur: 1, vol: 0.12 }); for (let i = 0; i < n; i++) sfx('deal', { delay: 0.42 + i * 0.11, volume: 0.75 }); },
  turn(rank) { sfx('cardReveal', { volume: rank >= 2 ? 1 : 0.8 }); if (rank >= 2) syn('whoosh', 0, { dur: 0.5, from: 350, to: 1800, vol: 0.35 }); },
  card(rank) {
    if (rank === 1) sfx('packRare', { volume: 0.8 });
    if (rank >= 2) { const big = rank === 3; sfx('packSparkle', { volume: big ? 0.9 : 0.65 }); syn('boom', 0, { vol: big ? 1.1 : 0.7, depth: 1.2, tail: big ? 1.5 : 0.9 }); sfx(big ? 'packLegend' : 'packEpic'); }
  },
  drop() { syn('whoosh', 0, { dur: 0.55, from: 1200, to: 220, vol: 0.28 }); },
  tense() { syn('riser', 0, { dur: 0.85, vol: 0.24 }); syn('rumble', 0, { dur: 0.9, vol: 0.3 }); },
  spin() { syn('whoosh', 0, { dur: 0.6, from: 350, to: 2000, vol: 0.45 }); sfx('cardReveal'); },
  reveal(big) { sfx('packSparkle', { volume: big ? 1 : 0.75 }); syn('boom', 0, { vol: big ? 1.2 : 0.8, depth: 1.2, tail: big ? 1.6 : 1 }); sfx(big ? 'packLegend' : 'packEpic'); syn('glow', 0.04, { f: big ? 262 : 220, vol: big ? 0.2 : 0.14, dur: 2.6 }); },
};
