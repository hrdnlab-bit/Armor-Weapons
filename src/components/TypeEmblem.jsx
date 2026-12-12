/**
 * components/TypeEmblem.jsx — Emblema di un tipo di carta (Cavalieri, Armi, Scudi, Oggetti, Terreni).
 *
 * <TypeEmblem type="weapon" size={24} />
 *   - `type` accetta sia i nomi del catalogo (knight, weapon, shield, item, terrain)
 *     sia quelli del motore di gioco (cavaliere/knight, arma, scudo, oggetto, terreno);
 *   - fino a 32 px usa l'icona piccola colorata (solo il simbolo, senza medaglione, fondo trasparente),
 *     sopra usa il medaglione completo a 256 o 512 px;
 *   - `fluid`: si adatta alla larghezza del contenitore (size serve solo a scegliere il file).
 * File in public/emblems/ (generati da docs/assets-src/emblemi/make_emblems_v2.py).
 */

const ALIAS = {
  knight: 'knight', cavaliere: 'knight', cavalieri: 'knight',
  weapon: 'weapon', arma: 'weapon', armi: 'weapon',
  shield: 'shield', scudo: 'shield', scudi: 'shield',
  item: 'item', oggetto: 'item', oggetti: 'item',
  terrain: 'terrain', terreno: 'terrain', terreni: 'terrain',
};

import { t } from '../i18n';
import { uiScale } from '../services/uiScale';

const LABEL = (k) => t(`types.${k}.other`);

/** Colore di riconoscimento di ogni tipo (bordi, fasce, accenti nel Deck Builder) */
export const TYPE_COLOR = {
  knight: '#9e2b25',   // cremisi
  weapon: '#b8c4cc',   // acciaio argentato
  shield: '#b06a3b',   // bronzo-rame
  item: '#3f9a5c',     // verde smeraldo
  terrain: '#2f8f8f',  // turchese verderame
};
export const typeColor = (type) => TYPE_COLOR[ALIAS[type]] ?? '#c9a84c';

export const EMBLEM_TYPES = ['knight', 'weapon', 'shield', 'item', 'terrain'];

export const emblemKey = (type) => ALIAS[type] ?? null;

/** URL dell'emblema per una certa dimensione in pixel CSS (tiene conto degli schermi ad alta densità) */
export function emblemUrl(type, size = 64) {
  const k = emblemKey(type);
  if (!k) return null;
  const k2 = typeof window !== 'undefined' ? uiScale() : 1;
  const px = size * k2 * (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1);
  if (size <= 32) return `/emblems/${k}-sm.webp`;
  return px <= 256 ? `/emblems/${k}-256.webp` : `/emblems/${k}.webp`;
}

export default function TypeEmblem({ type, size = 24, className = '', style, title, decorative = false, fluid = false }) {
  const k = emblemKey(type);
  if (!k) return null;
  return (
    <img
      src={emblemUrl(k, size)}
      width={size}
      height={size}
      alt={decorative ? '' : (title ?? LABEL(k))}
      title={decorative ? undefined : (title ?? LABEL(k))}
      aria-hidden={decorative || undefined}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={`inline-block shrink-0 select-none ${className}`}
      style={fluid ? { width: '100%', height: 'auto', ...style } : { width: `${size / 16}rem`, height: `${size / 16}rem`, ...style }}
    />
  );
}
