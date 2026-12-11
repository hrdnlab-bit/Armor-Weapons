/**
 * campaign/chestStatus.js — La cassa di Stendardi del giorno è da aprire? (per la campanella del menu)
 *
 * Leggerissimo apposta: il menu c'è in ogni pagina, quindi qui niente engine né catalogo delle carte,
 * solo il salvataggio della campagna (stessa chiave di campaign/store.js) e due numeri di config.
 */
import { BANNERS, STORAGE_VERSION } from './config';

export const CAMPAIGN_KEY = (userId) => `aw.campaign.v1.${userId ?? 'anon'}`;

function today(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** 'ready' = cassa da aprire · 'full' = pronta ma Stendardi al tetto · null = niente (o campagna non iniziata) */
export function chestStatus(userId, now = new Date()) {
  try {
    const s = JSON.parse(localStorage.getItem(CAMPAIGN_KEY(userId)) ?? 'null')?.s;
    if (!s || s.version !== STORAGE_VERSION || s.chestDay === today(now)) return null;
    return (s.res?.stendardi ?? 0) >= BANNERS.max ? 'full' : 'ready';
  } catch { return null; }
}
