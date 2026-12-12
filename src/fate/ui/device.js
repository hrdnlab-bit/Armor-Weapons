/**
 * fate/ui/device.js — Quale tavolo mostrare: quello per computer o quello per telefono.
 *
 * Il tavolo per telefono (docs/MOBILE-FATE.md) è una versione a sé: camera dall'alto, HUD a strisce,
 * mano in basso sotto il pollice, gesti al tocco. Le regole e lo stato della partita sono gli stessi.
 *
 *  - auto: telefono se lo schermo è al tocco e stretto (lato corto < 600 px), oppure tablet in verticale
 *    (lato corto < 900 px e più alto che largo). Il telefono in orizzontale mostra l'invito a girarlo.
 *  - phone / desktop: scelta a mano, solo sui dispositivi al tocco (si salva nel browser con le altre opzioni
 *    grafiche). Su un computer con il mouse la versione per telefono non esiste e la scelta viene ignorata.
 */
import { useEffect, useState } from 'react';
import { getFxSettings, onFxSettings } from '../scene/cine/settings';

const mq = (q) => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches;

/** Telefono o tablet (puntatore principale: il dito). Solo qui si può scegliere l'interfaccia */
export const isTouchDevice = () => mq('(pointer: coarse)') || mq('(hover: none)');

function measure() {
  if (typeof window === 'undefined') return { mode: 'desktop', rotate: false };
  const w = window.innerWidth;
  const h = window.innerHeight;
  const short = Math.min(w, h);
  const portrait = h >= w;
  if (!isTouchDevice()) return { mode: 'desktop', rotate: false };
  const pick = getFxSettings().ui ?? 'auto';
  if (pick === 'phone') return { mode: 'phone', rotate: !portrait && short < 600 };
  if (pick === 'desktop') return { mode: 'desktop', rotate: false };
  const phoneSized = short < 600;
  const tabletPortrait = short < 900 && portrait;
  if (phoneSized && !portrait) return { mode: 'phone', rotate: true };
  return { mode: phoneSized || tabletPortrait ? 'phone' : 'desktop', rotate: false };
}

let current = measure();
const listeners = new Set();
function refresh() {
  const next = measure();
  if (next.mode === current.mode && next.rotate === current.rotate) return;
  current = next;
  listeners.forEach((fn) => fn(current));
}
if (typeof window !== 'undefined') {
  window.addEventListener('resize', refresh);
  window.addEventListener('orientationchange', refresh);
  onFxSettings(refresh);
}

/** Modo attuale senza React (scena, regia) */
export const deviceMode = () => current.mode;
export const isPhone = () => current.mode === 'phone';

/** { mode: 'phone' | 'desktop', rotate: boolean } — si aggiorna quando si gira lo schermo o cambia l'opzione */
export function useDevice() {
  const [d, setD] = useState(current);
  useEffect(() => {
    const fn = (v) => setD(v);
    listeners.add(fn);
    refresh();
    return () => listeners.delete(fn);
  }, []);
  return d;
}

/** Vibrazione leggera (Android; su iPhone il browser non la supporta e non succede nulla) */
const HAPTIC = { lift: 8, play: 15, attack: 25, hit: [40, 30, 40], fall: 60, win: [30, 60, 30, 60, 120], tap: 6 };
export function haptic(kind) {
  if (getFxSettings().haptics === false) return;
  try { navigator.vibrate?.(HAPTIC[kind] ?? 10); } catch { /* niente */ }
}
