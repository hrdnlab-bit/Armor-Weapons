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
  /* le altre 76 (famiglie in families.js, dettagli in cards.js) */
  K000: { kind: 'entrance', dur: 1.7 },   // Gothmog il Flagello — comune
  K001: { kind: 'entrance', dur: 1.7 },   // Kull il Martire — comune
  K002: { kind: 'entrance', dur: 1.7 },   // Vanguard Oscuro — comune
  K003: { kind: 'entrance', dur: 1.7 },   // Draken il Rosso — comune
  K004: { kind: 'entrance', dur: 2.1 },   // Tark il Difensore — rara
  K005: { kind: 'entrance', dur: 2.1 },   // Gorluk Spezzaossa — rara
  K006: { kind: 'entrance', dur: 2.1 },   // Azrael il Silente — rara
  K007: { kind: 'entrance', dur: 2.1 },   // Morbus Plagamorte — rara
  K008: { kind: 'entrance', dur: 2.7 },   // Vornik il Brutale — epica
  K009: { kind: 'entrance', dur: 2.7 },   // Zarak Cuponero — epica
  K011: { kind: 'entrance', dur: 2.7 },   // Kaelen il Dannato — epica
  K012: { kind: 'entrance', dur: 3.3 },   // Sardeth il Re Nero — leggendaria
  K014: { kind: 'entrance', dur: 3.3 },   // Mortharion Spettrale — leggendaria
  W016: { kind: 'play', dur: 1.6 },       // Spada di Ferro Nero — comune
  W017: { kind: 'play', dur: 1.6 },       // Mazza Chiodata — comune
  W018: { kind: 'play', dur: 2 },         // Ascia del Boia — rara
  W019: { kind: 'play', dur: 2 },         // Lama Sanguinaria — rara
  W020: { kind: 'play', dur: 2 },         // Spadone del Tormento — rara
  W021: { kind: 'play', dur: 2.4 },       // Flagello di Catene — epica
  W022: { kind: 'play', dur: 2.4 },       // Falce Animica — epica
  W023: { kind: 'play', dur: 2.4 },       // Martello del Crepuscolo — epica
  W024: { kind: 'play', dur: 3 },         // Lama Oscura del Void — leggendaria
  W025: { kind: 'play', dur: 3 },         // Mazza Devastante Reale — leggendaria
  W026: { kind: 'play', dur: 3 },         // Spadone di Sangue Antico — leggendaria
  S027: { kind: 'play', dur: 1.6 },       // Scudo di Legno Marcio — comune
  S028: { kind: 'play', dur: 1.6 },       // Scudo di Ferro — comune
  S029: { kind: 'play', dur: 1.6 },       // Baluardo di Pietra — comune
  S030: { kind: 'play', dur: 2 },         // Scudo del Drago — rara
  S031: { kind: 'play', dur: 2 },         // Egida Oscura — rara
  S032: { kind: 'play', dur: 2 },         // Scudo Spinato — rara
  S033: { kind: 'play', dur: 2.4 },       // Barriera dell'Abisso — epica
  S034: { kind: 'play', dur: 2.4 },       // Scudo del Dannato — epica
  S035: { kind: 'play', dur: 3 },         // Egida del Re Morto — leggendaria
  S036: { kind: 'play', dur: 3 },         // Scudo Eterno — leggendaria
  I037: { kind: 'play', dur: 1.6 },       // Ampolla di Cura — comune
  I038: { kind: 'play', dur: 1.7 },       // Sidro Guerriero — comune
  I039: { kind: 'play', dur: 2 },         // Sabbia negli Occhi — rara
  I040: { kind: 'play', dur: 2 },         // Afferra Arma — rara
  I041: { kind: 'play', dur: 2.1 },       // Veleno Berserker — rara
  I042: { kind: 'play', dur: 2.4 },       // Lacrima di Angelo — epica
  I043: { kind: 'play', dur: 2.4 },       // Sangue al Nemico — epica
  I044: { kind: 'play', dur: 1.8 },       // Fortuna Liquida — comune
  I045: { kind: 'play', dur: 2.6 },       // Sacrificio — epica
  I046: { kind: 'play', dur: 3 },         // Sottrai — leggendaria
  I047: { kind: 'play', dur: 1.6 },       // Fiala di Nebbia — comune
  I048: { kind: 'play', dur: 2 },         // Polvere Oscura — rara
  I049: { kind: 'play', dur: 2.4 },       // Essenza della Tomba — epica
  T050: { kind: 'play', dur: 2.1 },       // Terremoto — rara
  T051: { kind: 'play', dur: 2 },         // Pioggia Divina — comune
  T052: { kind: 'play', dur: 2.4 },       // Catene Infernali — epica
  T053: { kind: 'play', dur: 2 },         // Sonno Profondo — rara
  T054: { kind: 'play', dur: 3 },         // Riflesso Oscuro — leggendaria
  T055: { kind: 'play', dur: 2 },         // Nebbia dei Morti — comune
  T056: { kind: 'play', dur: 2 },         // Frattura Tellurica — rara
  T057: { kind: 'play', dur: 2.4 },       // Ghiaccio Perenne — epica
  T058: { kind: 'play', dur: 2.4 },       // Fossa dell'Oblio — epica
  T059: { kind: 'play', dur: 3 },         // Specchio dell'Anima — leggendaria
  I060: { kind: 'play', dur: 1.6 },       // Balsamo Infernale — comune
  I061: { kind: 'play', dur: 2 },         // Nettare degli Dei — rara
  I062: { kind: 'play', dur: 2.4 },       // Cenere Accecante — epica
  I063: { kind: 'play', dur: 2.4 },       // Uncino Predatore — epica
  I065: { kind: 'play', dur: 2 },         // Lacrime del Crepuscolo — rara
  I066: { kind: 'play', dur: 3 },         // Furia Sanguinaria — leggendaria
  I067: { kind: 'play', dur: 2.4 },       // Dado del Destino — rara
  I068: { kind: 'play', dur: 3 },         // Rito del Martire — leggendaria
  I069: { kind: 'play', dur: 2.4 },       // Mano Fantasma — epica
  I070: { kind: 'play', dur: 2.1 },       // Elisir della Tempesta — rara
  I071: { kind: 'play', dur: 1.6 },       // Fumo Tossico — comune
  T072: { kind: 'play', dur: 2.4 },       // Valanga Oscura — epica
  T073: { kind: 'play', dur: 2 },         // Fonte Sacra — rara
  T074: { kind: 'play', dur: 2 },         // Prigione di Spine — rara
  T075: { kind: 'play', dur: 3 },         // Torpore Glaciale — leggendaria
  T076: { kind: 'play', dur: 2.4 },       // Ombra Gemella — epica
  T077: { kind: 'play', dur: 1.7 },       // Sabbie Mobili — comune
  T078: { kind: 'play', dur: 2.4 },       // Bruma Guaritrice — epica
  T079: { kind: 'play', dur: 1.8 },       // Trappola del Ragno — comune
};

/** Effetti di gioco (eventi 'fx' del motore) che hanno una piccola sequenza propria, non bloccante */
export const CINE_FX = {
  tick_tetano: 0.9,
  tick_tossina: 1.1,
  devastate: 1.4,
};

/** Attacco fra Cavalieri (s): carica → scatto → impatto → contraccolpo. Passa dalla coda come le carte giocate */
export const ATTACK_DUR = 1.45;
/** Durata reale (s) di un gruppo di effetti del motore (partono insieme) */
export const fxDuration = (list) => Math.max(0, ...list.map((e) => CINE_FX[e.key] ?? 0)) * cineSpeed();
export const attackDuration = () => ATTACK_DUR * cineSpeed();

export const cineFor = (catalogId) => CINE_CARDS[catalogId] ?? null;

/** Durata reale (s) della sequenza di una carta, con le animazioni rapide già applicate */
export function cineDuration(catalogId) {
  const c = CINE_CARDS[catalogId];
  return c ? c.dur * cineSpeed() : 0;
}
