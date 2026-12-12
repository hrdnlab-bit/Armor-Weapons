/**
 * smoothScroll.js — Scorrimento animato verso una sezione della pagina.
 * Durata in base alla distanza (0,9–1,3 s), partenza e arrivo morbidi; si ferma se l'utente scorre da sé.
 * Con "riduci movimento" attivo nel sistema il salto è immediato.
 */
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
let stop = null;

export function scrollToY(target) {
  stop?.();
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const to = Math.max(0, Math.min(target, max));
  const from = window.scrollY;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, to); return; }
  if (Math.abs(to - from) < 2) return;
  const dur = Math.min(1300, Math.max(900, Math.abs(to - from) * 0.8));
  const t0 = performance.now();
  let raf = 0;
  const end = () => {
    cancelAnimationFrame(raf);
    ['wheel', 'touchstart', 'keydown'].forEach((e) => window.removeEventListener(e, end));
    stop = null;
  };
  const step = (now) => {
    const k = Math.min(1, Math.max(0, (now - t0) / dur));
    window.scrollTo(0, from + (to - from) * ease(k));
    if (k < 1) raf = requestAnimationFrame(step); else end();
  };
  ['wheel', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, end, { passive: true }));
  stop = end;
  raf = requestAnimationFrame(step);
}

/** Scorre fino all'elemento con quell'id; false se non c'è */
export function scrollToId(id) {
  const el = document.getElementById(id);
  if (!el) return false;
  scrollToY(el.getBoundingClientRect().top + window.scrollY);
  return true;
}

/** onClick per i link "#sezione": anima lo scorrimento e aggiorna l'indirizzo */
export function onHashClick(e) {
  const href = e.currentTarget.getAttribute('href') ?? '';
  if (!href.startsWith('#') || !scrollToId(href.slice(1))) return;
  e.preventDefault();
  window.history.replaceState(window.history.state, '', href);
}
