/**
 * PageBackdrop.jsx — Foto a tema dietro Classifica, Collezione, Deck Builder e Negozio.
 * Ferma rispetto alla pagina, visibile al 10% (velo scuro al 90%), con un movimento lento avanti e indietro.
 * Si scarica dopo il resto della pagina; con "riduci movimento" attivo resta immobile.
 * Il contenitore della pagina deve avere la classe `isolate` (la foto sta sopra il suo sfondo e sotto tutto il resto).
 */
import { useEffect, useState } from 'react';

const DIR = '/backgrounds';

export default function PageBackdrop({ name }) {
  const [mounted, setMounted] = useState(false);
  const [loaded, setLoaded] = useState(false);

  /* prima il contenuto, poi la foto */
  useEffect(() => {
    let idle = 0;
    const start = () => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setMounted(true), { timeout: 2500 });
      else idle = setTimeout(() => setMounted(true), 400);
    };
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
    return () => {
      window.removeEventListener('load', start);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else clearTimeout(idle);
    };
  }, []);

  return (
    <div className="aw-backdrop" aria-hidden="true">
      {mounted && (
        <picture>
          <source media="(max-width: 767px) and (orientation: portrait)" srcSet={`${DIR}/${name}-phone.webp`} />
          <img
            src={`${DIR}/${name}-1920.webp`} srcSet={`${DIR}/${name}-1920.webp 1920w, ${DIR}/${name}-2560.webp 2560w`} sizes="100vw"
            alt="" decoding="async" fetchPriority="low" draggable={false}
            onLoad={() => setLoaded(true)} className={loaded ? 'on' : ''}
          />
        </picture>
      )}
    </div>
  );
}
