/**
 * fate/scene/cine/timing.js — Quali carte hanno una sequenza cinematica propria e quanto dura.
 *
 * Dati puri (niente three): li usa anche lo store della partita per la coda delle carte giocate
 * e per i tempi di sicurezza. Le sequenze vere sono in sequences.js, con le stesse durate.
 *
 *  kind 'play'     → carta giocata: la sequenza parte quando la carta arriva al centro del tavolo
 *  kind 'entrance' → Cavaliere che entra in campo: la sequenza porta la carta nel suo slot
 *  rarità → durata: comune ≈1.5 s, rara ≈2.3 s, epica ≈3 s, leggendaria ≈3.8 s
 */
import { cineSpeed } from './settings';

export const CINE_CARDS = {
  W015: { kind: 'play', dur: 1.6 },      // Pugnale Arrugginito — comune
  I064: { kind: 'play', dur: 2.6 },     // Tossina del Drago — rara
  K010: { kind: 'entrance', dur: 3.0 },  // Ragnar Lugubre — epica
  K013: { kind: 'entrance', dur: 3.8 },  // Velkan il Distruttore — leggendaria
};

/** Effetti di gioco (eventi 'fx' del motore) che hanno una piccola sequenza propria, non bloccante */
export const CINE_FX = {
  tick_tetano: 0.9,
  tick_tossina: 1.1,
  devastate: 1.4,
};

export const cineFor = (catalogId) => CINE_CARDS[catalogId] ?? null;

/** Durata reale (s) della sequenza di una carta, con le animazioni rapide già applicate */
export function cineDuration(catalogId) {
  const c = CINE_CARDS[catalogId];
  return c ? c.dur * cineSpeed() : 0;
}
