/**
 * fate/scene/cine/motion.js — Spostamento dei due Cavalieri deciso dalla regia (attacco, contraccolpo).
 *
 * Si somma alla posa della carta (PlayCard la applica a ogni fotogramma): la carta vera si muove
 * esattamente come dice la sequenza, senza inseguire un bersaglio e senza poter "saltare" il colpo.
 */
const rest = () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
export const knightMotion = { 1: rest(), 2: rest() };

/** Carte in mano sulla scena, per posto: { 1: {slot: oggetto}, 2: {indice: oggetto} } (le dichiarano Hand e OpponentModel) */
export const handCards = { 1: {}, 2: {} };
/** Posti le cui carte sono in quel momento portate dalla regia: la mano non le disegna */
export const handHidden = { 1: new Set(), 2: new Set() };
/** Riaccende la mano poco dopo la fine della sequenza, quando lo stato nuovo è già sullo schermo */
export const showHand = (p) => setTimeout(() => handHidden[p].clear(), 120);

export const resetMotion = (p) => Object.assign(knightMotion[p], rest());
