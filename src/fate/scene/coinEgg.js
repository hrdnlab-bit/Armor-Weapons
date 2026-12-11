/**
 * fate/scene/coinEgg.js — Easter egg delle monete sul tavolo.
 *
 * Ogni clic su una moneta conta (contatore salvato nel browser, per utente). Ogni 100 clic il
 * tesoriere del re regala 1 moneta d'oro vera, accreditata al profilo, con un popup.
 * Contro gli abusi: al massimo EGG.maxPerDay monete al giorno; oltre, il contatore continua
 * ma la ricompensa aspetta il giorno dopo.
 */
import { create } from 'zustand';
import { grantPayout } from '../../services/campaignRewards';

export const EGG = { every: 100, gold: 1, maxPerDay: 3 };

let userId = null;
let refresh = null;
/** Chi gioca adesso (MatchHUD): serve per accreditare la moneta e aggiornare l'oro mostrato */
export function setCoinEggUser(id, refreshProfile) { userId = id ?? null; refresh = refreshProfile ?? null; }

const KEY = () => `aw.coinEgg.v1.${userId ?? 'anon'}`;
const today = () => new Date().toISOString().slice(0, 10);
function read() {
  try { return { clicks: 0, day: today(), given: 0, ...JSON.parse(localStorage.getItem(KEY()) ?? '{}') }; }
  catch { return { clicks: 0, day: today(), given: 0 }; }
}
function write(v) { try { localStorage.setItem(KEY(), JSON.stringify(v)); } catch { /* niente */ } }

/** Popup della ricompensa (MatchHUD lo mostra) */
export const useCoinEgg = create(() => ({ reward: null }));

export function countCoinClick() {
  const v = read();
  if (v.day !== today()) { v.day = today(); v.given = 0; }
  v.clicks += 1;
  let won = false;
  if (v.clicks % EGG.every === 0 && v.given < EGG.maxPerDay && userId) {
    v.given += 1;
    won = true;
  }
  write(v);
  if (!won) return false;
  useCoinEgg.setState({ reward: { id: Date.now(), gold: EGG.gold } });
  grantPayout(userId, { oro: EGG.gold }).then((ok) => { if (ok) refresh?.(); });
  return true;
}

export const dismissCoinEgg = () => useCoinEgg.setState({ reward: null });
