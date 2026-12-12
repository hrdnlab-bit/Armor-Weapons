/**
 * fate/ui/FactionEmblem.jsx — Stemmi delle due fazioni, disegnati per la moneta d'inizio partita.
 *   cavalieri  elmo con pennacchio davanti a due spade incrociate, dentro uno scudo
 *   non_morti  teschio coronato sopra due ossa incrociate, tra le fiamme dell'anima
 * Monocromi con rilievo (luce in alto, ombra in basso): prendono il colore del metallo su cui stanno.
 */
import { useId } from 'react';

const KNIGHT = {
  back: 'M50 8l34 11v28c0 23-14 38-34 46C30 85 16 70 16 47V19z',
  cross: 'M24 24l44 48 M76 24L32 72 M62 74l10-9 M38 74l-10-9',
  main: 'M33 74V47c0-12 7-20 17-20s17 8 17 20v27c-5 4-11 6-17 6s-12-2-17-6z M50 27c-2-9 4-15 14-15-3 3-4 6-3 10 6-1 10 1 12 5-8-1-14 0-19 3z',
  cut: 'M36 49h28v5H53v22h-6V54H36z M40 61h4v3h-4z M56 61h4v3h-4z M40 68h4v3h-4z M56 68h4v3h-4z',
};
const UNDEAD = {
  back: 'M50 6c5 9 12 11 17 8 1 8 8 12 15 11-2 8 3 14 9 17-7 4-8 11-4 18-8 0-12 6-12 13-8-2-13 3-15 10-4-5-8-7-10-7s-6 2-10 7c-2-7-7-12-15-10 0-7-4-13-12-13 4-7 3-14-4-18 6-3 11-9 9-17 7 1 14-3 15-11 5 3 12 1 17-8z',
  cross: 'M22 66l56 20 M78 66L22 86 M20 61l5 6 M80 61l-5 6 M20 91l5-6 M80 91l-5-6',
  main: 'M50 33c15 0 24 9 24 22 0 8-4 13-10 16v9H36v-9c-6-3-10-8-10-16 0-13 9-22 24-22z M29 32l-3-17 11 8 13-13 13 13 11-8-3 17z',
  cut: 'M41 50c5 0 8 3 8 7s-3 7-8 7-8-3-8-7 3-7 8-7z M59 50c5 0 8 3 8 7s-3 7-8 7-8-3-8-7 3-7 8-7z M50 62l4 8h-8z M42 74h3v6h-3z M48.5 74h3v6h-3z M55 74h3v6h-3z',
};

export default function FactionEmblem({ faction = 'cavalieri', size = 80, light = '#ffe9a8', dark = '#4a3208' }) {
  const id = useId().replace(/:/g, '');
  const E = faction === 'non_morti' ? UNDEAD : KNIGHT;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stopColor={light} /><stop offset="1" stopColor={dark} stopOpacity="0.9" /></linearGradient>
        <filter id={`r${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="0.7" floodColor={dark} floodOpacity="0.95" />
          <feDropShadow dx="0" dy="-0.9" stdDeviation="0.3" floodColor="#fffbe0" floodOpacity="0.6" />
        </filter>
      </defs>
      <path d={E.back} fill={dark} fillOpacity="0.34" stroke={dark} strokeOpacity="0.6" strokeWidth="1.6" strokeLinejoin="round" />
      <path d={E.cross} fill="none" stroke={`url(#g${id})`} strokeWidth="5" strokeLinecap="round" filter={`url(#r${id})`} />
      <path d={E.main} fill={`url(#g${id})`} stroke={dark} strokeWidth="1.2" strokeLinejoin="round" filter={`url(#r${id})`} />
      <path d={E.cut} fill={dark} />
    </svg>
  );
}
