/**
 * services/cardArt.js — Unico punto che sa quali carte del catalogo hanno un'illustrazione.
 *
 * Le illustrazioni stanno in public/fate/cards/art/<ID>.webp e sono elencate in
 * public/fate/cards/art/manifest.json ("available" + "focus" per l'inquadratura).
 * Lo usano sia il tavolo 3D di /fate (cardFaces.js) sia le pagine DOM (CardArt.jsx).
 */

const state = { ids: new Set(), focus: {}, versions: {}, ready: false };

/**
 * Percorso del file; con ?v=<impronta> dal manifest, così un'immagine reimportata non resta in cache.
 * Due misure (ingrandite con Real-ESRGAN): 'full' 1536 px e 'sm' 768 px (griglie, telefono, tavolo 3D).
 */
export const artPath = (catalogId, size = 'full') => {
  const v = state.versions[catalogId];
  return `/fate/cards/art/${size === 'sm' ? 'sm/' : ''}${catalogId}.webp${v ? `?v=${v}` : ''}`;
};

/** srcset con le due misure: il browser sceglie in base allo spazio occupato e alla densità dello schermo */
export const artSrcSet = (catalogId) => `${artPath(catalogId, 'sm')} 768w, ${artPath(catalogId)} 1536w`;
let loading = null;
const listeners = new Set();

/** Carica il manifest una volta sola. Risolve a { ids:Set, focus } (vuoti se manca). */
export function loadArtManifest() {
  if (!loading) {
    loading = (async () => {
      try {
        const r = await fetch('/fate/cards/art/manifest.json', { cache: 'no-cache' });
        if (r.ok) {
          const m = await r.json();
          state.ids = new Set(Array.isArray(m?.available) ? m.available : []);
          state.focus = m?.focus ?? {};
          state.versions = m?.versions ?? {};
        }
      } catch { /* niente manifest: si usano i segnaposto */ }
      state.ready = true;
      listeners.forEach((fn) => fn());
      return state;
    })();
  }
  return loading;
}

/** URL dell'illustrazione di una carta, o null se non c'è (o il manifest non è ancora pronto). */
export function artUrl(catalogId) {
  return catalogId && state.ids.has(catalogId) ? artPath(catalogId) : null;
}

/** Inquadratura { x, y, zoom } della carta (default centrata). */
export function artFocus(catalogId) {
  return state.focus[catalogId] ?? {};
}

export function artReady() { return state.ready; }

/** Notifica quando il manifest è caricato (per i componenti React). */
export function onArtReady(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
