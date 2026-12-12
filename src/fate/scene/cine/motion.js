/**
 * fate/scene/cine/motion.js — Spostamento dei due Cavalieri deciso dalla regia (attacco, contraccolpo).
 *
 * Si somma alla posa della carta (PlayCard la applica a ogni fotogramma): la carta vera si muove
 * esattamente come dice la sequenza, senza inseguire un bersaglio e senza poter "saltare" il colpo.
 */
const rest = () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
export const knightMotion = { 1: rest(), 2: rest() };
export const resetMotion = (p) => Object.assign(knightMotion[p], rest());
