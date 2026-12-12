/**
 * MobileMenu.jsx — Menu del telefono: un pannello che entra da destra sopra la pagina.
 * Sta in un portale su <body>: dentro la barra (che ha uno sfondo sfocato) un elemento "fixed"
 * prenderebbe le misure della barra e il menu resterebbe alto zero.
 * Si chiude con la X, toccando fuori, con Esc o scegliendo una voce; sotto la pagina non scorre.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { t } from '../../i18n';

const CLOSE_MS = 280;

export default function MobileMenu({ open, onClose, items, pathname, footer }) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panel = useRef(null);

  /* apertura: prima si monta chiuso, poi parte la transizione; chiusura: si smonta a transizione finita */
  useEffect(() => {
    if (open) {
      setMounted(true);
      let b = 0;
      const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setShown(true)); });
      return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    }
    setShown(false);
    const id = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(id);
  }, [open]);

  /* pagina ferma sotto, Esc chiude, il fuoco entra nel menu e poi torna dov'era */
  useEffect(() => {
    if (!open) return undefined;
    const back = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const f = [...panel.current.querySelectorAll('a, button')];
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (!panel.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    /* da 1024 px ci sono i link della barra: il menu non serve più */
    const wide = window.matchMedia('(min-width: 1024px)');
    const onWide = () => { if (wide.matches) onClose(); };
    document.addEventListener('keydown', key);
    wide.addEventListener('change', onWide);
    const id = setTimeout(() => panel.current?.querySelector('button')?.focus({ preventScroll: true }), 60);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', key);
      wide.removeEventListener('change', onWide);
      clearTimeout(id);
      back?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!mounted) return null;
  return createPortal(
    <div className="lg:hidden fixed inset-0 z-[120]" style={{ pointerEvents: open ? 'auto' : 'none' }}>
      <div
        onClick={onClose} aria-hidden="true"
        className={`absolute inset-0 bg-black/70 transition-opacity duration-300 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={panel} id="mobile-menu" role="dialog" aria-modal="true" aria-label={t('nav.menuTitle')}
        className={`absolute right-0 top-0 bottom-0 w-[min(86vw,22.5rem)] flex flex-col border-l border-fantasy-gold/30 bg-[#0d0a08] shadow-[-30px_0_80px_rgba(0,0,0,0.7)]
          transition-transform duration-300 ease-[cubic-bezier(.22,.8,.24,1)] motion-reduce:transition-none ${shown ? 'translate-x-0' : 'translate-x-full'}`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="flex items-center justify-between h-16 pl-6 pr-3 border-b border-fantasy-gold/15 shrink-0">
          <span className="text-gold-gradient font-display font-bold text-lg tracking-wide">{t('nav.menuTitle')}</span>
          <button
            type="button" onClick={onClose} aria-label={t('nav.closeMenu')}
            className="w-12 h-12 grid place-items-center rounded-full text-fantasy-gold-light active:bg-white/10"
          >
            <svg width="1.375rem" height="1.375rem" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-3" aria-label={t('nav.menuTitle')}>
          <ul>
            {items.map((it, i) => {
              const active = pathname === it.to;
              return (
                <li
                  key={it.to}
                  className="transition-[transform,opacity] duration-300 motion-reduce:transition-none"
                  style={{ transitionDelay: shown ? `${60 + i * 28}ms` : '0ms', opacity: shown ? 1 : 0, transform: shown ? 'none' : 'translateX(24px)' }}
                >
                  <Link
                    to={it.to} onClick={(e) => { onClose(); it.onClick?.(e); }} aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 min-h-[3.25rem] px-3 rounded-lg font-display font-semibold text-[1.0625rem] tracking-wide active:bg-fantasy-gold/15
                      ${active ? 'text-fantasy-gold bg-fantasy-gold/10' : 'text-[#f1e8d6]'}`}
                  >
                    <span className="flex-1">{it.label}</span>
                    {it.badge}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="shrink-0 border-t border-fantasy-gold/15 px-6 pt-4 flex flex-col gap-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)' }}>
          {footer}
        </div>
      </div>
    </div>,
    document.body,
  );
}
