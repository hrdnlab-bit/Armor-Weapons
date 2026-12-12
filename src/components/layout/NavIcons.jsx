/**
 * NavIcons.jsx — Icone vettoriali della barra in alto, disegnate a mano nello stile
 * inciso degli emblemi: metallo brunito, filo d'oro, incisioni sottili.
 */
import { useId } from 'react';

/** Campana d'allarme della torre: le notifiche */
export function BellIcon({ size = 22, ringing = false, className = '' }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={`${size / 16}rem`} height={`${size / 16}rem`} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3dc96" />
          <stop offset="0.45" stopColor="#c9a84c" />
          <stop offset="1" stopColor="#6e5320" />
        </linearGradient>
        <linearGradient id={`bs${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#fff3c4" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g style={ringing ? { transformOrigin: '16px 5px', animation: 'aw-bell 1.6s ease-in-out infinite' } : undefined}>
        {/* anello di sospensione */}
        <circle cx="16" cy="4.6" r="2.1" fill="none" stroke={`url(#bg${id})`} strokeWidth="1.4" />
        {/* corpo della campana */}
        <path
          d="M16 6.6c-4.6 0-7.4 3.4-7.4 8.2v4.4c0 1.4-.7 2.6-2 3.6l-.9.7c-.4.3-.2 1 .3 1h20c.5 0 .7-.7.3-1l-.9-.7c-1.3-1-2-2.2-2-3.6v-4.4c0-4.8-2.8-8.2-7.4-8.2z"
          fill={`url(#bg${id})`}
          stroke="#3a2a0e"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* riflesso */}
        <path d="M11 11.5c.6-2 2.1-3.3 4-3.6v12.6h-5.2v-4.8c0-1.6.4-3.1 1.2-4.2z" fill={`url(#bs${id})`} />
        {/* fasce incise */}
        <path d="M9.4 12.4h13.2M8.9 19.6h14.2" stroke="#4a3612" strokeWidth="0.8" strokeLinecap="round" opacity="0.85" />
        <path d="M10.6 15.2l1.4 1.4 1.4-1.4 1.4 1.4 1.2-1.4 1.2 1.4 1.4-1.4 1.4 1.4 1.4-1.4" fill="none" stroke="#4a3612" strokeWidth="0.6" strokeLinejoin="round" opacity="0.7" />
        {/* orlo */}
        <path d="M6.6 23.2h18.8" stroke="#f6e3a4" strokeWidth="0.8" strokeLinecap="round" opacity="0.6" />
      </g>
      {/* batacchio */}
      <path d="M13.4 25.6a2.6 2.6 0 0 0 5.2 0z" fill={`url(#bg${id})`} stroke="#3a2a0e" strokeWidth="0.8" />
    </svg>
  );
}
