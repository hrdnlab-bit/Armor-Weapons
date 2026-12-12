/** BackToLobby.jsx — Piccolo tasto con la freccia per tornare alla Lobby (in cima alle pagine del giocatore). */
import { Link } from 'react-router-dom';
import { t } from '../../i18n';

/** `icon`: solo la freccia (sopra la mappa) */
export default function BackToLobby({ icon = false, className = '' }) {
  return (
    <Link
      to="/lobby" aria-label={t('nav.backLobby')} title={icon ? t('nav.backLobby') : undefined}
      className={`group inline-flex items-center justify-center gap-2 min-h-11 rounded-lg border border-fantasy-gold/35 text-fantasy-gold-light font-display font-semibold text-sm tracking-wide hover:border-fantasy-gold hover:bg-fantasy-gold/10 active:bg-fantasy-gold/15 transition-colors
        ${icon ? 'w-11 bg-black/75 backdrop-blur-sm' : 'pl-3 pr-4 bg-black/30 mb-5'} ${className}`}
    >
      <svg width="1.125rem" height="1.125rem" viewBox="0 0 20 20" aria-hidden="true" className="transition-transform group-hover:-translate-x-0.5">
        <path d="M16 10H5m4-4.5L4.5 10 9 14.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!icon && t('nav.lobby')}
    </Link>
  );
}
