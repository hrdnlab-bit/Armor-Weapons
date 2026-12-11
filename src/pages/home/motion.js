/**
 * home/motion.js — Movimento della Home: inclinazione col cursore, col giroscopio del telefono,
 * e preferenza "riduci movimento" del sistema.
 */
import { useEffect, useState, useCallback } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const isTouch = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Scrive le variabili dell'inclinazione su un elemento (le carte le ereditano) */
export function setTilt(el, x, y, strength = 1) {
  // x, y: 0..1 posizione del punto di luce sulla carta
  el.style.setProperty('--rx', `${((0.5 - y) * 18 * strength).toFixed(2)}deg`);
  el.style.setProperty('--ry', `${((x - 0.5) * 22 * strength).toFixed(2)}deg`);
  el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
  el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
  el.style.setProperty('--px', ((x - 0.5) * 2).toFixed(3));
  el.style.setProperty('--py', ((y - 0.5) * 2).toFixed(3));
}

export function resetTilt(el) {
  ['--rx', '--ry', '--mx', '--my', '--px', '--py'].forEach((p) => el.style.removeProperty(p));
}

/** Inclinazione di ogni carta in base al cursore (solo dispositivi con mouse) */
export function usePointerTilt(containerRef, selector = '.aw-card') {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || isTouch() || prefersReducedMotion()) return undefined;
    let raf = 0;
    const move = (e) => {
      const card = e.target.closest?.(selector);
      if (!card || !root.contains(card)) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        setTilt(card, clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
        card.classList.add('aw-tracking');
      });
    };
    const leave = (e) => {
      const card = e.target.closest?.(selector);
      if (!card) return;
      cancelAnimationFrame(raf);
      card.classList.remove('aw-tracking');
      resetTilt(card);
    };
    const out = (e) => {
      const card = e.target.closest?.(selector);
      if (card && !card.contains(e.relatedTarget)) leave(e);
    };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerout', out);
    return () => { root.removeEventListener('pointermove', move); root.removeEventListener('pointerout', out); cancelAnimationFrame(raf); };
  }, [containerRef, selector]);
}

/**
 * Inclinazione col giroscopio (telefono). Su iPhone serve il permesso, chiesto con un tocco:
 * `needsPermission` dice se mostrare il pulsante, `request()` lo chiede.
 * Se il giroscopio non risponde, `floating` diventa true (leggera animazione automatica).
 */
export function useGyroTilt(containerRef, active) {
  const [state, setState] = useState({ needsPermission: false, floating: false, live: false });

  const listen = useCallback(() => {
    const root = containerRef.current;
    if (!root) return () => {};
    let base = null;
    let got = false;
    let raf = 0;
    const on = (e) => {
      if (e.beta == null || e.gamma == null) return;
      if (!got) { got = true; setState((s) => ({ ...s, live: true, floating: false })); }
      if (!base) base = { b: e.beta, g: e.gamma };
      const x = clamp(0.5 + (e.gamma - base.g) / 50, 0, 1);
      const y = clamp(0.5 + (e.beta - base.b) / 50, 0, 1);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setTilt(root, x, y, 0.9));
    };
    window.addEventListener('deviceorientation', on);
    const timer = setTimeout(() => { if (!got) setState((s) => ({ ...s, floating: true })); }, 1200);
    return () => { window.removeEventListener('deviceorientation', on); clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [containerRef]);

  useEffect(() => {
    if (!active || !isTouch() || prefersReducedMotion()) return undefined;
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) { setState((s) => ({ ...s, floating: true })); return undefined; }
    // solo Safari iOS chiede il permesso con un gesto; Chrome espone la funzione ma concede da solo
    const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (iOS && typeof DOE.requestPermission === 'function') {
      setState((s) => ({ ...s, needsPermission: true, floating: true }));
      return undefined;
    }
    return listen();
  }, [active, listen]);

  const request = useCallback(async () => {
    try {
      const res = await window.DeviceOrientationEvent.requestPermission();
      if (res === 'granted') { setState((s) => ({ ...s, needsPermission: false })); listen(); }
    } catch { /* l'utente ha rifiutato: resta la fluttuazione */ }
  }, [listen]);

  return { ...state, request };
}
