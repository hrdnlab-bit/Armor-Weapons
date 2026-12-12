/**
 * fate/scene/cine/runtime.js — Stato condiviso della regia cinematica (fuori da React).
 *
 * Una sequenza scrive su "canali" tramite inviluppi (attacco → tenuta → rilascio) nel suo tempo:
 *   push     avvicinamento della camera al punto `focus` (0..1)
 *   shake    scossa della camera (ampiezza) · shakeHz frequenza
 *   roll     inclinazione della camera (radianti)
 *   zoom     restringe il campo visivo (gradi)
 *   slow     rallentatore: la scena va a (1 − slow) della velocità
 *   bloom    bagliore delle luci forti · aberr aberrazione cromatica · radial sfocatura radiale
 *   vignette bordo scuro · desat desaturazione · dim scena più buia · letterbox bande nere
 *   flash    lampo a tutto schermo del colore flashColor
 * Più inviluppi sullo stesso canale: vale il più alto (la scossa si somma).
 *
 * Il tempo di scena (CINE.clock) rallenta col rallentatore: lo usano particelle, shader e GSAP,
 * così tutto ciò che è in scena resta sincronizzato. Un clic salta la sequenza (skip()).
 */
import * as THREE from 'three';

const CHANNELS = ['push', 'shake', 'roll', 'zoom', 'slow', 'bloom', 'aberr', 'radial', 'vignette', 'desat', 'dim', 'letterbox', 'flash'];

export const CINE = {
  clock: 0,                 // tempo di scena (s), rallentato dal rallentatore
  timeScale: 1,
  ch: Object.fromEntries(CHANNELS.map((c) => [c, 0])),
  shakeHz: 1,
  focus: new THREE.Vector3(0, 0.2, -0.4),
  focusTarget: new THREE.Vector3(0, 0.2, -0.4),
  flashColor: new THREE.Color('#ffffff'),
  env: [],                  // inviluppi attivi { ch, peak, t0, a, h, r, ease }
  running: 0,               // sequenze in corso (anche le piccole degli effetti)
  prewarm: false,           // caricamento: la catena di post-produzione gira comunque (Warmup.jsx)
  skipId: 0,                // aumenta a ogni clic di salto
};

/* curve: dolce (smoothstep) o di colpo (attacco secco, rilascio esponenziale) */
const smooth = (x) => x * x * (3 - 2 * x);

/**
 * Aggiunge un inviluppo su un canale.
 * at: inizio (tempo di scena) · attack / hold / release in secondi di scena.
 */
export function envelope(ch, peak, { at = CINE.clock, attack = 0.12, hold = 0, release = 0.5, punch = false } = {}) {
  CINE.env.push({ ch, peak, t0: at, a: Math.max(0.001, attack), h: hold, r: Math.max(0.001, release), punch });
}

function envValue(e, t) {
  const x = t - e.t0;
  if (x < 0) return 0;
  if (x < e.a) return e.peak * (e.punch ? Math.sqrt(x / e.a) : smooth(x / e.a));
  if (x < e.a + e.h) return e.peak;
  const k = (x - e.a - e.h) / e.r;
  if (k >= 1) return 0;
  return e.peak * (e.punch ? Math.pow(1 - k, 2.2) : smooth(1 - k));
}

/** Avanza di un fotogramma: tempo di scena e canali. Ritorna il dt di scena. */
export function stepCine(dtReal) {
  const dt = Math.min(dtReal, 0.05);
  const t = CINE.clock;
  for (const c of CHANNELS) CINE.ch[c] = 0;
  for (const e of CINE.env) {
    const v = envValue(e, t);
    if (e.ch === 'shake') CINE.ch.shake += v;
    else if (Math.abs(v) > Math.abs(CINE.ch[e.ch])) CINE.ch[e.ch] = v;
  }
  CINE.env = CINE.env.filter((e) => t < e.t0 + e.a + e.h + e.r);
  CINE.timeScale = THREE.MathUtils.clamp(1 - CINE.ch.slow, 0.12, 1);
  /* il punto inquadrato scivola verso il bersaglio della sequenza (niente salti) */
  CINE.focus.lerp(CINE.focusTarget, 1 - Math.exp(-dt * 7));
  const sdt = dt * CINE.timeScale;
  CINE.clock += sdt;
  return sdt;
}

/** Ci sono effetti di post-produzione da disegnare? */
export function postActive() {
  const c = CINE.ch;
  return CINE.prewarm || CINE.running > 0 || c.bloom > 0.001 || c.aberr > 0.001 || c.vignette > 0.001 || c.flash > 0.001 || c.dim > 0.001 || c.letterbox > 0.001 || c.desat > 0.001 || c.radial > 0.001;
}

/** Salto: chiude in fretta tutti gli inviluppi (0.18 s) */
const skipListeners = new Set();
/** Avvisa quando l'utente salta una sequenza (la carta al centro riparte subito) */
export function onCineSkip(fn) { skipListeners.add(fn); return () => skipListeners.delete(fn); }

export function skipCine() {
  CINE.skipId++;
  skipListeners.forEach((fn) => fn());
  const t = CINE.clock;
  for (const e of CINE.env) {
    const v = envValue(e, t);
    e.peak = v; e.t0 = t; e.a = 0.001; e.h = 0; e.r = 0.18; e.punch = false;
  }
}
