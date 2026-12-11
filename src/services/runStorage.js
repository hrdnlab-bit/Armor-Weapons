/*
 * runStorage.js — Salvataggio della run roguelike nel browser (localStorage).
 * Una run per utente: si riprende dopo un refresh o chiudendo la scheda.
 */
import { serializeRun, deserializeRun } from '../engine';

const key = (userId) => `aw.run.v1.${userId ?? 'anon'}`;

export function loadRun(userId) {
  try {
    const text = localStorage.getItem(key(userId));
    return text ? deserializeRun(text) : null;
  } catch {
    return null;
  }
}

export function saveRun(userId, run) {
  try {
    localStorage.setItem(key(userId), serializeRun(run));
    return true;
  } catch (e) {
    console.error('saveRun error:', e);
    return false;
  }
}

export function clearRun(userId) {
  try { localStorage.removeItem(key(userId)); } catch { /* ignora */ }
}
