/**
 * fate/scene/cine/settings.js — Impostazione "Animazioni rapide" (resta nel browser).
 *
 * Con le animazioni rapide le sequenze cinematiche durano circa la metà, senza rallentatore
 * e con scosse più leggere. La regola del gioco non cambia: è solo la messa in scena.
 */
const KEY = 'aw.fate.fx.v1';
let state = { fast: false };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* niente */ }
const listeners = new Set();

export const getFxSettings = () => state;
export function setFxSettings(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* niente */ }
  listeners.forEach((fn) => fn(state));
}
export function onFxSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** Fattore di durata delle sequenze (1 = piena, 0.55 = rapida) */
export const cineSpeed = () => (state.fast ? 0.55 : 1);
