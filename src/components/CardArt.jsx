/**
 * components/CardArt.jsx — Illustrazione di una carta del catalogo nelle pagine DOM
 * (deck builder, collezione, homepage, aperture pacchetti…).
 *
 * <CardArt catalogId="K012" fallback={<span>⚔️</span>} />
 *   - se l'illustrazione esiste la mostra a tutta area con l'inquadratura unica (ArtImage, qui sotto)
 *     con una sfumatura scura in basso per tenere leggibile il testo sovrapposto;
 *   - altrimenti mostra il fallback (il segnaposto di prima).
 * Il contenitore padre deve essere `relative`.
 */
import { useEffect, useState } from 'react';
import { loadArtManifest, artUrl, artFocus, artReady, onArtReady, artSrcSet } from '../services/cardArt';

/** URL dell'illustrazione (null finché manca o il manifest non è caricato) */
export function useCardArt(catalogId) {
  const [, force] = useState(0);
  useEffect(() => {
    if (artReady()) return undefined;
    const off = onArtReady(() => force((n) => n + 1));
    loadArtManifest();
    return off;
  }, []);
  return artUrl(catalogId);
}

/** Mostra il simbolo segnaposto solo se la carta non ha un'illustrazione */
export function NoArtIcon({ catalogId, className = '', children }) {
  const url = useCardArt(catalogId);
  /* con l'illustrazione il simbolo sparisce e il suo spazio spinge nome e numeri in basso */
  if (url) return <span className="flex-1" aria-hidden="true" />;
  return <span className={className}>{children}</span>;
}

/**
 * Inquadratura unica delle illustrazioni (manifest.json → focus[ID] = { x, y, zoom }), identica
 * a quella del tavolo 3D (fate/scene/cardFaces.js → drawArt):
 *   - l'illustrazione riempie SEMPRE il contenitore (object-fit: cover, mai più piccola della copertura);
 *   - x/y (0..1, 0.5 = centrata) spostano l'inquadratura perché si veda il volto o il soggetto;
 *   - zoom > 1 (facoltativo) avvicina attorno allo stesso punto; valori < 1 sono ignorati.
 * Funziona con qualsiasi formato di contenitore (griglie 3:4, finestra della cornice, pacchetti…).
 */
export function artStyle(catalogId) {
  const f = artFocus(catalogId);
  const fx = f.x ?? 0.5;
  const fy = f.y ?? 0.5;
  const zoom = Math.max(1, f.zoom ?? 1);
  const origin = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
  return { fx, fy, zoom, origin };
}

/** Solo l'immagine inquadrata, a tutta area del genitore (`relative`, con overflow nascosto) */
export function ArtImage({ catalogId, url, eager = false, sizes, className = '', style, onError }) {
  const { zoom, origin } = artStyle(catalogId);
  return (
    <img
      src={url}
      srcSet={catalogId && url && url.startsWith('/fate/cards/art/') ? artSrcSet(catalogId) : undefined}
      alt=""
      decoding="async"
      draggable={false}
      loading={eager ? 'eager' : 'lazy'}
      sizes={sizes ?? '(max-width: 768px) 45vw, 280px'}
      onError={onError}
      className={`absolute inset-0 w-full h-full object-cover ${className}`}
      style={{ objectPosition: origin, transformOrigin: origin, transform: zoom > 1 ? `scale(${zoom})` : undefined, ...style }}
    />
  );
}

export default function CardArt({ catalogId, fallback = null, shade = true, dim = false, className = '', sizes }) {
  const url = useCardArt(catalogId);
  const [broken, setBroken] = useState(false);
  if (!url || broken) return fallback;
  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`} aria-hidden="true"
      style={dim ? { filter: 'grayscale(0.8) brightness(0.5)' } : undefined}>
      <ArtImage catalogId={catalogId} url={url} sizes={sizes} onError={() => setBroken(true)} />
      {shade && (
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(180deg, rgba(5,4,8,0.15) 0%, rgba(5,4,8,0) 35%, rgba(5,4,8,0.55) 62%, rgba(5,4,8,0.92) 100%)' }}
        />
      )}
    </div>
  );
}
