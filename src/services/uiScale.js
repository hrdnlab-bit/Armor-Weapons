/**
 * services/uiScale.js — Ingrandimento per i monitor più grandi di 1080p (2K, 4K, ultrawide).
 * Vale 1 fino a 1920 px di larghezza, poi cresce con lo schermo (2K ≈ 1,38; 4K ≈ 2,06).
 *  - Sito: la stessa formula è in index.css sulla dimensione del carattere di `html`; testi e spazi sono in rem.
 *  - Partita (/fate): l'interfaccia è in pixel e si ingrandisce con `zoom` (match/MatchScene e MatchHUD).
 */
import { useEffect, useState } from 'react';

export function uiScale(w = window.innerWidth, h = window.innerHeight) {
  return w > 1920 ? Math.max(1, Math.min(w * 0.0086, h * 0.018) / 16) : 1;
}

export function useUiScale() {
  const [k, set] = useState(() => uiScale());
  useEffect(() => {
    const f = () => set(uiScale());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return k;
}
